import {readLabels,monthCSV,download} from './month.mjs'
// Keep credentials, one-time codes and unsaved edits out of the dashboard state.
export function settings({$,request,paint,state,billing,changed,left}){
 const modal=$('settings'),nav=$('settingsNav'),rows=$('settingRows'),form=$('settingForm')
 const fields=$('settingFields'),status=$('settingsStatus'),title=$('panelTitle')
 const panels={account:'Account',organisation:'Organisation',security:'Team & security',billing:'Billing',data:'Data controls'}
 let panel,action,previous,pending=false,origin,registerRevision
 function node(tag,text,parent){
  const n=document.createElement(tag)
  n.textContent=text
  parent.append(n)
  return n
 }
 function notice(text){
  status.hidden=!text
  status.textContent=text
 }
 function item(label,description,button,run,danger=false){
  const row=node('div','',rows)
  row.className='preference'
  const text=node('div','',row)
  node('strong',label,text)
  node('p',description,text)
  if(button){
   const b=node('button',button,row)
   b.type='button'
   b.onclick=()=>{origin=b;run()}
   if(danger)b.className='caution'
  }
 }
 function clear(){
  form.reset()
  fields.replaceChildren()
  form.hidden=true
  rows.hidden=false
  action=previous=undefined
  notice('')
 }
 function show(name,feedback=''){
  clear()
  panel=name
  const s=state(),owner=s.role==='owner'
  for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.panel===panel))
  rows.replaceChildren()
  title.textContent=panels[name]
  notice(feedback)
  const id=s.name+' / '+s.actor
  if(panel==='account'){
   item('Display name',s.displayName,'Edit name',()=>edit('renameMember'))
   item('Sign-in IDs',id+' · '+s.role)
   item('Password','Changing your password signs out your other devices and replaces your recovery code.','Change password',()=>edit('changePassword'))
  }else if(panel==='organisation'){
   item('Organisation name',s.organisation,owner?'Rename':null,()=>edit('renameOrganisation'))
   item('Workspace ID',s.name+' · This ID stays the same when the organisation is renamed.')
   item('Your role',owner?'Owner · Manage team access, billing and workspace data.':s.role+' · Your workspace owner manages team access and billing.')
  }else if(panel==='security'){
   const count=s.activeSessions-1
   item('Signed-in sessions',count?'This session and '+count+' other'+(count===1?'':'s')+'.':'Only this session is active.',count?'Sign out others':null,()=>edit('endOthers'))
   item('Recovery code',s.canRecover?'A single-use code has been issued.':'Create a code and keep it somewhere safe.',s.canRecover?'Replace code':'Create code',()=>edit('recovery'))
   item('Recovery email',s.mailEnabled?(s.emailVerified?'Verified · '+s.recoveryAddress:'No verified address yet.'):'Email delivery is unavailable. Keep your single-use recovery code safe.',s.mailEnabled?(s.emailVerified?'Change email':'Add email'):null,()=>edit('bindEmail'))
   if(s.mailEnabled)item('Email verification','Enter the code in the same session that requested it.','Verify code',()=>edit('verifyEmail'))
   if(owner){
    item('Team members','Each person signs in with a separate ID.','Invite member',()=>edit('invite'))
    for(const member of s.team){
     const active=member.status!=='Removed'&&member.role!=='owner'
     item(member.displayName||member.id,[member.displayName?member.id:'',member.role,member.status].filter(Boolean).join(' · '),
      active?'Remove':null,()=>edit('revoke',member.id),true)
    }
   }
  }else if(panel==='billing'){
   item(s.plan+' plan',s.remaining+' imports available · '+s.records.length+' of '+s.limit+' records saved')
   if(s.quota)item('Import usage',s.used+' of '+s.quota+' used this term')
   const end=s.renewAt||s.trialEnd
   if(end)item(end>Date.now()?'Term ends':'Term ended',new Date(end).toLocaleDateString('en-GB'))
   else if(s.plan==='Standard')item('Trial period','14 days from the first import.')
   item('Invoices and quotes',s.billingRef?'Review the monthly price and prepare a request. No automatic charges.':owner?'Billing requests are unavailable right now.':'Your workspace owner manages invoices and plan changes.',s.billingRef?'View options':null,billing)
  }else{
   if(owner){
    const versions=s.supplyRegisters||[],latest=versions.at(-1)
    item('Expected supplies',latest?'Last saved · '+latest.ids.length+' supplies from '+latest.period+' · Revision '+latest.revision:
     'Add the site IDs you expect to receive each month, including locations with no bills yet.',latest?'Edit register':'Add register',()=>edit('registerSupplies'))
    if(latest)item('Monthly reconciliation','Check missing bills and unmatched supplies. Export a spreadsheet and supporting evidence.','Check month',()=>edit('exportMonth'))
   }
   item('Saved reports',s.records.length+' records. '+(owner?'Download report data as JSON. Keep the download private. Originals are excluded.':'Contact the owner for a workspace export.'),owner?'Export reports':null,()=>edit('exportReports'))
   item('Document privacy','Originals you import stay on this device. Review the privacy policy for retention and legacy uploads.')
   node('a','Privacy policy',rows).href='/privacy'
   if(owner){
    item('Workspace closure','The sole owner cannot leave. To request closure, contact EXENOS without attaching invoices or passwords.')
    node('a','Request workspace closure',rows).href='mailto:tsenangthatayotlhe04@gmail.com?subject=EXENOS%20workspace%20closure'
   }else item('Leave organisation','All your sessions will end. Shared work and past decisions stay with the organisation.','Leave workspace',()=>edit('leave'),true)
  }
  $('settingsPanel').scrollTop=0
 }
 function input(label,name,type='text',auto='off',max=80){
  const field=node('input','',node('label',label,fields))
  field.name=name;field.type=type;field.autocomplete=auto
  field.required=true;field.maxLength=max
  if(type==='password')field.minLength=12
  return field
 }
 function edit(op,member){
  clear()
  action=op
  const s=state()
  const [heading,help,submit]={
   renameMember:['Edit display name','Your member ID stays '+s.actor+'.','Save name'],
   renameOrganisation:['Rename organisation','Sign-in IDs, invoices and plan stay the same.','Save name'],
   changePassword:['Change password','Use 12–128 characters. Save the new recovery code after this change.','Update password'],
   recovery:['New recovery code','This immediately invalidates your previous recovery code and pending verification codes.','Generate code'],
   endOthers:['Sign out other sessions','Only this session will remain. Pending email codes will expire.','Sign out others'],
   invite:['Invite a member','A single-use invitation expires in 24 hours. Reissuing an invitation replaces the previous code.','Create invitation'],
   revoke:['Remove '+member+'?','This permanently ends their access and reserves their ID. Shared records stay here.','Remove member'],
   leave:['Leave this workspace?','You will lose access on all devices. Your member ID cannot be reused. Type '+s.name+' to continue.','Leave workspace'],
   bindEmail:['Recovery email','Your current address stays in place until you verify the new one.','Send code'],
   verifyEmail:['Verify email','The one-time code expires in 15 minutes.','Verify address'],
   registerSupplies:['Expected supplies','Enter the complete list of workspace site IDs from the effective month. Later dated lists stay in effect. Do not use customer names or account numbers.','Save register'],
   exportMonth:['Monthly reconciliation','Use the register effective for this month. Quotes are excluded. Keep downloads private.','Check month'],
   exportReports:['Export reports','Anyone with this file can read its contents. Save it in an approved location.','Download JSON']
  }[op]
  $('formTitle').textContent=heading
  $('formHelp').textContent=help
  rows.hidden=true;form.hidden=false
  const error=form.querySelector('[role=alert]')
  error.hidden=true;error.textContent=''
  form.querySelector('[type=submit]').textContent=submit
  if(op==='renameMember'||op==='renameOrganisation'){
   previous=op==='renameMember'?s.displayName:s.organisation
   input(op==='renameMember'?'Display name':'Organisation name','label').value=previous
  }
  if(op==='registerSupplies'||op==='exportMonth'){
   const versions=s.supplyRegisters||[]
   registerRevision=versions.length
   const month=input(op==='exportMonth'?'Billing month':'Effective from','period','month')
   const latest=s.records.filter(r=>r.inputs.kind!=='quote').map(r=>r.inputs.period).filter(Boolean).sort().at(-1)
   month.value=latest||versions.at(-1)?.period||new Date().toISOString().slice(0,7)
   const hint=node('p','',fields)
   const current=()=>versions.reduce((v,x)=>x.period<=month.value&&(!v||x.period>=v.period)?x:v,null)
   function describe(){
    const v=current()
    hint.textContent=v?'Revision '+v.revision+' · '+v.ids.length+' expected from '+v.period:'No register for this month.'
   }
   month.onchange=describe
   describe()
   if(op==='registerSupplies'){
    const area=node('textarea','',node('label','Site IDs · one per line',fields))
    area.name='sites';area.rows=6;area.required=true;area.maxLength=32500
    area.placeholder='Depot 01\nDepot 02'
    area.value=current()?.ids.join('\n')||''
    let dirty=false
    area.oninput=()=>{dirty=true}
    month.onchange=()=>{
     describe()
     if(!dirty)area.value=current()?.ids.join('\n')||''
     else hint.textContent+=' Check the edited list before saving it for this month.'
    }
    const file=node('input','',node('label','Or import a one-column CSV headed supply_id',fields))
    file.type='file';file.accept='.csv,text/csv'
    file.onchange=async()=>{
     const source=file.files[0]
     if(!source)return
     try{
      if(source.size>40000)throw Error('Choose a CSV under 40 KB.')
      disable(true)
      const ids=readLabels(await source.text(),true)
      if(!ids.length||ids.length>650||ids.some(x=>!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(x)))throw Error('Check the CSV. Use one site ID per row and no blank lines.')
      area.value=ids.join('\n');dirty=true
      notice(ids.length+' site IDs loaded. Review the full list before saving.')
     }catch(e){notice(e.message)}
     finally{disable(false);file.value=''}
    }
   }
  }
  if(op==='invite'){
   const id=input('Member ID','member','text','off',40)
   id.minLength=3
   const select=node('select','',node('label','Role',fields))
   select.name='role'
   for(const [role,description] of [['clerk','Clerk · import bills'],['reviewer','Reviewer · check differences'],['manager','Manager · approve reviews']])
    node('option',description,select).value=role
  }
  if(op==='revoke')input('Member ID','member').value=member
  if(op==='revoke')fields.querySelector('input').readOnly=true
  if(op==='leave')input('Workspace ID','confirm').placeholder=s.name
  if(op==='bindEmail')input('New recovery email','email','email','email',254)
  if(op==='verifyEmail')input('Email verification code','code','text','one-time-code')
  else input('Current password','password','password','current-password',128)
  if(op==='changePassword'){
   input('New password','nextPassword','password','new-password',128)
   input('Confirm new password','repeat','password','new-password',128)
  }
  $('settingsPanel').scrollTop=0
  fields.querySelector('input:not([readonly])').focus()
 }
 function disable(flag){
  pending=flag
  for(const b of modal.querySelectorAll('button,input,select,textarea'))b.disabled=flag
 }
 form.onsubmit=async event=>{
  event.preventDefault()
  if(pending||!action)return
  const op=action,guard=state().guard,data=Object.fromEntries(new FormData(form))
  const error=form.querySelector('[role=alert]')
  error.hidden=true
  disable(true)
  notice('Saving…')
  try{
   if(op==='changePassword'&&data.repeat!==data.nextPassword)throw Error('The new passwords do not match.')
   delete data.repeat
   if(previous!==undefined)data.previous=previous
   if(op==='registerSupplies'||op==='exportMonth')data.revision=registerRevision
   if(op==='registerSupplies'){
    data.labels=readLabels(data.sites)
    delete data.sites
   }
   const response=await request(op,data)
   if(!state()||guard!==state().guard)return
   if(op==='leave'){left();return}
   if(op==='exportMonth'){
    clear()
    rows.replaceChildren()
    const {report,event,previousDigest}=response
    const {summary:c,period,register}=report
    const name='EXENOS-'+period+'-'+event.digest.slice(0,10)
    title.textContent='Reconciliation · '+period
    item(c.received+' of '+c.expected+' expected supplies received',c.missing+' missing · '+c.unregistered+' unregistered · '+c.unassigned+' without a site ID')
    item(c.invoicesWithFlags+' of '+c.invoiceCount+' invoices flagged',c.undatedExcluded+' undated invoices excluded across the workspace. Review flags before contacting a supplier.')
    const missing=report.cases.filter(x=>x.match==='Missing').map(x=>x.site)
    const unmatched=report.cases.filter(x=>['Unassigned','Unregistered'].includes(x.match)).map(x=>x.document.reference)
    if(unmatched.length)item('Check site IDs on these bills',unmatched.join(', '))
    if(missing.length)item('Missing invoices',missing.join(', '))
    item('Reconciliation spreadsheet','One row per invoice or gap. Amounts in BWP. Overlapping checks must not be added.','Download CSV',()=>download(name+'.csv','text/csv;charset=utf-8',monthCSV(response)))
    item('Evidence file','Revision '+register.revision+' · Amounts in thebe. Original files excluded.','Download JSON',()=>download(name+'.json','application/json',JSON.stringify(response,null,2)))
    if(previousDigest)notice(event.digest===previousDigest?'Same report as the previous export.':'This report differs from the previous export for this month.')
    item('Report digest',event.digest,'Back',()=>{show('data');title.focus()})
    $('settingsPanel').scrollTop=0
    title.focus()
    return
   }
   if(op==='exportReports'){
    download('EXENOS-reports.json','application/json',JSON.stringify(response))
   }else{
    paint(response)
    if(op==='changePassword')changed()
   }
   disable(false)
   show(panel,({registerSupplies:'Supply register saved.',changePassword:'Password updated.',verifyEmail:'Email verified.',endOthers:'Other sessions ended.',revoke:'Access removed.',exportReports:'Download prepared.',invite:'Invitation created.',recovery:'Recovery code replaced.'})[op]||'Changes saved.')
   if(op==='bindEmail'){edit('verifyEmail');notice('Check your inbox for the verification code.')}
   else if(!response.invite&&!response.recovery)title.focus()
  }catch(e){
   notice('')
   error.textContent=e.message;error.hidden=false
   error.focus()
  }finally{disable(false)}
 }
 $('cancelEdit').onclick=()=>{clear();origin?.focus()}
 nav.onclick=e=>{
  const button=e.target.closest('[data-panel]')
  if(button&&!pending){show(button.dataset.panel);title.focus()}
 }
 modal.oncancel=e=>{if(pending)e.preventDefault()}
 modal.onclose=()=>{clear();rows.replaceChildren();origin=null}
 return (name,quote=false)=>{
  if(!state()||state().provisional||state().sample)return
  show(name)
  modal.showModal()
  if(quote&&state().billingRef)billing()
 }
}
