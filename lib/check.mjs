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
export function check(row){
 if(!row||Array.isArray(row)||typeof row!=='object')reject('Check the invoice fields.')
 const reference=row.reference
 if(typeof reference!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._ /-]{0,47}$/.test(reference))reject('Use a short invoice label beginning with a letter or number.')
 const inputs={reference}
 for(const k of columns.slice(1,7))inputs[k]=safe(decimal(row[k],2,k,['opening','closing'].includes(k)))
 const expected=inputs.opening+inputs.charges+inputs.tax-inputs.credits-inputs.payments
 const balanceDiff=inputs.closing-expected
 let energyExpected=null, energyDiff=null
 if(columns.slice(7).some(k=>row[k]!=null&&row[k]!=='')){
  const usage=decimal(row.kwh,3,'kWh'),rate=decimal(row.rate,6,'rate')
  inputs.kwh=row.kwh
  inputs.rate=row.rate
  inputs.energy=safe(decimal(row.energy,2,'energy'))
  energyExpected=safe((usage*rate+5000000n)/10000000n)
  energyDiff=inputs.energy-energyExpected
 }
 return {inputs,expected,balanceDiff,energyExpected,energyDiff,review:!!(balanceDiff||energyDiff)}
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
  if(fields(header).join(',')!==columns.join(',')||!lines.length||lines.length>50)reject('Use the template header and 1–50 rows.')
  return lines.map((line,i)=>{
   const cells=fields(line)
   if(cells.length!==columns.length)reject('Expected 10 columns on row '+(i+2)+'.')
   try{return check(Object.fromEntries(columns.map((key,j)=>[key,cells[j]])))}
   catch(e){if(e.publicMessage)reject('Row '+(i+2)+' • '+e.publicMessage);throw e}
  })
 }
 const magic=new Map([['pdf','255044462d'],['png','89504e470d0a1a0a'],['jpg','ffd8ff']])
 if(!magic.has(ext)||!bytes.subarray(0,8).toString('hex').startsWith(magic.get(ext)))reject('Choose a PDF, PNG, JPEG or template CSV.')
 return null
}
