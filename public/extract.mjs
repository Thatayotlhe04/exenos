// PRISM, in the browser. No source bytes or unrecognised fields leave this module.
export const labels={
 reference:'Invoice reference',period:'Billing month',site:'Supply point',opening:'Opening balance',
 charges:'Charges before tax',tax:'Tax',credits:'Credits',payments:'Payments',closing:'Balance due',
 kwh:'Usage (kWh)',rate:'P per kWh',energy:'Energy charge',confirmed:'Ledger payments',
 peak:'Peak kVA',floor:'Floor kVA',demandRate:'P per kVA',demand:'Demand charge',altRate:'Alternative P/kWh',uncertainty:'Usage ± kWh'
}
const aliases={
 reference:'reference|invoice|invoice number|invoice no|invoice id|invoice ref|bill no|bill number|document no|quote number|quotation no|quote no|quotation number|ref',
 period:'period|month|billing period|billing month|period ending|invoice date|bill date|statement date|billing date|date of invoice|quote date|service month',
 site:'site|site label|supply point|site name|location|branch|property',
 opening:'opening balance|previous balance|balance brought forward|brought forward|balance b f|balance bf|balance forward|prior balance',
 charges:'current charges|charges before tax|current charges before tax|charges excl vat|total charges excl vat|charges excluding vat|current charges excl vat|current charges excluding vat|total before tax|net charges|subtotal|sub total|net amount|total excl vat|total excluding vat|taxable amount|total charges before tax',
 tax:'vat|value added tax|tax amount|vat amount|total tax|total vat|sales tax',
 credits:'credit|credits applied|credit adjustment|credit adjustments|credit notes|discount|total credits',
 payments:'payment|payment received|payments received|total payments|amount paid|payments made|less payments|payments applied|last payment',
 closing:'closing balance|outstanding balance|balance due|total balance due|amount due|total amount due|amount payable|total due|invoice total|total incl vat|total including vat|net payable|grand total|quote total|quotation total|total payable|current balance|balance outstanding',
 kwh:'energy used|usage|units consumed|consumption|consumption kwh|metered usage|energy consumption|energy consumption kwh|usage kwh|units kwh',
 rate:'unit price|unit rate|rate per kwh|price per kwh|rate p kwh|energy rate|p kwh|bwp kwh',
 energy:'energy charges|energy charge|energy cost|energy amount|billed energy',
 confirmed:'ledger payments|confirmed payments',peak:'peak kva|peak demand|measured demand|maximum demand kva',
 floor:'contract floor|minimum demand|floor kva',demandRate:'price per kva|rate per kva|demand rate|p kva',
 demand:'demand charge|demand charges|capacity charge',altRate:'alternative rate',uncertainty:'usage uncertainty',
 kind:'document type|type',currency:'currency code'
}
const clean=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const names=Object.entries(aliases).flatMap(([k,v])=>[...new Set([k.toLowerCase(),...v.split('|')])].map(n=>[n,k])).sort((a,b)=>b[0].length-a[0].length)
const dict=new Map(names)
const foreign=/\b(USD|EUR|GBP|ZAR|AUD|CAD|JPY|INR|KES|NAD)\b|[$€£]/i
function month(raw){
 let s=raw.trim()
 const named=s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s./-]+(20\d\d|19\d\d)\b/i)
 if(named)return named[2]+'-'+String(1+'jan feb mar apr may jun jul aug sep oct nov dec'.indexOf(named[1].toLowerCase())/4).padStart(2,'0')
 const iso=s.match(/^(19\d\d|20\d\d)[./-](0?[1-9]|1[0-2])(?:[./-]\d{1,2})?$/)
 if(iso)return iso[1]+'-'+iso[2].padStart(2,'0')
 const local=s.match(/^(?:\d{1,2}[./-])?(0?[1-9]|1[0-2])[./-](19\d\d|20\d\d)$/)
 if(local)return local[2]+'-'+local[1].padStart(2,'0')
 if(/^\d{5}$/.test(s)&&+s>=25569&&+s<73050)return new Date((Number(s)-25569)*86400000).toISOString().slice(0,7)
 return ''
}
function value(k,raw){
 let s=String(raw).trim()
 if(k==='period')return month(s)
 if(['reference','site'].includes(k))return /^[a-z\d][a-z\d ._/-]{0,47}$/i.test(s)&&!/\d{9}/.test(s)?s:''
 if(k==='kind')return /quot(e|ation)/i.test(s)?'quote':'invoice'
 if(foreign.test(s))throw Error('Only BWP figures can be compared in this workspace.')
 s=s.replace(/^(?:\(?\d+(?:\.\d+)?\s*%\)?\s*:?\s*)/,'').replace(/\b(?:BWP|Pula)\b/gi,'').replace(/^\s*P\s*(?=[\d.-])/i,'').replace(/\s*(?:kWh|kVA|\/kWh|\/kVA)$/i,'').trim()
 if(/^\(.+\)$/.test(s))s='-'+s.slice(1,-1)
 if(!/^-?(?:\d{1,3}(?:[, \u00a0]\d{3})+|\d{1,10})(?:\.\d{1,6})?$/.test(s))return ''
 if(['payments','credits'].includes(k))s=s.replace(/^-/,'')
 return s.replace(/[, \u00a0]/g,'')
}
function rowBuilder(){
 const row={},issues=new Set(),conflict=new Set()
 function set(k,s){
  if(!s||conflict.has(k))return
  const v=value(k,s)
  if(!v){issues.add(k);return}
  if(row[k]!=null&&row[k]!==v){
   issues.add(k);conflict.add(k);delete row[k];return
  }
  row[k]=v
 }
 return {set,result:()=>({row,issues:[...issues]})}
}
export function extract(text){
 if(text.length>500000)throw Error('Too much text in this document. Split it by bill.')
 if(foreign.test(text))throw Error('Check currency. This workspace only compares BWP documents.')
 const {set,result}=rowBuilder()
 set('kind',/\b(?:quotation|quote|estimate)\b/i.test(text)?'quote':'invoice')
 const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean)
 for(let i=0;i<lines.length;i++){
  const raw=lines[i]
  if(raw.length>500)continue
  const key=clean(raw)
  for(const [label,k] of names){
   if(k==='kind'||k==='currency'||(!key.startsWith(label+' ')&&key!==label))continue
   const words=raw.matchAll(/[a-z0-9]+/gi)
   let end
   for(const _ of label.split(' ')){
    const m=words.next().value
    end=m.index+m[0].length
   }
   let rest=raw.slice(end).replace(/^[\s:.#=|]+/,'').trim()
   if(!rest&&i+1<lines.length&&/^(?:BWP\s*|P\s*)?[-(]?\d/.test(lines[i+1]))rest=lines[i+1]
   if(k==='reference'&&label==='invoice'&&!/[:#]/.test(raw))continue
   set(k,rest)
   break
  }
  const ext=raw.match(/([\d,.]+)\s*kwh\s*(?:x|×|@)\s*(?:P|BWP)?\s*([\d.]+)(?:\s*\/kwh)?\s*(?:=)?\s*(?:P|BWP)?\s*([\d,.]+)$/i)
  if(ext){set('kwh',ext[1]);set('rate',ext[2]);set('energy',ext[3])}
 }
 return result()
}
export function parseCsv(raw){
 const text=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')
 const delimiter=['\t',';',','].find(c=>text.slice(0,Math.max(text.indexOf('\n'),0)||256).includes(c))||','
 const rows=[]
 let row=[],s='',quoted=false
 for(let i=0;i<=text.length;i++){
  const ch=text[i]??'\n'
  if(ch==='"'){
   if(quoted&&text[i+1]==='"'){s+='"';i++}
   else quoted=!quoted
  }else if(!quoted&&(ch===delimiter||ch==='\n')){
   row.push(s.trim());s=''
   if(ch==='\n'){rows.push(row);row=[]}
  }else s+=ch
  if(row.length>128||rows.length>5000||s.length>20000)throw Error('Spreadsheet exceeds safe limits.')
 }
 if(quoted)throw Error('Unclosed quotation in CSV.')
 return rows
}
export function sheet(rows){
 const header=r=>Array.from(r,v=>dict.get(clean(v??'').replace(/ (?:bwp|pula|p)$/,'')))
 const pos=rows.slice(0,30).findIndex(r=>{const ks=header(r);return ks.includes('charges')&&ks.includes('tax')})
 if(pos<0)return []
 const keys=header(rows[pos])
 const known=keys.filter(Boolean)
 if(new Set(known).size!==known.length)throw Error('Two columns map to the same field. Use distinct column names.')
 const out=[]
 rows.slice(pos+1).forEach((cells,j)=>{
  if(!cells.some(v=>String(v??'').trim()))return
  const b=rowBuilder()
  keys.forEach((k,i)=>{
   if(k==='currency'){
    if(cells[i]&&!/^(BWP|Pula|P)$/i.test(cells[i]))throw Error('Currency must be BWP.')
   }else if(k)b.set(k,String(cells[i]??'').trim())
  })
  const draft=b.result()
  if(Object.keys(draft.row).length||draft.issues.length)out.push({...draft,line:pos+j+2})
 })
 return out
}
