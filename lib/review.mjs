import {createHash} from 'node:crypto'
import {resolveTariff} from './tariffs.mjs'

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

// Reconstruct the review context server-side. A matching balance or identical
// finding text cannot stand in for an unchanged tariff or an unchanged source.
export function reviewSnapshot(report,byId){
 const {id,inputs,sources,findings,corrections,bpc,bpcEvidence}=report
 const legacy=[id,inputs,sources,findings,...(corrections.length?[corrections.length]:[])]
 if(!inputs.tariff)return hash(legacy)
 const selected=resolveTariff({utility:'BPC',...inputs})
 const {rule,evidenceOnly}=selected
 if(Boolean(rule)!==Boolean(bpc)||Boolean(evidenceOnly)!==Boolean(bpcEvidence))
  throw Error('Report and register disagree')
 if(rule&&(bpc.ruleId!==rule.id||bpc.ruleHash!==rule.fingerprint||bpc.source!==rule.source.url||
    bpc.status!==rule.review.state||bpc.reviewThrough!==rule.reviewThrough))
  throw Error('Report and register disagree')
 if(evidenceOnly){
  const {gaps,...basis}=bpcEvidence
  if(hash(basis)!==hash(evidenceOnly))throw Error('Report and register disagree')
 }
 const prior=sources.map(source=>{
  const row=byId.get(source.id)
  if(!row||row.inputs.period!==source.period)throw Error('Missing review source')
  const v=row.inputs
  return [row.evidence?.hash,v.tariff,v.serviceStart,v.serviceEnd,v.specialTerms,v.estimatedDemand]
 })
 return hash([...legacy,'bpc-review-v2',report.evidence?.hash,prior,bpc,bpcEvidence])
}
