// Exercise the judge independently of the reader. Never adjust these expectations
// to a candidate's predictions. These are controlled, generated records only.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {evaluate,evaluateExceptions} from './eval.mjs'

function observed(id,scan,dispute,page=1){
 const outcome=dispute?'Discrepancy':'Verified'
 return {variant:scan?['clean','skew','shadow','jpeg','blur','faint','mixed'][(id-3000)%7]:'digital',
  page,endPage:page,evidencePage:page,ocr:scan,excluded:false,blocked:false,aliasOK:true,
  ready:!scan&&!dispute,chargeWarning:dispute,scanWarning:scan,
  row:{reference:'EX-'+id,kind:'invoice',meter:'MT-'+id,opening:'10000.00',charges:'170000.00',
   credits:'3500.00',payments:'1500.00',closing:'198800.00',period:'2026-12',kwh:'100000',
   rate:'1.10',energy:dispute?'170000.00':'110000.00',tax:'23800.00',taxable:'170000.00',vatRate:'14'},
  report:{inputs:{site:'Meter-'+createHash('sha256').update('eval|MT-'+id).digest('hex').slice(0,16),
    reference:'EX-'+id,period:'2026-12'},outcome,energyExpected:11000000,energyDiff:dispute?6000000:0,balanceDiff:0,
   findings:[{rule:'Closing balance',type:'Verified'},{rule:'VAT on supplied base',type:'Verified'},
    {rule:'Flat energy',type:outcome,amount:dispute?6000000:undefined}]}}
}
const controls={
 native:Array.from({length:50},(_,i)=>observed(1000+i,false,false)),
 bundle:Array.from({length:12},(_,i)=>observed(425+i,false,false,i+1)),
 portfolio:Array.from({length:50},(_,i)=>observed(3000+i,true,i%7===0)),
 digitalDispute:[observed(425,false,true)]
}
const worker={starts:1,reads:50}
const run=(name,rows)=>evaluate(name,rows,name==='portfolio'?worker:undefined)
for(const [name,rows] of Object.entries(controls)){
 const result=run(name,rows)
 assert.equal(result.wrongReadyRate,result.ready===0?null:0)
 assert.equal(result.coverage,['portfolio','digitalDispute'].includes(name)?0:1)
}
const mutations=[
 ['native',rows=>rows[0].report=rows[1].report,/report identity/],
 ['portfolio',rows=>rows[1].report.inputs.period='2026-11',/report identity/],
 ['bundle',rows=>rows[1].report.inputs.site=rows[0].report.inputs.site,/report identity/],
 ['native',rows=>rows.forEach(x=>x.ready=false),/routing/],
 ['native',rows=>rows[2].row.meter=rows[3].row.meter,/fields meter/],
 ['native',rows=>rows[8].aliasOK=false,/meter association/],
 ['native',rows=>rows[0].row.peak='50',/unexpected field/],
 ['native',rows=>rows[10].excluded=true,/excluded/],
 ['native',rows=>rows.push(rows[0]),/document count/],
 ['bundle',rows=>rows[0].endPage=2,/page provenance/],
 ['bundle',rows=>rows[2].evidencePage=4,/page provenance/],
 ['bundle',rows=>rows[4]=rows[3],/fields reference/],
 ['portfolio',rows=>rows.pop(),/document count/],
 ['portfolio',rows=>delete rows[5].row.tax,/fields tax/],
 ['portfolio',rows=>rows[1].row.tax='23800.01',/fields tax/],
 ['portfolio',rows=>rows[1].ready=true,/routing/],
 ['portfolio',rows=>rows[7].chargeWarning=false,/routing/],
 ['portfolio',rows=>rows[7].report.energyDiff=-6000000,/calculation/],
 ['portfolio',rows=>rows[49].report.findings[2].amount--,/finding/],
 ['portfolio',rows=>rows[1].report.outcome='Query',/calculation/],
 ['portfolio',rows=>rows[21].report=rows[22].report,/calculation/],
 ['portfolio',rows=>rows[14].row.energy='110000.00',/fields energy/],
 ['portfolio',rows=>rows[28].variant='faint',/source type/],
 ['portfolio',rows=>rows[12].report.findings.shift(),/finding/],
 ['digitalDispute',rows=>rows[0].ready=true,/routing/]
]
for(const [name,change,expected] of mutations){
 const rows=structuredClone(controls[name])
 change(rows)
 assert.throws(()=>run(name,rows),expected)
}
assert.throws(()=>evaluate('portfolio',controls.portfolio,{starts:2,reads:50}),/OCR work/)
assert.throws(()=>evaluate('portfolio',controls.portfolio,{starts:1,reads:201}),/OCR work/)
const exceptions=['missing-tax','broken-sequence','duplicate-reference','duplicate-meter-month'].map(name=>({name,ready:false,reason:true}))
evaluateExceptions(exceptions)
assert.throws(()=>evaluateExceptions(exceptions.slice(1)),/exception count/)
assert.throws(()=>evaluateExceptions([{...exceptions[0],ready:true},...exceptions.slice(1)]),/exception missing-tax/)
console.log('EVAL rejected',mutations.length+4,'deliberate regressions')

