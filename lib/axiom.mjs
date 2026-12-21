import {demandWindow,describeGaps} from './demand.mjs'
import {bpc} from './bpc.mjs'
import {resolveTariff} from './tariffs.mjs'
import {assure} from './assurance.mjs'
const scaled=(s,n)=>{
 const [a,b='']=s.split('.')
 return BigInt(a+b.padEnd(n,'0'))
}
const units=s=>scaled(s,3)
function charge(quantity,rate){
 const n=(quantity*scaled(rate,6)+5000000n)/10000000n
 if(n>99999999999999n)throw Object.assign(Error('Amount limit'),{status:400,publicMessage:'Calculated charge exceeds the supported range.'})
 return Number(n)
}
export function compute(v){
 const partial=[v.opening,v.payments,v.credits,v.closing].some(x=>x==null)
 const expected=partial?null:v.opening+v.charges+v.tax-v.credits-v.payments
 const r={expected,balanceDiff:partial?null:v.closing-expected,energyExpected:null,energyDiff:null}
 if(v.kwh!=null&&v.rate!=null&&v.energy!=null){
  r.energyExpected=charge(units(v.kwh),v.rate)
  r.energyDiff=v.energy-r.energyExpected
  if(v.uncertainty!=null){
   const q=units(v.kwh),u=units(v.uncertainty)
   r.low=charge(q>u?q-u:0n,v.rate)
   r.high=charge(q+u,v.rate)
  }
  if(v.altRate!=null)r.alternative=charge(units(v.kwh),v.altRate)
 }
 if(v.peak!=null&&[v.demand,v.floor,v.demandRate].every(x=>x!=null)){
  const a=units(v.peak),b=units(v.floor)
  r.demandExpected=charge(a>b?a:b,v.demandRate)
  r.demandDiff=v.demand-r.demandExpected
 }
 if(v.confirmed!=null)r.paymentDiff=v.payments-v.confirmed
 r.review=!!(r.balanceDiff||r.energyDiff||r.demandDiff||r.paymentDiff)
 return assure(v,r)
}
const month=p=>Number(p.slice(0,4))*12+Number(p.slice(5))
export const supply=s=>s.trim().replace(/ +/g,' ').toUpperCase()
const priority=['Discrepancy','Query','Anomaly','Insufficient evidence','Opportunity','Verified']
const dated=v=>v.kind!=='quote'&&v.site&&v.period
export function replay(records){
 const ledger=new Map()
 for(const {inputs:v} of records)if(dated(v)){
  const key=supply(v.site)
  if(!ledger.has(key))ledger.set(key,new Map())
  const history=ledger.get(key)
  if(history.has(month(v.period)))throw Object.assign(Error('Duplicate month'),{status:409,publicMessage:'Use one bill per supply point per month. Check the site and period.'})
  history.set(month(v.period),v)
 }
 return records.map(({inputs:v,id,time,file,createdBy,followup,evidence,decisions=[],corrections=[]})=>{
  const r=compute(v),findings=[]
  function add(type,rule,note,amount){findings.push({type,rule,note,amount})}
  function compare(rule,diff){
   if(diff===0)add('Verified',rule,'Matches the supplied figures.')
   else add('Discrepancy',rule,diff>0?'Above calculation':'Below calculation',Math.abs(diff))
  }
  if(r.balanceDiff==null)add('Insufficient evidence','Closing balance','A full check needs the opening, payments, credits and closing balance. Missing amounts were left unknown.')
  else compare(v.kind==='quote'?'Quoted total':'Closing balance',r.balanceDiff)
  if(r.energyExpected!=null) {
   if(r.energyDiff&&v.uncertainty!=null){
    if(v.energy>=r.low&&v.energy<=r.high)add('Query','Flat energy','Within the stated measurement range. Confirm the meter precision.')
    else add('Discrepancy','Flat energy',v.energy>r.high?'Above the highest supported charge':'Below the lowest supported charge',
     v.energy>r.high?v.energy-r.high:r.low-v.energy)
   }else compare('Flat energy',r.energyDiff)
   if(r.alternative<r.energyExpected)add('Opportunity','Alternative rate','Lower energy cost at the proposed rate, before fees and tax. Confirm eligibility.',r.energyExpected-r.alternative)
  }else if(v.kind!=="quote"&&!v.tariff)add('Insufficient evidence','Flat energy','Add consumption, price and billed energy to run this check.')
  if(v.vatRate!=null&&v.taxable==null)add('Insufficient evidence','VAT base','A VAT percentage alone does not establish which charges are taxable.')
  if(v.taxable!=null){
   const tax=Number((BigInt(v.taxable)*scaled(v.vatRate,4)+500000n)/1000000n)
   r.vatExpected=tax
   add(tax===v.tax?'Verified':'Query','VAT on supplied base','P'+(v.taxable/100).toFixed(2)+' × '+v.vatRate+'% = P'+(tax/100).toFixed(2)+'. Printed P'+(v.tax/100).toFixed(2)+'.',tax===v.tax?undefined:Math.abs(tax-v.tax))
  }
  // Historical records predate the utility field. Only the BPC input
  // contract accepts these four classes. Resolve once for charge and source selection.
  let historyMonths=3
  if(v.tariff){
   const selection=resolveTariff({utility:'BPC',...v})
   if(selection.rule){
    historyMonths=selection.rule.demand?.months??3
    r.bpc=bpc(v,ledger.get(supply(v.site)),month(v.period),add,selection.rule)
   }else{
    add('Insufficient evidence','BPC schedule',selection.reason)
    const checklist=selection.evidenceOnly
    if(checklist){
     const d=checklist.demand
     const requirements=['Confirm the contract class and any special terms.']
     if(!v.serviceStart)requirements.push('Supply actual service dates for '+v.period+'.')
     if(v.adjustment==null)requirements.push('Confirm the signed adjustment including VAT, or zero if none.')
     requirements.push(d?'Confirm whether the '+d.floorPercent+'% floor and '+d.months+'-month window still apply.':
      'Confirm how the small-business bands apply.')
     add('Insufficient evidence','BPC terms',requirements.join(' '))
     r.bpcEvidence={...checklist}
     if(d){
      historyMonths=d.months
      const {gaps}=demandWindow(v,ledger.get(supply(v.site)),month(v.period),d,true)
      r.bpcEvidence.gaps=gaps
      if(gaps.length)add('Insufficient evidence','BPC demand',
       'Under the previous schedule, check '+describeGaps(gaps)+' Obtain measured '+d.unit+' or written transition guidance. Do not convert kW or omit months.')
      else add('Reference','BPC demand','Current and '+d.months+' prior '+d.unit+' peaks supplied. Check the readings against the originals. No tariff applied.')
     }
    }
   }
  }
  if(r.demandExpected!=null)compare(v.tariff?'Supplied demand arithmetic only':'Demand floor',r.demandDiff)
  if((v.energy||0)+(v.demand||0)>v.charges)add('Query','Charge allocation','Energy and demand exceed total pre-tax charges. Check the split and adjustments.')
  if(r.paymentDiff)add('Query','Payment reconciliation',r.paymentDiff>0?'Statement payments exceed ledger payments. Check dates.':'Ledger payments exceed statement payments. Check posting dates.',Math.abs(r.paymentDiff))
  else if(r.paymentDiff===0)add('Verified','Payment reconciliation','Statement and ledger payments agree.')
  if(dated(v)){
   const h=ledger.get(supply(v.site)),m=month(v.period)
   const prev=h.get(m-1)
   if(prev){
    if(prev.closing==null||v.opening==null)add('Insufficient evidence','Balance carried forward','A closing or opening balance is missing.')
    else if(v.opening!==prev.closing)add('Query','Balance carried forward','Opening differs from '+prev.reference+' closing. Check intervening adjustments.',Math.abs(v.opening-prev.closing))
    else add('Verified','Balance carried forward','Agrees with '+prev.reference+' closing.')
   }else if([...h.keys()].some(k=>k<m))add('Insufficient evidence','Balance carried forward','The preceding monthly bill is missing.')
   const past=[1,2,3].map(i=>h.get(m-i))
   if(v.kwh!=null&&past.every(p=>p?.kwh!=null)){
    const median=past.map(p=>units(p.kwh)).sort((a,b)=>a>b?1:a<b?-1:0)[1]
    if(median>0n&&units(v.kwh)>=2n*median)add('Anomaly','Consumption','At least twice the prior three-month median of '+(Number(median)/1000).toLocaleString('en-GB')+' kWh. Check occupancy, meter and billing days.')
   }
  }
  const sources=dated(v)?records.filter(o=>dated(o.inputs)&&supply(o.inputs.site)===supply(v.site)&&
   month(v.period)>month(o.inputs.period)&&month(v.period)-month(o.inputs.period)<=historyMonths)
   .map(o=>({id:o.id,period:o.inputs.period,reference:o.inputs.reference,
   ...(o.corrections?.length?{revision:o.corrections.length}:{}),
   ...(o.evidence?.origin?.includes('OCR')&&o.inputs.peak!=null&&!o.corrections?.length?{scan:true}:{}),...(v.tariff?{peak:o.inputs.peak,unit:o.inputs.unit}:{} )})).sort((a,b)=>a.period.localeCompare(b.period)):[]
  if(r.bpc?.demand!=null||r.bpcEvidence?.demand){
   const unconfirmed=sources.filter(o=>o.scan)
   if(unconfirmed.length)add('Query','Prior scan evidence','Confirm measured peaks on '+unconfirmed.map(o=>o.period).join(', ')+'. An incorrect reading can affect this demand reference.')
  }
  const outcome=priority.find(t=>findings.some(f=>f.type===t))
  return {id,time,createdBy,followup,corrections,sources,ext:file?.ext,inputs:v,evidence,...r,findings,outcome,decisions,review:outcome!=='Verified'}
 })
}
