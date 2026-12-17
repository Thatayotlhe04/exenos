// End-to-end request handler verification against isolated, disposable keys.
import {randomUUID} from 'node:crypto'
import {del} from '@vercel/blob'
import {store} from '../api/workspace.js'
import {verify} from './api.test.mjs'
if(!process.env.BLOB_READ_WRITE_TOKEN)throw Error('Private store missing')
process.env.EXENOS_BUILD_TEST='1'
const root='tests/'+randomUUID()+'/'
const targets=new Set()
try{
 console.log(await verify({
  read:key=>store.read(root+key),
  save(key,value,tag){targets.add(root+key+'.json'); return store.save(root+key,value,tag)}
 }))
}finally{
 if(targets.size)await del([...targets])
}
