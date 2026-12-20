import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {handler} from '../lib/workspace.mjs'
import {check} from '../lib/prism.mjs'
import {replay} from '../lib/axiom.mjs'
import {prepare,blockers,concerns} from '../public/batch.mjs'
import {extract,sheet,parseCsv} from '../public/extract.mjs'
const file=readFileSync(new URL('../public/portfolio.csv',import.meta.url),'utf8')
const docs=sheet(parseCsv(file))
for(const d of docs){await prepare(d,[],'example');assert.deepEqual(blockers(d),[]);assert(!d.row.meter)}
const rows=docs.map(d=>check(d.row))
const last=replay(rows).at(-1)
assert.equal(last.bpc.demand,11595261)
assert.equal(last.bpc.energy,12372000)
assert.equal(last.bpc.total,24981557)
assert.equal(last.sources.length,6)
assert(!replay(rows.slice(1)).at(-1).bpc.total)
const altered=structuredClone(rows);altered[0].inputs.unit='kW'
assert(!replay(altered).at(-1).bpc.total)
const row={...docs[6].row,tariff:'small',kwh:'501',adjustment:'-10.50',vatRate:'14',taxable:'200000'}
const small=replay([check(row)])[0]
assert.equal(small.bpc.energy,78101)
assert.equal(small.bpc.total,96357)
assert.equal(small.findings.find(f=>f.rule==='VAT on supplied base').type,'Verified')
assert.equal(replay([check({...row,period:'2026-07'})])[0].bpc.energy,71651)
assert(!replay([check({...row,period:'2027-01'})])[0].bpc)
assert(!replay([check({...row,adjustment:''})])[0].bpc.total)
const historical=Array.from({length:13},(_,i)=>check({...row,period:new Date(Date.UTC(2025,6+i)).toISOString().slice(0,7),peak:i===0?'500':'100',tariff:'medium',unit:'kW'}))
assert.equal(replay(historical).at(-1).bpc.demand,14126672)
const read=extract('Invoice no: TX-03\nMeter No: EX-400\nBilling month: December 2026\nCharges excl VAT 100.00\nVAT 14% 14.00\nMaximum demand (kVA) 42\nConsumption 1500 kWh')
await prepare(read,[rows[0]],'example')
assert(read.suggested)
assert.equal(read.row.unit,'kVA')
assert.equal(read.row.site,rows[0].inputs.site)
assert.equal(read.row.peak,'42')
assert.equal(read.row.vatRate,'14')
assert(concerns(read,[],[read]).length)
assert(!extract('Tariff: TOU 8').row.tariff)
const db=new Map(),mail=[]
const store={async read(k){return structuredClone(db.get(k))},async save(k,v,tag){assert.equal(db.get(k)?.tag,tag);db.set(k,{value:structuredClone(v),tag:(tag||0)+1})}}
const api=handler(store,{portfolio:'Enterprise'},async(address,code)=>mail.push({address,code}))
const password=randomBytes(20).toString('hex')
async function send(session,action,params={},status=200){
 const res={code:200,setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]},status(n){this.code=n;return this},json(d){this.data=d}}
 await api({method:'POST',headers:{origin:'https://test',host:'test',cookie:session?.cookie,'x-exenos':'workspace','content-type':'application/json'},body:{guard:session?.data.guard,action,...params}},res)
 assert.equal(res.code,status,action+' '+(res.data?.error||''))
 return res
}
const name='portfolio',owner=await send(null,'signup',{name,password}),second=await send(null,'login',{name,password})
await send(owner,'list')
await send(second,'logout')
await send(owner,'list')
const people={}
for(const role of ['clerk','reviewer','manager']){
 const a=await send(owner,'invite',{member:role,role,password})
 const creds={name,member:role,password,code:a.data.invite}
 people[role]=await send(null,'join',creds)
 await send(null,'join',creds,401)
 assert(!people[role].data.team)
}
const {clerk,reviewer,manager}=people
await send(clerk,'invite',{member:'fake',role:'manager'},403)
await send(manager,'create',{row},403)
let report
for(let i=0;i<13;i++){
 const items=Array.from({length:50},(_,j)=>({row:{...row,tariff:'large',reference:'Ref-'+i+'-'+j,site:'Branch '+j,period:new Date(Date.UTC(2025,11+i)).toISOString().slice(0,7)}}))
 const x=await send(clerk,'create',{items})
 report=x.data.records[0]
 if(i===12)console.log('650 bills, response bytes',Buffer.byteLength(JSON.stringify(x.data)))
}
await send(clerk,'create',{row},402)
await send(clerk,'correctPeak',{id:report.id,snapshot:report.snapshot,reason:'Scan misread',peak:'900'},403)
const decision={id:report.id,snapshot:report.snapshot,reviewed:true}
await send(clerk,'review',decision,403)
await send(manager,'approve',decision,409)
const reviewed=(await send(reviewer,'review',decision)).data.records[0]
assert.equal(reviewed.decisions[0].actor,'reviewer')
const version=reviewed.decisions[0].time
await send(reviewer,'approve',{...decision,version},403)
assert((await send(manager,'approve',{...decision,version})).data.records[0].approved)
await send(owner,'delete',decision,409)
const follow={id:report.id,snapshot:report.snapshot,note:'check-01',version:null}
let result=await send(reviewer,'case',{...follow,stage:'Preparing'})
follow.version=result.data.records[0].followup.at(-1).time
result=await send(reviewer,'case',{...follow,stage:'Submitted'})
follow.version=result.data.records[0].followup.at(-1).time
await send(reviewer,'case',{...follow,stage:'Credited',amount:'125.50'},403)
result=await send(manager,'case',{...follow,stage:'Credited',amount:'125.50'})
assert.equal(result.data.records[0].followup.at(-1).credit,12550)
await send(owner,'revoke',{member:'clerk',password})
await send(clerk,'list',{},401)
const replacement=await send(null,'reset',{name,password,code:owner.data.recovery})
await send(owner,'list',{},401)
await send(null,'reset',{name,password,code:owner.data.recovery},401)
await send(replacement,'bindEmail',{email:'test@example.test',password})
await send(replacement,'verifyEmail',{code:mail[0].code})
await send(null,'emailReset',{name,email:'other@example.test'})
assert.equal(mail[1].address,'test@example.test')
await send(null,'reset',{name,password,code:mail[1].code})
await send(replacement,'list',{},401)
const trial=await send(null,'signup',{name:'trial',password})
const items=Array.from({length:50},(_,i)=>({row:{...row,site:'Meter '+i,reference:'A-'+i}}))
const t=await send(trial,'create',{items})
assert.equal(t.data.remaining,0)
await send(trial,'delete',{id:t.data.records[0].id})
await send(trial,'create',{row},402)
const item=Array.from(db.values()).find(x=>x.value.name==='trial')
item.value.used=1
item.value.trialStart=Date.now()-15*86400000
await send(trial,'create',{row},402)
assert.equal((await send(trial,'list')).data.records.length,49)
console.log('Team roles, reset, separate sessions, BPC history and trial checks passed')

