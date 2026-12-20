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

const {measureMonths,fixtureDigest,verifyMonths}=await import('./billing-month.mjs')
assert.equal(fixtureDigest,'520aae6205130eb20c8309a1e10463fe9c28efe3bd86f7bd323c4be08890437a')
const evidence=await measureMonths(extract,{prepare,blockers,concerns})
const anchor='74dedea8fe8b7a462eeb00370632d53376857b3976d4921c6dfa62c0b70fe42f'
assert(verifyMonths(evidence,anchor))
for(const change of [
 x=>x.trace.pop(),x=>x.trace.reverse(),x=>x.trace[1]=x.trace[0],
 x=>x.trace[2].flagged=true,x=>x.trace[9].dates=x.trace[0].dates,
 x=>x.trace[6].correct=false,x=>x.summary.ready++,x=>x.checkpoint=fixtureDigest
]){
 const broken=structuredClone(evidence)
 change(broken)
 assert.equal(verifyMonths(broken,anchor),false)
}
assert(!verifyMonths(evidence,fixtureDigest))
const result=evidence.summary
assert.deepEqual(result,{documents:24,exact:24,ready:12,unsafe:0,missedReview:0,failed:[]})
console.log('Invoice calendar',JSON.stringify(result))
const {sheet}=await import('../public/extract.mjs')
const {month,civil}=await import('../public/calendar.mjs')
for(const raw of ['00/03/2026','01/03/2026','2026-02-29','31 Nov 2026','31/02/2026','31.10/2026','Feb 30, 2027','2026-13-01','32 Jan 2026','Decemberish 2026','46000']){
 assert.equal(month(raw),'',raw)
}
assert.equal(civil('Feb 29, 2028'),'2028-02-29')
assert.equal(civil('31/07/2026'),'2026-07-31')
assert.equal(civil('1 Sept 2026'),'2026-09-01')
assert.equal(month('46000',true),'2025-12')
const [billDates,fault]=sheet([
 ['Invoice date','Service period','BPC class','Charges','Tax'],
 ['2027-01-04','1 Dec 2026 to 31 Dec 2026','LPU','500000','70000'],
 ['2027-01-04','1 Dec 2026 to 31 Feb 2027','LPU','500000','70000']
])
assert.equal(billDates.row.period,'2026-12')
assert.equal(billDates.row.serviceStart,'2026-12-01')
assert.equal(billDates.row.serviceEnd,'2026-12-31')
assert(!('issued' in billDates.row))
assert.equal(fault.row.period,undefined)
assert(blockers(fault).includes('serviceEnd'))
const issuedLine={text:'Invoice date 2027-01-16',page:1}
const serviceLine={text:'Billing period 1 December 2026 to 31 December 2026',page:2}
const one=fromLines([issuedLine,serviceLine])
assert.deepEqual(one.spans.period,[serviceLine])
assert.deepEqual(one.spans.serviceEnd,[serviceLine])
const suggestion=fromLines([issuedLine])
suggestion.row.site='Mine'
await prepare(suggestion,[{inputs:{site:'Mine',period:'2026-12',tariff:'mining'}}],'test')
assert.equal(suggestion.row.tariff,undefined)
assert.deepEqual(suggestion.spans.period,[issuedLine])
assert(concerns(suggestion,[],[]).some(t=>t.includes('issue date')))
const joined=groupPages([issuedLine,serviceLine].map(line=>({
 ...fromLines([line]),lines:[line,{text:'Page '+line.page+' of 2'}],page:line.page
})))
assert.equal(joined.length,1)
assert.equal(joined[0].boundary,undefined)
const invalid=fromLines([{text:'Billing period 2026-02-30',page:2}])
reconcileTerms(one,invalid)
assert(!one.row.period&&one.issues.includes('period'))
assert.equal(one.spans.period.length,2)
assert(!extract('Billing month December 2026\nBilling month 2026-02-31\nInvoice date 2027-01-01').row.period)
assert(!extract('Billing period 31/02/2026\nService period 1 Dec 2026 to 31 Dec 2026').row.period)
console.log('Issue-date isolation, service evidence, invalid dates and calendar boundaries passed')
