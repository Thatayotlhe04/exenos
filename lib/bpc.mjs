import {fullMonth} from './tariffs.mjs'
const quantity=s=>{const [w,d='']=s.split('.');return BigInt(w+d.padEnd(3,'0'))}
const round=(raw,divisor)=>{
 const result=(raw+divisor/2n)/divisor
 if(result>99999999999999n)throw Object.assign(Error('Bounds'),{publicMessage:'Check usage and demand units.',status:400})
 return Number(result)
}
const money=n=>'P'+(n/100).toFixed(2)
const price=r=>'P'+(r/10000).toFixed(4)
// e is the single, server-resolved edition selected by AXIOM.
export function bpc(v,h,m,add,e){
 const missing=(rule,why)=>add('Insufficient evidence',rule,why)
 const rate=e.energyRate4,band=e.band,d=e.demand
 const output={edition:e.from.slice(0,7),source:e.source.url,fixed:e.fixedThebe,
  ruleId:e.id,ruleHash:e.fingerprint,reviewThrough:e.reviewThrough,status:e.review.state,
  serviceBasis:v.serviceStart?'supplied-calendar-month':'assumed-calendar-month'}
 const compare=(rule,actual,expected,note)=>{
  if(actual==null)return missing(rule,note+' Printed amount missing.')
  const delta=actual-expected
  add(delta?'Query':'Verified',rule,note+' Printed '+money(actual)+'. '+(delta?(delta>0?'Above':'Below')+' reference by':'Matches the reference.'),delta?Math.abs(delta):undefined)
 }
 let energy,levy,demand=0
 if(v.kwh!=null){
  const q=quantity(v.kwh),limit=band?BigInt(band.throughKwh)*1000n:q
  const first=q>limit?limit:q
  energy=round(first*BigInt(rate)+(q-first)*BigInt(band?.aboveRate4??rate),100000n)
  levy=round(q*BigInt(e.levyThebePerKwh),1000n)
  Object.assign(output,{energy,levy})
  const detail=band?'First '+band.throughKwh+' kWh at '+price(rate)+', remainder at '+price(band.aboveRate4):v.kwh+' kWh × '+price(rate)
  add('Reference','BPC energy basis',detail+' = '+money(energy)+' including VAT. Confirm the class and full billing period.')
 }else missing('BPC energy','Usage in kWh is missing.')
 if(d){
  const prior=Array.from({length:d.months},(_,i)=>h.get(m-i-1))
  const valid=prior.filter(r=>r?.peak!=null&&fullMonth(r)&&!r.specialTerms&&!r.estimatedDemand&&
   (r.utility??'BPC')===e.utility&&r.unit===d.unit&&r.tariff===v.tariff)
  demand=null
  if(v.estimatedDemand||v.peak==null||v.unit!==d.unit||valid.length!==d.months){
   missing('BPC demand','Need the measured '+d.unit+' peak and '+d.months+' prior months of the same tariff class in '+d.unit+'. Found '+valid.length+' prior readings. Never convert kW to kVA by assumption.')
  }else{
   const max=valid.reduce((a,b)=>quantity(a.peak)>=quantity(b.peak)?a:b)
   // Work in ten-thousandths, including the fractional floor.
   const floor=quantity(max.peak)*BigInt(d.floorPercent/10),actual=quantity(v.peak)*10n
   const billed=actual>floor?actual:floor
   demand=round(billed*BigInt(d.rate4),1000000n)
   const basis='Measured '+v.peak+' '+d.unit+' vs '+d.floorPercent+'% of '+max.peak+' in '+max.period+' ('+max.reference+'). '+Number(billed)/10000+' × '+price(d.rate4)+' = '+money(demand)+' incl. VAT.'
   Object.assign(output,{demand,basis,peakMonth:max.period,floorActive:floor>actual,
    floorImpact:demand-round(actual*BigInt(d.rate4),1000000n)})
   add('Reference','BPC demand basis',basis+(d.unit==='kW'?' Confirm historical kW basis.':''))
   if(floor>actual)add('Opportunity','Peak management','This month is floor-limited. Check interval data and the date the earlier peak leaves the window before estimating load-shifting benefits.')
  }
 }
 if(energy!=null&&demand!=null){
  if(v.adjustment==null){missing('BPC current charges','Confirm the signed adjustment total including VAT, or zero when none.');return output}
  const total=energy+demand+e.fixedThebe+levy+v.adjustment
  output.total=total
  compare('BPC current charges',v.charges+v.tax,total,
   'Energy '+money(energy)+' + demand '+money(demand)+' + fixed '+money(e.fixedThebe)+' + levy '+money(levy)+' ('+money(e.levyThebePerKwh)+'/kWh) + signed adjustments '+money(v.adjustment)+' = '+money(total)+'. VAT already included.')
 }
 return output
}
