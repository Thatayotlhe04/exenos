import {preflight} from './preflight.mjs'
import {blockers,concerns,prepare} from './batch.mjs'
import {dashboard} from './dashboard.mjs'
import {labels} from './extract.mjs'
let state
function planQuery(){
 const tier=new URLSearchParams(location.search).get('plan')
 return ['Growth','Enterprise'].includes(tier)?'?plan='+tier:''
}
if($('auth')&&planQuery())for(const link of document.querySelectorAll('a[href="/login"],a[href="/signup"]'))link.href+=planQuery()
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('exenos-auth'):null
function signedIn(data){
 if(data?.recovery){
  const modal=document.createElement('dialog')
  modal.innerHTML='<h2>Save your recovery code</h2><p>This code lets you reset your password once. Save it in a password manager. It won’t appear again.</p><input readonly aria-label="Recovery code"><button class="btn solid">Open workspace</button>'
  document.body.append(modal)
  modal.querySelector('input').value=data.recovery
  modal.querySelector('input').onclick=e=>e.target.select()
  modal.querySelector('button').onclick=()=>modal.close()
  modal.onclose=()=>{modal.remove();signedIn()}
  channel?.postMessage('changed')
  modal.showModal()
  return
 }
 channel?.postMessage('changed');location.replace('/workspace'+planQuery())}
