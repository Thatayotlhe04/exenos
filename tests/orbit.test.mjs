import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'

const file=name=>readFileSync(new URL('../public/orbit'+name,import.meta.url),'utf8')
const html=file('.html'), code=file('.js'), records=file('-records.js')
const noop=()=>{}
class Element {
  constructor(){this.dataset={};this.value='';this.clientWidth=540;this.clientHeight=270;this.classList={contains:()=>false,remove:noop,add:noop,toggle:noop}}
  setAttribute(k,v){this[k]=v}
  replaceChildren(...items){this.items=items}
  focus(){}
  getContext(){
    return new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop})
  }
}
const nodes=new Map()
const getElementById=id=>{
  if(!nodes.has(id))nodes.set(id,new Element())
  return nodes.get(id)
}
const context=vm.createContext({
  document:{getElementById,querySelectorAll:()=>[],addEventListener:noop,createElement:()=>new Element(),createTextNode:s=>s},
  window:{devicePixelRatio:1},matchMedia:()=>({addEventListener:noop,matches:false}),
  ResizeObserver:class {observe(){} disconnect(){}}
})
const run=src=>vm.runInContext(src,context)
run(records+'\n'+code)

test('Studio has a closed data path and no enterprise dependencies',()=>{
  assert.match(html,/connect-src 'none'/)
  assert.deepEqual([...html.matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]),['orbit-records.js','orbit.js'])
  assert.doesNotMatch(code+records,/\/api\/|fetch\s*\(|WebSocket|XMLHttpRequest|sendBeacon|document\.cookie|localStorage|sessionStorage|indexedDB|\.innerHTML\s*=\s*raw/)
  for(const [,id] of code.matchAll(/\$\('([\w-]+)'\)/g))assert.ok((html+code).includes('id="'+id+'"'),id)
  for(const path of run('orbitRecords.sources'))assert.match(path,/^[0-9a-f]{40}\/.*\.md$/)
})
test('All 5,250 archived observations reproduce Rods Wide results',()=>{
  for(const [i,expected] of [956,1391,729].entries()){
    run('chooseStudy(0);changeSplit('+i+')')
    assert.equal(run('subset.length'),1750)
    assert.equal(run('subset.filter(x=>isJoint(x.p)).length'),expected)
    assert.equal(run('row()[6]'),expected)
    assert.equal(run("subset.filter(x=>x.p[5]==='OK').length"),run('row()[3]'))
    for(const [field,col] of [[3,1],[4,2]]){
      assert.equal(run('+(subset.reduce((a,x)=>a+x.p['+field+'],0)/1750).toFixed(2)'),run('row()['+col+']'))
    }
    run('state.gap=2;refresh();selectPoint(10000)')
    assert.ok(run('subset.every(x=>x.p[2]===2)&&subset.length>0&&state.point===subset.length-1'))
    assert.equal(run('coords.length'),run('subset.length'))
  }
})
test('Every split and method has a table, export, answer and labelled source',()=>{
  let count=0
  for(let i=0;i<4;i++){
    run('chooseStudy('+i+')')
    for(const j of i===3?[0,2]:[0,1,2]){
      run('changeSplit('+j+')')
      for(const m of run('rows()')){
        count++
        assert.ok(m[3]<=m[4]&&m[4]<=m[5])
        run('chooseMethod('+JSON.stringify(m[0])+')')
        for(const key of ['table','sources','studio']){
          run("state.view='"+key+"';refresh()")
          assert.doesNotMatch(getElementById('surface').innerHTML+getElementById('stats').innerHTML,/undefined|NaN|Infinity/)
        }
        assert.equal(run("csv().trim().split('\\r\\n').length"),run('rows().length+1'))
        assert.ok(run("csv().includes(source())"))
        assert.ok(run("answer('How many failed?')").includes(String(m[5]-m[3])))
      }
    }
  }
  assert.equal(count,76)
})
test('Queries are scoped, handle unknowns and restore prior study state',()=>{
  run('chooseStudy(0)')
  assert.match(run("answer('Window 42')"),/Wide · Window 42/)
  assert.match(run("answer('Window 1750')"),/1749/)
  assert.match(run("answer('Compare splits')"),/729|1727/)
  assert.match(run("answer('unrelated question')"),/look up/)
  run("ask('Window 42');chooseStudy(1)")
  assert.match(run("answer('How many failed?')"),/25 of 207/)
  run("$('recent').items[0].onclick()")
  assert.equal(run('state.study'),0)
  assert.equal(run('state.split'),1)
  run('chooseStudy(3);changeSplit(1)')
  assert.equal(run('state.split'),0)
})
