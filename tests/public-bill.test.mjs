import assert from 'node:assert/strict'
import {extract} from '../public/extract.mjs'
import {prepare} from '../public/batch.mjs'
// Selected fields transcribed from University of Waikato, Appendix D2,
// https://researchcommons.waikato.ac.nz/server/api/core/bitstreams/206a6c51-fc4b-4ab3-8680-486ea23e02e0/content#page=150
// Omit identifying numbers. A parser regression only, not an OCR accuracy score.
const d=extract(`Botswana Power Corporation
Invoice Date 19/07/2017
Electricity Consumption (KWH) 6,040.00
Demand read 28.200
Billed demand 44.240
Maximum demand charges P7,082.27
Electricity charge P3,446.65
Standing charge P67.12
Subtotal of current charges P10,596.04
VAT @ 12% P1,271.52
National standard cost levy P302.00
Amount due P24,380.47`)
for(const [k,val] of Object.entries({period:'2017-07',kwh:'6040.00',peak:'28.200',demand:'7082.27',energy:'3446.65',taxable:'10596.04',tax:'1271.52',vatRate:'12',closing:'24380.47',charges:'10898.04'}))assert.equal(d.row[k],val,k)
assert.equal(d.row.tariff,undefined)
assert.equal(d.row.unit,undefined)
assert(d.issues.includes('charges'))
assert.equal(Math.round((+d.row.charges + +d.row.tax)*100),1216956)
const sample=extract('Invoice No 123456789012\nMeter Number M-123')
await prepare(sample,[],'workspace')
assert.match(sample.row.reference,/^Bill-[a-f0-9]{16}$/)
assert(!sample.row.meter)
console.log('Transcribed historic BPC fields and separate levy passed')
