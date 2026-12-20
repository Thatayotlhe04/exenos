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
import {layout,tsvWords,pdfWords,fromLines,groupPages} from './layout.mjs'
import {preflight} from './preflight.mjs'
const canvas=(w,h)=>{
 if(!(w>0&&h>0)||w*h>6000000||Math.max(w,h)>5000)fail('Unsupported image dimensions.')
 const el=document.createElement('canvas')
 el.width=Math.ceil(w);el.height=Math.ceil(h)
 const c=el.getContext('2d',{willReadFrequently:true})
 c.fillStyle='#fff';c.fillRect(0,0,el.width,el.height)
 return el
}
function rotate(source,angle){
 if(!angle)return source
 const c=canvas(source.width,source.height),g=c.getContext('2d')
 g.translate(c.width/2,c.height/2);g.rotate(angle)
 g.drawImage(source,-c.width/2,-c.height/2)
 return c
}
// Estimate the slope only with several long, consistent OCR lines.
function correction(words){
 const rows=new Map(),slopes=[]
 for(const w of words){
  if(!rows.has(w.line))rows.set(w.line,[])
  rows.get(w.line).push(w)
 }
 for(const row of rows.values()){
  const a=row[0],b=row.at(-1)
  if(b.x-a.x<6*a.h)continue
  const slope=(b.y+b.h-a.y-a.h)/(b.x+b.w/2-a.x-a.w/2)
  if(Math.abs(slope)<.14)slopes.push(slope)
 }
 if(slopes.length<4)return 0
 const mid=slopes.sort((a,b)=>a-b)[Math.floor(slopes.length/2)]
 return Math.abs(mid)>.014&&slopes.filter(x=>Math.abs(x-mid)<.018).length>=slopes.length*.6?-Math.atan(mid):0
}
// Local illumination normalisation on a copy. Never alter the evidence image.
function normalise(source){
 const {width:w,height:h}=source,c=canvas(w,h),g=c.getContext('2d')
 g.drawImage(source,0,0)
 const image=g.getImageData(0,0,w,h),p=image.data
 const stride=w+1,sums=new Uint32Array(stride*(h+1))
 for(let y=0;y<h;y++){
  let acc=0
  for(let x=0;x<w;x++){
   const i=4*(y*w+x)
   acc+=p[i]=(p[i]*77+p[i+1]*150+p[i+2]*29)>>8
   sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+acc
  }
 }
 for(let y=0;y<h;y++){
  const a=Math.max(0,y-30),b=Math.min(h,y+31)
  for(let x=0;x<w;x++){
   const l=Math.max(0,x-30),r=Math.min(w,x+31),i=4*(y*w+x)
   const mean=(sums[b*stride+r]-sums[b*stride+l]-sums[a*stride+r]+sums[a*stride+l])/((r-l)*(b-a))
   p[i]=p[i+1]=p[i+2]=255+3*(p[i]-mean)
  }
 }
 g.putImageData(image,0,0)
 return c
}
function crop(source,box,magnification){
 const x=Math.max(0,Math.floor(box.x-6)),y=Math.max(0,Math.floor(box.y-5))
 const w=Math.min(source.width-x,Math.ceil(box.right-x+6)),h=Math.min(source.height-y,Math.ceil(box.bottom-y+5))
 const z=Math.min(magnification,1500/w,480/h)
 const out=canvas(w*z+20,h*z+20)
 out.getContext('2d').drawImage(source,x,y,w,h,10,10,w*z,h*z)
 return out
}
let ocrLib
async function startWorker(log,errorHandler){
 const base=location.origin+'/readers'
 ocrLib??=new Promise((resolve,reject)=>{
  const s=document.createElement('script')
  s.src=base+'/tesseract.min.js'
  s.onload=resolve;s.onerror=()=>reject(Error('The local reader could not load.'))
  document.head.append(s)
 }).catch(e=>{ocrLib=null;throw e})
 await ocrLib
 return Tesseract.createWorker('eng',1,{workerPath:base+'/worker.min.js',corePath:base,
  langPath:base,workerBlobURL:false,gzip:false,cacheMethod:'none',errorHandler,logger:log})
}
function scanLines(words,page,pass,angle){
 const {lines,uncertain}=layout(words,page,pass)
 for(const line of lines)line.angle=angle
 const d=fromLines(lines)
 return {...d,lines,page,ocr:true,layoutWarning:uncertain}
}
const mainKeys=['reference','meter','period','charges','tax','closing','kwh','energy','peak','payments','opening']
const score=d=>mainKeys.filter(k=>d.row[k]!=null).length*10-Math.min(9,d.issues.length)
const numericKeys=new Set('opening charges tax credits payments closing kwh energy peak demand rate taxable'.split(' '))
// A clearer total must not erase a restriction found by another pass.
// Preserve both locations for review. Never choose between conflicting terms.
const terms=['estimatedDemand','specialTerms','serviceStart','serviceEnd']
export function reconcileTerms(best,other){
 // A second pass can read a damaged month even when the first looks valid.
 if(other.issues.includes('period')&&!other.issueDateOnly){
  delete best.row.period
  if(!best.issues.includes('period'))best.issues.push('period')
  best.spans.period=[...new Set([...(best.spans.period??[]),...(other.spans.period??[])])]
 }
 for(const k of terms){
  if(other.row[k]===undefined&&!other.issues.includes(k))continue
  if(other.row[k]!==undefined&&best.row[k]===other.row[k])continue
  delete best.row[k]
  if(!best.issues.includes(k))best.issues.push(k)
  best.spans[k]=[...new Set([...(best.spans[k]??[]),...(other.spans[k]??[])])]
 }
}
export function createReader(signal,factory=startWorker){
 let current=null,closed=false,notify=()=>{}
 // Serial, batch-scoped worker. Reset on a failed job and terminate late starts.
 function stop(){
  const old=current
  current=null
  if(old?.worker)return old.worker.terminate()
 }
 function close(){closed=true;signal.removeEventListener('abort',close);return stop()}
 signal.addEventListener('abort',close,{once:true})
 async function scan(source,status,page){
  signal.throwIfAborted()
  if(closed)fail('Batch closed.')
  notify=status
  let timer,cancel
  const guard=new Promise((_,reject)=>{
   cancel=()=>reject(signal.reason)
   timer=setTimeout(()=>reject(Error('Scan timed out. Try a clearer photo.')),90000)
   signal.addEventListener('abort',cancel,{once:true})
  })
  if(!current){
   const entry=current={}
   entry.failed=new Promise((_,reject)=>entry.reject=reject)
   entry.failed.catch(()=>{})
   entry.loading=factory(m=>{
    if(current===entry&&m.status==='recognizing text')notify('Reading text · '+Math.round(m.progress*100)+'%')
   },()=>entry.reject(Error('Local OCR failed.'))).then(w=>{
    if(current!==entry){w.terminate();throw Error('Batch ended.')}
    return entry.worker=w
   })
  }
  const job=current
  const run=async()=>{
   const worker=await job.loading
   const read=async img=>tsvWords((await worker.recognize(img,{}, {text:true,tsv:true})).data.tsv)
   const words=await read(source)
   signal.throwIfAborted()
   const first=scanLines(words,page,'Original',0)
   const angle=correction(words)
   let best=first,aligned=source
   if(angle||!first.row.charges||!first.row.tax||!first.row.closing||score(first)<40){
    notify('Checking illumination and alignment…')
    const rotated=rotate(source,angle)
    const second=scanLines(await read(normalise(rotated)),page,'Local contrast',angle)
    if(score(second)>score(first)||angle&&score(second)===score(first)){best=second;aligned=rotated}
    const other=best===first?second:first
    reconcileTerms(best,other)
    for(const [k,v] of Object.entries(other.row)){
     if(terms.includes(k))continue
     if(best.row[k]!==undefined&&v!==best.row[k]){
      best.spans[k]=[...(first.spans[k]||[]),...(second.spans[k]||[])]
      delete best.row[k];best.issues.push(k)
     }else if(best.row[k]===undefined&&numericKeys.has(k)){
      best.issues.push(k);best.spans[k]??=other.spans[k]
     }
    }
   }
   const failed=new Set(preflight(best.row).filter(c=>!c.ok).flatMap(c=>c.fields))
   const candidates=Object.keys(best.spans).filter(k=>{
    const [line]=best.spans[k]
    return numericKeys.has(k)&&best.row[k]&&best.spans[k].length===1&&line.number&&
     (line.confidence<78||failed.has(k))&&/^[\d,.]+$/.test(line.text.split(/\s+/).at(-1))
   }).sort((a,b)=>best.spans[a][0].confidence-best.spans[b][0].confidence)
   for(const k of candidates.slice(0,2)){
    signal.throwIfAborted()
    const line=best.spans[k][0]
    const image=crop(aligned,line.number,2.5)
    notify('Checking a printed amount…')
    const {data}=await worker.recognize(normalise(image),{tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.,-'},{text:true})
    const value=data.text.trim()
    // A retry may add a warning, never substitute or clear a discrepancy.
    if(/^\d{1,10}(?:\.\d{1,6})?$/.test(value.replaceAll(',',''))&&Number(value.replaceAll(',',''))!==Number(best.row[k])){
     best.issues.push(k);line.alternative=value
    }
   }
   for(const [k,spans] of Object.entries(best.spans))if(spans.some(l=>l.confidence<78))best.issues.push(k)
   best.issues=[...new Set(best.issues)]
   best.weak=best.lines.some(l=>l.confidence<78)
   return best
  }
  try{return await Promise.race([run(),guard,job.failed])}
  catch(e){await stop();throw e}
  finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);notify=()=>{}}
 }
 return {scan,close}
}
async function openPdf(bytes,signal,fn,injected){
 const lib=injected||await import('/readers/pdf.mjs')
 if(!injected)lib.GlobalWorkerOptions.workerSrc='/readers/pdf.worker.mjs'
 signal.throwIfAborted()
 const task=lib.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,useSystemFonts:true,maxImageSize:18000000,
  disableFontFace:true,stopAtErrors:true,useWasm:false,enableScripting:false})
 const abort=()=>task.destroy()
 signal.addEventListener('abort',abort,{once:true})
 try{
  const doc=await task.promise
  if(doc.numPages>20)fail('Split this PDF into files of up to 20 pages.')
  return await fn(doc,lib)
 }finally{signal.removeEventListener('abort',abort);await task.destroy()}
}
function view(page){
 const dims=page.getViewport({scale:1})
 return page.getViewport({scale:Math.min(3,2400/Math.max(dims.width,dims.height))})
}
async function renderPage(page){
 const viewport=view(page),el=canvas(viewport.width,viewport.height)
 await page.render({viewport,canvasContext:el.getContext('2d'),annotationMode:0}).promise
 return el
}
export async function pdf(bytes,notify,signal,reader,injected){
 return openPdf(bytes,signal,async(doc,lib)=>{
  const pages=[]
  for(let n=1;n<=doc.numPages;n++){
   signal.throwIfAborted()
   notify('Reading page '+n+' of '+doc.numPages)
   const page=await doc.getPage(n)
   try{
    const content=await page.getTextContent()
    if(content.items.length>30000)fail("Too many text fragments on this page.")
    const {lines,uncertain}=layout(pdfWords(content.items,view(page),lib.Util.transform),n,'PDF text')
    const draft=fromLines(lines)
    const marker=lines.some(l=>/\bpage\s+[2-9]\d*\s*(?:of|\/)\s*\d+/i.test(l.text))
    if(!draft.row.charges&&!draft.row.closing&&!draft.row.energy&&!draft.row.demand&&!draft.row.peak&&!(marker&&lines.length>3&&draft.row.kwh)){
     const scan=await reader.scan(await renderPage(page),notify,n)
     // Keep reliable pagination on text-only continuation pages.
     if(!scan.lines.length&&lines.length)pages.push({...draft,lines,page:n,layoutWarning:true})
     else{
      reconcileTerms(scan,draft)
      for(const k of ['reference','period','meter']){
       if(draft.row[k]&&draft.row[k]!==scan.row[k]){
        scan.issues.push(k);scan.layoutWarning=true
        scan.lines.push(...(draft.spans[k]||[]))
       }
      }
      if(!scan.lines.some(l=>/\bpage\s+\d+/i.test(l.text)))scan.lines.push(...lines.filter(l=>/\bpage\s+\d+/i.test(l.text)))
      const merged=fromLines(scan.lines)
      scan.issues=[...new Set([...scan.issues,...merged.issues])]
      for(const k of ['reference','period','meter'])if(draft.row[k]&&!(k==='period'&&scan.issues.includes(k)))scan.row[k]=merged.row[k]
      pages.push(scan)
     }
    }else pages.push({...draft,lines,page:n,layoutWarning:uncertain})
   }finally{page.cleanup()}
  }
  return groupPages(pages).map(({pages:g,boundary})=>{
   const d=fromLines(g.flatMap(p=>p.lines))
   for(const p of g)if(p.ocr){
    for(const k of p.issues){
     if(p.row[k]===undefined&&(k==='period'||terms.includes(k)||p.spans[k]?.length>1))delete d.row[k]
     d.issues.push(k)
     if(p.spans[k])d.spans[k]=p.spans[k]
    }
   }
   return {...d,issues:[...new Set(d.issues)],boundary,page:g[0].page,endPage:g.at(-1).page,
    layoutWarning:g.some(p=>p.layoutWarning),ocr:g.some(p=>p.ocr),weak:g.some(p=>p.weak)}
  })
 },injected)
}
async function photo(file){
 const image=await createImageBitmap(file)
 try{
  const scale=Math.min(2,2350/Math.max(image.width,image.height))
  const el=canvas(image.width*scale,image.height*scale)
  el.getContext('2d').drawImage(image,0,0,el.width,el.height)
  return el
 }finally{image.close()}
}
// Reopen the original only on demand. The File reference and coordinates
// belong solely to the open import dialog, never to a saved record.
export async function evidenceCrop(file,span,signal){
 const page=file.name.toLowerCase().endsWith('.pdf')?
  await openPdf(new Uint8Array(await file.arrayBuffer()),signal,async doc=>renderPage(await doc.getPage(span.page))):await photo(file)
 signal.throwIfAborted()
 return crop(rotate(page,span.angle),span.box,2)
}
export async function readDocument(file,notify,signal,reader){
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
 }else if(ext==='pdf')drafts=await pdf(bytes,notify,signal,reader)
 else if(['jpg','jpeg','png','webp'].includes(ext)){
  drafts=[await reader.scan(await photo(file),notify,1)]
 }else fail('Choose a PDF, JPG, PNG, WebP, XLSX, TSV or CSV file.')
 if(!drafts.length)fail('No document rows found.')
 return drafts.map((d,i)=>{
  const {row,issues,line,page,sheet}=d

  if(!row.reference)issues.push('reference')
  if(!row.reference)row.reference='Doc-'+hash.slice(0,8)+'-'+(i+1)
  delete d.lines
  return {...d,row,issues,original:d.spans?file:undefined,source:{format:ext,hash,line,page,sheet,ocr:!!d.ocr},filename:file.name}
 })
}
