import {extract,fieldLabel,serviceInterval} from './extract.mjs'

const numeric=/^(?:P|BWP)?\s*[-(]?\d[\d., ]*\)?$/i
const union=words=>({
 x:Math.min(...words.map(w=>w.x)), y:Math.min(...words.map(w=>w.y)),
 right:Math.max(...words.map(w=>w.x+w.w)), bottom:Math.max(...words.map(w=>w.y+w.h))
})
function segment(words,page,pass){
 const box=union(words)
 const text=words.map(w=>w.text).join(' ')
 const scores=words.map(w=>w.confidence).filter(Number.isFinite)
 const last=words.at(-1)
 return {text,page,pass,box,confidence:scores.length?Math.min(...scores):null,
  number:numeric.test(last.text)?union([last]):null}
}
export function tsvWords(tsv){
 if(!tsv||tsv.length>4000000)throw Error('Scan layout unavailable. Try a clearer image.')
 const words=[]
 for(const row of tsv.split(/\r?\n/)){
  const a=row.split('\t')
  if(a[0]!=='5'||!a[11]?.trim())continue
  const [x,y,w,h,confidence]=a.slice(6,11).map(Number)
  words.push({x,y,w,h,confidence,text:a[11].trim(),line:a.slice(1,5).join('.')})
 }
 return words
}
export function pdfWords(items,viewport,transform){
 return items.filter(t=>t.str?.trim()).map(t=>{
  const [a,b,c,d,x,y]=transform(viewport.transform,t.transform)
  const h=Math.hypot(c,d)
  return {x,y:y-h,w:t.width*viewport.scale,h,text:t.str.trim(),rotated:Math.abs(a)<Math.abs(b)}
 })
}
export function layout(words,page,pass){
 if(words.length>30000)throw Error('Page has too many fragments.')
 const lines=[],bands=[]
 let uncertain=false
 // A PDF producer sometimes writes several visual cells in one text item.
 // Preserve their shared source rectangle instead of inventing offsets.
 function emit(group){
  const span=segment(group,page,pass)
  const parts=span.text.split(/\s{3,}/)
  if(parts.length>1&&parts.length<12&&parts.every(s=>fieldLabel(s)&&/\d/.test(s))){
   for(const text of parts)lines.push({...span,text,box:{...span.box},number:null})
   uncertain=true
  }else lines.push(span)
 }
 for(const w of words.sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2))){
  if(![w.x,w.y,w.w,w.h].every(Number.isFinite)||w.h<=0||w.w<0){uncertain=true;continue}
  if(w.rotated)uncertain=true
  const y=w.y+w.h/2,band=bands.at(-1)
  if(!band||Math.abs(y-band.y)>Math.max(1.5,Math.min(w.h,band.h)*.58))bands.push({y,h:w.h,words:[w]})
  else band.words.push(w)
 }
 // Separate columns only at a known label. Keep distant right-aligned
 // amounts attached to their labels. Never guess between adjacent amounts.
 for(const b of bands){
  const sorted=b.words.sort((a,b)=>a.x-b.x)
  if(sorted.length>512)throw Error('Too many columns to read safely.')
  let group=[]
  for(const [i,w] of sorted.entries()){
   const prev=group.at(-1)
   if(prev&&w.x-prev.x-prev.w>Math.max(1,b.h*.72)){
    const prefix=sorted.slice(i,i+6).map(v=>v.text).join(' ')
    const before=group.map(v=>v.text).join(' ')
    if(fieldLabel(prefix)&&/\d/.test(before)){
     emit(group)
     group=[]
    }else if(numeric.test(w.text)&&numeric.test(prev.text))uncertain=true
   }
   group.push(w)
  }
  if(group.length)emit(group)
 }
 // Allow a wrapped, indented label but never combine two different rows
 // containing amounts. Keep both bands visible in the evidence crop.
 const joined=[]
 for(const l of lines){
  const prev=joined.at(-1)
  if(prev&&!/\d/.test(prev.text)&&l.box.y-prev.box.bottom<(l.box.bottom-l.box.y)*1.35&&
   Math.abs(l.box.x-prev.box.x)<(l.box.bottom-l.box.y)*2&&!fieldLabel(l.text)&&
   fieldLabel(prev.text+' '+l.text)&&/\d/.test(l.text)){
   const merged=prev.text+' '+l.text
   if(!fieldLabel(prev.text)||fieldLabel(merged)!==fieldLabel(prev.text)||numeric.test(l.text)||/^(charge|charges|balance|rate|number|demand|base|amount|date)\b/i.test(l.text)){
    prev.text=merged;prev.box.bottom=l.box.bottom;prev.box.right=Math.max(l.box.right,prev.box.right)
    prev.number=l.number
    if(l.confidence!=null)prev.confidence=Math.min(prev.confidence??100,l.confidence)
    continue
   }
  }
  joined.push(l)
 }
 return {lines:joined,uncertain}
}
export function fromLines(lines){
 const text=lines.map(l=>l.text).join('\n')
 const draft=extract(text),spans={}
 const add=(k,l)=>{
  const list=spans[k]??=[]
  if(list.length<12)list.push(l)
 }
 for(const [i,l] of lines.entries()){
  if(serviceInterval(l.text)){
   add('serviceStart',l)
   add('serviceEnd',l)
   if(draft.row.period===draft.row.serviceStart?.slice(0,7))add('period',l)
   continue
  }
  const label=fieldLabel(l.text)
  if(label==='issued'&&!draft.issueDateOnly)continue
  const k=label==='issued'?'period':label
  if((k==='serviceStart'||k==='serviceEnd')&&draft.row.period===draft.row[k]?.slice(0,7))add('period',l)
  if(k&&k!=='kind'&&k!=='currency'){
   add(k,l)
   if(!/\d/.test(l.text)&&numeric.test(lines[i+1]?.text||'')&&lines[i+1].page===l.page)add(k,lines[i+1])
   if(k==='tax'&&l.text.includes('%'))add('vatRate',l)
   if(k==='peak'&&/\bkva?\b|\bkw\b/i.test(l.text))add('unit',l)
  }
  if(/\bkwh\s*(?:x|×|@)/i.test(l.text))for(const key of ['kwh','rate','energy'])add(key,l)
  if(/^(national standard cost|rural electrification|electricity) levy\b/i.test(l.text))add('charges',l)
 }
 if(draft.levyHint&&!spans.taxable)spans.taxable=spans.charges
 return {...draft,spans}
}
export function groupPages(pages){
 const groups=[]
 let expected=null
 for(const page of pages){
  const text=page.lines.map(l=>l.text).join('\n')
  const {reference:ref,meter}=page.row
  const period=page.issueDateOnly?undefined:page.row.period
  const markers=[...text.matchAll(/\bpage\s+(\d+)\s*(?:of|\/)\s*(\d+)\b/gi)]
  const index=Number(markers[0]?.[1]),total=Number(markers[0]?.[2])
  const last=groups.at(-1)
  if(markers.length>1&&new Set(markers.map(m=>m[1]+'/'+m[2])).size>1)
   throw Error('Several page numbers on one sheet. Separate the statements before importing.')
  const different=!!(ref&&last?.ref&&ref!==last.ref)
  const conflict=!!(meter&&last?.meter&&meter!==last.meter||period&&last?.period&&period!==last.period)
  const broken=markers.length>1||markers.length===1&&(!index||total<index||total>20)
  const restart=index===1||different||conflict
  const continues=expected&&expected.index===index&&expected.total===total&&!restart
  if(expected&&!continues)last.boundary='Missing or conflicting page sequence'
  if(!last||restart||(!expected&&index>1)||last.complete&&!continues){
   groups.push({pages:[]})
  }
  const group=groups.at(-1)
  if(broken||index>1&&!continues||conflict&&!different||page.issues.includes('reference')||
    (last&&group!==last&&!different&&(!ref||ref===last.ref))||
    (last&&group===last&&!continues&&(!ref||!group.ref)))
   group.boundary='Check page boundaries and invoice identity'
  group.pages.push(page)
  group.ref||=ref;group.meter||=meter;group.period||=period
  group.complete=index===total
  expected=index<total?{index:index+1,total}:null
 }
 if(expected)groups.at(-1).boundary='Last page missing'
 return groups
}
