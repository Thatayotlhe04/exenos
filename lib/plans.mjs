// Never read a tier, tenant key, counter or receipt from a request body.
export const catalogue=Object.freeze({
 Growth:{saved:360,imports:60,price:3000},
 Enterprise:{saved:650,imports:150,price:7500}
})
export function allowance(u,term,legacy,now=Date.now()){
 const n=u.records.length
 if(u.sample)return {plan:'Sample',limit:10,remaining:Math.max(0,10-n)}
 if(term){
  const {tier,term:id,starts_at,ends_at,packs,revoked}=term
  const start=Date.parse(starts_at),end=Date.parse(ends_at)
  if(!Object.hasOwn(catalogue,tier)||!id||!Number.isInteger(packs)||packs<0||packs>5||
    (tier!=='Enterprise'&&packs)||revoked!==false||!(start<=now&&now<end&&end-start<=32*86400000))
    return {plan:'Expired',limit:n,remaining:0}
  const limit=catalogue[tier].saved,quota=catalogue[tier].imports+packs*50
  const used=u.metered?.id===id?u.metered.count:0
  if(!Number.isSafeInteger(used)||used<0)throw Error('Invalid import meter')
  return {plan:tier,limit,quota,used,renewAt:end,remaining:Math.max(0,Math.min(limit-n,quota-used))}
 }
 if(legacy&&Object.hasOwn(catalogue,legacy)){
  const limit=catalogue[legacy].saved
  return {plan:legacy,limit,remaining:Math.max(0,limit-n)}
 }
 const trialEnd=u.trialStart?u.trialStart+14*86400000:null
 return {plan:'Standard',limit:50,trialEnd,remaining:trialEnd&&now>=trialEnd?0:Math.max(0,50-(u.used??n))}
}
