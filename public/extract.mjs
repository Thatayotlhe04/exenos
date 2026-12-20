// PRISM, in the browser. No source bytes or unrecognised fields leave this module.
export const labels={
 estimatedDemand:'Estimated demand',specialTerms:'Special contract terms',
 serviceStart:'Service start',serviceEnd:'Service end',
 adjustment:'Signed adjustments incl. VAT',taxable:'Taxable base',vatRate:'VAT %',unit:'Peak unit',tariff:'BPC class',reference:'Invoice reference',period:'Billing month',site:'Supply point',opening:'Opening balance',
 charges:'Charges before tax',tax:'Tax',credits:'Credits',payments:'Payments',closing:'Balance due',
 kwh:'Usage (kWh)',rate:'P per kWh',energy:'Energy charge',confirmed:'Ledger payments',
 peak:'Measured peak',floor:'Floor (flat only)',demandRate:'Demand unit rate',demand:'Demand charge',altRate:'Alternative P/kWh',uncertainty:'Usage ± kWh'
}
const aliases={
 estimatedDemand:'estimated demand|demand estimated|demand reading type',
 specialTerms:'special terms|special contract terms',
 serviceStart:'service start|service start date|service from',serviceEnd:'service end|service end date|service to',
 reference:'reference|invoice|invoice number|invoice no|invoice id|invoice ref|bill no|bill number|document no|quote number|quotation no|quote no|quotation number|ref',
 period:'period|month|billing period|billing month|period ending|invoice date|bill date|statement date|billing date|date of invoice|quote date|service month',
 meter:'meter no|meter number|meter id|meter serial number|meter serial|meter code',tariff:'tariff class|customer class|tariff category|bpc class|type of user',unit:'demand unit|peak unit',adjustment:'net adjustments|signed adjustments|adjustments incl vat|signed adjustments incl vat',vatRate:'vat rate|vat percent',taxable:'taxable base|vat base|taxable amount',site:'site|site label|supply point|site name|location|branch|property',
 opening:'opening balance|previous balance|balance b fwd|previous account balance|balance brought forward|brought forward|balance b f|balance bf|balance forward|prior balance',
 charges:'subtotal of current charges|sub total of current charges|current charges|charges before tax|current charges before tax|charges excl vat|electricity charges excl vat|current month charges excl vat|total charges excl vat|charges excluding vat|current charges excl vat|current charges excluding vat|total before tax|net charges|subtotal|sub total|net amount|total excl vat|total excluding vat|total charges before tax',
 tax:'vat|value added tax|tax amount|vat amount|total tax|total vat|sales tax',
 credits:'credit|credits applied|credit adjustment|credit adjustments|credit notes|discount|total credits',
 payments:'payment|payment received|payments received|total payments|amount paid|payments made|less payments|payments applied|last payment',
 closing:'closing balance|outstanding balance|balance due|total balance due|amount due|total amount due|amount payable|total due|invoice total|total incl vat|total including vat|net payable|grand total|quote total|quotation total|total payable|current balance|balance outstanding',
 kwh:'electricity consumption kwh|electricity consumption|energy used|usage|units consumed|consumption|consumption kwh|metered usage|total kwh|active energy kwh|total units consumed|energy consumption|energy consumption kwh|usage kwh|units kwh',
 rate:'unit price|unit rate|rate per kwh|price per kwh|rate p kwh|energy rate|p kwh|bwp kwh',
 energy:'electricity charge|energy charges|energy charge|energy cost|energy amount|billed energy',
 confirmed:'ledger payments|confirmed payments',peak:'demand read|peak kva|peak demand|measured demand|maximum demand kva|maximum demand kw|maximum demand|measured maximum demand|monthly maximum demand',
 floor:'contract floor|minimum demand|floor kva',demandRate:'price per kva|rate per kva|demand rate|p kva',
 demand:'maximum demand charges|demand charge|demand charges|maximum demand charge|capacity charge',altRate:'alternative rate',uncertainty:'usage uncertainty',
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
 if(k==='specialTerms'||k==='estimatedDemand'){
  if(/^(yes|true|1)$/i.test(s))return true
  if(/^(no|false|0)$/i.test(s))return false
  if(k==='estimatedDemand'&&/^estimated$/i.test(s))return true
  if(k==='estimatedDemand'&&/^(actual|measured)$/i.test(s))return false
  return ''
 }
 if(k==='serviceStart'||k==='serviceEnd'){
  if(!/^(?:19|20)\d\d-\d\d-\d\d$/.test(s))return ''
  const date=new Date(s+'T00:00:00Z')
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===s?s:''
 }
 if(k==='tariff'){
  const key=clean(s)
  if(/^(small( business)?|tou 6)$/.test(key))return 'small'
  if(/^(medium( business)?|tou 7)$/.test(key))return 'medium'
  if(/^(large( business| power user)?|lpu)$/.test(key))return 'large'
  return key==='mining'?'mining':''
 }
 if(k==='meter')return /^[a-z0-9][a-z0-9_-]{2,40}$/i.test(s)?s.toUpperCase():''
 if(k==='unit')return /^kva$/i.test(s)?'kVA':/^kw$/i.test(s)?'kW':''
 if(k==='vatRate')s=s.replace(/%$/,'')
 if(k==='reference'&&/^\d{9,20}$/.test(s))return s
 if(['reference','site'].includes(k))return /^[a-z\d][a-z\d ._/-]{0,47}$/i.test(s)&&!/\d{9}/.test(s)?s:''
 if(k==='kind')return /quot(e|ation)/i.test(s)?'quote':'invoice'
 if(foreign.test(s))throw Error('Only BWP figures can be compared in this workspace.')
 s=s.replace(/^@\s*/,'').replace(/^(?:\(?\d+(?:\.\d+)?\s*%\)?\s*:?\s*)/,'').replace(/\b(?:BWP|Pula)\b/gi,'').replace(/^\s*P\s*(?=[\d.-])/i,'').replace(/\s*(?:kWh|kVA|kW|\/kWh|\/kVA)$/i,'').trim()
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
  if(v===''){
   issues.add(k)
   if(['estimatedDemand','specialTerms','serviceStart','serviceEnd'].includes(k)){
    conflict.add(k)
    delete row[k]
   }
   return
  }
  if(row[k]!=null&&row[k]!==v){
   issues.add(k);conflict.add(k);delete row[k];return
  }
  row[k]=v
 }
 return {set,result:()=>{
  if(!row.period&&!issues.has('period')&&row.serviceStart&&row.serviceEnd&&
     row.serviceStart.slice(0,7)===row.serviceEnd.slice(0,7))row.period=row.serviceStart.slice(0,7)
  return {row,issues:[...issues].filter(k=>!row[k]||conflict.has(k))}
 }}
}
export function fieldLabel(line){
 const key=clean(line)
 return names.find(([label])=>key===label||key.startsWith(label+' '))?.[1]
}
export const serviceInterval=raw=>raw.match(/^(?:billing|service) period\s*[:=]?\s*(\d{4}-\d\d-\d\d)\s*(?:to|–|—| - )\s*(\d{4}-\d\d-\d\d)$/i)
export function extract(text){
 if(text.length>500000)throw Error('Too much text in this document. Split it by bill.')
 if(foreign.test(text))throw Error('Check currency. This workspace only compares BWP documents.')
 const {set,result}=rowBuilder()
 const quote=/^\s*(?:document type\s*[:=]?\s*)?(?:quotation|quote|estimate)(?:\s*(?:no\.?|number|ref|#|total|:)(?:\s|:|$)|\s*$)/im.test(text)
 const bill=/^\s*(?:(?:tax|electricity)\s+)?invoice(?:\s|:|$)/im.test(text)
 set('kind',quote&&!bill?'quote':'invoice')
 const bpc=/botswana power corporation/i.test(text)
 const lines=text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).flatMap(l=>{
  if(l.length>500||!(/\s{3,}/.test(l)))return [l]
  const cells=l.split(/\s{3,}/)
  return cells.every(c=>fieldLabel(c)&&/\d/.test(c))?cells:[l]
 })
 for(let i=0;i<lines.length;i++){
  const raw=lines[i]
  if(raw.length>500)continue
  const interval=serviceInterval(raw)
  if(interval){
   set('serviceStart',interval[1])
   set('serviceEnd',interval[2])
   continue
  }
  // Do not silently assume a full month if a printed range is ambiguous.
  if(/^(service|billing) period\b/i.test(raw)&&/\d[./-]\d.*(?:\bto\b|[-–—]).*\d[./-]\d/i.test(raw)){
   set('serviceStart','unknown')
   set('serviceEnd','unknown')
   continue
  }
  const key=clean(raw)
  for(const [label,k] of names){
   if(k==='kind'||k==='currency'||(!key.startsWith(label+' ')&&key!==label))continue
   const words=raw.matchAll(/[a-z0-9]+/gi)
   let end
   for(const _ of label.split(' ')){
    const m=words.next().value
    end=m.index+m[0].length
   }
   let rest=raw.slice(end).replace(/^[\s:.#=|)]+/,'').trim()
   if(!rest&&i+1<lines.length&&/^(?:BWP\s*|P\s*)?[-(]?\d/.test(lines[i+1]))rest=lines[i+1]
   if(k==='reference'&&label==='invoice'&&!/[:#]/.test(raw))continue
   set(k,rest)
   break
  }
  const demand=raw.match(/(?:peak|maximum demand|measured demand)[^\n]*?\b(kva|kw)\b/i)
  if(demand)set('unit',demand[1])
  const vat=raw.match(/^vat\s*(?:at|@|:)?\s*\(?(\d+(?:\.\d+)?)\s*%/i)
  if(vat)set('vatRate',vat[1])
  const ext=raw.match(/([\d,.]+)\s*kwh\s*(?:x|×|@)\s*(?:P|BWP)?\s*([\d.]+)(?:\s*\/kwh)?\s*(?:=)?\s*(?:P|BWP)?\s*([\d,.]+)$/i)
  if(ext){set('kwh',ext[1]);set('rate',ext[2]);set('energy',ext[3])}
 }
 const draft=result()
 if(quote&&bill||/\bestimate(?:d)?\b/i.test(text))draft.issues.push('kind')
 if(bpc){
  // Older statements show a separate levy after VAT. Require review of its
  // inclusion, rather than silently adding it to ambiguous current charges.
  const levies=lines.filter(l=>/^(national standard cost|rural electrification|electricity) levy\b/i.test(l))
  const subtotal=lines.some(l=>/^sub[ -]?total of current charges\b/i.test(l))
  const levy=levies.length===1?value('charges',levies[0].replace(/^.+?levy\s*[:=]?\s*/i,'')):''
  if(levies.length){
   draft.issues.push('charges')
   if(subtotal&&levy&&draft.row.charges&&[levy,draft.row.charges].every(x=>/^\d+(\.\d{1,2})?$/.test(x))){
    const net=draft.row.charges
    if(draft.row.vatRate&&!draft.row.taxable)draft.row.taxable=net
    draft.row.charges=((Math.round(Number(net)*100)+Math.round(Number(levy)*100))/100).toFixed(2)
    draft.levyHint='Check that the separate levy of P'+levy+' belongs outside the P'+net+' subtotal. The draft includes it once.'
   }
  }
 }
 return draft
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
   }else if(k){
    b.set(k,String(cells[i]??'').trim())
    const unit=k==='peak'&&String(rows[pos][i]).match(/\b(kva|kw)\b/i)
    if(unit)b.set('unit',unit[1])
   }
  })
  const draft=b.result()
  if(Object.keys(draft.row).length||draft.issues.length)out.push({...draft,line:pos+j+2})
 })
 return out
}
