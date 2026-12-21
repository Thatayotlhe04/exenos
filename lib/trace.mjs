import {createHash} from 'node:crypto'
import {supply} from './axiom.mjs'
import {reject} from './check.mjs'

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
function checkPeriod(period){
 if(typeof period!=='string'||!/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(period))
  reject('Choose a billing month in YYYY-MM format.')
}

// The latest revision at the closest applicable start month wins. Adding
// an earlier register never moves a later one backwards in time.
export function applicable(versions,period){
 checkPeriod(period)
 return versions.reduce((best,v)=>v.period<=period&&(!best||v.period>=best.period)?v:best,null)
}
export function registerSupplies(versions,body,actor,time){
 const {period,labels,revision}=body
 checkPeriod(period)
 if(revision!==versions.length)reject('The supply register changed. Reload before editing.',409)
 if(!Array.isArray(labels)||!labels.length||labels.length>650)reject('Enter 1–650 supply IDs.')
 const seen=new Set()
 for(const [index,label] of labels.entries()){
  if(typeof label!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(label))
   reject('Check supply ID on line '+(index+1)+'. Use the site ID printed in the workspace.')
  const key=supply(label)
  if(seen.has(key))reject('Duplicate supply ID on line '+(index+1)+'.')
  seen.add(key)
 }
 const ids=[...seen].sort()
 const current=applicable(versions,period)
 if(current?.period===period&&hash(current.ids)===hash(ids))reject('This revision already exists.',409)
 const next=[...versions,{revision:revision+1,period,ids,actor,time}]
 if(Buffer.byteLength(JSON.stringify(next))>128000)reject('Supply history is full. No changes saved.',413)
 return next
}

function evidence(r){
 const {origin,version,hash,page,line,sheet}=r.evidence||{}
 return {id:r.id,reference:r.inputs.reference,period:r.inputs.period,origin,version,hash,page,line,sheet,
  source:!origin?'Unavailable':origin==='Manual'?'Manual input digest':'Reported file digest, original not checked'}
}

// Keep source figures in integer thebe. Never total across overlapping rules.
function checks(r,prior){
 const v=r.inputs
 const pairs=new Map([
  ['Closing balance',[v.closing,r.expected]],
  ['Flat energy',[v.energy,r.energyExpected]],
  ['Demand floor',[v.demand,r.demandExpected]],
  ['Supplied demand arithmetic only',[v.demand,r.demandExpected]],
  ['Payment reconciliation',[v.payments,v.confirmed]],
  ['Balance carried forward',[v.opening,prior?.inputs.closing]],
  ['BPC current charges',[v.charges+v.tax,r.bpc?.total]],
  ['VAT on supplied base',[v.tax,r.vatExpected]]
 ])
 return r.findings.map(({rule,type,note,amount})=>{
  const check={rule,type,note}
  if(amount!=null)check.flaggedThebe=amount
  const [actual,expected]=pairs.get(rule)||[]
  if(actual!=null)check.observedThebe=actual
  if(expected!=null)check.expectedThebe=expected
  if(actual!=null&&expected!=null){
   // For uncertain energy use the nearest supported bound for the
   // exception difference. Keep the central calculation visible.
   if(rule==='Flat energy'&&r.low!=null){
    check.rangeThebe=[r.low,r.high]
    check.deltaThebe=actual-Math.max(r.low,Math.min(r.high,actual))
   }else check.deltaThebe=actual-expected
  }
  return check
 })
}

function invoice(r,match,byId){
 const {inputs:v,reviewed,approved,snapshot}=r
 const sources=r.sources.map(s=>byId.get(s.id))
 const prior=sources.find(p=>p.inputs.period===previousMonth(v.period))
 const latest=r.followup?.at(-1)
 const decision=r.decisions.at(-1)
 const review=approved?'Approved':reviewed?'Reviewed':decision&&decision.snapshot!==snapshot?'Stale':'Unreviewed'
 const findings=checks(r,prior)
 const issues=findings.filter(f=>f.type!=='Verified'&&f.type!=='Reference')
 const enquiry=latest?(latest.snapshot===snapshot?latest.stage:'Stale'):''
 const next=match==='Unregistered'?'Confirm supply ID or register change':
  match==='Unassigned'?'Identify the supply point':
  review==='Stale'||enquiry==='Stale'?'Recheck changed evidence':
  enquiry&&!['Closed','Credited'].includes(enquiry)?'Follow up on the open enquiry':
  issues.length&&!reviewed?'Review '+issues[0].rule:
  reviewed&&!approved?'Obtain independent approval':''
 return {match,outcome:r.outcome,site:v.site?supply(v.site):'',document:evidence(r),inputs:v,createdBy:r.createdBy,
  createdAt:r.time,reportVersion:snapshot,review,enquiry,next,findings,
  rule:r.bpc||r.bpcEvidence,tariffStatus:r.bpc?.total!=null?'Reference comparison':v.tariff?'Withheld':'Not requested',
  prior:sources.map(p=>({...evidence(p),reportVersion:p.snapshot,peak:p.inputs.peak,
   unit:p.inputs.unit,corrections:p.corrections,closing:p.inputs.closing,kwh:p.inputs.kwh,tariff:p.inputs.tariff,
   estimatedDemand:p.inputs.estimatedDemand,revision:p.corrections.length})),
  corrections:r.corrections,
  decisions:r.decisions.map(({actor,time,role,reviewed,approved,snapshot})=>({actor,time,role,reviewed,approved,snapshot})),
  followup:(r.followup||[]).map(({actor,time,stage,snapshot})=>({actor,time,stage,snapshot}))}
}
function previousMonth(period){
 const [y,m]=period.split('-').map(Number)
 return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0')
}

export function monthlyReport(user,records,{period,revision}){
 const versions=user.supplyRegisters||[]
 if(revision!==versions.length)reject('The register changed. Reload before exporting.',409)
 const register=applicable(versions,period)
 if(!register)reject('Save a supply register effective for this month first.')
 const byId=new Map(records.map(r=>[r.id,r]))
 const missing=new Set(register.ids),cases=[],undated=[]
 let received=0,unassigned=0,unregistered=0
 for(const r of records){
  const v=r.inputs
  if(v.kind==='quote')continue
  if(!v.period){undated.push(evidence(r));continue}
  if(v.period!==period)continue
  let match
  if(!v.site){match='Unassigned';unassigned++}
  else if(!register.ids.includes(supply(v.site))){match='Unregistered';unregistered++}
  else{
   // AXIOM enforces one bill per site/month on replay. Fail closed if bypassed.
   if(!missing.delete(supply(v.site)))reject('Duplicate bill for a registered supply.',409)
   match='Received';received++
  }
  cases.push(invoice(r,match,byId))
 }
 for(const site of missing)cases.push({match:'Missing',site,next:'Request the missing invoice',findings:[]})
 const order=(a,b)=>a<b?-1:a>b?1:0
 cases.sort((a,b)=>order(a.site,b.site)||order(a.document?.id,b.document?.id))
 undated.sort((a,b)=>order(a.id,b.id))
 const summary={expected:register.ids.length,received,missing:missing.size,unregistered,unassigned,
  undatedExcluded:undated.length,invoiceCount:received+unregistered+unassigned,
  invoicesWithFlags:cases.filter(c=>c.findings.some(f=>!['Verified','Reference'].includes(f.type))).length}
 const report={schema:'exenos.trace.month.v1',workspace:user.name,period,register,summary,cases,undated}
 return {report,digest:hash(report)}
}
