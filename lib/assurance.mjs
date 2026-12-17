// Independent decimal-product reference. No shared rounding or unit conversion.
function product(a,b) {
 const parts=[a,b].map(x=>x.split('.'))
 const digits=parts.reduce((n,p)=>n+(p[1]||'').length,0)
 const raw=parts.reduce((n,p)=>n*BigInt(p.join('')),1n)*100n
 const base=10n**BigInt(digits)
 return raw/base+(2n*(raw%base)>=base?1n:0n)
}
export function assure(v,r) {
 const same=(a,b)=>{if(BigInt(a)!==BigInt(b))throw Error('Reference calculation failed')}
 if([v.opening,v.credits,v.payments,v.closing].some(x=>x==null)){
  if(r.expected!==null||r.balanceDiff!==null)throw Error('Unsupported balance')
 }else{
 same(BigInt(r.expected)+BigInt(v.credits)+BigInt(v.payments),BigInt(v.opening)+BigInt(v.charges)+BigInt(v.tax))
 same(r.balanceDiff+r.expected,v.closing)
 }
 if(v.kwh!=null&&v.rate!=null&&v.energy!=null){
  same(r.energyExpected,product(v.kwh,v.rate))
  same(r.energyExpected+r.energyDiff,v.energy)
  if(v.uncertainty!=null){
   // Under the input cap, thousandths are exact safe integers after rounding.
   const q=Math.round(Number(v.kwh)*1000),u=Math.round(Number(v.uncertainty)*1000)
   const bound=n=>product((n/1000).toFixed(3),v.rate)
   same(r.low,bound(Math.max(0,q-u)))
   same(r.high,bound(q+u))
   if(r.low>r.energyExpected||r.high<r.energyExpected)throw Error('Invalid measurement range')
  }
  if(v.altRate!=null)same(r.alternative,product(v.kwh,v.altRate))
 }
 if(v.peak!=null&&[v.floor,v.demandRate,v.demand].every(x=>x!=null)){
  const peak=product(v.peak,v.demandRate),floor=product(v.floor,v.demandRate)
  same(r.demandExpected,peak>floor?peak:floor)
  same(r.demandExpected+r.demandDiff,v.demand)
 }
 if(v.confirmed!=null)same(v.payments-r.paymentDiff,v.confirmed)
 return r
}
