const assert=require("node:assert/strict"), fs=require('node:fs'),vm=require("node:vm")
const html=fs.readFileSync(__dirname+'/ORBIT.html','utf8')
const script=html.split('<script>')[1].split('</script>')[0]
new vm.Script(script)
const ctx=vm.createContext({})
vm.runInContext(script.split('const $=id=>')[0]+';this.q=answer;this.db=archive;this.prompts=examples;',ctx)
const q=ctx.q
for(let n of [24,40]){
 const data=ctx.db.cases[n]
 for(let i=0;i<data.length;i++){
  const x=q('Show case '+i+' on '+n+' frames')
  assert.equal(x.id,i,x.text)
  assert.equal(x.text.includes('ORBIT passed'),Boolean(data[i][0]))
  assert(!JSON.stringify(x).includes('undefined'))
  assert(x.refs.every(k=>ctx.db.hashes[k]))
 }
}
for(let i=0;i<240;i++)assert(q('input '+i).text.startsWith('Input '+i+' '))
for(let msg of ctx.prompts)assert.notEqual(q(msg).topic,'unknown',msg)
let a=q('Show case 1 on 40 frames')
assert.equal(q('why?',a).id,1)
assert.equal(q('Next case',a).id,2)
assert.equal(q('Next failure',a).id,ctx.db.cases[40].findIndex((r,i)=>i>1&&!r[0]))
assert(q('What about 24 frames?',q('Why did long chains fail?')).text.includes('6 of 150'))
assert(q('How diverse were the results?').text.includes('99.54%'))
assert(q('How many parameters?').text.includes('84,567'))
assert(q('Did fine-tuning help?').text.includes('9.5%'))
assert(q('compare both splits').text.includes('55 percentage'))
assert(q('How many cases failed both distance and closure on 40 frames?').text.includes('56 failed'))
assert(q('case 150 on 24 frames').text.includes('0–149'))
assert.equal(q('Buy me a sandwich').topic,'unknown')
assert.equal(q('Show me the sources',a).refs.length,3)
console.log('PASS · 250 cases, 240 inputs, source references, follow-ups, comparisons, coverage and fallback')
// Simulate the DOM, including the native bridge and unavailable model.
const store=new Map()
function harness(native=false){
 class Element{
  constructor(){this.value='';this.children=[];this.style={};this.dataset={};this.classList={toggle(){},contains(){return true}}}
  append(x){this.children.push(x)}
  replaceChildren(){this.children=[]}
  setAttribute(k,v){this[k]=v}
  click(){if(!this.disabled)return this.onclick?.()}
  focus(){}
  showModal(){this.open=true}
  close(){this.open=false}
  getContext(){return new Proxy({},{get:()=>()=>{}})}
 }
 const elements=new Map([...html.matchAll(/ id="([^"]+)"/g)].map(x=>[x[1],new Element()]))
 const get=id=>elements.get(id)
 const document={getElementById:get,body:new Element(),createElement:()=>new Element(),querySelectorAll:()=>[],addEventListener(){}}
 const posted=[]
 const window=native?{webkit:{messageHandlers:{orbit:{postMessage(msg){posted.push(msg)}}}}}:{}
 const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
 const ui=vm.createContext({document,window,matchMedia:()=>({matches:false}),localStorage,requestAnimationFrame:f=>f(),setTimeout:()=>1,clearTimeout(){}})
 vm.runInContext(script+';this.state=()=>current;this.all=()=>chats;',ui)
 const send=q=>{get('input').value=q;get('input').oninput();get('send').click()}
 return {ui,get,send,posted,window}
}
let h=harness()
assert.equal(h.get('suggestions').children.length,3)
h.get('suggestions').children[0].click()
assert.equal(h.ui.state().messages[0].a.topic,'results')
h.send('Why did the long chains fail?')
h.send('Show case 1')
h.send('Next failure')
assert.equal(h.ui.state().messages.at(-1).a.topic,'case')
h.get('new').click();assert.equal(h.ui.state(),null)
h=harness(true)
assert.equal(h.ui.all()[0].messages.length,4)
h.get('history').children[0].children[0].click()
assert.equal(h.ui.state().messages.length,4)
h.window.orbitReady(true)
h.send('Can you explain this in simpler terms?')
let job=h.posted.at(-1)
assert.equal(job.kind,'ask')
assert(job.prompt.includes('Next failure'))
h.window.orbitReply(job.id,'Explanation from the local test double.')
assert(h.ui.state().messages.at(-1).a.generated)
h.send('Talk to me');h.get('send').click()
h.window.orbitReply(h.posted.at(-1).id,'Too late')
assert.equal(h.ui.state().messages.at(-1).a.topic,'stop')
h.send('Question outside the archive')
h.window.orbitReply(h.posted.at(-1).id,'')
assert.equal(h.ui.state().messages.at(-1).a.topic,'unknown')
h.get('export').click()
assert.equal(h.posted.at(-1).kind,'export')
h.get('history').children[0].children[1].click()
h.get('actions').children[0].click()
assert.equal(h.ui.all().length,0)
console.log('PASS · UI simulation with send, history, export, delete, stop, native mock and fallback')
assert.equal(q('Show case 40 on 24 frames').n,24)
assert.equal(q('Explain that',q('Compare both splits')).topic,'results')
assert.equal(q('Did more iterations help?').topic,'budget')
