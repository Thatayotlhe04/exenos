import assert from 'node:assert/strict'
import {randomBytes,createHash} from 'node:crypto'
import {monthlyReport,registerSupplies,applicable} from '../lib/trace.mjs'
import {handler} from '../lib/workspace.mjs'
import {replay} from '../lib/axiom.mjs'
import {check} from '../lib/check.mjs'
import {reviewSnapshot} from '../lib/review.mjs'
import {monthCSV,readLabels} from '../public/month.mjs'

const period='2026-12',actor='owner',time='2026-12-20T12:00:00Z'
const ids=readLabels('\uFEFFsupply_id\r\n"A  1"\r\nB 2\r\n',true)
assert.deepEqual(ids,['A  1','B 2'])
assert.throws(()=>readLabels('meter,account\nX,Y',true))
assert.deepEqual(readLabels('  A  1\nB 2\n'),ids)
const register=(versions,labels=ids,month=period)=>registerSupplies(versions,{labels,period:month,revision:versions.length},actor,time)
for(const labels of [[],['A 1','a  1'],['A,B'],['=2+2'],[''],['x\nB'],Array(651).fill('A')])assert.throws(()=>register([],labels))
for(const p of ['2026-13','2026-2',202612,null])assert.throws(()=>register([],ids,p))
const initial=register([])
assert.throws(()=>register(initial))
const versions=register(register(initial,['A'],'2027-02'),['X'],'2027-01')
assert.deepEqual(applicable(versions,period).ids,['A 1','B 2'])
assert.equal(applicable(versions,'2027-03').revision,2)
assert.equal(applicable(versions,'2027-01').revision,3)
assert.equal(applicable(versions,'2026-11'),null)

const invoice={charges:'100',tax:'14',opening:'0',payments:'0',credits:'0',closing:'115',period,
 site:'a 1',reference:'TEST01',kwh:'10',energy:'20',rate:'1.50',uncertainty:'1',taxable:'100',vatRate:'14'}
function reports(values){
 const records=replay(values.map((v,i)=>({id:String(i),...check(v),time})))
 const byId=new Map(records.map(r=>[r.id,r]))
 for(const r of records)r.snapshot=reviewSnapshot(r,byId)
 return records
}
const user={name:'example',supplyRegisters:versions}
const rows=reports([invoice,{...invoice,reference:'Unknown',site:'A1'},
 {...invoice,reference:'No site',site:''},{...invoice,reference:'Undated',period:''},
 {...invoice,kind:'quote',reference:'Quote'},{...invoice,period:'2026-11',reference:'Prior'}])
const run=(records=rows)=>monthlyReport(user,records,{period,revision:3})
const {report,digest}=run()
assert.equal(digest,run([...rows].reverse()).digest)
assert.notEqual(digest,monthlyReport({...user,name:'other'},rows,{period,revision:3}).digest)
assert.throws(()=>run([...rows,rows[0]]))
assert.deepEqual(report.summary,{expected:2,received:1,missing:1,unregistered:1,unassigned:1,
 undatedExcluded:1,invoiceCount:3,invoicesWithFlags:3})
assert.equal(report.cases.length,4)
const first=report.cases.find(c=>c.match==='Received')
const find=rule=>first.findings.find(f=>f.rule===rule)
assert.equal(first.prior[0].reference,'Prior')
assert.equal(find('Flat energy').deltaThebe,350)
assert.equal(find('Flat energy').expectedThebe,1500)
assert.equal(find('VAT on supplied base').expectedThebe,1400)
assert.equal(find('Balance carried forward').deltaThebe,-11500)
assert.equal(find('Closing balance').deltaThebe,100)
assert.equal(report.cases.find(c=>c.match==='Missing').site,'B 2')
const edited=structuredClone(rows)
edited[0].followup=[{stage:'Credited',snapshot:'old',note:'private text'}]
edited[0].decisions=[{snapshot:'old',actor:'owner',note:'private text'}]
const changed=run(edited)
assert.notEqual(changed.digest,digest)
assert(!JSON.stringify(changed).includes('private text'))
assert.equal(changed.report.cases.find(c=>c.match==='Received').enquiry,'Stale')
const csv=monthCSV({report,event:{digest}})
assert.equal(csv.split('\r\n').length,7)
assert(!csv.includes('Quote'))
assert(csv.includes('above 3.50'))
const malicious=structuredClone(report)
malicious.cases[0].site='  =SUM(1,2)"'
assert(monthCSV({report:malicious,event:{digest}}).includes('"\'  =SUM(1,2)"""'))
const bpc=reports([{...invoice,tariff:'small',uncertainty:'',adjustment:'0'},
 {...invoice,reference:'New',period:'2027-01',tariff:'small',uncertainty:'',adjustment:'0'}])
