import {bpcClasses,validDate} from './tariffs.mjs'
import {compute} from './axiom.mjs'
import {createHash} from 'node:crypto'
const sha=b=>createHash('sha256').update(b).digest('hex')
export const columns = ['reference','opening','charges','tax','credits','payments','closing','kwh','rate','energy']
export function reject(message, status=400) { throw Object.assign(new Error(message),{status,publicMessage:message}) }

// Parse base-10 input once. Amounts are signed thebe, usage thousandths,
// rates millionths. Round the energy extension exactly once, half up.
function decimal(input,places,field,signed=false) {
 if(typeof input!=='string'||!(/^-?\d{1,10}(?:\.\d+)?$/.test(input))||(!signed && input.startsWith('-')))
  reject('Check '+field+'. Enter a number without commas or currency symbols.')
 const [whole,frac='']=input.replace('-','').split('.')
 if(frac.length>places) reject(field+' allows up to '+places+' decimal places.')
 return BigInt(whole+frac.padEnd(places,'0'))*(input.startsWith('-')?-1n:1n)
}
function safe(n){
 if(n>99999999999999n||n< -99999999999999n)reject('Amount outside the supported range.')
 return Number(n)
}
export const extended=[...columns,'site','period','peak','floor','demandRate','demand','confirmed','altRate','uncertainty']
const present=x=>x!=null&&x!==''
export function check(row){
 if(!row||Array.isArray(row)||typeof row!=='object')reject('Check the invoice fields.')
 const reference=row.reference
 if(typeof reference!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(reference))reject('Use a short invoice label beginning with a letter or number.')
 const inputs={reference}
 const quote=row.kind==='quote'
 if(quote)inputs.kind='quote'
 for(const k of columns.slice(1,7)){
  if(quote&&['opening','credits','payments'].includes(k)){
   if(present(row[k])&&decimal(row[k],2,k)!==0n)reject('Use net quoted charges before tax, without account balances or payments.')
   inputs[k]=0
  }else if(present(row[k])||['charges','tax'].includes(k))inputs[k]=safe(decimal(row[k],2,k,['opening','closing'].includes(k)))
 }
 if(quote&&inputs.closing==null)reject('Enter the total on this quotation.')
 if(present(row.confirmed)&&inputs.payments==null)reject('Statement payments are needed to reconcile ledger payments.')
 const group=(keys,places)=>{
  if(!keys.some(k=>present(row[k])))return
  keys.forEach((k,i)=>{
   const n=decimal(row[k],places[i],k)
   inputs[k]=places[i]===2?safe(n):row[k]
  })
 }
 if(present(row.tariff)){
  if(quote||!bpcClasses.includes(row.tariff)||!row.site||!row.period)reject('BPC comparisons require an invoice, supply point, month and supported class.')
  inputs.tariff=row.tariff
  if(row.utility!==undefined&&row.utility!=='BPC')reject('These tariff classes apply only to BPC.')
  if(row.serviceStart!==undefined||row.serviceEnd!==undefined){
   if(!validDate(row.serviceStart)||!validDate(row.serviceEnd)||row.serviceStart>row.serviceEnd)
    reject('Supply both service dates in YYYY-MM-DD order.')
   inputs.serviceStart=row.serviceStart
   inputs.serviceEnd=row.serviceEnd
  }
  for(const key of ['specialTerms','estimatedDemand']){
   if(row[key]===undefined)continue
   if(typeof row[key]!=='boolean')reject('Confirm supply terms and reading type.')
   inputs[key]=row[key]
  }
 }
 if(present(row.adjustment))inputs.adjustment=safe(decimal(row.adjustment,2,'adjustment',true))
 if(present(row.taxable))group(['taxable','vatRate'],[2,4])
 else if(present(row.vatRate))group(['vatRate'],[4])
 if(Number(inputs.vatRate)>100)reject('VAT rate must be between 0 and 100 percent.')
 if(inputs.tariff){
  for(const [k,p] of Object.entries({kwh:3,rate:6,energy:2,peak:3,floor:3,demandRate:6,demand:2})){
   if(!present(row[k]))continue
   const n=decimal(row[k],p,k)
   inputs[k]=p===2?safe(n):row[k]
  }
  if(!inputs.kwh)reject('Supply kWh for the BPC comparison.')
  if(present(row.altRate)||present(row.uncertainty))reject('Alternative rates and usage bounds require a separate flat-rate check.')
 }else {
 group(['kwh','rate','energy'],[3,6,2])
 group(['peak','floor','demandRate','demand'],[3,3,6,2])
 }
 if(inputs.peak!=null){
  if(!inputs.tariff&&row.unit==="kW")reject("Generic demand checks require kVA.")
  if(inputs.tariff&&!['kW','kVA'].includes(row.unit))reject('Confirm the measured demand unit, kW or kVA.')
  inputs.unit=inputs.tariff?row.unit:'kVA'
 }
 group(['confirmed'],[2])
 group(['altRate'],[6])
 group(['uncertainty'],[3])
 if(inputs.uncertainty!=null&&inputs.kwh==null)reject('A usage bound requires the energy fields.')
 if(inputs.altRate!=null&&inputs.kwh==null)reject('An alternative rate requires the energy fields.')
 if(present(row.site)){
  if(typeof row.site!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(row.site))reject('Use a short supply label.')
  inputs.site=row.site.trim()
 }
 if(present(row.period)){
  if(typeof row.period!=='string'||!/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(row.period))reject('Use YYYY-MM for the billing month.')
  inputs.period=row.period
 }
 const evidence={origin:'Manual',hash:sha(JSON.stringify(inputs)),version:2}
 return {inputs,...compute(inputs),evidence}
}

export function importRow(item){
 const r=check(item?.row)
 if(!item.source)return r
 const {format,hash,line,page,sheet,ocr}=item.source
 if(!['pdf','png','jpg','jpeg','webp','xlsx','csv','tsv'].includes(format)||typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))
  reject('Invalid source description.')
 const evidence={origin:format.toUpperCase()+(ocr===true?' · OCR':''),hash,version:2}
 for(const [k,v] of Object.entries({line,page,sheet}))if(v!=null){
  if(!Number.isInteger(v)||v<=0||v>99999)reject('Invalid source location.')
  evidence[k]=v
 }
 return {...r,evidence}
}
