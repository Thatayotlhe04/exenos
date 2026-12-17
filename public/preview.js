// The same three statements drive all views. Amounts are stored in thebe.
(() => {
 const frame=document.querySelector('.viewer')
 if(!frame)return
 const rows=[
  {id:'NH-1204',site:'North Hotel',printed:138000000,charges:120000000,tax:12000000,opening:24000000,paid:24000000,kwh:600000},
  {id:'RP-1203',site:'River Park',printed:198000000,charges:180000000,tax:18000000,opening:40000000,paid:40000000,kwh:900000},
  {id:'LL-1202',site:'Lake Lodge',printed:72600000,charges:66000000,tax:6600000,opening:10000000,paid:10000000,kwh:330000}
 ]
 const amount=n=>'P'+(n/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
 rows.forEach(r=>{r.expected=r.charges+r.tax+r.opening-r.paid;r.diff=r.printed-r.expected})
 const tabs=[...frame.querySelectorAll('[data-view]')],board=frame.querySelector('.screen')
 const pause=frame.querySelector('.motion'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
 let selected=0,current=0,visible=false,playing=!reduce.matches,timer
 const status=r=>r.diff?'<span class="tag check">Review</span>':'<span class="tag ok">Matched</span>'
 const pair=(l,v,cls='')=>'<div class="figure '+cls+'"><span>'+l+'</span><b>'+v+'</b></div>'
 const printRow=(r,i)=>'<button class="previewRow" data-row="'+i+'"><span><b>'+r.site+'</b><small>'+r.id+'</small></span><span>'+amount(r.printed)+'</span><span>'+amount(r.expected)+'</span>'+status(r)+'<span>›</span></button>'
 function draw(v){
  current=v
  tabs.forEach((el,n)=>el.setAttribute('aria-pressed',String(n===v)))
  const r=rows[selected]
  const ledger=pair('Opening balance',amount(r.opening))+pair('Charges before tax',amount(r.charges))+pair('Tax',amount(r.tax))+pair('Payments','−'+amount(r.paid))+pair('Calculated balance',amount(r.expected),'total')
  const top='<div class="screenbar"><b><span class="miniMark"></span> Acacia Hotels</b><span>/</span> '+['Invoices','Balance check','Invoice report'][v]+'<small>Example workspace</small></div>'
  const table='<div class="book"><div class="sheetHead"><h3>Electricity invoices</h3><small>December 2026</small></div><div class="previewRow labels"><span>Site</span><span>Invoiced</span><span>Calculated</span><span>Status</span></div>'+rows.map(printRow).join('')+'</div>'
  const review='<div class="math"><div class="sheetHead"><h3>'+r.site+'</h3>'+status(r)+'</div>'+pair('Invoice total',amount(r.printed))+pair('Calculated balance',amount(r.expected))+pair('Difference',amount(r.diff),'total')+'<button class="inspect" data-open="1">Check the figures <span>→</span></button></div>'
  const calculation='<div class="book"><div class="sheetHead"><h3>'+r.site+' · '+r.id+'</h3><small>Balance check</small></div><div class="calcRows">'+ledger+'<small class="compactEnergy">Energy · '+r.kwh.toLocaleString('en-GB')+' kWh × P2.00 = '+amount(r.kwh*200)+'</small></div></div>'
  const check='<div class="math"><div class="sheetHead"><h3>Energy charge</h3><span class="tag ok">Matched</span></div>'+pair('Metered usage',r.kwh.toLocaleString('en-GB')+' kWh')+pair('Price per kWh','P2.00')+pair('Calculated charge',amount(r.kwh*200),'total')+'<button class="inspect" data-open="2">Read report <span>→</span></button></div>'
  const report='<div class="book"><div class="sheetHead"><h3>Invoice report · '+r.id+'</h3>'+status(r)+'</div><div class="verdict">'+(r.diff?'The bill is '+amount(r.diff)+' higher than expected.':'Both calculations match.')+'</div><p>'+(r.diff?'The energy charge matches. Check the payment date and any adjustments on the statement before querying the balance.':'The balance and energy charge agree with the figures supplied.')+'</p><button class="inspect" data-open="0">All invoices <span>→</span></button></div>'
  board.innerHTML=top+'<div class="sheets">'+[table+review,calculation+check,report+review][v]+'</div>'
  const tab=tabs[(v+1)%tabs.length]
  const arrow=document.createElement('div')
  arrow.className='ghost'
  arrow.setAttribute('aria-hidden','true')
  arrow.innerHTML='<svg viewBox="0 0 24 28"><path d="M2 2L21 16L12 17L8 25Z" fill="#222629" stroke="white" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  frame.querySelector('.ghost')?.remove()
  frame.querySelector('.switcher').append(arrow)
  arrow.style.left=tab.offsetLeft+tab.offsetWidth*.58+'px'
  frame.style.setProperty('--index',v)
  schedule()
 }
 function schedule(){
  clearTimeout(timer)
  frame.classList.toggle('running',playing&&visible&&!document.hidden)
  const pointer=frame.querySelector('.ghost')
  if(pointer)pointer.hidden=!playing||!visible||document.hidden
  pause.setAttribute('aria-label',playing?'Pause example':'Play example')
  pause.setAttribute('title',pause.getAttribute('aria-label'))
  pause.classList.toggle('paused',!playing)
  if(playing&&visible&&!document.hidden)timer=setTimeout(()=>draw((current+1)%3),5900)
 }
 tabs.forEach((tab,i)=>tab.onclick=()=>{playing=false;draw(i)})
 pause.onclick=()=>{playing=!playing;schedule()}
 board.onclick=e=>{
  const target=e.target.closest('button');if(!target)return
  playing=false
  if(target.hasAttribute('data-row'))selected=Number(target.dataset.row)
  draw(Number(target.dataset.open||1))
  tabs[current].focus({preventScroll:true})
 }
 frame.onfocusin=e=>{if(e.target!==pause&&e.target.matches(':focus-visible')){playing=false;schedule()}}
 reduce.addEventListener('change',()=>{playing=!reduce.matches;schedule()})
 document.addEventListener('visibilitychange',schedule)
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()},{threshold:.32}).observe(frame)
 draw(0)
})()