// A single correction changes December, while unrelated histories stay intact.
const hist=await send(null,'signup',{name:'history',password})
const corrected=await send(hist,'create',{items:docs.map((d,i)=>({row:d.row,source:{ocr:i===0,hash:'b'.repeat(64),format:'pdf',page:1}}))})
const june=corrected.data.records.at(-1),dec=corrected.data.records[0]
assert(dec.findings.some(f=>f.rule==='Prior scan evidence'))
assert(june.influences.some(i=>i.period==='2026-12'))
await send(hist,'review',{id:dec.id,snapshot:dec.snapshot,reviewed:true})
const correction={id:june.id,snapshot:june.snapshot,reason:'Scan misread',peak:'900'}
await send(hist,'correctPeak',{...correction,peak:'-500'},400)
await send(hist,'correctPeak',{...correction,reason:'unknown'},400)
const changed=(await send(hist,'correctPeak',correction)).data
const changedJune=changed.records.at(-1),changedDec=changed.records[0]
assert.equal(changedJune.corrections[0].previous,'400')
assert.equal(changedJune.corrections[0].actor,'owner')
assert.equal(changedDec.bpc.demand-dec.bpc.demand,14494076)
assert(!changedDec.reviewed)
assert.notEqual(changedDec.snapshot,dec.snapshot)
assert.equal(changed.remaining,corrected.data.remaining)
await send(hist,'correctPeak',correction,409)
const restored=(await send(hist,'correctPeak',{...correction,peak:'400',snapshot:changedJune.snapshot})).data.records[0]
assert.equal(restored.bpc.demand,dec.bpc.demand)
assert(!restored.reviewed)
assert.notEqual(restored.snapshot,dec.snapshot)
console.log('Peak corrections, audit trail, stale submissions and dependent reviews passed')

// Exercise the same batched intake, stored rows, replay and review guards as the workspace.
const julyToDec=docs.slice(1).map(({row},i)=>{
 const end=[31,31,30,31,30,31][i]
 return {row:{...row,unit:i?'kVA':'kW',serviceStart:row.period+'-01',serviceEnd:row.period+'-'+end}}
})
const jan={row:{...docs.at(-1).row,reference:'New-year',period:'2027-01',serviceStart:'2027-01-01',
 serviceEnd:'2027-01-31',reviewThrough:'2028-12-31',bpc:{total:1}}}
await send(hist,'create',{items:[jan]})
const saved=(await send(hist,'list')).data.records[0]
assert.equal(saved.inputs.serviceStart,'2027-01-01')
assert.equal(saved.inputs.reviewThrough,undefined)
assert.equal(saved.bpc,undefined)
assert.equal(saved.bpcEvidence.gaps.length,6)
await send(hist,'review',{id:saved.id,snapshot:saved.snapshot,reviewed:true})
const julyBill=(await send(hist,'list')).data.records.find(r=>r.inputs.period==='2026-07')
const edit={id:julyBill.id,snapshot:julyBill.snapshot,reason:'Revised reading',peak:'900'}
const reopened=(await send(hist,'correctPeak',edit)).data.records[0]
assert.equal(reopened.id,saved.id)
assert.equal(reopened.reviewed,false)
assert.notEqual(reopened.snapshot,saved.snapshot)
assert.equal(reopened.bpc,undefined)
const rollover=await send(null,'signup',{name:'rollover',password})
const batch=(await send(rollover,'create',{items:[...julyToDec,jan]})).data.records[0]
assert.deepEqual(batch.bpcEvidence.gaps,[{period:'2026-07',reasons:['kW only']}])
assert.equal(batch.sources.length,6)
assert.equal(batch.bpc,undefined)
console.log('January import, storage replay in memory and July review invalidation passed')
