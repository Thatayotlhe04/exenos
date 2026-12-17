import assert from 'node:assert/strict'
import {sheet,parseCsv,extract} from '../public/extract.mjs'
import {check,importRow} from '../lib/prism.mjs'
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
const csv=text=>sheet(parseCsv(text)).map(d=>importRow({...d,source:{format:'csv',hash:'a'.repeat(64),line:d.line}}))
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

const bill=extract('Invoice No: BW-505\nBilling month: May 2026\nOpening balance P10,000.00\nCharges before tax 80000\nVAT 14% 11200\nPayments 10000\nCredits 0\nTotal due 91200')
assert.equal(check(bill.row).balanceDiff,0)
assert.equal(bill.row.period,'2026-05')
assert.equal(bill.row.reference,'BW-505')
assert.equal(extract('Total due 2\nBalance due 4').row.closing,undefined)
assert.equal(extract('Account number: 011223344\nSubtotal 2').row.reference,undefined)
assert.throws(()=>extract('Subtotal USD 120'))
assert.equal(csv('Invoice No,Tax,Subtotal,Closing balance\nA1,150,"1,000.00",1150')[0].expected,null)
const quotation=extract('Quotation no: Q12\nSubtotal 60000\nVAT 6000\nGrand Total 66000')
assert.equal(replay([check(quotation.row)])[0].outcome,'Verified')
const partial=check({reference:'S1',charges:'78000',tax:'1500',period:'2026-10'})
assert.equal(replay([partial])[0].outcome,'Insufficient evidence')
assert.equal(partial.expected,null)
console.log('Local extraction, quotes and incomplete evidence passed')
const {portfolio}=await import('../public/dashboard.mjs')
const view=portfolio([...results,check(quotation.row)])
assert.equal(view.scoped.length,7)
assert.equal(view.total,view.parts.reduce((a,b)=>a+b))
assert.equal(portfolio(results,3,'NORTH HOTEL').total,183500000)
assert.equal(portfolio([partial],3).periods[0].total,undefined)
console.log('Expenditure periods, allocation and quote exclusion passed')

// A compressed two-row workbook with additional ZIP entries following the sheet.
const {workbookParts}=await import('../public/read.mjs')
const archive=workbookParts(new Uint8Array(Buffer.from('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','base64')))
const xml=await archive.get('xl/worksheets/sheet1.xml')()
assert.match(xml,/PROBE-093/)
assert.match(xml,/308000/)
console.log('Compressed workbook regression passed')
