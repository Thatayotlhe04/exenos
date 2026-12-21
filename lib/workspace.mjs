import {monthlyReport,registerSupplies} from './trace.mjs'
import {reviewSnapshot} from './review.mjs'
import {allowance} from './plans.mjs'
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
const clean=x=>typeof x==='string'?x.trim().toLowerCase():''
const valid=x=>/^[a-z0-9][a-z0-9_-]{2,39}$/.test(x)
const forbid=()=>reject('This role cannot perform that action.',403)
const invalid=()=>reject('Check your workspace, member ID and credentials.',401)
const password=x=>{
 if(typeof x!=='string'||x.length<12||x.length>128)reject('Use a password of 12–128 characters.')
 return x
}
// Names are labels. Login IDs, billing keys and historic actor IDs never move.
function label(raw){
 if(typeof raw!=='string'||raw.length>80||/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]/u.test(raw))
  reject('Enter a plain name of up to 80 characters.')
 const name=raw.normalize('NFC').trim().replace(/ +/g,' ')
 if(name.length>80)reject('Use up to 80 characters.')
 if(!/[\p{L}\p{N}]/u.test(name))reject('Include a letter or number in the name.')
 return name
}
function retire(u,person){
 // Preserve attribution and reserve the ID without retaining credentials.
 u.people[u.people.indexOf(person)]={id:person.id,role:person.role,revoked:true,sessions:[]}
}
function members(u){
 if(!u.people){
  u.people=[{id:'owner',role:'owner',salt:u.salt,hash:u.hash,sessions:u.session?[{hash:u.session,expiry:u.expiry}]:[]}]
  delete u.salt;delete u.hash;delete u.session
 }
 return u.people
}
function sessionFor(u,hash){
 if(!u)return
 for(const person of members(u)){
  const session=person.sessions.find(x=>x.hash===hash&&x.expiry>Date.now())
  if(session&&!person.revoked)return {person,session}
 }
}
function remember(person,code){
 person.recovery=digest('recover/'+code)
 delete person.challenge
}
function login(person){
 const token=random(),session={hash:digest(token),expiry:Date.now()+ttl*1000}
 person.sessions=[...person.sessions.filter(s=>s.expiry>Date.now()).slice(-4),session]
 return {session,token}
}
function overview(user,access,person,session,mailer){
 const records=replay(user.records)
 const byId=new Map(records.map(r=>[r.id,r]))
 for(const r of records)if(r.bpc?.floorActive){
  const prior=r.sources.find(s=>s.period===r.bpc.peakMonth)
  const source=prior&&byId.get(prior.id)
  if(source)(source.influences??=[]).push({period:r.inputs.period,reference:r.inputs.reference,impact:r.bpc.floorImpact})
 }
 for(const r of records){
  r.snapshot=reviewSnapshot(r,byId)
  const last=r.decisions.at(-1)
  r.reviewed=last?.snapshot===r.snapshot&&last?.reviewed===true
  r.approved=r.reviewed&&last?.approved===true
 }
 return {guard:digest('tab:'+session.hash),provisional:!!user.provisional,name:user.name,sample:!!user.sample,expiry:session.expiry,...access,records,
  displayName:person.displayName||person.id,organisation:user.organisation||user.name,
  activeSessions:person.sessions.filter(x=>x.expiry>Date.now()).length,
  recoveryAddress:person.email?person.email[0]+'…@'+person.email.split('@')[1]:undefined,
  actor:person.id,role:person.role,canRecover:!!person.recovery,mailEnabled:!!mailer,emailVerified:!!person.email,
  ...(person.role==='owner'&&!user.sample&&!user.provisional?{
   supplyRegisters:user.supplyRegisters||[],monthExports:user.monthExports||[]
  }:{}),
  team:person.role==='owner'?user.people.map(p=>({id:p.id,displayName:p.displayName,role:p.role,status:p.revoked?'Removed':p.hash?'Active':p.inviteExpiry>Date.now()?'Invited':'Expired'})):undefined}
}
async function throttle(store,ip,action){
 // Bound the number of counters. Addresses are never saved verbatim.
 const tick=Math.floor(Date.now()/900000),key='limits/'+digest('exenos:'+ip).slice(0,32)
 const old=await store.read(key)
 const data=old?.value.tick===tick?old.value:{tick,signup:0,login:0}
 data[action]=(data[action]||0)+1
 const max={signup:4,private:4,sample:8,bindEmail:4,emailReset:4,verifyEmail:8,memberRead:100,memberWrite:60,workspaceWrite:240}[action]??15
 if(data[action]>max)reject('Too many attempts. Try again in 15 minutes.',429)
 await store.save(key,data,old?.tag)
}
export function handler(store,plans={},mailer=null){
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  try{
   if(req.method!=='POST')reject('POST required.',405)
   if(!req.headers.origin||req.headers.origin!=='https://'+req.headers.host||
      req.headers['x-exenos']!=='workspace'||req.headers['content-type']?.split(';')[0]!=='application/json')
    reject('Open the workspace on this site and retry.',403)
   const body=req.body
   if(!body||typeof body!=='object'||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body))>128000)reject('Choose a smaller batch.',413)
   const {action}=body
   if(action==='capabilities')return res.json({emailRecovery:!!mailer})
   const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown'
   const cookieMatch=(req.headers.cookie||'').match(/(?:^|;\s*)__Host-exenos=([a-f0-9]{64})\.([a-f0-9]{64})(?:;|$)/)
   const entry=['signup','login','join','reset','emailReset','private','sample'].includes(action)
   if(entry)await throttle(store,ip,action)
   const name=clean(body.name),id=clean(body.member)||'owner'
   let key=cookieMatch?'members/'+cookieMatch[1]:null
   if(entry&&!['sample','private'].includes(action)){
    if(name.length<4||!valid(name)||!valid(id))reject('Check the workspace ID and member ID.')
    if(action!=='signup')await throttle(store,'account:'+name+'/'+id,action)
    key='members/'+digest(name)
   }
   let saved=key&&await store.read(key),u=saved?.value,tag=saved?.tag
   let {person:p,session:s}=(!entry||action==='sample'||action==='private')&&cookieMatch&&sessionFor(u,digest(cookieMatch[2]))||{}
   let extra={},mutate=false,newLogin=false,deliverVerification
   const owner=()=>{if(p.role!=='owner'||u.sample||u.provisional)forbid()}
   const secret=()=>{extra.recovery=random();remember(p,extra.recovery)}
   const passwordMatch=async(person,pwd)=>{
    const hash=await derive(password(pwd),person?.salt||random())
    if(!person?.hash||!timingSafeEqual(Buffer.from(person.hash,'hex'),hash)||person.revoked)invalid()
   }
   const setPassword=async(next)=>{
    p.salt=random();p.hash=(await derive(password(next),p.salt)).toString('hex')
    p.sessions=[];secret();newLogin=true
   }
   if(action==='sample'||action==='private'){
    if(p&&!u.sample&&action==='sample')reject('Log out of your current workspace first.',409)
    if(!p||(u.sample&&action==='private')){
     const sample=action==='sample',name=sample?'Acacia Hotels':'team-'+random().slice(0,16)
     key='members/'+(sample?random():digest(name));tag=undefined
     u={name,sample,provisional:!sample,created:new Date().toISOString(),records:sample?hotel():[],expiry:Date.now()+ttl*1000}
     p=members(u)[0];newLogin=true
    }
   }else if(entry){
    if(action==='signup'){
     if(u)reject('That workspace ID is taken.',409)
     u={name,created:new Date().toISOString(),records:[]}
     p=members(u)[0];await setPassword(body.password)
    }else{
     p=u&&members(u).find(x=>x.id===id&&!x.revoked)
     if(action==='emailReset'){
      if(!mailer)reject('Use your recovery code. Email delivery is unavailable.')
      const respondAt=Date.now()+1000+randomBytes(1)[0]
      // Only the previously verified address may receive reset codes.
      if(p?.email&&p.hash){
       const code=random()
       p.challenge={hash:digest(code),purpose:'reset',expires:Date.now()+900000}
       await store.save(key,u,tag)
       await mailer(p.email,code,'reset').catch(()=>{})
      }
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,respondAt-Date.now())))
      return res.json({ok:true})
     }
     if(action==='login'){
      await passwordMatch(p,body.password);newLogin=true
     }else{
      const code=clean(body.code)
      if(!p||!code)invalid()
      if(action==='join'){
       if(p.hash||!(p.inviteExpiry>Date.now())||digest(code)!==p.invite)invalid()
       delete p.invite;delete p.inviteExpiry
      }else if(!p.hash||!(p.recovery===digest('recover/'+code)||
         mailer&&p.challenge?.purpose==='reset'&&p.challenge.expires>Date.now()&&p.challenge.hash===digest(code)))invalid()
      await setPassword(body.password)
     }
    }
   }else{
    if(!p)denied()
    const scope=key+'/'+p.id
    if(action!=='logout'){
     await throttle(store,scope,action==='list'?'memberRead':'memberWrite')
     if(action!=='list')await throttle(store,key,'workspaceWrite')
     if(['bindEmail','verifyEmail'].includes(action))await throttle(store,scope,action)
    }
    if(action!=='list'&&body.guard!==digest('tab:'+s.hash))reject('Your session has changed. Reload this tab.',403)
   }
   const legacy=Object.hasOwn(plans,u.name)?plans[u.name]:undefined
   const bill=!u.sample&&(!u.provisional||action==='secure')&&store.billing&&action!=='logout'?await store.billing(key):{}
   const access=()=>allowance(u,bill.term,legacy)
   const state=()=>({...overview(u,access(),p,s,mailer),billingRef:p.role==='owner'?bill.ref:undefined})
   if(action==='secure'){
    if(!u.provisional||u.sample)forbid()
    await setPassword(body.password);u.provisional=false
   }
   if(action==='logout'){
    p.sessions=p.sessions.filter(x=>x.hash!==s.hash)
    if(u.sample||u.provisional){u.records=[];u.expiry=Date.now()}
    await store.save(key,u,tag);setCookie(res,'');return res.json({ok:true})
   }
   if(['invite','revoke','recovery','bindEmail','changePassword','endOthers','leave','registerSupplies','exportMonth','exportReports','renameOrganisation','renameMember'].includes(action)){
    if(!p.hash)forbid()
    if(['invite','revoke','registerSupplies','exportMonth','exportReports','renameOrganisation'].includes(action))owner()
    if(action==='leave'&&p.role==='owner')reject('The sole owner cannot leave the workspace.',403)
    await throttle(store,'reauth:'+u.name+'/'+p.id,'login')
    try{await passwordMatch(p,body.password)}
    catch(e){
     if(e.status===401)reject('Check your current password.',403)
     throw e
    }
    mutate=true
    if(action==='exportMonth'){
     const {report,digest}=monthlyReport(u,state().records,body)
     const previous=u.monthExports?.findLast(x=>x.period===report.period)
     const event={period:report.period,revision:report.register.revision,digest,actor:p.id,time:new Date().toISOString()}
     const data={report,event,previousDigest:previous?.digest}
     if(Buffer.byteLength(JSON.stringify(data))>3950000)reject('Monthly report exceeds export capacity.',413)
     u.monthExports=[...(u.monthExports||[]).slice(-49),event]
     // Issue evidence only after its receipt commits with the revision we read.
     await store.save(key,u,tag)
     return res.json(data)
    }
    if(action==='exportReports'){
     const records=overview(u,access(),p,s,mailer).records.map(({snapshot,decisions,...report})=>({
      ...report,decisions:decisions.map(({snapshot,...decision})=>decision)
     }))
     const data={version:1,exportedAt:new Date().toISOString(),records}
     if(Buffer.byteLength(JSON.stringify(data))>3950000)reject('Export exceeds capacity. Contact support.',413)
     return res.json(data)
    }
    if(action==='leave'){
     if(body.confirm!==u.name)reject('Type your workspace ID to confirm.')
     retire(u,p)
     await store.save(key,u,tag)
     setCookie(res,'')
     return res.json({ok:true})
    }
    if(action==='registerSupplies'){
     u.supplyRegisters=registerSupplies(u.supplyRegisters||[],body,p.id,new Date().toISOString())
    }else if(action==='changePassword'){
     if(body.nextPassword===body.password)reject('Choose a different password.')
     await setPassword(body.nextPassword)
    }else if(action==='endOthers'){
     p.sessions=[s]
     delete p.challenge
    }else if(action==='renameOrganisation'||action==='renameMember'){
     const org=action==='renameOrganisation'
     const current=org?u.organisation||u.name:p.displayName||p.id
     if(body.previous!==current)reject('Name changed. Reload before saving.',409)
     if(org)u.organisation=label(body.label)
     else p.displayName=label(body.label)
    }else if(action==='recovery')secret()
    else if(action==='bindEmail'){
     const email=clean(body.email)
     if(!mailer||email.length>254||!/^[-a-z0-9._+]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email))reject('Check email delivery and address.')
     const code=random()
     p.challenge={purpose:'bind',session:s.hash,email,hash:digest(code),expires:Date.now()+900000}
     deliverVerification=()=>mailer(email,code,'bind')
    }else{
     owner()
     if(!valid(id)||id==='owner')reject('Use a unique member ID of 3–40 letters, digits, underscores or hyphens.')
     let member=u.people.find(x=>x.id===id)
     if(action==='revoke'){
      if(!member||member.revoked)reject('Member unavailable.')
      retire(u,member)
     }else{
      if(!['clerk','reviewer','manager'].includes(body.role)||member?.revoked||member?.hash)reject('Choose a new member ID and role.')
      if(!member){
       if(u.people.length>=50)reject('Member history limit reached.')
       member={id,sessions:[]};u.people.push(member)
      }
      extra.invite=random()
      Object.assign(member,{invite:digest(extra.invite),inviteExpiry:Date.now()+86400000,role:body.role})
     }
    }
   }else if(action==='verifyEmail'){
    const challenge=p.challenge
    if(!mailer||!p.hash||challenge?.purpose!=='bind'||challenge.session!==s.hash||!(challenge.expires>Date.now())||challenge.hash!==digest(clean(body.code)))reject('Invalid verification code.',400)
    p.email=challenge.email;delete p.challenge;mutate=true
   }else if(action==='create'){
    if(!['owner','clerk'].includes(p.role)||body.file||u.sample&&body.items)forbid()
    if(body.items!=null&&(!Array.isArray(body.items)||!body.items.length||body.items.length>50))reject('Select 1–50 documents.')
    const rows=body.items?body.items.map((item,i)=>{
     try{return importRow(item)}catch(e){if(e.publicMessage)reject('Document '+(i+1)+' · '+e.publicMessage);throw e}
    }):[check(body.row)]
    const {plan,remaining,used}=access()
    if(rows.length>remaining)reject('Import allowance reached. Existing reports remain available. See plans.',402)
    const ids=new Set(u.records.map(r=>supply(r.inputs.reference)))
    const time=new Date().toISOString()
    if(bill.term)u.metered={id:bill.term.term,count:used+rows.length}
    if(plan==='Standard'){
     u.trialStart??=Date.now();u.used=(u.used??u.records.length)+rows.length
    }
    for(const row of rows){
     const ref=supply(row.inputs.reference)
     if(ids.has(ref))reject('Duplicate invoice reference. Check '+row.inputs.reference+'.',409)
     ids.add(ref)
     u.records.unshift({inputs:row.inputs,evidence:row.evidence,id:randomUUID(),time,createdBy:p.id})
    }
    mutate=true
   }else if(action==='correctPeak'){
    owner()
    if(u.sample||u.provisional)forbid()
    const record=u.records.find(x=>x.id===body.id)
    if(!record?.inputs.peak||!record.inputs.tariff||record.inputs.kind==='quote')reject('Select a measured utility peak.',404)
    const current=state().records.find(x=>x.id===body.id)
    if(current.snapshot!==body.snapshot||current.approved)reject('Reopen the approval or reload the current report.',409)
    const peak=body.peak,previous=record.inputs.peak,history=record.corrections||[]
    if(typeof peak!=='string'||!/^\d{1,10}(?:\.\d{1,3})?$/.test(peak)||Number(peak)===Number(previous))reject('Enter a different measured peak in the original unit.')
    if(history.length>=10)reject('Correction history is full. Contact support.',409)
    if(!['Scan misread','Entry error','Revised reading'].includes(body.reason))reject('Choose the source of the correction.')
    record.corrections=[...history,{time:new Date().toISOString(),actor:p.id,previous,peak,reason:body.reason}]
    record.inputs.peak=peak
    mutate=true
   }else if(action==='case'){
    if(!['owner','reviewer','manager'].includes(p.role)||u.sample)forbid()
    const record=u.records.find(x=>x.id===body.id)
    if(!record||record.inputs.kind==='quote')reject('Invoice unavailable.',404)
    const current=state().records.find(x=>x.id===body.id)
    const past=record.followup||[],previous=past.at(-1)
    if(current.snapshot!==body.snapshot||body.version!==(previous?.time??null))reject('Case changed. Refresh before updating.',409)
    const moves={none:['Preparing'],Preparing:['Submitted','Closed'],Submitted:['Awaiting response','Credited','Closed'],'Awaiting response':['Submitted','Credited','Closed'],Closed:['Preparing'],Credited:['Preparing']}
    if(!moves[previous?.stage||'none'].includes(body.stage))reject('Invalid case transition.')
    const note=typeof body.note==='string'?body.note.trim():''
    if(!note||note.length>160)reject('Enter a short evidence reference or action note.')
    const task={stage:body.stage,actor:p.id,time:new Date().toISOString(),note,snapshot:current.snapshot}
    if(task.stage==='Credited'){
     if(!['owner','manager'].includes(p.role))forbid()
     if(typeof body.amount!=='string'||!/^\d{1,10}(\.\d{1,2})?$/.test(body.amount)||Number(body.amount)<=0)reject('Enter a positive credit in pula.')
     task.credit=Math.round(Number(body.amount)*100)
    }
    record.followup=[...past.slice(-9),task]
    mutate=true
   }else if(action==='review'||action==='approve'){
    const record=u.records.find(x=>x.id===body.id)
    if(!record)reject('Record unavailable.',404)
    const current=state().records.find(x=>x.id===body.id)
    const last=current.decisions.at(-1)
    if(body.snapshot!==current.snapshot||body.version!==undefined&&body.version!==(last?.time??null))reject('Report changed. Refresh and check again.',409)
    const approving=action==='approve'
    const reviewed=approving||body.reviewed
    if(approving){
     if(!['manager','owner'].includes(p.role)||record.createdBy===p.id||last?.actor===p.id||last?.actor===record.createdBy||record.corrections?.at(-1)?.actor===p.id||last?.actor&&record.corrections?.at(-1)?.actor===last.actor)forbid()
     if(!current.reviewed||current.approved||!last?.actor||body.version!==last.time)reject('An independent current review is required.',409)
    }else{
     if(!['reviewer','owner'].includes(p.role)||(record.createdBy===p.id||record.corrections?.at(-1)?.actor===p.id)&&u.people.some(x=>!x.revoked&&x.hash&&x.role==='reviewer'))forbid()
     if(typeof reviewed!=='boolean'||current.reviewed===reviewed)reject('Refresh this review.',409)
    }
    const note=typeof body.note==='string'?body.note.trim():''
    if(note.length>320)reject('Provide a short explanation up to 320 characters.')
    record.decisions=[...current.decisions.slice(-19),{time:new Date().toISOString(),reviewed,snapshot:current.snapshot,actor:p.id,role:p.role,approved:approving,note}]
    mutate=true
   }else if(action==='delete'||action==='source'){
    if(p.role!=='owner')forbid()
    const found=u.records.find(r=>r.id===body.id)
    if(!found)reject('Record unavailable.',404)
    if(action==='source'){
     if(!found.file)reject('No source file.',404)
     return res.json(found.file)
    }
    if(found.followup?.length&&!['Closed','Credited'].includes(found.followup.at(-1).stage))reject('Close the open enquiry before deleting.')
    if(found.decisions?.at(-1)?.approved)reject('Reopen the approval before deleting.',409)
    u.used??=u.records.length
    u.records=u.records.filter(r=>r.id!==body.id);mutate=true
   }else if(!entry&&!['secure','list'].includes(action))reject('Unknown operation.')
   let pendingCookie
   if(newLogin){
    const next=login(p)
    s=next.session
    pendingCookie=key.slice(8)+'.'+next.token
    mutate=true
   }
   const data={...state(),...extra}
   if(Buffer.byteLength(JSON.stringify(data))>3950000)reject('Report exceeds capacity. Contact support.',413)
   if(mutate)await store.save(key,u,tag)
   // Only send a verification code after its challenge is durable.
   if(deliverVerification){
    try{await deliverVerification()}
    catch{reject('Could not send the verification email. Your recovery address is unchanged. Try again later.',503)}
   }
   // A rejected compare-and-swap must leave the caller's old cookie usable.
   if(pendingCookie)setCookie(res,pendingCookie)
   return res.json(data)
  }catch(e){
   if(e.publicMessage)return res.status(e.status).json({error:e.publicMessage})
   if(/Precondition|AlreadyExists/.test(e.name))return res.status(409).json({error:'Workspace changed. Refresh and try again.'})
   return res.status(503).json({error:'Workspace unavailable. Refresh before retrying.'})
  }
 }
}
