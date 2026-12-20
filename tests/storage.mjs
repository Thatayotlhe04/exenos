import './engine.test.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {ledgerStore} from '../lib/store.mjs'
import {verify} from './api.test.mjs'
if(process.env.VERCEL || process.env.LEDGER_STORE || !process.env.TEST_LEDGER_STORE)throw Error('Use an isolated TEST_LEDGER_STORE outside the deployment environment')
const config=JSON.parse(process.env.TEST_LEDGER_STORE)
const scope=randomUUID()+'/'
const store=ledgerStore(config,scope)
const other=ledgerStore({...config,access:'0'.repeat(64)},scope)
const key='canary'
await store.save(key,{counter:1})
const a=await store.read(key)
assert.equal(a.value.counter,1)
assert.equal(await other.read(key),null)
await assert.rejects(()=>other.save('denied',{x:1}),/Store 40[13]/)
await store.save(key,{counter:2},a.tag)
await assert.rejects(()=>store.save(key,{counter:3},a.tag),e=>e.status===409)
assert.equal((await store.read(key)).value.counter,2)
console.log('RLS and version checks passed')
console.log(await verify(store))

assert.equal((await store.billing(key)).term,undefined)
