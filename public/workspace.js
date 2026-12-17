const $=id=>document.getElementById(id)
const message=(node,text)=>{node.textContent=text;node.hidden=!text}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const money=n=>new Intl.NumberFormat('en-BW',{style:'currency',currency:'BWP',currencyDisplay:'code'}).format(n/100)
async function request(action,data={}){
 const r=await fetch('/api/workspace',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Exenos':'workspace'},body:JSON.stringify({...data,action})})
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
  location.replace('/workspace')
 })
}
if($('sample'))$('sample').onclick=async e=>{
 const btn=e.currentTarget
 btn.disabled=true
 btn.textContent='Opening workspace…'
 try{await request('sample');location.replace('/workspace')}
 catch(err){message($('auth').querySelector('[role=alert]'),err.message)}
 finally{btn.disabled=false;btn.textContent='Open hotel workspace →'}
}
let state
const target=$('desk')
function row(name,value){return '<div class="pair"><span>'+name+'</span><b>'+value+'</b></div>'}
function paint(s){
 state=s
 clearTimeout(paint.timeout)
 paint.timeout=setTimeout(()=>location.replace('/login'),Math.max(1,s.expiry-Date.now()))
 $('who').textContent=s.name
 $('membership').textContent=s.plan+' · '+s.records.length+' of '+s.limit+' saved'
 $('upload').hidden=s.sample
 message($('sampleNote'),s.sample?'Fictional hotel portfolio · Use sample figures only. This session ends at '+new Date(s.expiry).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+' or when you log out. Open North Hotel’s December bill to see the P60,000 difference.':'')
 const size=s.records.length
 $('summary').textContent=size?size+' saved · '+s.records.filter(x=>x.review&&!x.reviewed).length+' need review':'No invoices yet'
 $('entries').innerHTML=s.records.map(x=>'<button class="entry" data-id="'+x.id+'"><span>'+esc(x.inputs.reference)+'<small>'+esc(x.inputs.site?x.inputs.site+' · '+x.inputs.period:x.time.slice(0,10))+' · '+(x.ext||x.evidence?.origin||'Manual entry').toUpperCase()+'</small></span><span>'+money(x.inputs.closing)+'</span><span class="'+(x.review?'flag':'pass')+'">'+(x.reviewed?'Reviewed · ':'')+esc(x.outcome)+'</span><span>→</span></button>').join('')
 $('empty').hidden=!!size
 $('full').hidden=size<s.limit
 $('add').hidden=size>=s.limit
 $('table').hidden=!size
 $('loader').hidden=true
 target.hidden=false
}
function report(x){
 const v=x.inputs
 $('ref').textContent=v.reference
 const info=(name,diff)=>'<p class="'+(diff?'flag':'pass')+'">'+name+(diff?' is '+money(Math.abs(diff))+(diff>0?' above':' below')+' the calculation.':' matches the calculation.')+'</p>'
 const amounts=[['Opening balance','opening'],['Charges before tax','charges'],['Tax','tax'],['Less credits','credits'],['Less payments','payments']]
 $('details').innerHTML='<small>INVOICE CHECK &nbsp; / &nbsp; '+x.time.slice(0,10)+'</small><h3>Account balance</h3>'+
 amounts.map(([a,b])=>row(a,money(v[b]))).join('')+
 row('Calculated balance',money(x.expected))+row('Printed balance',money(v.closing))+info('Printed balance',x.balanceDiff)+
 '<h3>Energy charge</h3>'+(x.energyExpected===null?'<p>Not checked. No usage and rate were supplied.</p>':
 row(esc(v.kwh)+' kWh × P'+esc(v.rate),money(x.energyExpected))+row('Printed energy charge',money(v.energy))+info('Energy charge',x.energyDiff))+
 '<p class="notice">'+(x.review?'Confirm the figures, adjustments and payment dates against the original bill. ':'The supplied figures agree on the checks run. ')+'These checks can overlap. They do not verify the tariff or establish a refund.</p>'
 const amount=(label,k)=>v[k]!=null?row(label,money(v[k])):''
 const show=v.site?esc(v.site)+' · '+esc(v.period):'Invoice'
 $('details').insertAdjacentHTML('afterbegin','<p>'+show+'</p>')
 $('details').insertAdjacentHTML('beforeend',
  (v.uncertainty!=null?row('Range at ±'+esc(v.uncertainty)+' kWh',money(x.low)+' – '+money(x.high)):'')+
  (v.peak!=null?'<h3>Demand charge</h3>'+row('Measured peak / floor',esc(v.peak)+' / '+esc(v.floor)+' kVA')+
   row('Rate per kVA','P'+esc(v.demandRate))+row('Calculated demand',money(x.demandExpected))+amount('Printed demand','demand'):'')+
  (v.confirmed!=null||v.altRate!=null?'<h3>Other evidence and assumptions</h3>'+amount('Ledger payments','confirmed')+
   (v.altRate!=null?row('Energy at P'+esc(v.altRate)+'/kWh',money(x.alternative)):''):'')+
  '<h3>AXIOM findings</h3>'+x.findings.map(f=>'<section class="finding"><small class="'+(f.type==='Verified'?'pass':'flag')+'">'+esc(f.type)+'</small><b>'+esc(f.rule)+'</b><p>'+esc(f.note)+(f.amount!=null?' · '+money(f.amount):'')+'</p></section>').join('')+
  '<h3>PRISM source</h3><p>'+(x.evidence?esc(x.evidence.origin)+(x.evidence.line?' · Row '+x.evidence.line:'')+'<small class="fingerprint">SHA-256 · '+esc(x.evidence.hash)+'</small>':'Earlier import · No fingerprint')+'</p>'+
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
  if(!confirm('Delete this invoice check and any stored source file? This cannot be undone.'))return
  try{paint(await request('delete',{id:x.id}));$('result').close()}
  catch(e){message($('reportError'),e.message)}
 }
 message($('reportError'),'')
 $('result').showModal()
 $('result').scrollTop=0
}
if(target){
 const form=$('intake'),file=$('file')
 function reset(){
  form.reset();form.querySelector("details").open=false;$('figures').disabled=$('figures').hidden=false
  $('save').textContent='Check and save'
  message($('fileNote'),'');message($('error'),'')
 }
 $('entries').onclick=e=>{
  const b=e.target.closest('[data-id]')
  if(b)report(state.records.find(r=>r.id===b.dataset.id))
 }
 $('add').onclick=()=>{reset();$('inputDialog').showModal();$('inputDialog').scrollTop=0}
 document.querySelectorAll('dialog [data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
 $('print').onclick=()=>window.print()
 $('exit').onclick=async()=>{
  try{await request('logout');location.replace('/login')}
  catch(e){message($('deskError'),e.message)}
 }
 file.onchange=()=>{
  const f=file.files[0],csv=f&&/\.csv$/i.test(f.name)
  $('figures').disabled=$('figures').hidden=!!csv
  $('save').textContent=csv?'Import and check':'Check and save'
  message($('fileNote'),!f?'':csv?'All rows are checked together. Each row uses one saved invoice.':'Enter the amounts below. The attachment is kept as evidence and is not read automatically.')
 }
 busy(form,async data=>{
  const f=file.files[0]
  let attachment
  if(f){
   if(f.size>1048576||!f.size)throw Error('Choose a non-empty file up to 1 MiB.')
   const ext=f.name.split('.').pop().toLowerCase().replace(/^jpeg$/,'jpg')
   const encoded=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=()=>reject(Error('Could not read the selected file.'))
    reader.readAsDataURL(f)
   })
   attachment={ext,data:encoded}
  }
  const s=await request('create',{row:Object.fromEntries(data),file:attachment})
  paint(s);$('inputDialog').close();reset()
  if(attachment?.ext!=='csv'||s.records.filter(x=>x.time===s.records[0].time).length===1)report(s.records[0])
 })
 request('list').then(paint).catch(e=>message($('loader'),e.message))
 addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
 addEventListener('pagehide',()=>{target.hidden=true;document.querySelectorAll('dialog[open]').forEach(d=>d.close());reset()})
}
