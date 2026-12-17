import {randomBytes,randomUUID,createHash,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {check,reject,parseUpload} from './check.mjs'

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
 return {name:user.name,plan,limit:plan==='Standard'?3:plan==='Growth'?15:50,
  records:user.records.map(({file,...record})=>({...record,ext:file?.ext}))}
}
async function throttle(store,ip,action){
 // Bound the number of counters. Addresses are never saved verbatim.
 const tick=Math.floor(Date.now()/900000),key='limits/'+digest('exenos:'+ip).slice(0,4)
 const old=await store.read(key)
 const data=old?.value.tick===tick?old.value:{tick,signup:0,login:0}
 if(++data[action]>(action==='signup'?4:15))reject('Too many attempts. Try again in 15 minutes.',429)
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
   if(Number(req.headers['content-length'])>1450000)reject('File too large.',413)
   const body=req.body
   if(!body||typeof body!=='object')reject('Expected JSON.')
   const {action}=body
   let user,key,tag
   if(action==='signup'||action==='login'){
    const name=typeof body.name==='string'?body.name.trim().toLowerCase():''
    if(!/^[a-z0-9][a-z0-9_-]{3,39}$/.test(name))reject('Use 4–40 letters, numbers, underscores or hyphens. Start with a letter or number.')
    const pwd=body.password
    if(typeof pwd!=='string'||pwd.length<12||pwd.length>128)reject('Use a password of 12–128 characters.')
    await throttle(store,req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown',action)
    key='members/'+digest(name)
    const previous=await store.read(key)
    tag=previous?.tag
    const salt=previous?.value.salt||random()
    const hash=await derive(pwd,salt)
    if(action==='signup'){
     if(previous)reject('That workspace ID is taken. Try a different ID or log in.',409)
     user={name,salt,hash:hash.toString('hex'),records:[],created:new Date().toISOString()}
    }else{
     if(!previous||!timingSafeEqual(Buffer.from(previous.value.hash,'hex'),hash))reject('Check your workspace ID and password.',401)
     user=previous.value
    }
    const token=random()
    user.session=digest(token)
    user.expiry=Date.now()+ttl*1000
    await store.save(key,user,tag)
    setCookie(res,key.slice(8)+'.'+token)
   }else{
    const match=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-exenos=([a-f0-9]{64})\.([a-f0-9]{64})(?:;|$)/)
    if(!match)denied()
    key='members/'+match[1]
    const read=await store.read(key)
    user=read?.value
    tag=read?.tag
    if(!user?.session||user.expiry<=Date.now()||digest(match[2])!==user.session)denied()
   }
   const plan=['Growth','Enterprise'].includes(plans[user.name])?plans[user.name]:'Standard'
   const state=()=>overview(user,plan)
   if(action==='logout'){
    user.session=null
    await store.save(key,user,tag)
    setCookie(res,'')
    return res.json({ok:true})
   }
   if(action==='create'){
    const batch=body.file?parseUpload(body.file):null
    const rows=batch||[check(body.row)]
    if(user.records.length+rows.length>state().limit)reject('Saved invoice limit reached. Remove records or see plans.',402)
    const ids=new Set(user.records.map(r=>r.inputs.reference.toLowerCase()))
    const time=new Date().toISOString()
    for(const row of rows){
     const id=row.inputs.reference.toLowerCase()
     if(ids.has(id))reject('Duplicate invoice label. Check the reference or remove the existing record.',409)
     ids.add(id)
     user.records.unshift({...row,id:randomUUID(),time,...(body.file?{file:{data:body.file.data,ext:body.file.ext}}:{})})
    }
    if(user.records.reduce((n,r)=>n+(r.file?Buffer.byteLength(r.file.data,'base64'):0),0)>3145728)reject('Workspace file storage is full. Remove an attachment or use manual entry.',413)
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
   if(!e.publicMessage&&process.env.EXENOS_BUILD_TEST==='1')console.warn('Test failure',e.name,e.message.replace(/[^a-zA-Z .-]/g,'').slice(0,110))
   if(e.publicMessage)return res.status(e.status).json({error:e.publicMessage})
   if(/Precondition|AlreadyExists/.test(e.name))return res.status(409).json({error:'Workspace changed. Refresh and try again.'})
   return res.status(503).json({error:'Workspace unavailable. Refresh to check your records before retrying.'})
  }
 }
}
