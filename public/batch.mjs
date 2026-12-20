import {preflight} from './preflight.mjs'
export const normal=s=>s?.trim().replace(/ +/g,' ').toUpperCase()
export async function prepare(d,records,workspace){
 const v=d.row
 if(/^\d{9,20}$/.test(v.reference||'')){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(workspace+'|bill|'+v.reference))
  v.reference='Bill-'+Array.from(new Uint8Array(digest).slice(0,8),i=>i.toString(16).padStart(2,'0')).join('')
 }
 d.detectedTerms=['estimatedDemand','specialTerms','serviceStart','serviceEnd'].filter(k=>v[k]!=null)
 if(v.meter){
  if(d.spans?.meter)d.spans.site=d.spans.meter
  const bytes=new TextEncoder().encode(workspace+'|'+v.meter)
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  v.site='Meter-'+Array.from(new Uint8Array(digest).slice(0,8),i=>i.toString(16).padStart(2,'0')).join('')
  delete v.meter
 }
 if(!v.site||v.kind==='quote'||d.issues.includes('period'))return
 const history=records.map(r=>r.inputs).filter(a=>a.site&&normal(a.site)===normal(v.site)&&a.period<v.period&&a.kind!=='quote').sort((a,b)=>b.period.localeCompare(a.period))
 if(!history.length)return
 v.site=history[0].site
 const prior=history[0].tariff
 if(!v.tariff&&prior&&!d.issues.includes('tariff')&&history.every(x=>x.tariff===prior)){
  v.tariff=prior;d.suggested=true
 }
}
export function blockers(d){
 const v=d.row,required=['reference','charges','tax'],invalid=[]
 if(v.kind==='quote')required.push('closing')
 if(v.tariff){
  required.push('site','period','kwh')
  if(v.peak)required.push('unit')
  for(const key of ['specialTerms','estimatedDemand']){
   if((d.issues?.includes(key)||d.detectedTerms?.includes(key))&&typeof v[key]!=='boolean')invalid.push(key)
  }
  if(v.serviceStart||v.serviceEnd||d.detectedTerms?.some(k=>k.startsWith('service'))||d.issues?.some(k=>k==='serviceStart'||k==='serviceEnd')){
   required.push('serviceStart','serviceEnd')
   if(v.serviceStart&&v.serviceEnd&&v.serviceStart>v.serviceEnd)invalid.push('serviceStart','serviceEnd')
  }
 }else for(const fields of [['kwh','rate','energy'],['peak','floor','demandRate','demand']])
  if(fields.some(k=>v[k]))required.push(...fields)
 if(v.taxable)required.push('vatRate')
 if(v.confirmed)required.push('payments')
 return [...new Set(required.filter(k=>!v[k]).concat(invalid))]
}
export function concerns(d,records,drafts){
 const v=d.row,alerts=[]
 const others=[...records.map(r=>r.inputs),...drafts.filter(t=>t!==d&&!t.skip).map(t=>t.row)]
 if(others.some(r=>v.reference&&normal(v.reference)===normal(r.reference)))alerts.push('Duplicate reference')
 if(v.site&&v.period&&v.kind!=='quote'&&others.some(r=>r.kind!=='quote'&&normal(v.site)===normal(r.site)&&v.period===r.period))alerts.push('Duplicate meter month')
 if(d.source?.ocr||d.weak)alerts.push('Check scan against source')
 if(d.boundary)alerts.push(d.boundary)
 if(d.layoutWarning)alerts.push('Check column alignment')
 if(d.issues.includes('kind'))alerts.push('Confirm document type')
 if(d.formula)alerts.push('Spreadsheet formulas')
 if(d.levyHint)alerts.push(d.levyHint)
 if(d.issueDateOnly)alerts.push('Only an issue date was found. Confirm the service month on the original.')
 else if(d.issues.includes('period'))alerts.push('Check the billing month against the service dates')
 if(v.serviceStart&&v.serviceEnd&&v.serviceStart.slice(0,7)!==v.serviceEnd.slice(0,7))alerts.push('Service spans more than one month')
 if(d.issues.length)alerts.push('Unclear fields')
 if(d.suggested)alerts.push('Confirm previous class')
 if(v.kind!=='quote'&&(!v.site||!v.period))alerts.push('Missing meter or month')
 if(v.tariff&&v.serviceStart&&v.serviceEnd&&v.serviceStart>v.serviceEnd)alerts.push('Service end precedes start')
 if(v.tariff&&v.estimatedDemand)alerts.push('Estimated demand cannot establish a measured peak')
 if(v.tariff&&v.specialTerms)alerts.push('Special terms require contract review')
 if(v.tariff&&v.adjustment==null)alerts.push('Confirm adjustments')
 if(v.tariff==='large'&&d.issues.includes('tariff'))alerts.push('Check large vs mining')
 if(+v.energy+(+v.demand||0)>+v.charges)alerts.push('Check component split')
 for(const c of preflight(v))if(!c.ok)alerts.push(c.label+' difference')
 return alerts
}
