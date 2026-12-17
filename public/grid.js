// A single lattice drawn at multiple distances. Wires share exact crossarm endpoints.
(() => {
 const scene = document.querySelector('.sky')
 if (!scene) return
 const sleeve=(x,y)=>Array.from({length:8},(_,i)=>'<path d="M'+(x-2.1)+' '+(y+i*1.35)+'h4.2" stroke-width=".88"/>').join('')
 const line=(x,y,a,b,w=.6)=>'<path stroke-width="'+w+'" d="M'+x+' '+y+'L'+a+' '+b+'"/>'
 const truss=(x,y,a,b,h,n)=> {
   let markup=line(x,y,a,b,1.4)+line(x,y+h,a,b,1.05)
   for(let j=0;j<n;j++){
     const t=j/n,u=(j+1)/n,q=x+t*(a-x),r=x+u*(a-x)
     markup+=line(q,y+t*(b-y),r,y+h+u*(b-y-h))+line(q,y+h+t*(b-y-h),r,y+u*(b-y))
   }
   return markup
 }
 let steel='',wires='',back=''
 const levels=[[0,1],[26,7],[46,8],[64,9],[86,10],[103,11],[125,12],[146,13],[171,15],[193,18],[215,23],[241,29],[273,36],[308,44],[345,52],[388,62],[435,74],[480,88]]
 for(let i=1;i<levels.length;i++){
   const [y,x]=levels[i-1],[b,a]=levels[i]
   for(const s of [-1,1]){
     steel+=line(x*s,y,a*s,b,1.65)+line(x*s*.73,y,a*s*.73,b,.75)+line(x*s,y,-a*s,b,.83)
     steel+=line(x*s*.73,y,a*s,b,.55)+line(x*s,y,a*s*.73,b,.6)
     if(i>9)steel+=line(x*s,y,0,b,.75)+line(0,y,a*s,b,.75)+line(x*s,y+(b-y)*.45,0,b,.55)
   }
   steel+=line(-a,b,a,b,.95)
 }
 const arms=[[32,67],[88,94],[145,115]]
 for(const [y,x] of arms){
   const r=6+y*.055
   for(const s of [-1,1]){
     steel+=truss(s*r,y,s*x,y+1,19,8)+line(s*r,y-23,s*(x-11),y+3,.85)+line(s*r,y-22,s*x*.62,y+8,.6)
     steel+=line(s*(x-3),y+1,s*(x-3),y+19,1.3)+sleeve(s*(x-3),y+6)
   }
 }
 const towers=[[505,422,.20,.26],[627,367,.34,.4],[782,300,.52,.58],[1038,61,1.12,1],[1590,235,.71,.56]]
 const points=([cx,cy,k],x,y)=>[cx+x*k,cy+y*k]
 for(let i=1;i<towers.length;i++){
   const t=towers[i],prev=towers[i-1]
   for(const [j,[y,x]] of [...arms,[0,3]].entries()){
    for(const s of j===3?[1]:[-1,1]){
     const [a,b]=points(prev,s*(x-3),y?y+19:0),[c,d]=points(t,s*(x-3),y?y+19:0)
     const sag=(c-a)*(.24+(j%3)*.023)
     const path='M'+a+' '+b+'Q'+((a+c)*.5)+' '+((b+d)*.5+sag)+' '+c+' '+d
     wires+='<path d="'+path+'" stroke-width="'+(i===4?1.1:.82)+'" opacity="'+[0,.32,.5,.78,.96][i]+'"/>'
     if(j!==3&&i>1)wires+='<path class="current" pathLength="100" d="'+path+'" data-delay="'+(-j*1.42-s*.43+i*.8)+'s"/>'
    }
   }
 }
 const structure=towers.map(([x,y,k,o])=>'<use href="#tower" transform="translate('+x+' '+y+') scale('+k+')" opacity="'+o+'"/>').join('')
 let seed=25
 function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 // Layered terrain with detail at several scales.
 for(let i=0;i<6;i++){
   let edge=''
   const phases=Array.from({length:10},()=>rand()*10)
   for(let x=0;x<=1420;x+=2){
     let y=398+i*32+85*Math.cos((x-320)/250)-Math.max(0,x-1150)*.22
     for(let j=0;j<10;j++)y+=Math.sin(phases[j]+x/155*2**j)*30*.56**j
     edge+='L'+x+' '+y.toFixed(1)
   }
   back+='<path d="M0 840'+edge+'V840Z" fill="url(#ridge)" opacity="'+(.28+i*.073)+'"/>'
 }
 // Foreground haze and a fine tree line anchor the towers in the valley.
 let trees=''
 for(let i=0;i<3;i++){
  let edge=''
  for(let x=0;x<1421;x+=1.2){
   const y=564+i*32-0.09*(x-990)+Math.cos(x/128+i)*22+Math.sin(x/55+i)*9-rand()*(3+i*2)
   edge+='L'+x.toFixed(1)+' '+y.toFixed(1)
  }
  trees+='<path d="M0 840'+edge+'V840Z" fill="url(#grove)" opacity="'+(.57+i*.1)+'"/>'
 }
 const birds=[[716,115,1],[674,131,.6],[702,143,.72],[643,108,.5],[739,134,.45]]
 scene.innerHTML='<svg viewBox="0 0 1400 840" preserveAspectRatio="xMidYMin slice" fill="none"><defs>'+
 '<linearGradient id="ridge" x2="0" y2="1"><stop stop-color="#8fa6b6"/><stop offset=".34" stop-color="#e4eaed"/><stop offset=".78" stop-color="#fff"/></linearGradient>'+
 '<linearGradient id="grove" x2="0" y2="1"><stop stop-color="#aec0cb"/><stop offset=".27" stop-color="#dbe8ef"/></linearGradient><g id="tower">'+steel+'</g></defs><g>'+back+'</g><g stroke="#485867" stroke-linejoin="round">'+structure+wires+'</g>'+trees+'<g stroke="#576573" stroke-width="1.5" stroke-linecap="round">'+
 birds.map(([x,y,z],i)=>'<g transform="translate('+x+' '+y+') scale('+z+')"><path class="bird" data-delay="-'+i*2.9+'s" d="M-9 -3Q-3 -3 0 2Q3 -3 9 -4"/></g>').join('')+'</g></svg>'
 scene.querySelectorAll('[data-delay]').forEach(node=>node.style.setProperty(node.classList.contains('bird')?'animation-delay':'--delay',node.dataset.delay))
 const noise=scene.querySelector('svg')
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 let frame
 const move=()=>{
   frame=0
   if(motion.matches){noise.style.transform='';return}
   if(scrollY<1300)noise.style.transform='translate3d(0,'+Math.min(scrollY*.125,96)+'px,0)'
 }
 addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(move)},{passive:true})
 motion.addEventListener('change',move);move()
})()
