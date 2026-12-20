import assert from 'node:assert/strict'
import {extract} from '../public/extract.mjs'
import {layout,fromLines,groupPages} from '../public/layout.mjs'
import {preflight} from '../public/preflight.mjs'
import {createReader} from '../public/read.mjs'
import {blockers,concerns} from '../public/batch.mjs'
import {check,importRow} from '../lib/prism.mjs'
import {replay} from '../lib/axiom.mjs'
const word=(text,x,y,w=65)=>({text,x,y,h:12,w,confidence:96})
const columns=[word('Current charges',10,10,95),word('P100,000.00',130,11),word('VAT',260,9,28),word('P14,000.00',360,10),word('Energy',10,44),word('charge',10,62),word('P50,000.00',130,62)]
const d=fromLines(layout(columns.reverse(),3,'PDF text').lines)
assert.equal(d.row.charges,'100000.00')
assert.equal(d.row.tax,'14000.00')
assert.equal(d.row.energy,'50000.00')
assert.equal(d.spans.tax[0].page,3)
assert.equal(d.spans.tax[0].box.x,260)
assert.equal(extract('Reading basis: Estimate\nInvoice number EX-40').row.kind,'invoice')
assert(extract('Estimate\nInvoice number EX-40').issues.includes('kind'))
assert.equal(extract('Quotation no: 123').row.kind,'quote')
const make=(page,reference,n,of)=>({page,lines:[{text:n?'Page '+n+' of '+of:''}],row:{reference},issues:[]})
assert.equal(groupPages([make(1,'A',1,2),make(2,null,2,2),make(3,'B',1,1)]).length,2)
assert.equal(groupPages([make(1,'A',1,2),make(2,null,2,2)])[0].boundary,undefined)
assert(groupPages([make(1,'A',1,2),make(2,'B',1,1)])[0].boundary)
assert(groupPages([make(1,'A'),make(2,null)])[0].boundary)
assert(groupPages([make(1,'A',2,2)])[0].boundary)
assert.equal(groupPages([make(1,'A'),make(2,'B')]).length,2)
const bill={reference:'Line 1',site:'Office',period:'2026-12',opening:'0',charges:'170000.00',taxable:'170000',vatRate:'14',tax:'23800',credits:'0',payments:'0',closing:'193800',kwh:'100000',rate:'1.10',energy:'170000.00'}
const item={row:bill,issues:[]}
assert.deepEqual(blockers(item),[])
assert.deepEqual(concerns(item,[],[item]),['Energy charge difference'])
assert.equal(check(bill).energyDiff,6000000)
assert.equal(replay([check(bill)])[0].outcome,'Discrepancy')
assert.equal(bill.energy,'170000.00')
assert.equal(preflight({...bill,opening:undefined}).some(c=>c.label==='Balance'),false)
for(let i=1;i<=250;i++){
 const row={...bill,rate:(i*0.00301).toFixed(6),kwh:(i*.003).toFixed(3),floor:'2.456',peak:'3.211',demandRate:'2.1004',demand:'0'}
 const {energyExpected,demandExpected}=check(row)
 row.energy=(energyExpected/100).toFixed(2);row.demand=(demandExpected/100).toFixed(2)
 assert(preflight(row).every(c=>c.ok))
 row.energy=((energyExpected+1)/100).toFixed(2)
 assert(!preflight(row).find(c=>c.label==='Energy charge').ok)
}
const secret='ORIGINAL-BYTES'
const record=importRow({row:{...bill,detail:secret},source:{format:'pdf',page:1,hash:'a'.repeat(64),ocr:true,box:secret,original:secret},spans:secret})
assert(!JSON.stringify(record).includes(secret))
// An empty OCR result must not silently create a "valid" bill.
const controller=new AbortController()
let terminated=0
const reader=createReader(controller.signal,async()=>({recognize:async()=>({data:{tsv:''}}),terminate(){terminated++}}))
await assert.rejects(reader.scan({},()=>{},1),/layout unavailable/)
assert.equal(terminated,1)
controller.abort()
await assert.rejects(reader.scan({},()=>{},1),/abort/i)
console.log('Spatial extraction, split boundaries, amount checks, privacy and cancellation passed')

const inline=extract('Current charges P100,000.00    VAT P14,000.00')
assert.equal(inline.row.charges,'100000.00')
assert.equal(inline.row.tax,'14000.00')
assert.equal(extract('Estimate of annual consumption\\nInvoice no: EX-5').row.kind,'invoice')

const {reconcileTerms}=await import('../public/read.mjs')
const {prepare}=await import('../public/batch.mjs')
for(const key of ['specialTerms','estimatedDemand','serviceStart','serviceEnd']){
 const flag=key==='specialTerms'||key==='estimatedDemand'
 const source=flag?true:'2026-11-30'
 const current=flag?false:'2026-12-01'
 const pass=(value,issues=[])=>({issues,row:{[key]:value},spans:{[key]:[{page:1}]}})
 for(const other of [pass(source),pass(undefined,[key])]){
  const best=pass(current)
  reconcileTerms(best,other)
  assert.equal(best.row[key],undefined)
  assert(best.issues.includes(key))
  assert.equal(best.spans[key].length,2)
  best.row.tariff='large'
  assert(blockers(best).includes(key))
 }
 const same=pass(current)
 reconcileTerms(same,pass(current))
 assert.equal(same.row[key],current)
 assert.deepEqual(same.issues,[])
}
const flagged={row:{...bill,tariff:'large',specialTerms:true,estimatedDemand:false},issues:[]}
await prepare(flagged,[],'private')
delete flagged.row.specialTerms
assert(blockers(flagged).includes('specialTerms'))
console.log('Conflicting evidence across OCR and text passes stays unresolved')

const dated={row:{...bill,tariff:'large',serviceStart:'2026-12-02',serviceEnd:'2026-12-31'},issues:[]}
await prepare(dated,[],'private')
delete dated.row.serviceStart
delete dated.row.serviceEnd
assert.deepEqual(blockers(dated),['serviceStart','serviceEnd'])
