import {get,put,head,BlobPreconditionFailedError,BlobNotFoundError} from '@vercel/blob'
import {handler} from '../lib/workspace.mjs'
import {reject} from '../lib/check.mjs'

export const store={
 async read(key){
  const path=key+'.json'
  // Take the conditional token before reading so a racing edit fails closed.
  let metadata
  try{metadata=await head(path)}
  catch(e){if(e instanceof BlobNotFoundError)return null;throw e}
  if(!metadata.etag)throw Error('Conditional storage unavailable')
  const result=await get(path,{access:'private',useCache:false,headers:{'Accept-Encoding':'identity'}})
  if(!result)reject('Workspace changed. Refresh and try again.',409)
  return {value:await new Response(result.stream).json(),tag:metadata.etag}
 },
 async save(key,value,tag){
  const path=key+'.json'
  for(let attempt=0;;attempt++){
   try{return await put(path,JSON.stringify(value),{access:'private',contentType:'application/octet-stream',addRandomSuffix:false,
    allowOverwrite:!!tag,...(tag?{ifMatch:tag}:{})})}
   catch(e){
    if(e instanceof BlobPreconditionFailedError||/precondition failed|already exists/i.test(e.message)){
     const latest=await store.read(key)
     if(latest&&JSON.stringify(latest.value)===JSON.stringify(value))return
     reject('Workspace changed. Refresh and try again.',409)
    }
    if(attempt>=2||!/TooMany|Throttl|RateLimit|once per second/i.test(e.name+' '+e.message))throw e
    await new Promise(resolve=>setTimeout(resolve,1100*(attempt+1)))
   }
  }
 }
}
export default handler(store,JSON.parse(process.env.EXENOS_PLANS||'{}'))