assert.equal(run(bpc).report.cases[0].tariffStatus,'Reference comparison')
const jan=monthlyReport(user,bpc,{period:'2027-01',revision:3}).report.cases.find(c=>c.document)
assert.equal(jan.tariffStatus,'Withheld')
assert(jan.rule.ruleHash&&!jan.rule.total)
const portfolio=Array.from({length:650},(_,i)=>({...invoice,site:'Site '+i,reference:'Ref '+i}))
const full=monthlyReport({...user,supplyRegisters:register([],portfolio.map(v=>v.site))},reports(portfolio),{period,revision:1})
assert.equal(full.report.summary.received,650)
assert.equal(full.report.summary.missing,0)
assert(Buffer.byteLength(JSON.stringify(full))<3950000)

const db=new Map()
let abort=false
const api=handler({
 async read(k){return structuredClone(db.get(k))},
 async save(k,value,tag){
  if(tag!==db.get(k)?.tag||abort&&k.startsWith('members/'))throw Object.assign(Error(),{name:'PreconditionFailed'})
  db.set(k,{value:structuredClone(value),tag:(tag||0)+1})
 }
})
async function call(session,action,body={},status=200){
 const res={code:200,status(n){this.code=n;return this},json(data){this.data=data},
  setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]}}
 await api({method:'POST',headers:{host:'test',origin:'https://test',cookie:session?.cookie,
  'x-exenos':'workspace','content-type':'application/json'},body:{action,guard:session?.data.guard,...body}},res)
 assert.equal(res.code,status,action+' '+(res.data?.error||''))
 if(status!==200)assert.deepEqual(Object.keys(res.data),['error'])
 return res
}
const password=randomBytes(20).toString('hex'),name='testtrace'
const owner=await call(null,'signup',{name,password})
const upload={period,labels:ids,revision:0,password}
const request={period,password,revision:1}
await call(owner,'exportMonth',{period,password,revision:0},400)
await call(owner,'registerSupplies',{...upload,password:password+'!'},403)
await call(owner,'registerSupplies',upload)
await call(owner,'registerSupplies',upload,409)
await call(owner,'create',{items:[{row:invoice,source:{format:'pdf',page:3,hash:'a'.repeat(64),ocr:true}}]})
const before=(await call(owner,'list')).data
const result=(await call(owner,'exportMonth',{...request,records:[],name:'other'})).data
assert.equal(result.report.workspace,name)
assert.equal(result.report.cases[0].document.page,3)
assert.equal(result.report.cases[0].document.hash,'a'.repeat(64))
assert(!/password|sessions|billingRef|recovery|guard|@/.test(JSON.stringify(result)))
assert.equal(result.event.digest,createHash('sha256').update(JSON.stringify(result.report)).digest('hex'))
const again=(await call(owner,'exportMonth',request)).data
assert.equal(again.previousDigest,result.event.digest)
assert.equal(again.event.digest,again.previousDigest)
abort=true
await call(owner,'exportMonth',request,409)
abort=false
const after=(await call(owner,'list')).data
assert.equal(after.monthExports.length,2)
assert.deepEqual(after.records,before.records)
assert.equal(after.remaining,before.remaining)
const original=before.records[0]
await call(owner,'review',{id:original.id,snapshot:original.snapshot,reviewed:true,note:'private note'})
const updated=(await call(owner,'exportMonth',request)).data
assert.equal(updated.previousDigest,result.event.digest)
assert.notEqual(updated.event.digest,result.event.digest)
assert.equal(updated.report.cases[0].review,'Reviewed')
assert(!JSON.stringify(updated).includes('private note'))
await call(owner,'registerSupplies',{...upload,labels:['B 2','X'],revision:1,period:'2027-01'})
await call(owner,'exportMonth',request,409)
const revised=(await call(owner,'exportMonth',{...request,revision:2})).data
assert.equal(revised.event.digest,updated.event.digest)
assert.equal(revised.event.revision,1)
const member='clerk01'
const invitation=await call(owner,'invite',{member,role:'clerk',password})
const clerk=await call(null,'join',{member,name,password,code:invitation.data.invite})
assert(!clerk.data.supplyRegisters&&!clerk.data.monthExports)
for(const action of ['registerSupplies','exportMonth'])await call(clerk,action,{...upload,role:'owner'},403)
const other=await call(null,'signup',{name:'elsewhere',password})
await call(other,'exportMonth',{...request,name,revision:0},400)
await call(owner,'exportMonth',{...request,guard:other.data.guard},403)
console.log('TRACE passed dated registers, 650 supplies, paired amounts, CSV, access controls and receipt conflicts')
