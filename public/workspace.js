import {dashboard} from './dashboard.mjs'
import {labels} from './extract.mjs'
let state
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('exenos-auth'):null
function signedIn(){channel?.postMessage('changed');location.replace('/workspace')}
const $=id=>document.getElementById(id)
const message=(node,text)=>{node.textContent=text;node.hidden=!text}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const money=n=>new Intl.NumberFormat('en-BW',{style:'currency',currency:'BWP',currencyDisplay:'code'}).format(n/100)
async function request(action,data={}){
 const r=await fetch('/api/workspace',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Exenos':'workspace'},body:JSON.stringify({...data,action,guard:state?.guard})})
 if(r.status===401&&$('desk')){location.replace('/login');throw Error('Sign in again.')}
 const result=await r.json().catch(()=>({error:'Service unavailable. Try again shortly.'}))
 if(!r.ok||result.error)throw Error(result.error||'Unable to save. Check the fields and try again.')
 return result
}
function busy(form,fn){
 form.onsubmit=async e=>{
  e.preventDefault()
  const button=form.querySelector('[type=submit]'),label=button.textContent
  if(button.disabled)return
  button.disabled=true
  button.textContent='Please wait…'
  const status=form.querySelector('[role=alert]')
  message(status,'')
  try{await fn(new FormData(form))}
  catch(err){message(status,err.message);status.focus()}
  finally{button.disabled=false;button.textContent=label}
 }
}
if($('auth')){
 busy($('auth'),async data=>{
  await request($('auth').dataset.action,{name:data.get('name'),password:data.get('password')})
  signedIn()
 })
}
if($('sample'))$('sample').onclick=async e=>{
 const btn=e.currentTarget
 btn.disabled=true
 btn.textContent='Opening workspace…'
 try{await request('sample');signedIn()}
 catch(err){message($('auth').querySelector('[role=alert]'),err.message)}
 finally{btn.disabled=false;btn.textContent='Open hotel workspace →'}
}
const target=$('desk')
function row(name,value){return '<div class="pair"><span>'+name+'</span><b>'+value+'</b></div>'}
function paint(s){
 state=s
 clearTimeout(paint.timeout)
 paint.timeout=setTimeout(()=>location.replace('/login'),Math.max(1,s.expiry-Date.now()))
 $('who').textContent=s.name
 $('membership').textContent=s.plan+' · '+s.records.length+' of '+s.limit+' saved'
 $('provision').hidden=!s.provisional
 $('setupNote').textContent='Your private test workspace expires at '+new Date(s.expiry).toLocaleString()+'. Set a password before logging out to keep it.'
 $('identifier').value=s.name
 $('sampleNote').hidden=!s.sample
 const size=s.records.length
 dashboard(s.records,records=>{
  $('entries').innerHTML=records.map(x=>'<button class="entry" data-id="'+esc(x.id)+'"><span>'+esc(x.inputs.reference)+'<small>'+esc([x.inputs.site,x.inputs.period,x.evidence?.origin].filter(Boolean).join(' · '))+'</small></span><span>'+(x.inputs.closing==null?'—':money(x.inputs.closing))+'</span><span class="'+(x.review?'flag':'pass')+'">'+(x.reviewed?'Reviewed · ':'')+esc(x.outcome)+'</span><span>→</span></button>').join('')||'<p class="none">No matching documents.</p>'
 })
 $('empty').hidden=!!size
 $('overview').hidden=!size
 $('full').hidden=size<s.limit||s.sample
 $('add').hidden=size>=s.limit||s.sample
 $('loader').hidden=true
 target.hidden=false
}
function report(x){
 const v=x.inputs
 $('ref').textContent=v.reference
 const info=(name,diff)=>'<p class="'+(diff?'flag':'pass')+'">'+name+(diff?' is '+money(Math.abs(diff))+(diff>0?' above':' below')+' the calculation.':' matches the calculation.')+'</p>'
 const amounts=v.kind==="quote"?[["Subtotal","charges"],["Tax","tax"]]:[['Opening balance','opening'],['Charges before tax','charges'],['Tax','tax'],['Less credits','credits'],['Less payments','payments']]
 $('details').innerHTML='<small>'+ (v.kind==='quote'?'QUOTATION':'INVOICE')+' &nbsp; / &nbsp; '+x.time.slice(0,10)+'</small><h3>'+(v.kind==='quote'?'Quoted total':'Account balance')+'</h3>'+
 amounts.map(([a,b])=>row(a,v[b]==null?'Unknown':money(v[b]))).join('')+
 (x.expected==null?row('Printed balance',v.closing==null?'Unknown':money(v.closing))+'<p>Balance unchecked. Some statement fields are missing.</p>':row('Calculated total',money(x.expected))+row('Printed total',money(v.closing))+info('Printed total',x.balanceDiff))+
 '<h3>Energy charge</h3>'+(x.energyExpected===null?'<p>Not checked. No usage and rate were supplied.</p>':
 row(esc(v.kwh)+' kWh × P'+esc(v.rate),money(x.energyExpected))+row('Printed energy charge',money(v.energy))+info('Energy charge',x.energyDiff))+
 '<p class="notice">'+(x.review?'Confirm the figures, adjustments and payment dates against the original bill. ':'The supplied figures agree on the checks run. ')+'These checks can overlap. They do not verify the tariff or establish a refund.</p>'
 const amount=(label,k)=>v[k]!=null?row(label,money(v[k])):''
 const show=esc([v.site,v.period].filter(Boolean).join(' · '))
 $('details').insertAdjacentHTML('afterbegin','<p>'+show+'</p>')
 $('details').insertAdjacentHTML('beforeend',
  (v.uncertainty!=null?row('Range at ±'+esc(v.uncertainty)+' kWh',money(x.low)+' – '+money(x.high)):'')+
  (v.peak!=null?'<h3>Demand charge</h3>'+row('Measured peak / floor',esc(v.peak)+' / '+esc(v.floor)+' kVA')+
   row('Rate per kVA','P'+esc(v.demandRate))+row('Calculated demand',money(x.demandExpected))+amount('Printed demand','demand'):'')+
  (v.confirmed!=null||v.altRate!=null?'<h3>Other evidence and assumptions</h3>'+amount('Ledger payments','confirmed')+
   (v.altRate!=null?row('Energy at P'+esc(v.altRate)+'/kWh',money(x.alternative)):''):'')+
  '<h3>AXIOM findings</h3>'+x.findings.map(f=>'<section class="finding"><small class="'+(f.type==='Verified'?'pass':'flag')+'">'+esc(f.type)+'</small><b>'+esc(f.rule)+'</b><p>'+esc(f.note)+(f.amount!=null?' · '+money(f.amount):'')+'</p></section>').join('')+
  '<h3>PRISM source</h3><p>'+(x.evidence?esc(x.evidence.origin)+(x.evidence.page?' · Page '+x.evidence.page:'')+(x.evidence.sheet?' · Sheet '+x.evidence.sheet:'')+(x.evidence.line?' · Row '+x.evidence.line:'')+'<small class="fingerprint">SHA-256 · '+esc(x.evidence.hash)+'</small>':'Earlier import · No fingerprint')+'</p>'+
  (x.sources.length?'<p>Prior bills in scope · '+x.sources.map(o=>esc(o.reference)+' ('+esc(o.period)+')').join(', ')+'</p>':'')+
  (x.decisions.length?'<h3>Review history</h3>'+x.decisions.map(d=>row(d.reviewed?'Reviewed':'Reopened',new Date(d.time).toLocaleString())).join('')+
   (x.decisions.at(-1).snapshot!==x.snapshot?'<p>Findings have changed since the last review.</p>':''):''))
 $('review').textContent=x.reviewed?'Reopen':'Mark reviewed'
 $('review').onclick=async()=>{
  $('review').disabled=true
  try{paint(await request('review',{id:x.id,snapshot:x.snapshot,reviewed:!x.reviewed}));$('result').close()}
  catch(e){message($('reportError'),e.message)}
  finally{$('review').disabled=false}
 }
 $('source').hidden=!x.ext
 $('source').onclick=async()=>{
  try{
   const file=await request('source',{id:x.id})
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.data),s=>s.charCodeAt(0))],{type:'application/octet-stream'}))
   a.download='source-'+x.id+'.'+file.ext
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){message($('reportError'),e.message)}
 }
 $('remove').onclick=async()=>{
  if(!confirm('Delete this document and its review history? This cannot be undone.'))return
  try{paint(await request('delete',{id:x.id}));$('result').close()}
  catch(e){message($('reportError'),e.message)}
 }
 message($('reportError'),'')
 $('result').showModal()
 $('result').scrollTop=0
}
if($('personal'))$('personal').onclick=async e=>{
 const b=e.currentTarget
 b.disabled=true
 try{await request('private');signedIn()}
 catch(err){message($('deskError')||$('auth').querySelector('[role=alert]'),err.message)}
 finally{b.disabled=false}
}
if(target){
 const modal=$('inputDialog'),form=$('intake'),file=$('file'),fields=$('fields')
 let drafts=[],index=0,controller
 function clear(){
  controller?.abort()
  form.reset();drafts=[];index=0;fields.replaceChildren();$('pages').replaceChildren()
  $('drafts').hidden=$('save').hidden=true
  $('upload').hidden=false
  message($('progress'),'');message($('error'),'')
 }
 function open(){
  clear()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
 }
 function lock(){
  target.hidden=true
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  clear()
  state=null
 }
 channel?.addEventListener('message',()=>{lock();location.replace('/login')})
 $('register').onclick=()=>$('setup').showModal()
 busy($('secure'),async data=>{
  const s=await request('secure',{password:data.get('password')})
  $('secure').reset();$('setup').close();paint(s)
  channel?.postMessage('changed')
 })
 $('setup').onclose=()=>$('secure').reset()
 $('entries').onclick=e=>{
  const b=e.target.closest('[data-id]')
  if(b)report(state.records.find(r=>r.id===b.dataset.id))
 }
 $('add').onclick=$('first').onclick=open
 document.querySelectorAll('dialog [data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
 $('print').onclick=()=>window.print()
 $('exit').onclick=async()=>{
  if(state.provisional&&!confirm('This test workspace will be cleared. Cancel and set a password to keep it.'))return
  try{await request('logout');lock();channel?.postMessage('changed');location.replace('/login')}
  catch(e){message($('deskError'),e.message)}
 }
 function updateButton(){
  const count=drafts.filter(d=>!d.skip).length
  $('save').disabled=!count||count>state.limit-state.records.length
  $('save').textContent='Check and save '+count+' document'+(count===1?'':'s')
  message($('error'),count>state.limit-state.records.length?'Select up to '+(state.limit-state.records.length)+' documents for the remaining space.':'')
 }
 function render(n){
  index=n
  const d=drafts[n],v=d.row
  $('upload').hidden=true
  $('drafts').hidden=$('save').hidden=false
  $('pages').replaceChildren(...drafts.map((item,i)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=(item.skip?'– ':'')+(item.row.reference||'Document '+(i+1))
   b.setAttribute('aria-pressed',i===n)
   b.onclick=()=>render(i)
   return b
  }))
  const s=d.source
  const notes=[d.weak?'Low image confidence. Check each amount or retake the photo.':s?.ocr?'Read from an image. Verify digits against the original.':'',
   d.formula?'Uses cached spreadsheet values. Recalculate the sheet before exporting.':'',
   d.issues.length?'Unclear fields · '+d.issues.map(k=>labels[k]||k).join(', '):''].filter(Boolean)
  const group=keys=>keys.map(k=>'<label class="'+(d.issues.includes(k)?'unclear':'')+'">'+labels[k]+(['charges','tax','reference'].includes(k)?' *':'')+
    '<input autocomplete="off" data-field="'+k+'" maxlength="'+(['reference','site'].includes(k)?48:18)+'" '+(k==='period'?'type="month"':!['reference','site'].includes(k)?'inputmode="decimal"':'')+' value="'+esc(v[k]??'')+'"></label>').join('')
  const quote=v.kind==='quote'
  fields.innerHTML='<p class="filename">'+esc(d.filename||'Manual entry')+(s?.line?' · Row '+s.line:'')+(s?.page?' · Page '+s.page:'')+'</p>'+
   (drafts.length>1?'<label class="include"><input type="checkbox" id="include" '+(!d.skip?'checked':'')+'>Include this document</label>':'')+
   '<label>Document type<select id="kind"><option value="invoice">Invoice</option><option value="quote" '+(quote?'selected':'')+'>Quotation · excluded from expenditure</option></select></label>'+
   (notes.length?'<p class="notice">'+esc(notes.join(' '))+'</p>':'')+
   '<p>Review the figures in pula. Blank balances stay unknown. Enter 0 only when the document confirms it.</p>'+
   '<fieldset>'+group(['reference','period','site','charges','tax','closing',...(quote?[]:['opening','payments','credits'])])+'</fieldset>'+
   '<details '+(['kwh','rate','energy','peak','floor','demandRate','demand','altRate','confirmed','uncertainty'].some(k=>v[k])?'open':'')+'><summary>Energy, demand and reconciliation</summary><p>Use complete groups for flat energy (usage, price, charge) and demand (peak, floor, rate, charge). Only apply a floor where your contract specifies it.</p><fieldset>'+group(['kwh','rate','energy','uncertainty','peak','floor','demandRate','demand','altRate',...(quote?[]:['confirmed'])])+'</fieldset></details>'
  $('kind').onchange=e=>{v.kind=e.target.value;render(index)}
  if($('include'))$('include').onchange=e=>{d.skip=!e.target.checked;render(index)}
  fields.querySelectorAll('[data-field]').forEach(el=>el.oninput=()=>{v[el.dataset.field]=el.value.trim()})
  updateButton()
 }
 async function read(files){
  if(!files.length||state.sample)return
  open()
  const c=controller=new AbortController()
  const progress=t=>{if(!c.signal.aborted)message($('progress'),t)}
  $('upload').hidden=true
  try{
   if(files.length>20||files.reduce((n,f)=>n+f.size,0)>32*1024*1024)throw Error('Choose up to 20 files totalling 32 MiB.')
   const {readDocument}=await import('./read.mjs')
   for(const [i,f] of files.entries()){
    const notify=t=>progress((i+1)+' / '+files.length+' · '+f.name+' · '+t)
    notify('Reading locally…')
    const docs=await readDocument(f,notify,c.signal)
    c.signal.throwIfAborted()
    drafts.push(...docs)
    if(drafts.length>50)throw Error('Split this batch into groups of 50 or fewer.')
   }
   progress('');render(0)
  }catch(e){
   if(c.signal.aborted)return
   clear();message($('error'),e.name==='PasswordException'?'Unlock the PDF before importing.':e.message||'Could not read this file. Try another export.')
  }
 }
 $('manual').onclick=()=>{drafts=[{row:{},issues:[]}];render(0)}
 $('cancelBatch').onclick=clear
 modal.onclose=clear
 for(const input of [file,$('camera')])input.onchange=()=>read([...input.files])
 for(const drop of [$('zone'),$('first'),$('add')]){
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragging')}
  drop.ondragleave=()=>drop.classList.remove('dragging')
  drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragging');read([...e.dataTransfer.files])}
 }
 busy(form,async()=>{
  const items=drafts.filter(d=>!d.skip).map(({row,source})=>{
   const clean={...row}
   if(clean.kind==='quote')for(const k of ['payments','opening','credits','confirmed'])delete clean[k]
   return {row:clean,source}
  })
  for(const [i,item] of items.entries()){
   const v=item.row,required=['reference','charges','tax']
   if(v.kind==='quote')required.push('closing')
   for(const keys of [['kwh','rate','energy'],['peak','floor','demandRate','demand']])if(keys.some(k=>v[k]))required.push(...keys)
   const missing=required.filter(k=>!v[k])
   if(missing.length){
    render(drafts.indexOf(drafts.filter(d=>!d.skip)[i]))
    throw Error('Check '+missing.map(k=>labels[k]).join(', ')+'. Complete optional groups or clear them to skip.')
   }
  }
  const s=await request('create',{items})
  paint(s);modal.close()
  if(items.length===1)report(s.records[0])
 })
 request('list').then(paint).catch(e=>message($('loader'),e.message))
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 addEventListener('pagehide',lock)
}
