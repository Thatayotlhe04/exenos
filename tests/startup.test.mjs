import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// Load the actual browser module with only elements present on each page.
// No network calls, credentials or production accounts are used.
const original = new Map(['document','location','fetch','BroadcastChannel','addEventListener'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
try {
 globalThis.BroadcastChannel=undefined
 globalThis.addEventListener=()=>{}
 for(const page of ['workspace','signup','login']){
  const html=readFileSync(new URL('../public/'+page+'.html', import.meta.url),'utf8')
  for(const plan of ['Growth','Enterprise','Other']){
   const ids=new Map([...html.matchAll(/ id="([^"]+)"/g)].map(([,id])=>[id,{}]))
   const links=[...html.matchAll(/href="(\/(?:login|signup))"/g)].map(([,href])=>({href}))
   let destination, action
   globalThis.document={getElementById:id=>ids.get(id),querySelectorAll:q=>q.includes('href')?links:[]}
   globalThis.location={search:'?plan='+plan,replace:url=>destination=url}
   globalThis.fetch=async (url,opts)=>{
    action=JSON.parse(opts.body).action
    return {status:action==='list'?401:200,ok:action==='capabilities',json:async()=>({emailRecovery:false})}
   }
   await import('../public/workspace.js?'+page+plan)
   await new Promise(resolve=>setImmediate(resolve))
   const suffix=plan==='Other'?'':'?plan='+plan
   if(page==='workspace'){
    assert.equal(action,'list')
    assert.equal(destination,'/login'+suffix)
   }else{
    assert.equal(typeof ids.get('auth').onsubmit,'function')
    assert(links.some(link=>link.href===(page==='login'?'/signup':'/login')+suffix))
    if(page==='login')assert.equal(ids.get('sendCode').hidden,true)
   }
  }
 }
}finally{
 for(const [k,d] of original)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]
}
console.log('Login, signup and workspace startup passed for both plans and unknown input')
