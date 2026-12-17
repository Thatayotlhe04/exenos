import assert from 'node:assert/strict'
import {check,importRow,columns} from '../lib/check.mjs'
import {handler} from '../lib/workspace.mjs'
import {randomBytes} from 'node:crypto'
export async function verify(realStore){
const sample={reference:'A-1',opening:'-5',charges:'120',tax:'10',credits:'20',payments:'50',closing:'55',kwh:'10',rate:'0.0005',energy:'0.01'}
assert.equal(check(sample).review,false)
assert.equal(check({...sample,closing:'55.01'}).balanceDiff,1)
assert.equal(check({...sample,energy:'1.00'}).energyDiff,99)
for(const bad of [{tax:'1.004'},{payments:'-10'},{rate:''},{opening:'NaN'},{reference:'<script>'},{charges:'1e5'}])assert.throws(()=>check({...sample,...bad}))
const csv={ext:'csv',data:Buffer.from(columns.join(',')+'\n'+Object.values(sample).join(',')).toString('base64')}
const item={row:sample,source:{format:"csv",line:2,hash:"a".repeat(64)}}
assert.equal(importRow(item).balanceDiff,0)
assert.throws(()=>importRow({...item,source:{format:'js'}}))
const db=new Map()
const api=handler(realStore||{read:async k=>structuredClone(db.get(k)),save:async(k,v,tag)=>{
 assert.equal(db.get(k)?.tag,tag)
 db.set(k,{value:structuredClone(v),tag:(tag||0)+1})
}})
const guards=new Map()
const call=async (body,cookie='',origin='https://test')=>{
 const r={code:200,setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]},status(n){this.code=n;return this},json(data){this.data=data}}
 body={guard:guards.get(cookie),...body}
 await api({method:'POST',headers:{host:'test',origin,cookie,'content-type':'application/json','x-exenos':'workspace'},body},r)
 if(r.cookie&&r.data?.guard)guards.set(r.cookie,r.data.guard)
 return r
}
const credentials={action:'signup',name:'example',password:randomBytes(24).toString('hex')}
assert.equal((await call(credentials,'','https://other')).code,403)
assert.equal((await call({action:'list'})).code,401)
const a=await call(credentials)
assert.equal(a.code,200)
assert(!a.data.hash)
const b=await call({...credentials,name:'different'})
assert.equal((await call(credentials)).code,409)
assert.equal((await call({action:'create',file:csv},a.cookie)).code,403)
assert.equal((await call({action:'create',items:[item],guard:b.data.guard},a.cookie)).code,403)
const add=await call({action:'create',items:[item]},a.cookie)
assert.equal(add.code,200)
const id=add.data.records[0].id
assert.equal((await call({action:'source',id},a.cookie)).code,404)
assert.equal((await call({action:'list'},b.cookie)).data.records.length,0)
for(const action of ['source','delete'])assert.equal((await call({action,id},b.cookie)).code,404)
assert.equal((await call({action:'create',items:[item]},a.cookie)).code,409)
for(let i=2;i<=4;i++){
 const res=await call({action:'create',row:{...sample,reference:'R'+i},plan:'Enterprise'},a.cookie)
 assert.equal(res.code,i===4?402:200)
}
const logged=await call({...credentials,action:'login'})
assert.equal(logged.data.records.length,3)
assert.equal((await call({action:'list'},a.cookie)).code,401)
assert.equal((await call({action:'delete',id},logged.cookie)).data.records.length,2)
await call({action:'logout'},logged.cookie)
assert.equal((await call({action:'list'},logged.cookie)).code,401)
assert.equal((await call({...credentials,action:'login',password:'Wrong-password'})).code,401)
assert.equal((await call({action:'sample'},b.cookie)).code,409)
const guest=await call({action:'sample'})
assert.equal(guest.data.sample,true)
assert.equal(guest.data.records.length,7)
assert.equal((await call({action:'create',file:csv},guest.cookie)).code,403)
const report=guest.data.records[0]
const decision={action:'review',id:report.id,snapshot:report.snapshot,reviewed:true}
assert.equal((await call(decision,b.cookie)).code,404)
assert.equal((await call(decision,guest.cookie)).data.records[0].reviewed,true)
assert.equal((await call(decision,guest.cookie)).code,409)
assert.equal((await call({action:'delete',id:guest.data.records[3].id},guest.cookie)).data.records[0].reviewed,false)
await call({action:'logout'},guest.cookie)
assert.equal((await call({action:'list'},guest.cookie)).code,401)
const personal=await call({action:'private'})
assert.equal(personal.data.provisional,true)
const pass=randomBytes(18).toString('hex')
const secured=await call({action:'secure',password:pass},personal.cookie)
assert.equal(secured.data.provisional,false)
assert.equal((await call({action:'list'},personal.cookie)).code,401)
const reopen=await call({action:'login',name:personal.data.name,password:pass})
assert.equal(reopen.code,200)
assert.equal((await call({action:'create',items:[item,item]},reopen.cookie)).code,409)
assert.equal((await call({action:'list'},reopen.cookie)).data.records.length,0)
return 'Checks passed including precise arithmetic, files, cross-account isolation, limits, login rotation and logout'
}
await verify()

// Local only. Verify changed ciphertext never decrypts, even for the same slot.
async function verifyEncryption(){
 const {ledgerStore}=await import('../lib/store.mjs')
 const original=globalThis.fetch
 let body
 try{
  globalThis.fetch=async(_,init)=>{
   if(init.method==='POST')body=JSON.parse(init.body)
   return Response.json([body])
  }
  const store=ledgerStore({url:'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',apikey:'example',
   access:randomBytes(32).toString('hex'),key:randomBytes(32).toString('hex')})
  await store.save('one',{reference:'fictional-bill'})
  assert(!JSON.stringify(body).includes('fictional-bill'))
  assert.equal((await store.read('one')).value.reference,'fictional-bill')
  await assert.rejects(store.read('two'))
  const bytes=Buffer.from(body.payload,'base64')
  bytes[bytes.length-1]^=1
  body.payload=bytes.toString('base64')
  await assert.rejects(store.read('one'))
 }finally{globalThis.fetch=original}
}
await verifyEncryption()
console.log('Encryption integrity and slot binding passed')
