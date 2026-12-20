import {fullMonth} from './tariffs.mjs'

// The ledger already partitions supply points. Inspect consecutive slots,
// including gaps. An older peak cannot stand in for a missing month.
export function demandWindow(v,history,month,d,requireDates=false){
 const gaps=[],prior=[]
 for(let offset=d.months;offset>=0;offset--){
  const key=month-offset
  const period=new Date(Date.UTC(Math.floor((key-1)/12),(key-1)%12,1)).toISOString().slice(0,7)
  const row=offset?history.get(key):v
  const reasons=[]
  if(!row)reasons.push('missing bill')
  else{
   if((row.utility??'BPC')!=='BPC'||row.tariff!==v.tariff)reasons.push('different or missing BPC class')
   if(row.specialTerms)reasons.push('special terms')
   if(row.period!==period||!fullMonth(row))reasons.push('partial or mismatched period')
   else if(requireDates&&!row.serviceStart)reasons.push('confirm service dates')
   if(row.estimatedDemand)reasons.push('estimated peak')
   if(row.peak==null)reasons.push('missing peak')
   else if(row.unit!==d.unit)reasons.push(row.unit==='kW'?'kW only':'need '+d.unit)
  }
  if(reasons.length)gaps.push({period,reasons})
  else if(offset)prior.push(row)
 }
 // Preserve the historical tie-breaker, most recent maximum first.
 return {prior:prior.reverse(),gaps}
}

export function describeGaps(gaps){
 return gaps.map(g=>g.period+' ('+g.reasons.join(', ')+')').join(', ')+'.'
}
