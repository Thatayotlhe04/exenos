// Run the actual workspace handler with independent browser sessions and
// compare-and-swap storage. Keep credentials and delivery local to this test.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {handler} from '../lib/workspace.mjs'
const db=new Map(),messages=[]
const secret=()=>randomBytes(24).toString('hex')
let failWrite=false
const store={
 async read(k){return structuredClone(db.get(k))},
 async save(k,value,tag){
  if(db.get(k)?.tag!==tag||failWrite&&k.startsWith('members/'))throw Object.assign(Error(),{name:'PreconditionFailed'})
  db.set(k,{value:structuredClone(value),tag:(tag||0)+1})
 },
 async billing(key){return {ref:key.slice(-20),term:{tier:'Growth',term:'monthly',starts_at:new Date(Date.now()-60000).toISOString(),
  ends_at:new Date(Date.now()+86400000).toISOString(),packs:0,revoked:false}}}
}
const online=handler(store,{},async(email,code,purpose)=>{messages.push({email,code,purpose})})
const offline=handler(store)
async function call(session,action,body={},status=200,api=online){
 const res={code:200,status(n){this.code=n;return this},json(data){this.data=data},setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]}}
 await api({method:'POST',headers:{host:'test',origin:'https://test',cookie:session?.cookie,
  'x-exenos':'workspace','content-type':'application/json'},body:{action,guard:session?.data.guard,...body}},res)
 assert.equal(res.code,status,action+' '+(res.data?.error||''))
 if(status!==200)assert(!res.cookie&&!res.data.guard&&!res.data.recovery&&!res.data.invite)
 return res
}
const name='kgalagadi',password=secret(),nextPassword=secret(),member='desk-01'
const owner=await call(null,'signup',{name,password})
const second=await call(null,'login',{name,password})
const org=await call(owner,'renameOrganisation',{previous:name,label:'  North   Division ',password,plan:'Enterprise',name:'other'})
assert.equal(org.data.name,name)
assert.equal(org.data.organisation,'North Division')
assert.equal(org.data.billingRef,owner.data.billingRef)
assert.equal(org.data.plan,'Growth')
await call(second,'renameOrganisation',{previous:name,label:'stale',password},409)
await call(owner,'leave',{confirm:name,password},403)
await call(owner,'renameMember',{previous:'owner',password,label:'bad\u202Ename'},400)
await call(owner,'renameMember',{previous:'owner',password,label:'  '},400)
await call(owner,'changePassword',{password:secret(),nextPassword},403)
await call(owner,'changePassword',{password,nextPassword:password},400)
await call(owner,'changePassword',{password,nextPassword:'short'},400)
await call(owner,'changePassword',{password,nextPassword,guard:second.data.guard},403)
failWrite=true
await call(owner,'changePassword',{password,nextPassword},409)
failWrite=false
assert.equal((await call(owner,'list')).data.activeSessions,2)
const rotated=await call(owner,'changePassword',{password,nextPassword})
assert(rotated.cookie&&rotated.cookie!==owner.cookie&&rotated.data.guard!==owner.data.guard)
assert(rotated.data.recovery&&rotated.data.recovery!==owner.data.recovery)
assert.equal(rotated.data.activeSessions,1)
await call(owner,'list',{},401)
await call(second,'list',{},401)
await call(null,'login',{name,password},401)
await call(null,'reset',{name,password,code:owner.data.recovery},401)
const pwd={password:nextPassword}
const fresh=await call(null,'login',{name,...pwd})
assert.equal(fresh.data.organisation,'North Division')
await call(fresh,'endOthers',pwd)
await call(rotated,'list',{},401)
await call(fresh,'list')
const invitation=await call(fresh,'invite',{member,role:'clerk',...pwd})
const clerk=await call(null,'join',{member,name,password,code:invitation.data.invite})
const other=await call(null,'login',{name,member,password})
for(const op of ['invite','revoke','renameOrganisation','exportReports'])await call(clerk,op,{password,role:'owner'},403)
assert(!clerk.data.billingRef&&!clerk.data.team)
const profile=await call(clerk,'renameMember',{password,label:'M. Dube',previous:member,member:'owner'})
assert.equal(profile.data.actor,member)
assert.equal(profile.data.displayName,'M. Dube')
assert.equal((await call(fresh,'list')).data.team.find(x=>x.id===member).displayName,'M. Dube')
const inserted=await call(clerk,'create',{items:[{row:{charges:'23501',tax:'0',reference:'B1-12'}}]})
const record=inserted.data.records[0]
assert.equal(record.createdBy,member)
const email='test@example.test'
await call(clerk,'bindEmail',{password,email},400,offline)
await call(clerk,'bindEmail',{password,email})
const code=messages.at(-1).code
await call(other,'verifyEmail',{code},400)
await call(clerk,'verifyEmail',{code},400,offline)
assert(!(await call(clerk,'list')).data.emailVerified)
const verified=await call(clerk,'verifyEmail',{code})
assert(verified.data.emailVerified&&!JSON.stringify(verified.data).includes(email))
await call(clerk,'verifyEmail',{code},400)
await call(clerk,'bindEmail',{password,email:'different@example.test'})
assert.equal((await call(clerk,'list')).data.recoveryAddress,verified.data.recoveryAddress)
const recovery=await call(clerk,'recovery',{password})
await call(clerk,'verifyEmail',{code:messages.at(-1).code},400)
await call(null,'reset',{name,member,password,code:clerk.data.recovery},401)
await call(clerk,'leave',{password,confirm:'wrong'},400)
const left=await call(clerk,'leave',{password,confirm:name,member:'owner'})
assert.equal(left.cookie,'__Host-exenos=')
for(const session of [clerk,other])await call(session,'list',{},401)
await call(null,'login',{name,member,password},401)
await call(null,'reset',{name,member,password,code:recovery.data.recovery},401)
await call(fresh,'invite',{...pwd,role:'manager',member},400)
const after=(await call(fresh,'list')).data
assert.equal(after.records[0].id,record.id)
assert.equal(after.records[0].createdBy,member)
assert.equal(after.team.find(x=>x.id===member).status,'Removed')
assert.equal(after.used,1)
assert.equal(after.billingRef,owner.data.billingRef)
const report=await call(fresh,'exportReports',pwd)
assert.deepEqual(Object.keys(report.data).sort(),['exportedAt','records','version'])
assert.equal(report.data.records[0].id,record.id)
assert(!/guard|billingRef|snapshot|password|recovery|@example|sessions|M\. Dube/.test(JSON.stringify(report.data)))
// A failed write must never email a code. Failed delivery must not replace
// a verified address. Only the newly verified mailbox can receive resets.
const mailbox=await call(null,'signup',{name:'mailbox',password})
const bind={password,email}
const before=messages.length
failWrite=true
await call(mailbox,'bindEmail',bind,409)
failWrite=false
assert.equal(messages.length,before)
await call(mailbox,'bindEmail',bind)
await call(mailbox,'verifyEmail',{code:messages.at(-1).code})
const broken=handler(store,{},async()=>{throw Error('private provider message')})
const replacement={password,email:'new@example.test'}
const failed=await call(mailbox,'bindEmail',replacement,503,broken)
assert(!failed.data.error.includes('private provider message'))
assert.equal((await call(mailbox,'list')).data.recoveryAddress,'t…@example.test')
await call(mailbox,'bindEmail',replacement)
const updated=await call(mailbox,'verifyEmail',{code:messages.at(-1).code})
assert.equal(updated.data.recoveryAddress,'n…@example.test')
await call(null,'emailReset',{name:'mailbox'})
const reset=messages.at(-1)
assert.equal(reset.email,replacement.email)
assert.equal(reset.purpose,'reset')
const request={name:'mailbox',password:nextPassword,code:reset.code}
await call(null,'reset',request,401,offline)
await call(null,'reset',request)
await call(mailbox,'list',{},401)
await call(null,'reset',request,401)
const guest=await call(null,'sample')
await call(guest,'renameMember',{password},403)
const tmp=await call(null,'private')
await call(tmp,'changePassword',{password,nextPassword},403)
console.log('Settings passed for immutable IDs, role isolation, failed saves, credential rotation, session revocation, email, leaving and report export')
