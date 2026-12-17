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
export function check(row,file,line){
 if(!row||Array.isArray(row)||typeof row!=='object')reject('Check the invoice fields.')
 const reference=row.reference
 if(typeof reference!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(reference))reject('Use a short invoice label beginning with a letter or number.')
 const inputs={reference}
 for(const k of columns.slice(1,7))inputs[k]=safe(decimal(row[k],2,k,['opening','closing'].includes(k)))
 const group=(keys,places)=>{
  if(!keys.some(k=>present(row[k])))return
  keys.forEach((k,i)=>{
   const n=decimal(row[k],places[i],k)
   inputs[k]=places[i]===2?safe(n):row[k]
  })
 }
 group(['kwh','rate','energy'],[3,6,2])
 group(['peak','floor','demandRate','demand'],[3,3,6,2])
 group(['confirmed'],[2])
 group(['altRate'],[6])
 group(['uncertainty'],[3])
 if(inputs.uncertainty!=null&&inputs.kwh==null)reject('A usage bound requires the energy fields.')
 if(inputs.altRate!=null&&inputs.kwh==null)reject('An alternative rate requires the energy fields.')
 if(present(row.site)||present(row.period)){
  if(typeof row.site!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(row.site)||
      typeof row.period!=='string'||!/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(row.period))reject('Enter a supply label and month in YYYY-MM format together.')
  inputs.site=row.site.trim()
  inputs.period=row.period
 }
 const evidence={origin:line?'CSV':file?'Manual with attachment':'Manual',line,
  hash:sha(file?Buffer.from(file.data,'base64'):JSON.stringify(inputs)),version:1}
 return {inputs,...compute(inputs),evidence}
}

export function parseUpload(file){
 if(!file||typeof file.data!=='string'||file.data.length>1398104||!file.data.length)reject('Choose a file up to 1 MiB.')
 const bytes=Buffer.from(file.data,'base64')
 if(bytes.length>1048576||bytes.toString('base64')!==file.data)reject('Invalid file or file too large.')
 const ext=file.ext
 if(ext==='csv'){
  if(bytes.length>32768)reject('CSV limit is 32 KiB.')
  const text=bytes.toString('utf8').replace(/^\uFEFF/,'').trim()
  const [header,...lines]=text.split(/\r?\n/)
  const fields=s=>s.split(',').map(v=>v.trim().replace(/^"([^"]*)"$/,'$1').trim())
  const names=fields(header).map(k=>k.toLowerCase().replace(/[ _]/g,''))
  const keys=names.map(name=>extended.find(k=>k.toLowerCase()===name))
  if(keys.includes(undefined)||new Set(keys).size!==keys.length||!columns.slice(0,7).every(k=>keys.includes(k))||!lines.length||lines.length>50)reject('Use the template header and 1–50 rows.')
  return lines.map((line,i)=>{
   const cells=fields(line)
   if(cells.length!==keys.length)reject('Column count differs from header on row '+(i+2)+'.')
   try{return check(Object.fromEntries(keys.map((key,j)=>[key,cells[j]])),file,i+2)}
   catch(e){if(e.publicMessage)reject('Row '+(i+2)+' • '+e.publicMessage);throw e}
  })
 }
 const magic=new Map([['pdf','255044462d'],['png','89504e470d0a1a0a'],['jpg','ffd8ff']])
 if(!magic.has(ext)||!bytes.subarray(0,8).toString('hex').startsWith(magic.get(ext)))reject('Choose a PDF, PNG, JPEG or template CSV.')
 return null
}
