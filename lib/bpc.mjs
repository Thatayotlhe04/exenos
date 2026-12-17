// VAT-inclusive, full calendar month comparison. BPC "TOU" is a user class.
// Prices in P per unit to four places. Fixed fees in thebe.
// Bound the reviewed horizon explicitly. Never extrapolate into future months.
const editions=[
 {start:'2025-07',end:'2026-07',fixed:13116,months:12,unit:'kW',
  url:'https://www.bpc.bw/wp-content/uploads/2025/07/2025-BPC-TARIFF.jpg',
  small:[14286,22065],medium:[12589,3531668],large:[11350,3324329],mining:[12161,3561781]},
 {start:'2026-08',end:'2026-12',fixed:14296,months:6,unit:'kVA',
  url:'https://www.bpc.bw/wp-content/uploads/2026/07/BPC-TARIFF-2026-scaled.jpg',
  small:[15572,24051],medium:[13722,3849518],large:[12372,3623519],mining:[13255,3882341]}
]
const quantity=s=>{const [w,d='']=s.split('.');return BigInt(w+d.padEnd(3,'0'))}
const round=(raw,divisor)=>{
 const result=(raw+divisor/2n)/divisor
 if(result>99999999999999n)throw Object.assign(Error('Bounds'),{publicMessage:'Check usage and demand units.',status:400})
 return Number(result)
}
const money=n=>'P'+(n/100).toFixed(2)
const price=r=>'P'+(r/10000).toFixed(4)
export function bpc(v,h,m,add){
 const e=editions.find(x=>x.start<=v.period&&v.period<=x.end)
 const missing=(rule,why)=>add('Insufficient evidence',rule,why)
 if(!e){missing('BPC schedule','No comparison for this month. Confirm the applicable schedule.');return}
 const small=v.tariff==='small', [rate,second]=e[v.tariff]
 const output={edition:e.start,source:e.url,fixed:e.fixed}
 const compare=(rule,actual,expected,note)=>{
  if(actual==null)return missing(rule,note+' Printed amount missing.')
  const delta=actual-expected
  add(delta?'Query':'Verified',rule,note+' Printed '+money(actual)+'. '+(delta?(delta>0?'Above':'Below')+' reference by':'Matches the reference.'),delta?Math.abs(delta):undefined)
 }
 let energy,levy,demand=0
 if(v.kwh!=null){
  const q=quantity(v.kwh),first=small&&q>500000n?500000n:q
  energy=round(first*BigInt(rate)+(q-first)*BigInt(second),100000n)
  levy=round(q*10n,1000n)
  Object.assign(output,{energy,levy})
  const detail=small?'First 500 kWh at '+price(rate)+', remainder at '+price(second):v.kwh+' kWh × '+price(rate)
  add('Reference','BPC energy basis',detail+' = '+money(energy)+' including VAT. Confirm the class and full billing period.')
 }else missing('BPC energy','Usage in kWh is missing.')
 if(!small){
  const prior=Array.from({length:e.months},(_,i)=>h.get(m-i-1))
  const valid=prior.filter(r=>r?.peak!=null&&r.unit===e.unit&&r.tariff===v.tariff)
  demand=null
  if(v.peak==null||v.unit!==e.unit||valid.length!==e.months){
   missing('BPC demand','Need the measured '+e.unit+' peak and '+e.months+' prior months of the same tariff class in '+e.unit+'. Found '+valid.length+' prior readings. Never convert kW to kVA by assumption.')
  }else{
   const max=valid.reduce((a,b)=>quantity(a.peak)>=quantity(b.peak)?a:b)
   // Work in ten-thousandths, including the fractional floor.
   const floor=quantity(max.peak)*8n,actual=quantity(v.peak)*10n
   const billed=actual>floor?actual:floor
   demand=round(billed*BigInt(second),1000000n)
   const basis='Measured '+v.peak+' '+e.unit+' vs 80% of '+max.peak+' in '+max.period+' ('+max.reference+'). '+Number(billed)/10000+' × '+price(second)+' = '+money(demand)+' incl. VAT.'
   Object.assign(output,{demand,basis,peakMonth:max.period,floorActive:floor>actual,
    floorImpact:demand-round(actual*BigInt(second),1000000n)})
   add('Reference','BPC demand basis',basis+(e.months===12?' Confirm historical kW basis.':''))
   if(floor>actual)add('Opportunity','Peak management','This month is floor-limited. Check interval data and the date the earlier peak leaves the window before estimating load-shifting benefits.')
  }
 }
 if(energy!=null&&demand!=null){
  if(v.adjustment==null){missing('BPC current charges','Confirm the signed adjustment total including VAT, or zero when none.');return output}
  const total=energy+demand+e.fixed+levy+v.adjustment
  output.total=total
  compare('BPC current charges',v.charges+v.tax,total,
   'Energy '+money(energy)+' + demand '+money(demand)+' + fixed '+money(e.fixed)+' + levy '+money(levy)+' (P0.10/kWh) + signed adjustments '+money(v.adjustment)+' = '+money(total)+'. VAT already included.')
 }
 return output
}
