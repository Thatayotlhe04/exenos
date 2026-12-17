import {extract,sheet,parseCsv} from './extract.mjs'
const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data)
const fail=msg=>{throw Error(msg)}
const cap=8*1024*1024
// Read only worksheet and shared-string XML. No workbook scripts, formulas,
// external links, media or embedded objects are executed or fetched.
export function workbookParts(bytes){
 const v=new DataView(bytes.buffer)
 const u16=n=>v.getUint16(n,true),u32=n=>v.getUint32(n,true)
 let end=bytes.length-22
 while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--
 if(end<0||u32(end)!==0x06054b50||u16(end+10)>500)fail('Unsupported Excel archive.')
 const files=new Map()
 let remaining=16*1024*1024
 for(let n=0,p=u32(end+16);n<u16(end+10);n++){
  if(u32(p)!==0x02014b50)fail('Invalid workbook.')
  const key=decode(bytes.subarray(p+46,p+46+u16(p+28)))
  if(/^xl\/(?:sharedStrings|worksheets\/sheet\d+)\.xml$/.test(key)){
   if(files.has(key)||u16(p+8)&1||![0,8].includes(u16(p+10)))fail('Unsupported or protected workbook.')
   const local=u32(p+42),start=local+30+u16(local+26)+u16(local+28)
   const size=u32(p+20),method=u16(p+10),length=u32(p+24)
   if(u32(local)!==0x04034b50||start+size>end||length>remaining)fail('Invalid worksheet size.')
   files.set(key,async()=>{
    const data=bytes.slice(start,start+size)
    let stream=new Blob([data]).stream()
    if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
    const chunks=[],reader=stream.getReader()
    for(;;){
     const {done,value}=await reader.read()
     if(done)break
     remaining-=value.length
     if(remaining<0){await reader.cancel();fail('Workbook expands beyond 16 MiB. Split the file.')}
     chunks.push(value)
    }
    const raw=new Blob(chunks)
    if(raw.size!==length)fail('Truncated worksheet.')
    const xml=await raw.text()
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))fail('Unsupported workbook XML.')
    return xml
   })
  }
  p+=46+u16(p+28)+u16(p+30)+u16(p+32)
 }
 return files
}
async function workbook(bytes){
 const files=workbookParts(bytes)
 const parse=async read=>{
    const doc=new DOMParser().parseFromString(await read(),'application/xml')
    if(doc.querySelector('parsererror'))fail('Invalid worksheet format.')
    return doc
 }
 const all=(el,tag)=>Array.from(el.getElementsByTagNameNS('*',tag))
 const strings=files.get('xl/sharedStrings.xml')
 const shared=strings?all(await parse(strings),'si').map(el=>el.textContent):[]
 const sheets=[]
 for(const [name,read] of files)if(name.includes('/sheet')){
  const rows=[]
  let formula=false
  for(const r of all(await parse(read),'row')){
   const cells=[],idx=Number(r.getAttribute('r')||rows.length+1)
   if(!Number.isInteger(idx)||idx<1||idx>5000)fail('Limit each sheet to 5,000 rows.')
   for(const c of all(r,'c')){
    const col=(c.getAttribute('r')||'').match(/^[A-Z]+/)?.[0]
    const i=col?[...col].reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1:cells.length
    if(i>127)fail('Limit each sheet to 128 columns.')
    if(all(c,'f').length)formula=true
    const raw=all(c,'v')[0]?.textContent||'',t=c.getAttribute('t')
    cells[i]=t==='s'?shared[Number(raw)]||'':t==='inlineStr'?c.textContent:raw
   }
   rows[idx-1]=cells
  }
  sheets.push({rows:Array.from(rows,r=>r||[]),number:Number(name.match(/\d+/)[0]),formula})
 }
 return sheets
}
let ocrLib
async function recognise(canvas,notify,signal){
 const base=location.origin+'/readers'
 ocrLib??=new Promise((resolve,reject)=>{
  const s=document.createElement('script')
  s.src=base+'/tesseract.min.js'
  s.onload=resolve;s.onerror=()=>reject(Error('OCR could not load. Check your connection.'))
  document.head.append(s)
 })
 await ocrLib
 signal.throwIfAborted()
 let worker,timer
 const timeout=new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('Image processing timed out. Try a closer photo.')),90000)
  signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
 })
 const run=async()=>{
  let failed
  const error=new Promise((_,reject)=>{failed=()=>reject(Error('Could not initialise the local text reader.'))})
  const create=Tesseract.createWorker('eng',1,{
   workerPath:base+'/worker.min.js',corePath:base,langPath:base,workerBlobURL:false,gzip:false,
   cacheMethod:'none',errorHandler:failed,logger:m=>{if(m.status==='recognizing text')notify('Reading text · '+Math.round(m.progress*100)+'%')}
  })
  worker=await Promise.race([create,error])
  signal.throwIfAborted()
  const first=(await Promise.race([worker.recognize(canvas,{rotateAuto:true}),error])).data
  const score=d=>{
   const a=extract(d.text)
   return d.confidence+['charges','tax','closing','period','reference','kwh','meter'].filter(k=>a.row[k]).length*10-a.issues.length*5
  }
  if(first.confidence>=85&&extract(first.text).row.charges&&extract(first.text).row.tax)return first
  notify('Improving contrast and reading again…')
  const ctx=canvas.getContext('2d'),img=ctx.getImageData(0,0,canvas.width,canvas.height)
  for(let i=0;i<img.data.length;i+=4){
   const g=img.data[i]*.299+img.data[i+1]*.587+img.data[i+2]*.114
   img.data[i]=img.data[i+1]=img.data[i+2]=(g-155)*1.7+155
  }
  ctx.putImageData(img,0,0)
  const second=(await Promise.race([worker.recognize(canvas,{rotateAuto:true}),error])).data
  const best=score(second)>score(first)?second:first
  const a=extract(first.text).row,b=extract(second.text).row
  const conflicts=Object.keys(a).filter(k=>b[k]&&a[k]!==b[k])
  return {...best,conflicts}
 }
 try{return await Promise.race([run(),timeout])}finally{clearTimeout(timer);await worker?.terminate()}
}
const canvas=(w,h)=>{
 const el=document.createElement('canvas')
 el.width=Math.ceil(w);el.height=Math.ceil(h)
 if(!w||!h||w*h>6000000||Math.max(w,h)>5000)fail('Unsupported image dimensions.')
 const c=el.getContext('2d',{willReadFrequently:true})
 c.fillStyle='#fff';c.fillRect(0,0,w,h)
 return el
}
async function pdf(bytes,notify,signal){
 const lib=await import('/readers/pdf.mjs')
 lib.GlobalWorkerOptions.workerSrc='/readers/pdf.worker.mjs'
 const task=lib.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,useSystemFonts:true,maxImageSize:18000000,
  disableFontFace:true,stopAtErrors:true,useWasm:false,enableScripting:false})
 const abort=()=>task.destroy()
 signal.addEventListener('abort',abort,{once:true})
 try{
  const doc=await task.promise
  if(doc.numPages>20)fail('Split this PDF into files of up to 20 pages.')
  const pages=[]
  for(let n=1;n<=doc.numPages;n++){
   signal.throwIfAborted()
   notify('Reading page '+n+' of '+doc.numPages)
   const page=await doc.getPage(n),rows=[]
   const content=await page.getTextContent()
   if(content.items.length>30000)fail('Too many text fragments on one page.')
   for(const it of content.items.filter(i=>i.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
    const y=it.transform[5]
    if(!rows.length||Math.abs(rows.at(-1).y-y)>3)rows.push({y,parts:[]})
    rows.at(-1).parts.push(it)
   }
   const text=rows.map(r=>r.parts.sort((a,b)=>a.transform[4]-b.transform[4]).map(it=>it.str).join(' ')).join('\n')
   const draft=extract(text)
   if(text.trim().length<20||(!draft.row.charges&&!draft.row.closing&&!draft.row.energy)){
    const dims=page.getViewport({scale:1})
    const viewport=page.getViewport({scale:Math.min(3,2400/Math.max(dims.width,dims.height))})
    const el=canvas(viewport.width,viewport.height)
    await page.render({viewport,canvasContext:el.getContext('2d'),annotationMode:0}).promise
    const read=await recognise(el,notify,signal)
    pages.push({...read,page:n,ocr:true})
   }else pages.push({page:n,text})
   page.cleanup()
  }
  const groups=[]
  for(const page of pages){
   const ref=extract(page.text).row.reference
   if(!groups.length||ref&&groups.at(-1).ref&&ref!==groups.at(-1).ref)groups.push({ref,pages:[]})
   groups.at(-1).ref||=ref
   groups.at(-1).pages.push(page)
  }
  return groups.map(g=>({...extract(g.pages.map(p=>p.text).join('\n')),page:g.pages[0].page,
   conflicts:g.pages.flatMap(p=>p.conflicts||[]),ocr:g.pages.some(p=>p.ocr),weak:g.pages.some(p=>p.confidence<78)}))
 }finally{signal.removeEventListener('abort',abort);await task.destroy()}
}
export async function readDocument(file,notify,signal){
 const ext=file.name.split('.').pop().toLowerCase()
 if(!file.size||file.size>cap)fail('Choose a non-empty file up to 8 MiB.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
 signal.throwIfAborted()
 let drafts=[]
 if(['csv','tsv','xlsx'].includes(ext)){
  const tables=ext==='xlsx'?await workbook(bytes):[{rows:parseCsv(decode(bytes))}]
  for(const table of tables){
   let records=sheet(table.rows)
   if(!records.length){
    const single=extract(table.rows.map(r=>r.join(' ')).join('\n'))
    if(single.row.charges||single.row.closing)records=[single]
    else if(table.rows.some(r=>r.some(Boolean)))fail('No invoice header found. Check each worksheet or use the CSV template.')
   }
   drafts.push(...records.map(d=>({...d,sheet:table.number,formula:table.formula})))
  }
 }else if(ext==='pdf')drafts=await pdf(bytes,notify,signal)
 else if(['jpg','jpeg','png','webp'].includes(ext)){
  const image=await createImageBitmap(file)
  try{
   const scale=Math.min(2,2350/Math.max(image.width,image.height))
   const el=canvas(image.width*scale,image.height*scale)
   el.getContext('2d').drawImage(image,0,0,el.width,el.height)
   const result=await recognise(el,notify,signal)
   drafts=[{...extract(result.text),ocr:true,conflicts:result.conflicts,weak:result.confidence<78}]
  }finally{image.close()}
 }else fail('Choose a PDF, JPG, PNG, WebP, XLSX, TSV or CSV file.')
 if(!drafts.length)fail('No document rows found.')
 return drafts.map((d,i)=>{
  const {row,issues,line,page,sheet}=d
  for(const k of d.conflicts||[]){delete row[k];if(!issues.includes(k))issues.push(k)}
  if(!row.reference)issues.push('reference')
  if(!row.reference)row.reference='Doc-'+hash.slice(0,8)+'-'+(i+1)
  return {...d,row,issues,source:{format:ext,hash,line,page,sheet,ocr:!!d.ocr},filename:file.name}
 })
}