import {assessAudit} from './audit.mjs'
const clear={info:0,low:0,moderate:0,high:0,critical:0,total:0}
const summary=counts=>JSON.stringify({metadata:{dependencies:{total:32},vulnerabilities:counts}})
assert.deepEqual(assessAudit(0,summary(clear)),clear)
assert.equal(assessAudit(1,summary({...clear,low:1,total:1})).low,1)
for(const body of ['', '{}','unauthorised',summary({...clear,total:2}),summary({...clear,low:-1})])
 assert.throws(()=>assessAudit(0,body),/unknown/)
for(const status of [1,null,127])assert.throws(()=>assessAudit(status,summary(clear)),/unknown/)
for(const k of ['high','critical'])assert.throws(()=>assessAudit(1,summary({...clear,[k]:1,total:1})),/finding/)
console.log('Dependency gate rejects missing, inconsistent and high-risk audit results')

// Artificial metadata for policy tests only. No invoice data or true grants.
import {inspectInvoices} from './invoice-manifest.mjs'
const token=n=>n.toString(16).padStart(64,'0')
const inventory=['train','train','development'].map((partition,i)=>({
 partition,source:token(i),invoice:token(10+i),meter:token(20+i),organisation:token(30+i),
 layout:token(40+i),rights:token(50+i),origin:i?'invoice':'render',label:i?'adjudicated':'generator'
}))
const permissions=new Map(inventory.map(r=>[r.rights,{
 ...r,active:true,[r.partition]:true,
 reviewer:token(80),checker:token(81),statementFamily:r.invoice,
 serviceStart:r.partition==='train'?'2026-06-01':'2026-08-01',
 serviceEnd:r.partition==='train'?'2026-06-30':'2026-08-31',
 availableOn:r.partition==='train'?'2026-07-31':'2026-09-04'
}]))
assert.deepEqual(inspectInvoices(inventory,permissions,'2026-07-31'),{train:2,development:1,unseenLayoutDocuments:1})
function deny(mutate){
 const [rows,rights]=structuredClone([inventory,permissions])
 mutate(rows[2],rights.get(rows[2].rights),rows)
 assert.throws(()=>inspectInvoices(rows,rights,'2026-07-31'),/Invoice manifest rejected/)
}
for(const k of ['source','invoice','meter','organisation'])deny((r,a,rows)=>{a[k]=r[k]=rows[1][k]})
deny((r,a)=>{r.origin=a.origin='render';r.label=a.label='generator'})
deny((r,a)=>r.label=a.label='teacher')
deny(r=>r.partition='sealed')
deny(r=>r.text='invoice text')
deny((r,a)=>a.active=false)
deny((r,a)=>a.development=false)
deny((r,a)=>a.checker=a.reviewer)
deny((r,a,rows)=>rows[1].label='teacher')
deny((r,a,rows)=>rows[1].partition='development')
assert.throws(()=>inspectInvoices(inventory,new Map(),'2026-07-31'),/source rights/)
deny((r,a)=>a.statementFamily=inventory[1].invoice)
deny((r,a)=>delete a.statementFamily)
deny((r,a)=>a.serviceStart='2026-07-31')
deny((r,a)=>a.serviceStart='2026-08-32')
deny((r,a)=>a.serviceEnd='2026-08-00')
deny((r,a)=>a.availableOn='2026-08-30')
deny((r,a)=>a.serviceEnd='2026-02-29')
assert.throws(()=>inspectInvoices(inventory,permissions),/invoice cutoff/)
assert.throws(()=>inspectInvoices(inventory,permissions,'2026-07-30'),/chronology/)
assert.throws(()=>inspectInvoices(inventory,permissions,'2026-02-29'),/invoice cutoff/)
const late=structuredClone(permissions)
late.get(inventory[1].rights).availableOn='2026-08-01'
assert.throws(()=>inspectInvoices(inventory,late,'2026-07-31'),/chronology/)
assert.deepEqual(inspectInvoices([...inventory].reverse(),permissions,'2026-07-31'),
 {train:2,development:1,unseenLayoutDocuments:1})
console.log('Invoice permissions, statement families, dated splits and label restrictions passed')
