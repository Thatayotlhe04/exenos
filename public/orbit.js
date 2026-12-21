'use strict'
// Static study reader. Neither a session nor any enterprise records are required.
const studies = [
  {name:'ORBIT Rods', title:'Cable reconstruction', params:'879,372', method:'wide', unit:'mm',
   summary:'How accurately can ORBIT recover missing markers on a moving cable?',
   groups:['DLO5 · 12 markers','DLO3 · 12 markers','DLO1 · 13 markers'],
   note:'Mean camera-space RMSD includes rejected proposals. A joint success needs a valid result, position error below 9.8073 mm and frame error below 10°. Windows from one specimen are correlated.',
   limit:'Each evaluation split contains one physical specimen. The marker positions describe a centerline and cannot identify material twist.'},
  {name:'ORBIT Spatial',title:'Hand trajectories',params:'88,157',method:'beam',unit:'native',
   summary:'Compare verified completions of missing segments in phase-labelled hand motion.',
   groups:['Recording b1 · 16 nodes','Recording c1 · 16 nodes','Recording c3 · 28 nodes'],
   note:'Errors are measured on verified outputs in native sensor units. Accurate completions meet both the position and orientation thresholds in the audit. Validity uses all input windows, including refusals.',
   limit:'The recordings do not establish a physical distance scale. A verified trajectory can still miss the reference orientation.'},
  {name:'ORBIT 10M',title:'Racing circuits',params:'10,000,000',method:'large',unit:'m',
   summary:'Explore gap completion on planar racing lines with known track-width bands.',
   groups:['Hockenheim, Melbourne, Spielberg','Brands Hatch, Montreal, Norisring','Moscow Raceway, Sepang, Zandvoort'],
   note:'Kept RMSD pools hidden nodes in verified completions and uses visible anchors for alignment. Validity divides verified curves by all inputs. Node coverage has its own denominator.',
   limit:'These are smooth planar centerlines. Passing the geometry checks does not prove that the missing section was recovered exactly.'},
  {name:'ORBIT 01',title:'Synthetic chains',params:'84,567',method:'learned',unit:'steps',
   summary:'Compare learned ranking with a solver-only control under matched iteration limits.',
   groups:['24 frames · validation',null,'40 frames · stress'],
   note:'A pass means all synthetic checks succeeded. Mean solver iterations exclude neural computation. There is no separate held-out partition in this comparison.',
   limit:'The first unprojected sample passed zero cases on both splits. Of 960 historical proposals, 119 passed and 57 distinct inputs were retained.'}
]
const icons={
 nav:'M3 4h18v16H3z M9 4v16',close:'M6 6l12 12M18 6 6 18',
 plot:'M3 4v16h18M6 15l5-6 4 3 6-8',table:'M3 4h18v16H3z M3 10h18M3 15h18M10 4v16',
 wave:'M2 15C6-5 9 30 14 10S18 23 22 9',spatial:'M3 17 8 5l9 4 4 9-11 2zM8 5l2 15 7-11M3 17l14-8',
 circuit:'M6 5h11q6 0 4 6l-2 6q-1 5-6 1l-3-4H6a4.5 4.5 0 0 1 0-9Z',
 cube:'M12 2 2 7v10l10 5 10-5V7z M2 7l10 5 10-5M12 12v10',
 file:'M5 3h10l4 4v14H5z M14 3v6h5M8 12h8M8 16h5',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 external:'M6 18 18 6M8 6h10v10',send:'M12 20V4m-7 7 7-7 7 7',
 orbit:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 19C-3 13 18 1 22 5S6 23 2 19Z',
 tune:'M3 7h6m4 0h8M3 17h10m4 0h4M9 4v6h4V4zM13 14v6h4v-6z', reset:'M3 5v6h6M4 10a8.2 8.2 0 1 1 1 7'
}
const $=id=>document.getElementById(id)
const all=sel=>[...document.querySelectorAll(sel)]
const label=s=>({q3:'Q3',learned:'ORBIT + solver',fixed:'Solver only',velocity_projected:'Velocity + projection'}[s] || (s.charAt(0).toUpperCase()+s.slice(1)).replaceAll('_',' '))
const splits=['Validation','Held out','Stress']
const views={studio:'Studio',table:'Method table',sources:'Study notes'}
const n=v=>v.toLocaleString('en-US')
const percent=(a,b)=>b?(a*100/b).toFixed(2)+'%':'—'
const ratio=r=>percent(r[3],r[5])
const study=()=>studies[state.study]
const rows=()=>orbitRecords.results[state.study][state.split]
const row=()=>rows().find(r=>r[0]===state.method)
const digits=()=>[2,5,5,2][state.study]
const value=r=>r[1].toFixed(digits())
const source=()=> 'https://github.com/Thatayotlhe04/exenos/blob/'+orbitRecords.sources[state.study]
const isWide=()=>state.study===0 && state.method==='wide'
const isJoint=p=>p[5]==='OK' && p[3]<9.8073169 && p[4]<10
const initial=i=>({study:i,split:i===3?0:1,method:studies[i].method,view:'studio',chart:i===0?'cloud':'bars',metric:1,gap:0,point:0})
let state=initial(0), historyItems=[], subset=[], coords=[], observer
function chooseStudy(i){
  state=initial(i)
  refresh(true)
}
function chooseMethod(method){
  state.method=method
  state.gap=0
  if(!isWide())state.chart='bars'
  refresh()
}
function changeSplit(i){
  if(!orbitRecords.results[state.study][i].length)return
  Object.assign(state,{split:i,gap:0,point:0})
  refresh()
}
function text(id,content){$(id).textContent=content}
function pressed(el,yes){el.setAttribute('aria-pressed',String(yes))}
function options(list,id){return list.map(([k,name])=>'<option value="'+k+'"'+(k===id?' selected':'')+'>'+name+'</option>').join('')}
function stat(key,number,unit=''){return '<div class="stat"><span>'+key+'</span><b>'+number+'<em>'+unit+'</em></b></div>'}
function line(k,v){return '<div><dt>'+k+'</dt><dd>'+v+'</dd></div>'}
function summary(r){
  const last=state.study===0?['Joint success',percent(r[6],r[5])]:
    state.study===1?['Accurate / kept',percent(r[6],r[3])]:
    state.study===2?['Valid nodes',percent(...r[6].split('/').map(Number))]:
    ['Cases passed',r[3]+' / '+r[5]]
  return stat(state.study===3?'Mean iterations':'Position RMSD',value(r),study().unit)+stat('Valid / all',ratio(r))+stat(...last)
}
function refresh(top=false){
  observer?.disconnect()
  $('response').hidden=true
  if(top){
    $('content').scrollTop=0
    $('inspector').scrollTop=0
  }
  const s=study(),r=row(),v=state.view
  all('[data-study]').forEach(b=>pressed(b,+b.dataset.study===state.study))
  all('[data-view]').forEach(b=>pressed(b,b.dataset.view===v))
  all('[data-split]').forEach(b=>{
    b.hidden=!orbitRecords.results[state.study][+b.dataset.split].length
    pressed(b,+b.dataset.split===state.split)
  })
  text('current',views[v])
  text('edition',s.name+'   /   '+splits[state.split]+'   ·   '+n(r[5])+' '+(state.study===3?'cases':'windows'))
  text('heading',s.title)
  text('summary',s.summary)
  text('modelName',s.name+' · '+label(s.method))
  text('parameters',s.params+' parameters')
  text('population',s.groups[state.split])
  $('method').innerHTML=options(rows().map(m=>[m[0],label(m[0])]),r[0])
  $('stats').innerHTML=summary(r)
  $('audit').href=source()
  text('revision','21 Dec 2026 · '+orbitRecords.sources[state.study].slice(0,7))
  const cloud=v==='studio'&&state.chart==='cloud'&&isWide()
  $('filters').replaceChildren()
  if(cloud){
    const g=[...new Set(orbitRecords.windows[state.split].map(p=>p[2]))].sort()
    $('filters').innerHTML='<label class="field" for="gap">Missing markers<select id="gap">'+options([[0,'All gap lengths'],...g.map(a=>[a,a+' marker'+(a>1?'s':'')])],state.gap)+'</select><small>Filters the plot only. Totals cover the full split.</small></label>'
    $('gap').onchange=e=>{state.gap=+e.target.value;state.point=0;refresh();$('gap').focus()}
  }
  $('detail').innerHTML='<h2>'+label(r[0])+' · '+splits[state.split]+'</h2><dl>'+line('All inputs',n(r[5]))+
    ([1,2].includes(state.study)?line('Admitted',n(r[4])):'')+line('Valid',n(r[3]))+line('Without output',n(r[5]-r[3]))+
    (r[2]!==null?line('Frame error',r[2].toFixed(2)+'°'):'')+'</dl>'
  if(v==='sources')renderSources()
  else if(v==='table')renderTable()
  else renderChart(cloud)
  const questions=['Compare splits',state.study===3?'Solver only':'Best RMSD',cloud?'Window 42':'What counts as valid?','Limitations']
  $('hints').innerHTML=questions.map(q=>'<button>'+q+'</button>').join('')
}
function renderSources(){
  const s=study()
  $('surface').innerHTML='<section class="card notes"><h2>How to read the results</h2><p>'+s.note+'</p><h2>Limits</h2><p>'+s.limit+'</p><h2>Evidence</h2><p>Frozen on 21 December 2026. The model card describes the reference method, '+label(s.method)+'. Other methods in the comparison may differ in size. All calculations use the archived results.</p><a target="_blank" rel="noreferrer noopener" href="'+source()+'">View the pinned report ↗</a></section>'
}
function renderTable(){
  const extra=['Joint / all','Accurate / kept','Valid nodes',''][state.study]
  const head=['Method',state.study===3?'Iterations':'RMSD · '+study().unit,...(state.study===3?[]:['Frame °']),'Valid / all',extra].filter(Boolean)
  $('surface').innerHTML='<div class="card sheet"><table aria-label="Method comparison"><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows().map(r=>
    '<tr class="'+(r===row()?'chosen':'')+'"><td><button data-method="'+r[0]+'" aria-pressed="'+(r===row())+'">'+label(r[0])+'</button></td><td>'+value(r)+'</td>'+
    (r[2]===null?'':'<td>'+r[2].toFixed(2)+'</td>')+'<td>'+r[3]+'/'+r[5]+'</td>'+(extra?'<td>'+r[6]+(state.study<2?'/'+r[state.study===0?5:3]:'')+'</td>':'')+'</tr>').join('')+'</tbody></table></div><p class="note">'+study().note+'</p>'
}
function renderChart(cloud){
  const mode=state.study===0?'<div class="mode"><button data-chart="cloud" aria-pressed="'+cloud+'">Wide scatter</button><button data-chart="bars" aria-pressed="'+!cloud+'">Methods</button></div>':''
  const header='<section class="card"><div class="cardhead"><h2>'+(cloud?'Position vs. frame error':'Method comparison')+'</h2>'+mode+'</div>'
  if(!cloud){
    const metrics=[[1,state.study===3?'Solver iterations':'Position RMSD ('+study().unit+')'],[3,'Valid / all (%)']]
    if(state.study!==3)metrics.push([2,'Frame error (°)'])
    $('filters').innerHTML='<label class="field" for="metric">Chart metric<select id="metric">'+options(metrics,state.metric)+'</select></label>'
    $('metric').onchange=e=>{state.metric=+e.target.value;refresh();$('metric').focus()}
    const size=r=>state.metric===3?r[3]*100/r[5]:r[state.metric]
    const max=state.metric===3?100:Math.max(...rows().map(size),0.00001)
    const bars=rows().map(r=>'<button data-method="'+r[0]+'" class="bar" aria-pressed="'+(r===row())+'"><span>'+label(r[0])+'</span><svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none"><rect width="'+size(r)*100/max+'" height="10"/></svg><span>'+(state.metric===1?value(r):state.metric===2?r[2].toFixed(2):ratio(r))+'</span></button>').join('')
    $('surface').innerHTML=header+'<div class="bars"><small>'+metrics.find(m=>m[0]===state.metric)[1]+' · '+(state.metric===3?'higher':'lower')+' is better</small>'+bars+'</div></section><p class="note">'+study().note+'</p>'
    return
  }
  subset=orbitRecords.windows[state.split].map((p,i)=>({p,i})).filter(x=>!state.gap||x.p[2]===state.gap)
  state.point=Math.min(state.point,subset.length-1)
  $('surface').innerHTML=header+'<div class="plot"><canvas id="cloud" tabindex="0" role="img" aria-label="Window errors, RMSD in millimetres against angle in degrees. Select points or use arrow keys."></canvas></div><div class="legend"><span><i class="dot pass"></i>Joint success</span><span><i class="dot"></i>Valid, above limit</span><span><i class="dot fail"></i>Rejected</span><small>'+n(subset.length)+' windows</small></div></section><p class="note" id="readout"></p>'
  $('detail').innerHTML='<h2>Selected window</h2><div id="windowData"></div><input type="range" id="point" aria-label="Selected window within filter" min="0" max="'+(subset.length-1)+'"><small>Pick a point or use the arrow keys to inspect a window.</small>'
  $('point').oninput=e=>selectPoint(+e.target.value)
  const c=$('cloud')
  c.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();selectPoint(state.point+(e.key==='ArrowLeft'?-1:1))}
  }
  c.onclick=e=>{
    const box=c.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top
    let best=Infinity,index=0
    coords.forEach(([px,py],i)=>{const d=(px-x)**2+(py-y)**2;if(d<best){best=d;index=i}})
    selectPoint(index)
  }
  selectPoint(state.point)
  observer=new ResizeObserver(()=>{if(c.isConnected)draw(c)})
  observer.observe(c)
}
function selectPoint(index){
  state.point=Math.min(Math.max(0,index),subset.length-1)
  const {p,i}=subset[state.point]
  const verdict=p[5]!=='OK'?'Rejected · '+p[5]:isJoint(p)?'Joint success':'Valid, above limit'
  $('point').value=state.point
  text('readout','Window '+i+'   ·   '+p[2]+' missing   ·   '+p[3].toFixed(2)+' mm   ·   '+p[4].toFixed(2)+'°   ·   '+verdict)
  $('windowData').innerHTML='<dl>'+line('Window ID',i)+line('Block / tick',p[0]+' / '+p[1])+line('Position RMSD',p[3].toFixed(3)+' mm')+line('Frame error',p[4].toFixed(3)+'°')+line('Verdict',verdict)+'</dl>'
  draw($('cloud'))
}
function draw(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ctx=canvas.getContext('2d'),scale=Math.min(3,window.devicePixelRatio||1)
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);ctx.scale(scale,scale)
  const left=46,bottom=h-38,top=15,right=w-14
  const dx=Math.ceil(Math.max(12,...subset.map(x=>x.p[3]))/5),dy=Math.ceil(Math.max(11,...subset.map(x=>x.p[4]))/4)
  const X=x=>left+x/(dx*5)*(right-left),Y=y=>bottom-y/(dy*4)*(bottom-top)
  const tx=X(9.8073169),ty=Y(10)
  const wash=ctx.createLinearGradient(left,bottom,tx,ty)
  wash.addColorStop(0,'#5fdec516');wash.addColorStop(1,'#5fdec508')
  ctx.fillStyle=wash;ctx.fillRect(left,ty,tx-left,bottom-ty)
  function path(x,y,a,b,c){ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke()}
  ctx.font='10px ui-monospace, monospace';ctx.fillStyle='#acb1bd';ctx.textAlign='center'
  for(let i=0;i<=5;i++){
    const x=X(dx*i)
    path(x,top,x,bottom,'#30343c');ctx.fillText(dx*i,x,bottom+14)
  }
  ctx.textAlign='right'
  for(let i=0;i<=4;i++){
    const y=Y(dy*i)
    path(left,y,right,y,'#30343c');ctx.fillText(dy*i,left-7,y+3)
  }
  ctx.font='11px -apple-system, sans-serif';ctx.textAlign='center'
  ctx.fillText('Position RMSD (mm)',(left+right)/2,h-3)
  ctx.save();ctx.translate(10,(bottom+top)/2);ctx.rotate(-Math.PI/2);ctx.fillText('Frame error (°)',0,0);ctx.restore()
  ctx.setLineDash([4,4]);path(tx,top,tx,bottom,'#86c5bc80');path(left,ty,right,ty,'#86c5bc80');ctx.setLineDash([])
  coords=subset.map(({p})=>[X(p[3]),Y(p[4])])
  function dot(x,y,r,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
  }
  for(let rejected of [false,true])subset.forEach(({p},i)=>{
    if((p[5]!=='OK')!==rejected)return
    dot(...coords[i],rejected?3.5:(w>500?2.15:1.55),rejected?'#ffb877':isJoint(p)?'#67ebd2a5':'#c2a5ffb5')
  })
  const [x,y]=coords[state.point]
  path(x,top,x,bottom,'#ffffff33');path(left,y,right,y,'#ffffff33')
  dot(x,y,7,'#15181d');ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();dot(x,y,3,'white')
  const px=Math.min(right-58,x+10),py=y<top+26?y+10:y-25
  ctx.fillStyle='#f0effb';ctx.fillRect(px,py,58,20)
  ctx.fillStyle='#15141c';ctx.font='11px ui-monospace, monospace';ctx.fillText('#'+subset[state.point].i,px+29,py+14)
}
// Bounded queries use only the selected snapshot. User text is never HTML or URL input.
function answer(raw){
  const q=raw.trim().toLowerCase(), s=study(),r=row()
  const metric=state.study===3?'mean solver iterations':'position RMSD'
  const reading=m=>value(m)+' '+s.unit
  const windowID=q.match(/\bwindow\s*#?\s*(\d+)\b/)
  if(windowID&&state.study===0){
    const i=Number(windowID[1]),p=orbitRecords.windows[state.split][i]
    if(!p)return 'Window IDs run from 0 to 1749 for this split.'
    return 'Wide · Window '+i+' has '+p[2]+' missing markers, '+p[3].toFixed(3)+' mm RMSD and '+p[4].toFixed(3)+'° frame error. '+(isJoint(p)?'It meets both accuracy limits and is valid.':p[5]==='OK'?'It is valid but misses at least one accuracy limit.':'Rejected for '+p[5]+'.')
  }
  if(/compare splits|across|each split|all splits|validation|held|stress/.test(q)){
    return label(r[0])+' · '+metric+' and valid outputs by split. '+orbitRecords.results[state.study].flatMap((group,i)=>{
      const rec=group.find(m=>m[0]===r[0])
      return rec?[splits[i]+' '+reading(rec)+', '+rec[3]+'/'+rec[5]+' valid.']:[]
    }).join(' ')
  }
  if(/limit|caveat|weak|reliable/.test(q))return s.limit
  if(/param|how (large|big)|model size/.test(q))return s.name+' has '+s.params+' trained parameters in the '+label(s.method)+' reference model.'
  if(/best|lowest|rank/.test(q)){
    const m=rows().reduce((a,b)=>a[1]<b[1]?a:b)
    return label(m[0])+' has the lowest reported '+metric+' at '+reading(m)+'. It returned '+m[3]+' valid outputs from '+m[5]+' inputs. '+s.note
  }
  if(/fail|reject|refus|without/.test(q))return label(r[0])+' returned no valid result for '+(r[5]-r[3])+' of '+r[5]+' inputs.'+([1,2].includes(state.study)?' The input gate excluded '+(r[5]-r[4])+' and '+(r[4]-r[3])+' admitted cases had no verified output.':'')
  if(/valid|accur|success|threshold/.test(q))return label(r[0])+' returned '+r[3]+'/'+r[5]+' valid outputs ('+ratio(r)+'). '+s.note
  if(/gap|marker/.test(q)&&state.study===0){
    const list=orbitRecords.windows[state.split]
    return 'Wide joint success by gap length. '+[...new Set(list.map(p=>p[2]))].sort().map(g=>{
      const part=list.filter(p=>p[2]===g)
      return g+' missing · '+percent(part.filter(isJoint).length,part.length)
    }).join('  /  ')
  }
  const matches=rows().filter(m=>q.includes(label(m[0]).toLowerCase())||q.includes(m[0].replaceAll('_',' ')))
  if(matches.length||/rmsd|score|error|angle|summary|results|baseline|compare/.test(q)){
    return (matches.length?matches:[r]).map(m=>label(m[0])+' · '+reading(m)+' '+metric+(m[2]!==null?', '+m[2].toFixed(2)+'° frame error':'')+', '+m[3]+'/'+m[5]+' valid.').join(' ')
  }
  return 'I can look up results in this study. Try “Compare splits”, “How many failed?” or “Limitations”.'
}
function ask(raw){
  const q=raw.trim().slice(0,180)
  if(!q)return
  const response=answer(q)
  const heading=document.createElement('strong')
  heading.textContent=study().name+' · '+splits[state.split]+'  /  '+q
  $('reply').replaceChildren(heading,document.createTextNode(response))
  $('response').hidden=false
  $('response').scrollTop=0
  $('question').value=''
  $('ask').disabled=true
  historyItems=[{q,state:{...state}},...historyItems.filter(item=>item.q!==q||item.state.study!==state.study||item.state.split!==state.split||item.state.method!==state.method)].slice(0,6)
  $('recent').replaceChildren(...historyItems.map(item=>{
    const b=document.createElement('button')
    b.textContent=item.q;b.title=studies[item.state.study].name+' · '+splits[item.state.split]+' · '+item.q
    b.onclick=()=>{closePanels();state={...item.state};refresh(true);ask(item.q)}
    return b
  }))
}
function csv(){
  const meta=[study().name,splits[state.split]]
  const field=state.study===3?'mean_iterations':'rmsd_'+study().unit
  const names=['study','split','method',field,'frame_deg','valid','admitted_if_reported','total',['joint','accurate_kept','valid_nodes_of_total','unused'][state.study],'source']
  const table=rows().map(r=>[...meta,r[0],value(r),r[2],r[3],[1,2].includes(state.study)?r[4]:'',r[5],r[6],source()])
  return [names,...table].map(rec=>rec.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
}
function download(){
  const url=URL.createObjectURL(new Blob([csv()],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url;a.download=study().name.replaceAll(' ','-')+'-'+splits[state.split].replaceAll(' ','-')+'-methods.csv'
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
const narrowNav=()=>matchMedia('(max-width:880px)').matches
const narrowPanel=()=>matchMedia('(max-width:1100px)').matches
function setPanels(){
  const classes=$('layout').classList
  const nav=classes.contains('openNav'), panel=classes.contains('openPanel')
  $('shade').hidden=!nav&&!panel
  $('center').inert=nav||panel
  $('inspector').inert=nav
  $('rail').inert=panel
  $('toggleNav').setAttribute('aria-expanded',String(narrowNav()?nav:!classes.contains('hideNav')))
  $('toggleSettings').setAttribute('aria-expanded',String(narrowPanel()?panel:!classes.contains('hidePanel')))
}
function closePanels(){
  const l=$('layout').classList
  const focus=l.contains('openNav')?'toggleNav':l.contains('openPanel')?'toggleSettings':null
  l.remove('openNav','openPanel')
  setPanels()
  if(focus)$(focus).focus()
}
function drawer(id){
  const nav=id==='rail',narrow=nav?narrowNav():narrowPanel()
  const l=$('layout').classList,key=nav?'openNav':'openPanel'
  const open=l.contains(key)
  closePanels()
  if(!narrow)l.toggle(nav?'hideNav':'hidePanel')
  else if(!open)l.add(key)
  setPanels()
  if(narrow&&!open)$(id).querySelector('button').focus()
  if(!narrow)$(nav?'toggleNav':'toggleSettings').focus()
}
function init(){
  for(const el of all('[data-icon]')){
    const path=icons[el.dataset.icon]
    el.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>')
  }
  for(const b of all('[data-study]'))b.onclick=()=>{closePanels();chooseStudy(+b.dataset.study)}
  for(const b of all('[data-split]'))b.onclick=()=>changeSplit(+b.dataset.split)
  for(const b of all('[data-view]'))b.onclick=()=>{closePanels();state.view=b.dataset.view;refresh(true)}
  for(const b of all('[data-drawer]'))b.onclick=()=>drawer(b.dataset.drawer)
  $('method').onchange=e=>chooseMethod(e.target.value)
  $('surface').onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.method){
      chooseMethod(b.dataset.method)
      $('surface').querySelector('[aria-pressed="true"][data-method]')?.focus({preventScroll:true})
    }
    if(b.dataset.chart){
      state.chart=b.dataset.chart
      if(state.chart==='cloud')state.method='wide'
      refresh()
      $('surface').querySelector('[aria-pressed="true"][data-chart]')?.focus({preventScroll:true})
    }
  }
  $('shade').onclick=closePanels
  $('reset').onclick=()=>{chooseStudy(state.study);closePanels()}
  $('export').title='Export all methods for this split'
  $('export').onclick=download
  $('dismiss').onclick=()=>{$('response').hidden=true;$('question').focus()}
  $('hints').onclick=e=>{if(e.target.tagName==='BUTTON')ask(e.target.textContent)}
  $('question').oninput=e=>{$('ask').disabled=!e.target.value.trim()}
  $('question').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)ask(e.target.value)}
  $('ask').onclick=()=>ask($('question').value)
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(!$('shade').hidden)closePanels()
      else $('response').hidden=true
    }
  })
  for(const q of ['(max-width:880px)','(max-width:1100px)'])matchMedia(q).addEventListener('change',closePanels)
  setPanels()
  refresh()
}
init()
