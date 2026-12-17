import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {allowance} from '../lib/plans.mjs'
import {handler} from '../lib/workspace.mjs'
import {extract} from '../public/extract.mjs'
import {prepare} from '../public/batch.mjs'
const today=Date.now()
let term={term:'T1',tier:'Growth',starts_at:new Date(today-5000).toISOString(),ends_at:new Date(today+86400000).toISOString(),packs:0,revoked:false}
const u={records:Array(359),metered:{id:'T1',count:5}}
assert.equal(allowance(u,term).remaining,1)
assert.equal(allowance({...u,records:Array(360)},term).remaining,0)
for(const changes of [{revoked:true},{ends_at:new Date(today).toISOString()},{tier:'free'},{packs:1},{packs:-1},{starts_at:'invalid'}])assert.equal(allowance(u,{...term,...changes}).remaining,0)
const data=new Map()
const store={async read(k){return structuredClone(data.get(k))},async save(k,value,tag){assert.equal(data.get(k)?.tag,tag);data.set(k,{value:structuredClone(value),tag:(tag||0)+1})},async billing(){return {ref:'a'.repeat(64),term}}}
const api=handler(store)
let cookie,guard
async function call(action,body={},expected=200){
 const res={code:200,setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},status(v){this.code=v;return this},json(d){this.data=d}}
 await api({method:'POST',headers:{origin:'https://test',host:'test',cookie,'x-exenos':'workspace','content-type':'application/json'},body:{action,guard,...body}},res)
 assert.equal(res.code,expected,res.data.error)
 guard=res.data.guard||guard
 return res.data
}
const owner=await call('signup',{name:'paid-team',password:randomBytes(16).toString('hex')})
assert.equal(owner.plan,'Growth')
assert.equal(owner.remaining,60)
const batch=n=>Array.from({length:n},(_,i)=>({row:{reference:'Test-'+n+'-'+i,charges:'120',tax:'10'}}))
await call('create',{items:batch(50)})
await call('create',{items:batch(11),plan:'Enterprise',remaining:1000},402)
const full=await call('create',{items:batch(10)})
assert.equal(full.remaining,0)
assert.equal((await call('delete',{id:full.records[0].id})).remaining,0)
term.revoked=true
await call('create',{items:batch(1)},402)
term={...term,term:'T2',tier:'Enterprise',packs:1,revoked:false}
const next=await call('list')
assert.equal(next.remaining,200)
assert.equal(next.records.length,59)
assert.equal(next.limit,650)
for(let i=0;i<60;i++)await call('verifyEmail',{code:'wrong'},i<8?400:429)
console.log('Paid limits, renewal, revocation, rejected spoof, pack and throttle tests passed')
