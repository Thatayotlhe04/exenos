import {randomBytes,randomUUID,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {hotel} from './hotel.mjs'
import {replay,supply} from './axiom.mjs'
import {promisify} from 'node:util'
import {check,reject,importRow} from './check.mjs'

const digest=s=>createHash('sha256').update(s).digest('hex')
const random=()=>randomBytes(32).toString('hex')
const derive=(password,salt)=>promisify(scrypt)(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024})
const cookie='__Host-exenos'
const denied=()=>reject('Please log in to open your workspace.',401)
const ttl=8*3600
function setCookie(res,value){
 res.setHeader('Set-Cookie',cookie+'='+value+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(value?ttl:0))
}
function overview(user,plan){
 const records=replay(user.records)
 for(const r of records){
  r.snapshot=digest(JSON.stringify([r.id,r.inputs,r.sources,r.findings]))
  const last=r.decisions.at(-1)
  r.reviewed=last?.snapshot===r.snapshot&&last?.reviewed===true
 }
 return {guard:digest("tab:"+user.session),provisional:!!user.provisional,name:user.name,sample:!!user.sample,plan,expiry:user.expiry,limit:user.sample?10:plan==='Standard'?3:plan==='Growth'?15:50,records}
}
async function throttle(store,ip,action){
 // Bound the number of counters. Addresses are never saved verbatim.
 const tick=Math.floor(Date.now()/900000),key='limits/'+digest('exenos:'+ip).slice(0,32)
 const old=await store.read(key)
 const data=old?.value.tick===tick?old.value:{tick,signup:0,login:0}
 data[action]=(data[action]||0)+1
 if(data[action]>(['signup','private'].includes(action)?4:action==='sample'?8:15))reject('Too many attempts. Try again in 15 minutes.',429)
 await store.save(key,data,old?.tag)
}
export function handler(store,plans={}){
 return async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  try {
   if(req.method!=='POST')reject('POST required.',405)
   if(!req.headers.origin||req.headers.origin!=='https://'+req.headers.host||
      req.headers['x-exenos']!=='workspace'||req.headers['content-type']?.split(';')[0]!=='application/json')
    reject('Open the workspace on this site and retry.',403)
   if(Number(req.headers['content-length'])>128000)reject('File too large.',413)
   const body=req.body
   if(!body||typeof body!=='object'||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>128000)reject('Expected JSON.')
   const {action}=body
   let user,key,tag
   const session=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-exenos=([a-f0-9]{64})\.([a-f0-9]{64})(?:;|$)/)
   const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown'
   if(action==='private'){
    await throttle(store,ip,action)
    if(session){
     const current=(await store.read('members/'+session[1]))?.value
     if(current?.expiry>Date.now()&&digest(session[2])===current.session&&!current.sample)
      return res.json(overview(current,['Growth','Enterprise'].includes(plans[current.name])?plans[current.name]:'Standard'))
    }
    const token=random(),name='team-'+random().slice(0,16)
    key='members/'+digest(name)
    user={name,provisional:true,records:[],created:new Date().toISOString(),session:digest(token),expiry:Date.now()+ttl*1000}
    await store.save(key,user)
    setCookie(res,key.slice(8)+'.'+token)
    return res.json(overview(user,'Standard'))
   }
   if(action==='sample'){
    await throttle(store,ip,action)
    if(session){
     const existing=(await store.read('members/'+session[1]))?.value
     if(existing?.expiry>Date.now()&&digest(session[2])===existing.session){
      if(!existing.sample)reject('Log out of your current workspace first.',409)
      return res.json(overview(existing,'Sample'))
     }
    }
    const token=random()
    key='members/'+random()
    user={name:'Acacia Hotels',sample:true,session:digest(token),records:hotel(),expiry:Date.now()+ttl*1000}
    await store.save(key,user)
    setCookie(res,key.slice(8)+'.'+token)
    return res.json(overview(user,'Sample'))
   }
   if(action==='signup'||action==='login'){
    const name=typeof body.name==='string'?body.name.trim().toLowerCase():''
    if(!/^[a-z0-9][a-z0-9_-]{3,39}$/.test(name))reject('Use 4–40 letters, numbers, underscores or hyphens. Start with a letter or number.')
    const pwd=body.password
    if(typeof pwd!=='string'||pwd.length<12||pwd.length>128)reject('Use a password of 12–128 characters.')
    await throttle(store,ip,action)
    if(action==='login')await throttle(store,'account:'+name,action)
    key='members/'+digest(name)
    const previous=await store.read(key)
    const account=previous?.value
    tag=previous?.tag
    const salt=account?.salt||random()
    const hash=await derive(pwd,salt)
    if(action==='signup'){
     if(account)reject('That workspace ID is taken. Try a different ID or log in.',409)
     user={name,salt,hash:hash.toString('hex'),records:[],created:new Date().toISOString()}
    }else{
     if(!account?.hash||!timingSafeEqual(Buffer.from(account.hash,'hex'),hash))reject('Check your workspace ID and password.',401)
     user=account
    }
    const token=random()
    user.session=digest(token)
    user.expiry=Date.now()+ttl*1000
    await store.save(key,user,tag)
    setCookie(res,key.slice(8)+'.'+token)
   }else{
    const match=session
    if(!match)denied()
    key='members/'+match[1]
    const read=await store.read(key)
    user=read?.value
    tag=read?.tag
    if(!user?.session||user.expiry<=Date.now()||digest(match[2])!==user.session)denied()
    if(action!=='list'&&body.guard!==digest('tab:'+user.session))reject('Your session has changed. Reload this tab.',403)
   }
   const plan=user.sample?'Sample':Object.hasOwn(plans,user.name)&&['Growth','Enterprise'].includes(plans[user.name])?plans[user.name]:'Standard'
   const state=()=>overview(user,plan)
   if(action==='secure'){
    if(!user.provisional||user.sample)reject('Workspace already registered.',409)
    if(typeof body.password!=='string'||body.password.length<12||body.password.length>128)reject('Use a password of 12–128 characters.')
    const token=random()
    user.salt=random()
    user.hash=(await derive(body.password,user.salt)).toString('hex')
    user.session=digest(token)
    user.provisional=false
    user.expiry=Date.now()+ttl*1000
    await store.save(key,user,tag)
    setCookie(res,key.slice(8)+'.'+token)
    return res.json(state())
   }
   if(action==='logout'){
    user.session=null
    if(user.sample||user.provisional){user.records=[];user.expiry=Date.now()}
    await store.save(key,user,tag)
    setCookie(res,'')
    return res.json({ok:true})
   }
   if(action==='create'){
    if(body.file)reject('File storage is disabled. Refresh to use local extraction.',403)
    if(user.sample&&body.items)reject('Open a private workspace to import documents.',403)
    if(body.items!=null&&(!Array.isArray(body.items)||!body.items.length||body.items.length>50))reject('Select 1–50 documents.')
    const rows=body.items?body.items.map((item,i)=>{
     try{return importRow(item)}catch(e){if(e.publicMessage)reject('Document '+(i+1)+' · '+e.publicMessage);throw e}
    }):[check(body.row)]
    if(user.records.length+rows.length>state().limit)reject('Saved invoice limit reached. Remove records or see plans.',402)
    const ids=new Set(user.records.map(r=>supply(r.inputs.reference)))
    const time=new Date().toISOString()
    for(const row of rows){
     const id=supply(row.inputs.reference)
     if(ids.has(id))reject('Duplicate invoice label. Check the reference or remove the existing record.',409)
     ids.add(id)
     user.records.unshift({...row,id:randomUUID(),time})
    }
    const result=state()
    await store.save(key,user,tag)
    return res.json(result)
   }else if(action==='review'){
    const record=user.records.find(x=>x.id===body.id)
    if(!record)reject('Record unavailable.',404)
    const current=state().records.find(x=>x.id===body.id)
    if(body.snapshot!==current.snapshot||typeof body.reviewed!=='boolean'||current.reviewed===body.reviewed)
     reject('This report changed. Refresh and review it again.',409)
    record.decisions=[...current.decisions.slice(-19),{time:new Date().toISOString(),reviewed:body.reviewed,snapshot:current.snapshot}]
    await store.save(key,user,tag)
   }else if(action==='delete'||action==='source'){
    const found=user.records.find(r=>r.id===body.id)
    if(!found)reject('Record unavailable.',404)
    if(action==='source'){
     if(!found.file)reject('No source file.',404)
     return res.json(found.file)
    }
    user.records=user.records.filter(r=>r.id!==body.id)
    await store.save(key,user,tag)
   }else if(!['signup','login','list'].includes(action))reject('Unknown operation.')
   return res.json(state())
  }catch(e){
   if(e.publicMessage)return res.status(e.status).json({error:e.publicMessage})
   if(/Precondition|AlreadyExists/.test(e.name))return res.status(409).json({error:'Workspace changed. Refresh and try again.'})
   return res.status(503).json({error:'Workspace unavailable. Refresh to check your records before retrying.'})
  }
 }
}
