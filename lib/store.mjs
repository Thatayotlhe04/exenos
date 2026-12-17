import {createCipheriv,createDecipheriv,createHmac,randomBytes,randomUUID} from 'node:crypto'
import {reject} from './check.mjs'

// The publishable API key alone confers no record access. Authorisation also
// requires the server fingerprint and the exact HMAC-derived slot via RLS.
export function ledgerStore(config,prefix=''){
 const {url,apikey,key,access}=config
 if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||!apikey||
     ![key,access].every(s=>/^[0-9a-f]{64}$/.test(s)))throw Error('Store configuration')
 const derive=label=>createHmac('sha256',Buffer.from(key,'hex')).update('ledger/1/'+prefix+label).digest()
 const slotOf=id=>derive('slot/'+id).toString('hex')
 function seal(id,value){
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',derive('data/'+id),iv)
  cipher.setAAD(Buffer.from(slotOf(id)))
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64')
 }
 function unseal(id,payload){
  const raw=Buffer.from(payload,'base64')
  const cipher=createDecipheriv('aes-256-gcm',derive('data/'+id),raw.subarray(0,12))
  cipher.setAAD(Buffer.from(slotOf(id)))
  cipher.setAuthTag(raw.subarray(12,28))
  return JSON.parse(Buffer.concat([cipher.update(raw.subarray(28)),cipher.final()]).toString('utf8'))
 }
 const request=async(id,method,suffix,body)=>{
  const response=await fetch(url+'/rest/v1/ledger_vault'+suffix,{
   method,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{apikey,'x-ledger-access':access,'x-ledger-id':slotOf(id),
    'Content-Type':'application/json',Prefer:'return=representation'},
   body:body?JSON.stringify(body):undefined
  })
  if(response.status===409)reject('This workspace changed. Please refresh.',409)
  if(!response.ok)throw Error('Store '+response.status)
  return response.json()
 }
 return {
  // A domain-separated slot. Never disclose the ledger slot or its access header.
  async billing(id){
   const ref=slotOf('billing/'+id)
   const response=await fetch(url+'/rest/v1/exenos_terms?select=term,tier,starts_at,ends_at,packs,revoked&slot=eq.'+ref,{
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000),
    headers:{apikey,'x-ledger-access':access,'x-ledger-id':ref}
   })
   if(!response.ok)throw Error('Billing unavailable')
   const rows=await response.json()
   if(!Array.isArray(rows)||rows.length>1)throw Error('Unexpected term')
   return {ref,term:rows[0]}
  },
  async read(id){
   const rows=await request(id,'GET','?select=payload,revision&limit=2')
   if(rows.length===0)return null
   if(rows.length!==1)throw Error('Store isolation')
   return {value:unseal(id,rows[0].payload),tag:rows[0].revision}
  },
  async save(id,value,tag){
   const ttl=prefix?900000:id.startsWith('limits/')?1800000:0
   const expires=ttl?new Date(Date.now()+ttl).toISOString():value.sample||value.provisional?new Date(value.expiry).toISOString():null
   const payload=seal(id,value)
   const revision=randomUUID()
   const update={payload,revision,expires,refreshed:new Date().toISOString()}
   const rows=tag?await request(id,'PATCH','?revision=eq.'+tag+'&slot=eq.'+slotOf(id)+'&select=revision',update)
    :await request(id,'POST','?select=revision',{slot:slotOf(id),...update})
   if(rows.length!==1||rows[0].revision!==revision)reject('Workspace changed. Refresh before saving.',409)
  }
 }
}