function $(id){return document.getElementById(id)}
const message=(node,text)=>{node.textContent=text;node.hidden=!text}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const money=n=>new Intl.NumberFormat('en-BW',{style:'currency',currency:'BWP',currencyDisplay:'code'}).format(n/100)
const resultSession=a=>!['invite','revoke','recovery','bindEmail'].includes(a)
async function request(action,data={}){
 const r=await fetch('/api/workspace',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Exenos':'workspace'},body:JSON.stringify({...data,action,guard:state?.guard})})
 if(r.status===401&&$('desk')&&resultSession(action)){location.replace('/login'+planQuery());throw Error('Sign in again.')}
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
  const r=await request($('auth').dataset.action,Object.fromEntries(data))
  $('auth').reset()
  signedIn(r)
 })
}
if($('joinMode')){
 const a=$('auth')
 let emailAvailable=false
 request('capabilities').then(r=>{
  emailAvailable=r.emailRecovery===true
  $('sendCode').hidden=!emailAvailable||a.dataset.action!=='reset'
 }).catch(()=>{})
 for(const mode of ['join','reset','login'])$(mode+'Mode').onclick=()=>{
  a.dataset.action=mode
  $('loginMode').hidden=mode==='login'
  $('codeLabel').hidden=mode==='login'
  a.elements.code.required=mode!=='login'
  $('sendCode').hidden=!emailAvailable||mode!=='reset'
  $('pwdLabel').textContent=mode==='login'?'Password':'New password'
  $('password').autocomplete=mode==='login'?'current-password':'new-password'
  $('password').value=a.elements.code.value=''
  a.querySelector('[type=submit]').textContent={join:'Join workspace',login:'Log in',reset:'Reset password'}[mode]
  $('loginHint').textContent={join:'Enter the ID and single-use invitation code from your workspace owner.',reset:emailAvailable?'Use your saved recovery code or request a code at your verified email.':'Use your saved one-time recovery code. Keep the replacement safe.',login:'Workspace creators sign in as owner.'}[mode]
  message(a.querySelector('[role=alert]'),'')
 }
 $('sendCode').onclick=async()=>{
  const {name,member}=Object.fromEntries(new FormData(a))
  try{await request('emailReset',{name,member});$('loginHint').textContent='If eligible, check your previously verified inbox. The code expires in 15 minutes.'}
  catch(e){message(a.querySelector('[role=alert]'),e.message)}
 }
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
 const {recovery,invite,...data}=s
 state=data
 $('billingBtn').hidden=!s.billingRef
 $('accessBtn').hidden=s.provisional||s.sample
 if(invite||recovery){
  $('keyTitle').textContent=invite?'Team invitation':'Save this recovery code'
  $('keyHelp').textContent=invite?'Give this code, the workspace and member IDs to the intended teammate over a secure channel. It expires in 24 hours. Choose Join a team on the login page.':'Keep this code in a password manager. It works once and replaces your old code.'
  $('keyText').value=invite||recovery
  $('keyText').onclick=e=>e.target.select()
  $('keyBox').onclose=()=>{$('keyText').value=''}
  $('keyBox').showModal()
 }
  clearTimeout(paint.timeout)
 paint.timeout=setTimeout(()=>location.replace('/login'+planQuery()),Math.max(1,s.expiry-Date.now()))
 $('who').textContent=s.name+(s.sample?'':' / '+s.actor+' · '+s.role)
 $('membership').textContent=s.plan==='Standard'?'Trial · '+s.remaining+' imports left'+(s.trialEnd?' · Ends '+new Date(s.trialEnd).toLocaleDateString('en-GB'):' · 14 days from first import'):s.plan+' · '+s.records.length+' of '+s.limit+' saved'
 if(s.quota)$('membership').textContent+=' · '+s.used+' of '+s.quota+' imports'
 $('provision').hidden=!s.provisional
 $('setupNote').textContent='Your private test workspace expires at '+new Date(s.expiry).toLocaleString()+'. Set a password before logging out to keep it.'
 $('identifier').value=s.name
 $('sampleNote').hidden=!s.sample
 const size=s.records.length
 dashboard(s.records,records=>{
  $('entries').innerHTML=records.map(x=>'<button class="entry" data-id="'+esc(x.id)+'"><span>'+esc(x.inputs.reference)+'<small>'+esc([x.inputs.site,x.inputs.period,x.followup?.at(-1)?.stage||x.evidence?.origin].filter(Boolean).join(' · '))+'</small></span><span>'+(x.inputs.closing==null?'—':money(x.inputs.closing))+'</span><span class="'+(x.review?'flag':'pass')+'">'+(x.approved?'Approved · ':x.reviewed?'Reviewed · ':'')+esc(x.outcome)+'</span><span>→</span></button>').join('')||'<p class="none">No matching documents.</p>'
 })
 $('empty').hidden=!!size
 $('overview').hidden=!size
 $('full').hidden=!!s.remaining||s.sample
 $('add').hidden=$('first').hidden=!s.remaining||s.sample||!['clerk','owner'].includes(s.role)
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
 '<h3>Energy charge</h3>'+(x.energyExpected===null?'<p>'+(v.tariff?'See BPC comparison below.':'No complete flat price supplied.')+'</p>':
 row(esc(v.kwh)+' kWh × P'+esc(v.rate),money(x.energyExpected))+row('Printed energy charge',money(v.energy))+info('Energy charge',x.energyDiff))+
 '<p class="notice">'+(x.review?'Confirm the figures, adjustments and payment dates against the original bill. ':'The supplied figures agree on the checks run. ')+'These checks can overlap. They do not verify the tariff or establish a refund.</p>'
 const amount=(label,k)=>v[k]!=null?row(label,money(v[k])):''
 const show=esc([v.site,v.period].filter(Boolean).join(' · '))
 $('details').insertAdjacentHTML('afterbegin','<p>'+show+'</p>')
 $('details').insertAdjacentHTML('beforeend',
  (v.uncertainty!=null?row('Range at ±'+esc(v.uncertainty)+' kWh',money(x.low)+' – '+money(x.high)):'')+
  (x.demandExpected!=null?'<h3>Demand arithmetic</h3>'+row(v.estimatedDemand?'Estimated peak / floor':'Supplied peak / floor',esc(v.peak)+' / '+esc(v.floor)+' '+esc(v.unit||'kVA'))+
   row('Rate per '+esc(v.unit||'kVA'),'P'+esc(v.demandRate))+row('Calculated demand',money(x.demandExpected))+amount('Printed demand','demand'):'')+
  (v.confirmed!=null||v.altRate!=null?'<h3>Other evidence and assumptions</h3>'+amount('Ledger payments','confirmed')+
   (v.altRate!=null?row('Energy at P'+esc(v.altRate)+'/kWh',money(x.alternative)):''):'')+
  (v.tariff?'<h3>BPC · '+esc(v.tariff)+'</h3>'+(x.bpc?
   '<p>Indicative comparison. Confirm class, tax basis, levy, contract terms and adjustments before raising a query.</p>'+
   (x.bpc.ruleId?row('Reference',esc(x.bpc.ruleId))+row('Reviewed through',esc(x.bpc.reviewThrough))+
    row('Service period',x.bpc.serviceBasis==='supplied-calendar-month'?'Full month supplied':'Full month assumed'):'')+
   '<a href="'+esc(x.bpc.source)+'" target="_blank" rel="noopener">View schedule · '+esc(x.bpc.edition)+' ↗</a>':
   '<p>No tariff comparison. See the reason in the findings below.</p>'+
   (x.bpcEvidence?'<a href="'+esc(x.bpcEvidence.source)+'" target="_blank" rel="noopener">Earlier reference · '+esc(x.bpcEvidence.ruleId)+' ↗</a>':'')):'')+
  '<h3>AXIOM findings</h3>'+x.findings.map(f=>'<section class="finding"><small class="'+(f.type==='Verified'?'pass':'flag')+'">'+esc(f.type)+'</small><b>'+esc(f.rule)+'</b><p>'+esc(f.note)+(f.amount!=null?' · '+money(f.amount):'')+'</p></section>').join('')+
  '<h3>PRISM source</h3><p>'+(x.evidence?esc(x.evidence.origin)+(x.evidence.page?' · Page '+x.evidence.page:'')+(x.evidence.sheet?' · Sheet '+x.evidence.sheet:'')+(x.evidence.line?' · Row '+x.evidence.line:'')+'<small class="fingerprint">SHA-256 · '+esc(x.evidence.hash)+'</small>':'Earlier import · No fingerprint')+'</p>'+
  (x.sources.length?'<p>Prior bills in scope · '+x.sources.map(o=>esc(o.reference)+' ('+esc(o.period)+(o.peak?' · '+esc(o.peak)+' '+esc(o.unit):'')+')').join(', ')+'</p>':'')+
  (x.decisions.length?'<h3>Review history</h3>'+x.decisions.map(d=>row((d.approved?'Approved':d.reviewed?'Reviewed':'Reopened')+' · '+esc(d.actor||'Earlier login'),new Date(d.time).toLocaleString())+(d.note?'<p>'+esc(d.note)+'</p>':'')).join('')+
   (x.decisions.at(-1).snapshot!==x.snapshot?'<p>Findings have changed since the last review.</p>':''):''))
 if(x.bpc?.floorActive)$('details').insertAdjacentHTML('beforeend',
  '<h3>Earlier peak in effect</h3>'+row('Peak month',esc(x.bpc.peakMonth))+row('Above measured demand cost',money(x.bpc.floorImpact))+
  '<p>This is the effect of the historical minimum on the reference charge. It is not a refund estimate.</p>')
 if(x.influences?.length)$('details').insertAdjacentHTML('beforeend','<h3>Demand references using this peak</h3>'+
  x.influences.map(r=>row(esc(r.period+' · '+r.reference),money(r.impact))).join(''))
 if(x.corrections?.length)$('details').insertAdjacentHTML('beforeend','<h3>Peak correction history</h3>'+
  x.corrections.map(c=>row(esc(c.previous+' → '+c.peak+' '+v.unit),esc(c.actor))+'<p>'+esc(c.reason)+' · '+esc(c.time.slice(0,10))+'</p>').join(''))
 if(v.peak&&v.tariff&&!state.sample&&!state.provisional&&state.role==='owner'&&!x.approved){
  $('details').insertAdjacentHTML('beforeend','<details class="decision"><summary>Correct measured peak</summary><p>Check the original before changing '+esc(v.peak+' '+v.unit)+'. The original reading stays in the record. Affected reports will require fresh review.</p><label>Correct reading in '+esc(v.unit)+'<input id="newPeak" inputmode="decimal" maxlength="14"></label><label>Reason<select id="peakReason"><option value="">Select a reason</option><option>Scan misread</option><option>Entry error</option><option>Revised reading</option></select></label><button id="peakSave" type="button" class="btn">Recalculate reports</button></details>')
  $('peakSave').onclick=async()=>{
   const peak=$('newPeak').value.trim(),reason=$('peakReason').value
   if(!peak||!reason)return message($('reportError'),'Provide a reading and a reason.')
   if(!confirm('Change '+v.peak+' to '+peak+' '+v.unit+' and recalculate affected reports?'))return
   try{
    const s=await request('correctPeak',{id:x.id,snapshot:x.snapshot,peak,reason})
    const changed=s.records.filter(r=>r.id!==x.id&&state.records.some(old=>old.id===r.id&&old.snapshot!==r.snapshot))
    paint(s);$('result').close()
    message($('timer'),'Corrected peak · '+changed.length+' related reports updated. '+changed.map(r=>r.inputs.period).join(', '))
   }catch(e){message($('reportError'),e.message)}
  }
 }
 const steps=x.followup||[],previous=steps.at(-1)
 if(!state.sample&&v.kind!=='quote'){
  const choices=({none:['Preparing'],Preparing:['Submitted','Closed'],Submitted:['Awaiting response','Credited','Closed'],'Awaiting response':['Submitted','Credited','Closed'],Closed:['Preparing'],Credited:['Preparing']})[previous?.stage||'none'].filter(i=>i!=='Credited'||state.role!=='reviewer')
  $('details').insertAdjacentHTML('beforeend','<h3>Supplier follow-up</h3>'+
   steps.map(t=>row(esc(t.stage)+' · '+esc(t.actor),new Date(t.time).toLocaleDateString())+'<p>'+esc(t.note)+(t.credit?' · Recorded credit '+money(t.credit):'')+'</p>').join('')+
   (previous&&previous.snapshot!==x.snapshot?'<p>Recheck this case against the updated evidence.</p>':'')+
   (state.role==='clerk'?'':'<details><summary>Record a follow-up</summary><p>Log actions taken outside EXENOS. Only record a credit after checking the supplier document. Use non-sensitive references.</p><label class="decision">Stage<select id="stage">'+choices.map(c=>'<option>'+c+'</option>').join('')+'</select></label><label class="decision">Action or evidence reference<input id="caseNote" maxlength="160"></label><label class="decision" id="creditWrap" hidden>Credit received (P)<input inputmode="decimal" id="creditValue"></label><button id="caseSave" class="btn">Record update</button></details>'))
  if($('stage')){
   $('stage').onchange=()=>$('creditWrap').hidden=$('stage').value!=='Credited'
   $('caseSave').onclick=async()=>{
    try{paint(await request('case',{id:x.id,snapshot:x.snapshot,version:previous?.time??null,stage:$('stage').value,note:$('caseNote').value,amount:$('creditValue').value}));$('result').close()}
    catch(e){message($('reportError'),e.message)}
   }
  }
 }
 const last=x.decisions.at(-1)
 const canReview=['owner','reviewer'].includes(state.role)&&!((state.actor===x.createdBy||state.actor===x.corrections?.at(-1)?.actor)&&state.team?.some(t=>t.role==='reviewer'&&t.status==='Active'))
 $('review').hidden=!canReview
 $('source').hidden=true
 $('remove').hidden=state.role!=='owner'||x.approved
 $('approve').hidden=!x.reviewed||x.approved||!['owner','manager'].includes(state.role)||[last?.actor,x.createdBy].includes(state.actor)||!last?.actor||last.actor===x.createdBy
 $('details').insertAdjacentHTML('beforeend','<p>Imported by '+esc(x.createdBy||'earlier login')+'. Approval records an internal decision only. No payment is sent.</p>'+(!canReview&&$('approve').hidden?'':'<label class="decision">Review note<input maxlength="320" id="decisionNote" placeholder="Evidence checked or follow-up needed"></label>'))
 $('query').hidden=v.kind==='quote'
 $('query').onclick=()=>{
  const notes=x.findings.filter(a=>a.type!=='Opportunity').map(a=>a.rule+' · '+a.type+' — '+a.note+(a.amount!=null?' '+money(a.amount):''))
  const text=['DRAFT · Check against original documents before sending','To the billing team','Please explain the following invoice calculation and provide supporting readings, applicable rates and adjustments.',v.reference,v.site,v.period,'Statement balance '+(v.closing==null?'unknown':money(v.closing)),'Reconstructed balance '+(x.expected==null?'unknown':money(x.expected)),...notes,x.bpc?.source??x.bpcEvidence?.source,...x.sources.map(o=>[o.reference,o.period,o.peak,o.unit].join(' ')),'Please confirm the billing period, demand history and tax treatment. This is a request for clarification.'].filter(Boolean).join('\\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='EXENOS-query.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('approve').onclick=async()=>{
  try{paint(await request('approve',{id:x.id,snapshot:x.snapshot,version:last.time,note:$('decisionNote').value}));$('result').close()}
  catch(e){message($('reportError'),e.message)}
 }
 $('review').textContent=x.reviewed?'Reopen':'Mark reviewed'
 $('review').onclick=async()=>{
  $('review').disabled=true
  try{paint(await request('review',{id:x.id,snapshot:x.snapshot,reviewed:!x.reviewed,version:last?.time??null,note:$('decisionNote').value}));$('result').close()}
  catch(e){message($('reportError'),e.message)}
  finally{$('review').disabled=false}
 }
 $('source').hidden=!x.ext||state.role!=='owner'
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
 $('accessBtn').onclick=()=>{
  $('identity').textContent=state.name+' / '+state.actor+' · '+state.role+(state.canRecover?' · Recovery code issued':' · Generate a recovery code now')+(state.emailVerified?' · Email verified':'')
  $('people').innerHTML=(state.team||[]).map(p=>row(esc(p.id),esc(p.role+' · '+p.status))).join('')
  $('operation').innerHTML='<option value="recovery">Replace my recovery code</option>'+(state.role==='owner'?'<option value="invite">Invite a member</option><option value="revoke">Remove a member</option>':'')+(state.mailEnabled?'<option value="bindEmail">Add recovery email</option><option value="verifyEmail">Verify email code</option>':'')
  $('operation').onchange()
  $('access').showModal()
 }
 $('operation').onchange=()=>{
  const op=$('operation').value
  for(const [id,visible] of Object.entries({memberFields:['invite','revoke'].includes(op),roleField:op==='invite',emailField:op==='bindEmail',verifyField:op==='verifyEmail',passField:op!=='verifyEmail'})){
   $(id).hidden=!visible
   $(id).querySelectorAll('input,select').forEach(i=>{i.disabled=!visible;i.required=visible})
  }
 }
 $('access').onclose=()=>$('manage').reset()
 busy($('manage'),async data=>{
  const payload=Object.fromEntries(data)
  if(payload.action==='revoke'&&!confirm('Permanently remove '+payload.member+' and revoke their sessions?'))return
  const response=await request(payload.action,payload)
  $('access').close();paint(response)
  if(payload.action==='bindEmail')message($('deskError'),'Check your email, then choose Verify email code under Team & security.')
 })
 
 const modal=$('inputDialog'),form=$('intake'),file=$('file'),fields=$('fields')
 let drafts=[],index=0,controller,started=0,reading=false,preview
 function hideEvidence(){
  preview?.abort()
  preview=null
  $('evidenceView')?.replaceChildren()
 }
 async function inspect(d,key,button){
  hideEvidence()
  const view=$('evidenceView')
  const c=preview=new AbortController()
  const heading=document.createElement('strong'),close=document.createElement('button')
  heading.textContent=labels[key]||key
  close.textContent='Hide source';close.type='button'
  close.onclick=()=>{hideEvidence();button.focus()}
  view.append(heading,close)
  button.closest('.sourceField').after(view)
  const spans=d.spans[key]
  try{
   const {evidenceCrop}=await import('./read.mjs')
   for(const span of spans.slice(0,4)){
    c.signal.throwIfAborted()
    const img=await evidenceCrop(d.original,span,c.signal)
    c.signal.throwIfAborted()
    const caption=document.createElement('p')
    caption.textContent=['Page '+span.page,span.pass,span.confidence!=null?'OCR score '+Math.round(span.confidence)+'/100':'',
     span.alternative?'Second read suggests '+span.alternative+'. Check the original.':''].filter(Boolean).join(' · ')
    img.setAttribute('aria-label','Original source for '+heading.textContent)
    view.append(caption,img)
   }
   if(spans.length>4)view.append('Additional matches in the original file.')
  }catch{
   if(!c.signal.aborted)view.append('Preview unavailable. Check the original file.')
  }
 }
 function refreshTabs(){
  const pages=$('pages')
  for(let i=pages.children.length;i<drafts.length;i++){
   const b=document.createElement('button')
   b.type='button';b.onclick=()=>render(i)
   pages.append(b)
  }
  Array.from(pages.children).forEach((b,i)=>b.setAttribute('aria-pressed',i===index))
 }
 function clear(){
  hideEvidence();controller?.abort();reading=false
  form.reset();$('queue').replaceChildren();drafts=[];index=0;fields.replaceChildren();$('pages').replaceChildren()
  $('drafts').hidden=$('save').hidden=true
  $('upload').hidden=false
  message($('progress'),'');message($('error'),'')
 }
 function open(){
  clear();started=performance.now()
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
 }
 function lock(){
  target.hidden=true
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  clear()
  state=null
 }
 channel?.addEventListener('message',()=>{lock();location.replace('/login'+planQuery())})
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
  try{await request('logout');lock();channel?.postMessage('changed');location.replace('/login'+planQuery())}
  catch(e){message($('deskError'),e.message)}
 }
 function updateButton(){
  const alerts=new Map(drafts.map(d=>[d,concerns(d,state.records,drafts)]))
  const needs=d=>blockers(d).length||alerts.get(d).some(t=>t.startsWith('Duplicate'))||(!d.checked&&alerts.get(d).length)
  const count=drafts.filter(d=>!d.skip).length
  const attention=drafts.filter(d=>!d.skip&&needs(d))
  const room=state.remaining
  $('save').disabled=reading||!count||count>room||!!attention.length
  $('save').textContent=reading?'Reading batch…':'Check and save '+count+' document'+(count===1?'':'s')
  message($('error'),count>room?'Select up to '+room+' documents.':'')
  $('queue').innerHTML='<b>'+count+' included · '+attention.length+' need attention</b><div class="batchbar">'+
   (attention.length?'<button type="button" id="nextIssue">Next issue →</button>':'')+
   (attention.length&&attention.length<count?'<button type="button" id="keepReady">Include ready only</button>':'')+
   (count<drafts.length?'<button type="button" id="allIn">Include all</button>':'')+'</div>'
  if($('nextIssue'))$('nextIssue').onclick=()=>render(drafts.indexOf(attention.find(d=>drafts.indexOf(d)>index)||attention[0]))
  if($('keepReady'))$('keepReady').onclick=()=>{attention.forEach(d=>d.skip=true);render(drafts.findIndex(d=>!d.skip))}
  if($('allIn'))$('allIn').onclick=()=>{drafts.forEach(d=>d.skip=false);render(index)}
  drafts.forEach((d,i)=>{
   const btn=$('pages').children[i]
   btn.textContent=(d.skip?'– ':needs(d)?'Check · ':'')+(d.row.reference||'Document '+(i+1))
   btn.classList.toggle('attention',!d.skip&&!!needs(d))
  })
  const current=drafts[index],problems=blockers(current),warnings=concerns(current,state.records,drafts)
  const hint=[problems.length?'Required · '+problems.map(k=>labels[k]).join(', '):'',...warnings].filter(Boolean)
  message($('attention'),hint.join(' · '))
  $('confirmDraft').hidden=warnings.some(t=>t.startsWith('Duplicate'))||!!problems.length||!warnings.length
  $('checked').checked=!!current.checked
  const bad=new Set(preflight(current.row).filter(x=>!x.ok).flatMap(x=>x.fields))
  fields.querySelectorAll('[data-field]').forEach(el=>{
   el.closest('label').classList.toggle('unclear',bad.has(el.dataset.field)||current.issues.includes(el.dataset.field))
  })
  const next=$('checkNext')
  next.hidden=warnings.some(t=>t.startsWith('Duplicate'))||!!problems.length||!warnings.length||current.skip||!!current.checked||!attention.some(x=>x!==current)
  next.onclick=()=>{
   current.checked=true
   render(drafts.indexOf(attention.find(d=>drafts.indexOf(d)>index)||attention.find(d=>d!==current)))
  }
 }
 function render(n){
  index=n
  const d=drafts[n],v=d.row
  $('upload').hidden=true
  $('drafts').hidden=$('save').hidden=false
  hideEvidence();refreshTabs()
  const s=d.source
  const notes=[d.weak?'Low image confidence. Check each amount or retake the photo.':s?.ocr?'Read from an image. Verify digits against the original.':'',
   d.formula?'Uses cached spreadsheet values. Recalculate the sheet before exporting.':'',
   d.issues.length?'Unclear fields · '+d.issues.map(k=>labels[k]||k).join(', '):''].filter(Boolean)
  const group=keys=>keys.map(k=>'<label class="'+(d.issues.includes(k)?'unclear':'')+'">'+labels[k]+(['charges','tax','reference'].includes(k)?' *':'')+
    '<input autocomplete="off" data-field="'+k+'" maxlength="'+(['reference','site'].includes(k)?48:18)+'" '+(k==='period'?'type="month"':!['reference','site'].includes(k)?'inputmode="decimal"':'')+' value="'+esc(v[k]??'')+'"></label>').join('')
  const quote=v.kind==='quote'
  fields.innerHTML='<p class="filename">'+esc(d.filename||'Manual entry')+(s?.line?' · Row '+s.line:'')+(s?.page?' · Page '+s.page+(d.endPage>s.page?'–'+d.endPage:''):'')+'</p>'+
   (drafts.length>1||reading?'<label class="include"><input type="checkbox" id="include" '+(!d.skip?'checked':'')+'>Include this document</label>':'')+
   '<label>Document type<select id="kind"><option value="invoice">Invoice</option><option value="quote" '+(quote?'selected':'')+'>Quotation · excluded from expenditure</option></select></label>'+
   (notes.length?'<p class="notice">'+esc(notes.join(' '))+'</p>':'')+
   '<p class="notice" id="attention"></p><label class="include" id="confirmDraft"><input id="checked" type="checkbox">I checked these exceptions against the source.</label>'+
   '<p>Review the figures in pula. Blank balances stay unknown. Enter 0 only when the document confirms it.</p>'+
   '<button id="checkNext" hidden type="button">I checked the source · Next exception →</button><section id="evidenceView" aria-live="polite"></section>'+
   '<fieldset>'+group(['reference','period','site','charges','tax','closing',...(quote?[]:['opening','payments','credits'])])+'</fieldset>'+
   (quote?'':'<fieldset><label>BPC comparison<select id="tariff"><option value="">Other / flat check</option>'+['small','medium','large','mining'].map((t,i)=>'<option value="'+t+'" '+(v.tariff===t?'selected':'')+'>'+['Small business · TOU 6','Medium business · TOU 7','Large business · TOU 8','Mining · TOU 8'][i]+'</option>').join('')+'</select></label>'+(v.tariff?'<label>Measured peak unit<select id="unit"><option value="">Confirm unit</option>'+['kVA','kW'].map(u=>'<option '+(v.unit===u?'selected':'')+'>'+u+'</option>').join('')+'</select></label>':'')+'</fieldset>'+
   (v.tariff?'<p>Enter the signed adjustments including VAT. Use zero only when the bill confirms none.</p>'+
    '<details '+(v.serviceStart||v.serviceEnd||d.detectedTerms?.length||v.estimatedDemand||v.specialTerms||d.issues.some(k=>['estimatedDemand','specialTerms','serviceStart','serviceEnd'].includes(k))?'open':'')+'><summary>Service dates and exceptions</summary>'+
    '<p>Include both dates as printed. Leaving both blank assumes a calendar month for historical comparisons. Partial months and special terms require review.</p>'+
    '<fieldset>'+['serviceStart','serviceEnd'].map(k=>'<label>'+labels[k]+'<input type="date" data-field="'+k+'" value="'+esc(v[k]??'')+'"></label>').join('')+'</fieldset>'+
    '<fieldset>'+['specialTerms','estimatedDemand'].map(k=>'<label>'+labels[k]+'<select id="'+k+'">'+
     '<option value="">Unspecified</option><option value="yes" '+(v[k]===true?'selected':'')+'>Yes</option>'+
     '<option value="no" '+(v[k]===false?'selected':'')+'>No</option></select></label>').join('')+'</fieldset></details>':'')+
   (drafts.length>1&&v.tariff?'<button id="applyClass" type="button">Apply class to unclassified bills</button>':''))+
   '<details '+(v.tariff||['kwh','rate','energy','peak','floor','demandRate','demand','altRate','confirmed','uncertainty'].some(k=>v[k])?'open':'')+'><summary>Energy, demand and reconciliation</summary><p>Enter components only for comparison. They never increase the bill total. Taxable base and VAT rate are optional evidence.</p><fieldset>'+group(v.tariff?['kwh','peak','adjustment','taxable','vatRate','confirmed','energy','rate','demand','floor','demandRate']:['kwh','rate','energy','uncertainty','peak','floor','demandRate','demand','altRate','taxable','vatRate',...(quote?[]:['confirmed'])])+'</fieldset></details>'
  if(d.original)for(const el of fields.querySelectorAll('[data-field],#tariff,#unit,#specialTerms,#estimatedDemand')){
   const key=el.dataset.field||el.id
   if(!d.spans?.[key]?.length)continue
   const b=document.createElement('button')
   b.type='button';b.className='sourceChip'
   b.textContent='View source'
   b.setAttribute('aria-label','View source for '+(labels[key]||key))
   b.onclick=()=>inspect(d,key,b)
   el.closest('label').before(b)
   const wrap=document.createElement('div')
   wrap.className='sourceField';b.before(wrap);wrap.append(b,el.closest('label'))
  }
  $('checked').onchange=e=>{d.checked=e.target.checked;updateButton()}
  $('kind').onchange=e=>{d.checked=false;v.kind=e.target.value;if(v.kind==='quote'){delete v.tariff;delete v.adjustment;delete v.confirmed}render(index)}
  if($('tariff'))$('tariff').onchange=e=>{v.tariff=e.target.value;d.checked=d.suggested=false;render(index)}
  if($('unit'))$('unit').onchange=e=>{v.unit=e.target.value;d.checked=false;updateButton()}
  for(const k of ['specialTerms','estimatedDemand'])if($(k))$(k).onchange=e=>{
   if(e.target.value==='')delete v[k]
   else v[k]=e.target.value==='yes'
   d.checked=false;updateButton()
  }
  if($('applyClass'))$('applyClass').onclick=()=>{
   if(!confirm('Apply this tariff class to all unclassified invoices in the batch? Check for mixed accounts first.'))return
   for(const t of drafts)if(!t.row.tariff&&t.row.kind!=='quote'&&!t.issues.includes('tariff')){t.row.tariff=v.tariff;t.checked=false}
   render(index)
  }
  if($('include'))$('include').onchange=e=>{d.skip=!e.target.checked;render(index)}
  fields.querySelectorAll('[data-field]').forEach(el=>el.oninput=()=>{
   const k=el.dataset.field
   if(el.type==='date'&&!el.value)delete v[k]
   else v[k]=el.value.trim()
   d.checked=false;updateButton()
  })
  updateButton()
 }
 async function read(files){
  if(reading||!files.length||state.sample||$('add').hidden)return
  open()
  const c=controller=new AbortController()
  reading=true
  let session
  const progress=t=>{if(!c.signal.aborted)message($('progress'),t)}
  $('upload').hidden=true
  try{
   if(files.length>50||files.reduce((n,f)=>n+f.size,0)>32*1024*1024)throw Error('Choose up to 50 files totalling 32 MiB.')
   const {readDocument,createReader}=await import('./read.mjs')
   c.signal.throwIfAborted();session=createReader(c.signal)
   const failed=[]
   for(const [i,f] of files.entries()){
    const notify=t=>progress((i+1)+' / '+files.length+' · '+f.name+' · '+t)
    notify('Reading locally…')
    let docs
    try{docs=await readDocument(f,notify,c.signal,session)}
    catch(e){
     if(c.signal.aborted)return
     failed.push(f.name+' — '+(e.name==='PasswordException'?'Unlock this PDF.':e.message||'Try another export.'))
     continue
    }
    c.signal.throwIfAborted()
    if(drafts.length+docs.length>50)throw Error('Split this batch into groups of 50 or fewer.')
    for(const d of docs){await prepare(d,state.records,state.name);c.signal.throwIfAborted()}
    const first=!drafts.length
    for(const old of drafts)if(old.checked&&concerns(old,state.records,[old,...docs]).some(t=>t.startsWith('Duplicate')))old.checked=false
    drafts.push(...docs)
    if(first)render(Math.max(0,drafts.findIndex(d=>blockers(d).length||concerns(d,state.records,drafts).length)))
    else {refreshTabs();updateButton()}
    if(i+1<files.length)await new Promise(resolve=>setTimeout(resolve,0))
   }
   c.signal.throwIfAborted()
   if(!drafts.length)throw Error(failed.join(' · ')||'No bills found.')
   progress(failed.length?'Files excluded from this batch · '+failed.join(' · '):'')
   reading=false;updateButton()
  }catch(e){
   if(c.signal.aborted)return
   clear();message($('error'),e.name==='PasswordException'?'Unlock the PDF before importing.':e.message||'Could not read this file. Try another export.')
  }finally{await session?.close()}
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
  if(reading||!drafts.length)throw Error('Wait for the batch to finish.')
  const items=drafts.filter(d=>!d.skip).map(({row,source})=>{
   const clean={...row}
   if(!clean.tariff)for(const k of ['serviceStart','serviceEnd','specialTerms','estimatedDemand'])delete clean[k]
   if(clean.kind==='quote')for(const k of ['payments','opening','credits','confirmed'])delete clean[k]
   return {row:clean,source}
  })
  if(items.length>state.remaining||!items.length)throw Error('Check the import allowance.')
  const pending=drafts.find(d=>!d.skip&&(blockers(d).length||!d.checked&&concerns(d,state.records,drafts).length))
  if(pending){render(drafts.indexOf(pending));throw Error('Resolve the highlighted issues first.')}
  const s=await request('create',{items})
  const elapsed=Math.ceil((performance.now()-started)/1000)
  message($('timer'),items.length+' saved · '+elapsed+' seconds from import to save · '+Math.round(elapsed/items.length)+' seconds per document. Compare with your usual spreadsheet process.')
  paint(s);modal.close()
  if(items.length===1)report(s.records[0])
 })
 $('billingBtn').onclick=()=>{
  if(!state.billingRef)return
  const plan=$('package'),packs=$('packCount')
  const selected=new URLSearchParams(location.search).get('plan')
  plan.value=['Growth','Enterprise'].includes(selected)?selected:state.plan==='Enterprise'?'Enterprise':'Growth'
  packs.value='0'
  $('usageLine').textContent=$('membership').textContent
  $('periodLine').textContent=state.renewAt?'Term ends '+new Date(state.renewAt).toLocaleDateString('en-GB')+'.':'Choose the next term for your workspace.'
  $('billRef').value=state.billingRef
  $('billRef').onclick=e=>e.target.select()
  function render(){
   const enterprise=plan.value==='Enterprise'
   $('packLabel').hidden=!enterprise
   const n=enterprise?Number(packs.value):0,total=(enterprise?7500:3000)+600*n
   $('billTotal').textContent='P'+total.toLocaleString('en-GB')+' before applicable taxes'
   for(const [id,title] of [['paypalRequest','PayPal invoice'],['quoteRequest','procurement quote']]){
    const body='Please prepare a '+title+' for EXENOS '+plan.value+'.\nOne month, '+n+' extra packs. Indicative price P'+total+'.\nBilling reference '+state.billingRef+'\nPlease confirm the amount, currency and service dates before payment.'
    $(id).href='mailto:tsenangthatayotlhe04@gmail.com?subject='+encodeURIComponent('EXENOS '+plan.value+' '+title)+'&body='+encodeURIComponent(body)
   }
  }
  plan.onchange=packs.onchange=render
  render()
  $('billingBox').showModal()
 }
 $('closeBill').onclick=()=>$('billingBox').close()
 request('list').then(s=>{
  paint(s)
  const choice=new URLSearchParams(location.search).get('plan')
  if(['Growth','Enterprise'].includes(choice)){
   if(s.billingRef)$('billingBtn').click()
   else message($('deskError'),'Billing is available to the owner after the workspace has a password.')
  }
 }).catch(e=>message($('loader'),e.message))
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 addEventListener('pagehide',lock)
}
