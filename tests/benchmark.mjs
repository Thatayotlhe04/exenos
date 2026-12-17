// 50 nonzero load profiles from Appendix F. Test energy charges only.
import {readFileSync} from 'node:fs'
import {check} from '../lib/prism.mjs'
import {sheet,parseCsv} from '../public/extract.mjs'
import {prepare} from '../public/batch.mjs'
import assert from 'node:assert/strict'
const source=JSON.parse(readFileSync(new URL('./meter-input.json',import.meta.url)))
assert.equal(new Set(source.map(r=>r[0])).size,50)
const lines=source.map(([meter,...kw],i)=>{
 assert.equal(kw.length,8)
 const kwh=(kw.reduce((a,b)=>a+b,0)/4).toFixed(3)
 const energy='0' // no source charge. Only the expected extension is tested
 return ['Test-'+(i+1),meter,kwh,'1.2372',energy,energy,'0'].join(',')
})
const csv=['reference,meter,kwh,rate,energy,charges,tax',...lines].join('\n')
const drafts=sheet(parseCsv(csv))
const outputs=[]
for(const d of drafts){
 await prepare(d,[],'power-study')
 const r=check(d.row)
 outputs.push([d.row.reference,d.row.kwh,r.energyExpected])
}
console.log(JSON.stringify(outputs))
