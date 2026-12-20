// Generated invoice regression. Freeze the expected decisions independently
// of PRISM. A blocked case must retain the warning even if the balance closes.
import {createHash} from 'node:crypto'
const cases=[
 ['Billing month December 2026','2026-12'],
 ['Billing period 2026-07','2026-07'],
 ['Billing period 2026-08-01','2026-08'],
 ['Period ending 31/12/2026','2026-12'],
 ['Billing month Feb 2028','2028-02'],
 ['Billing period 2028-02-29','2028-02'],
 ['Invoice date 2027-01-02\nBilling month December 2026','2026-12'],
 ['Billing month July 2026\nStatement date 2026-08-05','2026-07'],
 ['Invoice date 2027-01-02\nService period 2026-12-01 to 2026-12-31','2026-12','2026-12-01','2026-12-31'],
 ['Billing period 01 December 2026 to 31 December 2026','2026-12','2026-12-01','2026-12-31'],
 ['Service period 1 Aug 2026 – 31 Aug 2026','2026-08','2026-08-01','2026-08-31'],
 ['Service start 1 Jan 2027\nService end 31 Jan 2027','2027-01','2027-01-01','2027-01-31'],
 ['Service period 12 December 2026 to 11 January 2027',null,'2026-12-12','2027-01-11',true],
 ['Invoice date 2027-01-02','2027-01',null,null,true],
 ['Billing month 31 February 2026',null,null,null,true],
 ['Billing period 31/02/2026',null,null,null,true],
 ['Billing period 2027-01-00',null,null,null,true],
 ['Billing period 2026-12-32',null,null,null,true],
 ['Billing period 2027-02-29',null,null,null,true],
 ['Billing month December 2026\nBilling month January 2027',null,null,null,true],
 ['Billing period 01/02/2026',null,null,null,true],
 ['Billing period 01/02/2026 to 03/04/2026',null,null,null,true],
 ['Billing period 2026-11-30 to 2026-11-01',null,'2026-11-30','2026-11-01',true],
 ['Billing month January 2027\nService period 2026-12-01 to 2026-12-31',null,'2026-12-01','2026-12-31',true]
]
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export const fixtureDigest=digest(cases)
// TRACE for this fixed, generated billing-month suite only. Each record binds
// the fixture, the observed service dates and routing to the preceding record.
// No customer identifiers, invoice text or amounts are written to the trace.
export async function measureMonths(extract,{prepare,blockers,concerns}){
 const trace=[]
 let previous=fixtureDigest
 let exact=0,ready=0,unsafe=0,missedReview=0
 const failed=[]
 for(const [index,[text,month,start=null,end=null,review=false]] of cases.entries()){
  const d=extract('Invoice number EX-425\nMeter number MT-425\nCurrent charges 100.00\nVAT 14.00\n'+text)
  await prepare(d,[],'eval')
  const actual=[d.row.period??null,d.row.serviceStart??null,d.row.serviceEnd??null]
  const correct=actual[0]===month&&actual[1]===start&&actual[2]===end
  const flagged=blockers(d).length>0||concerns(d,[],[d]).length>0
  const outcome={index:index+1,dates:digest(actual),correct,flagged}
  const checkpoint=digest([previous,outcome])
  trace.push({...outcome,previous,checkpoint})
  previous=checkpoint
  if(correct)exact++
  if(!flagged)ready++
  if(!flagged&&(!correct||review))unsafe++
  if(!flagged&&review)missedReview++
  if(!correct||flagged!==review)failed.push(index+1)
 }
 return {summary:{documents:cases.length,exact,ready,unsafe,missedReview,failed},trace,checkpoint:previous}
}
export function verifyMonths(record,anchor){
 if(!record||!Array.isArray(record.trace)||record.trace.length!==cases.length)return false
 let previous=fixtureDigest,exact=0,ready=0,unsafe=0,missedReview=0
 const failed=[]
 for(const [i,event] of record.trace.entries()){
  const review=cases[i][4]??false
  if(!event||event.index!==i+1||event.previous!==previous)return false
  const {index,dates,correct,flagged}=event
  const expected=cases[i].slice(1,4)
  while(expected.length<3)expected.push(null)
  if(typeof flagged!=='boolean'||typeof dates!=='string'||!/^[a-f0-9]{64}$/.test(dates)||
    correct!==(dates===digest(expected)))return false
  previous=digest([previous,{index,dates,correct,flagged}])
  if(previous!==event.checkpoint)return false
  if(correct)exact++
  if(!flagged)ready++
  if(!flagged&&(!correct||review))unsafe++
  if(!flagged&&review)missedReview++
  if(!correct||flagged!==review)failed.push(index)
 }
 return previous===record.checkpoint&&previous===anchor&&
  digest(record.summary)===digest({documents:cases.length,exact,ready,unsafe,missedReview,failed})
}
