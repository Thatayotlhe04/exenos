const menuButton=document.querySelector('.menu')
if(menuButton){
 const nav=document.getElementById('navigation')
 const change=open=>{nav.classList.toggle('visible',open);menuButton.setAttribute('aria-expanded',String(open))}
 menuButton.onclick=()=>change(!nav.classList.contains('visible'))
 document.addEventListener('click',e=>{if(!e.target.closest('.mast'))change(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')change(false)})
 nav.querySelectorAll('a').forEach(a=>{if(a.pathname===location.pathname)a.setAttribute('aria-current','page')})
}
const routes={'#pricing':'pricing','#teams':'product','#process':'product','#start':'guide','#demo':'product'}
if(location.pathname==='/'&&Object.hasOwn(routes,location.hash))location.replace('/'+routes[location.hash])

const motionPreference=matchMedia('(prefers-reduced-motion: reduce)')
if('IntersectionObserver' in window && !motionPreference.matches){
 const appear=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){
   target.classList.remove('waiting')
   appear.unobserve(target)
  }
 },{rootMargin:'0px 0px -4% 0px'})
 for(const section of document.querySelectorAll('.reveal')){
  if(section.getBoundingClientRect().top>innerHeight){section.classList.add('waiting');appear.observe(section)}
 }
}
const lab=document.querySelector('.lab')
if(lab){
 const steps=[...document.querySelectorAll('.folds details')]
 const sheets=[...lab.querySelectorAll('.paper')]
 let auto=!motionPreference.matches,seen=false,step=0,timer
 function queue(){
  clearTimeout(timer)
  if(auto&&seen&&!document.hidden)timer=setTimeout(()=>display((step+1)%steps.length),6600)
 }
 function display(i){
  step=i
  lab.dataset.step=i
  lab.querySelector('.stamp span').textContent=['Checking CSV fields','Recalculating balance','P60,000.00 to review'][i]
  sheets.forEach((sheet,n)=>{
   sheet.classList.toggle('active',n===i+1)
   sheet.setAttribute('aria-hidden',String(n!==i+1))
  })
  steps.forEach((item,n)=>item.open=n===i)
  queue()
 }
 const manual=()=>{auto=false;queue()}
 for(const [i,item] of steps.entries()){
  item.querySelector('summary').onclick=e=>{e.preventDefault();manual();display(i)}
  item.addEventListener('focusin',manual)
  item.addEventListener('pointerenter',manual)
 }
 motionPreference.addEventListener('change',manual)
 new IntersectionObserver(([e])=>{seen=e.isIntersecting;queue()},{threshold:.5}).observe(lab)
 document.addEventListener('visibilitychange',queue)
 display(0)
}
const payment=document.querySelector('#payment')
if(payment){
 const money=n=>'P'+n.toLocaleString('en-GB',{minimumFractionDigits:2})
 function update(){
  const n=Number(payment.value),calc=1560000-n,diff=1380000-calc
  document.querySelector('output').textContent=money(n)
  document.getElementById('calc').textContent=money(calc)
  document.getElementById('diff').textContent=money(Math.abs(diff))
  document.getElementById('sign').textContent=diff===0?'Balance matches':diff>0?'Bill above calculation':'Bill below calculation'
  payment.setAttribute('aria-valuetext',money(n))
 }
 payment.oninput=update
 document.getElementById('reset').onclick=()=>{payment.value=240000;update()}
 update()
}


const password=document.getElementById('password')
if(password){
 const toggle=document.createElement('button')
 toggle.type='button'
 toggle.textContent='Show'
 toggle.setAttribute('aria-label','Show password')
 toggle.onclick=()=>{
  const hidden=password.type==='password'
  password.type=hidden?'text':'password'
  toggle.textContent=hidden?'Hide':'Show'
  toggle.setAttribute('aria-label',toggle.textContent+' password')
 }
 const label=password.closest('label')
 const field=document.createElement('div')
 field.className='secret'
 label.replaceWith(field)
 label.className=''
 field.append(label,toggle)
}

