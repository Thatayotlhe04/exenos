const fmt=new Intl.NumberFormat('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
const pula=n=>'P'+fmt.format(n/100)
const $=id=>document.getElementById(id)
const site=r=>r.inputs.site?.trim().replace(/ +/g,' ').toUpperCase()
const month=p=>new Date(p+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'})
const offset=(period,n)=>{
 const d=new Date(period+'-01T00:00:00Z')
 d.setUTCMonth(d.getUTCMonth()+n)
 return d.toISOString().slice(0,7)
}
export function portfolio(records,count=0,location=''){
 const invoices=records.filter(r=>r.inputs.kind!=='quote'&&(!location||site(r)===location))
 const dates=invoices.map(r=>r.inputs.period).filter(Boolean).sort()
 const end=dates.at(-1)
 const start=count&&end?offset(end,1-count):null
 const scoped=start?invoices.filter(r=>r.inputs.period>=start):invoices
 const months=new Map(),parts=[0,0,0,0]
 let total=0,unsplit=0
 for(const {inputs:v} of scoped){
  const gross=v.charges+v.tax
  total+=gross
  if(v.period)months.set(v.period,(months.get(v.period)||0)+gross)
  const e=v.energy||0,d=v.demand||0
  if(e+d<=v.charges){parts[0]+=e;parts[1]+=d;parts[2]+=v.charges-e-d}
  else {parts[2]+=v.charges;unsplit++}
  parts[3]+=v.tax
 }
 if(!Number.isSafeInteger(total))throw Error('Select a smaller spending period.')
 const periods=[]
 if(end)for(let i=0;i<(count||12);i++){
  const key=offset(end,-i)
  if(!count&&key<dates[0])break
  periods.unshift({key,total:months.get(key)})
 }
 return {scoped,total,parts,periods,unsplit,undated:scoped.filter(r=>!r.inputs.period).length}
}
export function dashboard(records,show){
 const choices=new Map(records.filter(r=>r.inputs.site&&r.inputs.kind!=='quote').map(r=>[site(r),r.inputs.site]))
 const select=$('siteFilter'),previous=select.value
 select.replaceChildren(new Option('All sites',''),...[...choices].map(([k,n])=>new Option(n,k)))
 if(choices.has(previous))select.value=previous
 let selected='',mode='all'
 const redraw=()=>{
  const location=select.value,count=Number($('months').value)
  const {total,scoped,parts,periods,undated,unsplit}=portfolio(records,count,location)
  const quotes=records.filter(r=>r.inputs.kind==='quote'&&(!location||site(r)===location))
  const filtered=selected?scoped.filter(r=>r.inputs.period===selected):scoped
  const display=mode==='cases'?filtered.filter(r=>r.followup?.length&&!['Closed','Credited'].includes(r.followup.at(-1).stage)):mode==='approval'?filtered.filter(r=>r.reviewed&&!r.approved):mode==='quotes'?quotes:mode==='review'?filtered.filter(x=>x.review&&!x.reviewed):filtered
  show(display)
  $('totalSpend').textContent=pula(total)
  $('billCount').textContent=scoped.length+' invoice'+(scoped.length===1?'':'s')+' · including tax'
  $('pending').textContent=filtered.filter(r=>r.review&&!r.reviewed).length
  $('quotes').textContent=quotes.length
  $('allCount').textContent=filtered.length
  $('context').textContent=mode==='quotes'?'All dates · Excluded from spending':selected?month(selected)+' · Select the bar again to clear':''
  for(const b of document.querySelectorAll('[data-mode]')){
   b.setAttribute('aria-pressed',b.dataset.mode===mode)
   b.onclick=()=>{mode=b.dataset.mode;if(mode==='quotes')selected='';redraw()}
  }
  const max=Math.max(1,...periods.map(p=>p.total||0))
  const describe=p=>month(p.key)+' · '+(p.total==null?'No bill':pula(p.total))
  const status=$('chartNote')
  const reset=()=>{status.textContent=selected?describe(periods.find(p=>p.key===selected)):periods.length?
   (undated?undated+' undated in total only. ':'')+(count?'Through '+month(periods.at(-1).key):'Latest 12 months or fewer'):'Add a billing month to plot spending.'}
  reset()
  $('plot').replaceChildren(...periods.map(p=>{
   const b=document.createElement('button')
   b.type='button'
   b.disabled=p.total==null
   b.setAttribute('aria-label',describe(p))
   b.setAttribute('aria-pressed',selected===p.key)
   b.title=describe(p)
   const bar=document.createElement('i'),label=document.createElement('span')
   label.textContent=month(p.key).slice(0,3)
   bar.style.height=(p.total==null?0:Math.max(1,94*p.total/max))+'%'
   b.append(bar,label)
   b.onfocus=b.onpointerenter=()=>{status.textContent=describe(p)}
   b.onblur=b.onpointerleave=reset
   b.onclick=()=>{selected=selected===p.key?'':p.key;mode='all';redraw();$('plot').children[periods.indexOf(p)].focus({preventScroll:true})}
   return b
  }))
  $('allocation').replaceChildren()
  $('legend').replaceChildren()
  parts.forEach((num,i)=>{
   if(num===0&&total>0)return
   const bar=document.createElement('i')
   bar.className='part'+i
   bar.style.width=(total?100*num/total:0)+'%'
   $('allocation').append(bar)
   const line=document.createElement('div'),name=document.createElement('span'),value=document.createElement('b')
   name.className=bar.className
   name.textContent=['Energy','Demand','Other / unsplit','Tax'][i]
   value.textContent=pula(num)
   line.append(name,value)
   $('legend').append(line)
  })
  $('allocationNote').textContent=unsplit?'Conflicting splits are in Other / unsplit.':'Excludes prior balances, credits and payments.'
 }
 select.onchange=$('months').onchange=()=>{selected='';redraw()}
 redraw()
}
