// Test-only judge. It never generates invoices or calls the reader, calculator or router.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const bytes=readFileSync(new URL('./answers.json',import.meta.url))
export const answerDigest=createHash('sha256').update(bytes).digest('hex')
const answers=JSON.parse(bytes)
const keys=Object.keys(answers.row)
function requirePass(condition,code){
 if(!condition)throw Error('EVAL '+code)
}
export function evaluate(suite,observations,{starts=0,reads=0}={}){
 const plan=answers.suites[suite]
 requirePass(Object.hasOwn(answers.suites,suite),'suite')
 const scan=['scans','portfolio'].includes(suite)
 requirePass(keys.length===15&&plan.fields===plan.docs*keys.length,'answer schema')
 requirePass(Array.isArray(observations)&&observations.length===plan.docs,'document count')
 const counts={docs:0,fields:0,exact:0,verified:0,caught:0,ready:0,wrongPass:0,excluded:0}
 const failures=[]
 for(let i=0;i<plan.docs;i++){
  const before=failures.length
  const result=observations[i]
  const id=(plan.first??425)+i
  const variant=scan?answers.variants[suite==='scans'?i:i%7]:'digital'
  const dispute=plan.disputes.includes(suite==='scans'?variant:id)
  const expected={...answers.row}
  if(plan.first){expected.reference='EX-'+id;expected.meter='MT-'+id}
  if(dispute)expected.energy=answers.disputeEnergy
  const page=suite==='bundle'?i+1:1
  const fail=code=>failures.push((i+1)+'/'+code)
  if(!result?.row){fail('missing draft');continue}
  counts.docs++
  if(result.excluded!==false){counts.excluded++;fail('excluded')}
  if(result.page!==page||result.endPage!==page||result.evidencePage!==page)fail('page provenance')
  if(result.variant!==variant||result.ocr!==scan)fail('source type')
  const fields=keys.filter(k=>result.row[k]!==expected[k])
  counts.fields+=keys.length
  counts.exact+=keys.length-fields.length
  if(fields.length)fail('fields '+fields.join(','))
  const extra=Object.keys(result.row).some(k=>!Object.hasOwn(expected,k))
  if(extra)fail('unexpected field')
  if(result.aliasOK!==true)fail('meter association')
  if(result.blocked!==false)fail('missing input')
  if(result.ready===true)counts.ready++
  if(result.ready!==(!scan&&!dispute)||result.scanWarning!==scan||
     result.chargeWarning!==dispute)fail('routing')
  const amount=dispute?answers.disputeThebe:0
  const outcome=dispute?'Discrepancy':'Verified'
  const report=result.report
  const alias='Meter-'+createHash('sha256').update('eval|'+expected.meter).digest('hex').slice(0,16)
  if(report?.inputs?.site!==alias||report.inputs.period!==expected.period||
     report.inputs.reference!==expected.reference)fail('report identity')
  if(!report||report.outcome!==outcome||report.balanceDiff!==0||
     report.energyExpected!==11000000||report.energyDiff!==amount)fail('calculation')
  else{
   const f=report.findings
   const matches=(name,type)=>f.find(x=>x.rule===name&&x.type===type)
   const energy=matches('Flat energy',outcome)
   if(f.length!==3||!matches('Closing balance','Verified')||!matches('VAT on supplied base','Verified')||
      !energy||(energy.amount??0)!==amount)fail('finding')
   else if(dispute)counts.caught++
   else counts.verified++
  }
  if(result.ready===true&&failures.length>before)counts.wrongPass++
 }
 const summary={suite,...counts,coverage:counts.ready/plan.docs,
   wrongReadyRate:counts.ready?counts.wrongPass/counts.ready:null,starts,reads}
 // Only controlled fixture indices and field names, never values or document text.
 if(failures.length)throw Error('EVAL '+suite+' '+failures.slice(0,5).join(' ')+' '+JSON.stringify(summary))
 requirePass(counts.docs===plan.docs&&counts.exact===plan.fields&&counts.fields===plan.fields&&
  counts.ready===plan.ready&&counts.verified===plan.verified&&counts.caught===plan.disputes.length&&
  counts.wrongPass===0&&counts.excluded===0,'suite totals')
 requirePass(scan?starts===1&&Number.isSafeInteger(reads)&&reads>=plan.docs&&reads<=4*plan.docs:starts===0&&reads===0,'OCR work')
 return summary
}

// Exceptions have to be accounted for too. An omitted or incorrectly accepted
// document is a failure even if the remaining clean documents all reconcile.
export function evaluateExceptions(rows){
 const expected=['missing-tax','broken-sequence','duplicate-reference','duplicate-meter-month']
 requirePass(rows.length===expected.length,'exception count')
 for(const [i,name] of expected.entries()){
  const r=rows[i]
  requirePass(r?.name===name&&r.ready===false&&r.reason===true,'exception '+name)
 }
}
