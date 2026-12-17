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
let state
const target=$('desk')
function row(name,value){return '<div class="pair"><span>'+name+'</span><b>'+value+'</b></div>'}
function paint(s){
 state=s
 $('who').textContent=s.name
 $('membership').textContent=s.plan+' · '+s.records.length+' of '+s.limit+' saved'
 const size=s.records.length
 $('summary').textContent=size?size+' saved · '+s.records.filter(x=>x.review).length+' need review':'No invoices yet'
 $('entries').innerHTML=s.records.map(x=>'<button class="entry" data-id="'+x.id+'"><span>'+esc(x.inputs.reference)+'<small>'+x.time.slice(0,10)+' · '+(x.ext||'Manual entry').toUpperCase()+'</small></span><span>'+money(x.inputs.closing)+'</span><span class="'+(x.review?'flag':'pass')+'">'+(x.review?'Review':'Matched')+'</span><span>→</span></button>').join('')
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
  form.reset();$('figures').disabled=$('figures').hidden=false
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
