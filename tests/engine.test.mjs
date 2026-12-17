import assert from 'node:assert/strict'
import {check,parseUpload} from '../lib/prism.mjs'
import {replay} from '../lib/axiom.mjs'
import {assure} from '../lib/assurance.mjs'
import {hotel} from '../lib/hotel.mjs'

const base={reference:'H-01',opening:'240000',charges:'1200000',tax:'120000',credits:'0',payments:'240000',closing:'1380000',kwh:'600000',rate:'2',energy:'1200000'}
const example=check(base)
assert.equal(example.balanceDiff,6000000)
assert.equal(example.energyDiff,0)
assert.throws(()=>assure(example.inputs,{...example,expected:0}),/Reference/)
const rows=hotel()
const results=replay(rows)
assert.deepEqual(replay([...rows].reverse()).reverse(),results)
assert.equal(results[2].demandDiff,1800000)
assert.equal(results[2].paymentDiff,-4000000)
assert.equal(results[0].alternative,115200000)
assert.equal(results[0].findings.find(f=>f.type==='Opportunity').amount,4800000)
assert.deepEqual([...new Set(results.flatMap(r=>r.findings.map(f=>f.type)))].sort(),
 ['Anomaly','Discrepancy','Insufficient evidence','Opportunity','Query','Verified'])
assert.throws(()=>replay(rows.concat(rows[0])),e=>e.status===409)
const gap=replay(rows.filter(x=>x.inputs.period!=='2026-11'))[0].findings
assert(gap.some(f=>f.type==='Insufficient evidence'))
assert(!gap.some(f=>f.type==='Anomaly'))
const csv=text=>parseUpload({ext:'csv',data:Buffer.from(text).toString('base64')})
const data='reference,opening,charges,tax,credits,payments,closing,period,site,DEMAND RATE,peak,demand,floor\nH1,0,200,10,0,0,210,2026-01,West,0.005,1,0.01,0'
assert.equal(csv(data)[0].demandExpected,1)
assert.equal(csv(data)[0].evidence.line,2)
assert.throws(()=>csv(data.replace('site','period')))
assert.throws(()=>csv(data+'\nBAD'))
for(const patch of [{period:'2026-13',site:'A'},{peak:'100'},{floor:'0'},{altRate:'-1'},{kwh:'1000000000',rate:'1000000000'},{confirmed:'1.004'}])
 assert.throws(()=>check({...base,...patch}))
for(let i=0;i<500;i++){
 const rate=String(1+i*1951).padStart(6,'0')
 const v=check({...base,rate:'0.'+rate,kwh:i+'.005',peak:i+'.000',demand:'0',floor:'30.004',demandRate:'0.'+rate})
 assert.equal(v.energyExpected,Math.floor(((i*1000+5)*Number(rate)+5000000)/10000000))
}
console.log('PRISM and AXIOM checks passed')
const bounded=energy=>replay([check({...base,charges:'1300000',closing:'1420000',energy,uncertainty:'1000'})])[0]
for(const amount of ['1198000','1202000'])assert.equal(bounded(amount).outcome,'Query')
assert.equal(bounded('1202000.01').findings[1].amount,1)
assert.equal(bounded('1197999.99').findings[1].amount,1)
assert.equal(bounded('1200000').outcome,'Verified')
assert.equal(check({...base,kwh:'1',uncertainty:'2'}).low,0)
assert.deepEqual(results[0].sources.map(s=>s.reference),['NH-0904','NH-1004','NH-1104'])
console.log('Uncertainty boundaries and historical scopes passed')
