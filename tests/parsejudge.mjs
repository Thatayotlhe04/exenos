// Use generated invoices only. Exercise real PDF rendering and Tesseract,
// with Node canvas in place of a browser canvas. Never log document content.
import {evaluate,evaluateExceptions,answerDigest} from './eval.mjs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {dirname} from 'node:path'
import {concerns,blockers,prepare} from '../public/batch.mjs'
import {check} from '../lib/prism.mjs'
import {replay} from '../lib/axiom.mjs'
import * as reader from '../public/read.mjs'
const require=createRequire(import.meta.url)
const {PDFDocument,StandardFonts}=require('pdf-lib')
const {createCanvas,loadImage}=createRequire(require.resolve('pdfjs-dist/package.json'))('@napi-rs/canvas')
const fonts=dirname(require.resolve('pdfjs-dist/package.json'))+'/standard_fonts/'
const pdfjs=await import(require('node:url').pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')))
const extended=process.argv.includes("--portfolio")
const invoice=async(bad=false,count=1,offset=425,control=null)=>{
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica)
 for(let i=0;i<count;i++){
  const page=pdf.addPage([600,720])
  const lines=['Electricity invoice','Invoice number EX-'+(offset+i),'Meter number MT-'+(offset+i),'Billing month December 2026','Opening balance 10,000.00','Current charges 170,000.00','Taxable base 170,000.00','VAT 14% 23,800.00','Credits 3,500.00','Payments 1,500.00','Amount due 198,800.00','Usage 100000','Unit rate 1.10','Energy charge '+(bad?'170,000.00':'110,000.00'),'Page 1 of 1']
  if(Array.isArray(control))lines.splice(3,1,...control)
  if(control==='missing-tax')lines.splice(7,1)
  if(control==='broken-sequence')lines[14]='Page 1 of 2'
  for(const [j,text] of lines.entries())page.drawText(text,{x:44,y:660-j*42,size:18,font})
 }
 return pdf.save()
}
// Different ordering, vocabulary, alignment and spacing. The same economic
// values isolate layout sensitivity from changes to the financial target.
async function statement(dispute){
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica)
 const page=pdf.addPage([600,720])
 const entries=[
  ['Invoice number','EX-425'],['Billing month','December 2026'],['Meter number','MT-425'],
  ['Usage','100000'],['Unit rate','1.10'],['Energy charge',dispute?'170,000.00':'110,000.00'],
  ['Previous balance','10,000.00'],['Payments','1,500.00'],['Credits','3,500.00'],
  ['Current charges','170,000.00'],['Taxable base','170,000.00'],['VAT 14%','23,800.00'],
  ['Balance due','198,800.00']]
 page.drawText('Electricity statement',{font,size:23,x:54,y:668})
 for(const [i,[label,value]] of entries.entries()){
  const y=614-38*i-18*Math.floor(i/3),size=18
  page.drawText(label,{font,size,x:54,y})
  page.drawText(value,{font,size,x:532-font.widthOfTextAtSize(value,size),y})
 }
 return pdf.save()
}
const render=async bytes=>{
 const task=pdfjs.getDocument({data:bytes.slice(),standardFontDataUrl:fonts,isEvalSupported:false,useSystemFonts:false,disableFontFace:true})
 try{
  const page=await (await task.promise).getPage(1),viewport=page.getViewport({scale:2})
  const canvas=createCanvas(viewport.width,viewport.height)
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
  return canvas
 }finally{await task.destroy()}
}
const variants=['clean','skew','shadow','jpeg','blur','faint','mixed','dispute']
async function distort(image,name){
 const c=createCanvas(image.width,image.height),g=c.getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
 if(['mixed','skew'].includes(name)){g.translate(25,0);g.rotate(.031)}
 if(['mixed','blur'].includes(name))g.filter='blur(1.6px)'
 if(name==='faint')g.globalAlpha=.22
 g.drawImage(image,0,0)
 if(['mixed','shadow'].includes(name)){
  const grad=g.createLinearGradient(0,10,c.width,400)
  grad.addColorStop(0,'#000000a0');grad.addColorStop(.6,'#00000008');grad.addColorStop(1,'#00000044')
  g.fillStyle=grad;g.fillRect(0,0,c.width,c.height)
 }
 if(name==='jpeg'||name==='mixed'){
  const copy=createCanvas(c.width,c.height)
  copy.getContext('2d').drawImage(await loadImage(c.toBuffer('image/jpeg',18)),0,0)
  return copy
 }
 return c
}
const stats={starts:0,reads:0}
const langPath=dirname(require.resolve('@tesseract.js-data/eng/package.json'))+'/4.0.0_best_int'
const engine=require('tesseract.js')
const create=async()=>{
 stats.starts++
 const w=await engine.createWorker('eng',1,{langPath,cacheMethod:'none',gzip:true})
 return {terminate:()=>w.terminate(),async recognize(image,...args){
  stats.reads++
  return w.recognize(image.toBuffer('image/png'),...args)
 }}
}
// Capture actual behaviour before comparison. No answer key is passed into PRISM or AXIOM.
const noop=()=>{}
const records=[]
async function observe(draft,variant){
 const row={...draft.row}
 draft.source={ocr:!!draft.ocr}
 await prepare(draft,records,'eval')
 const alias='Meter-'+createHash('sha256').update('eval|'+row.meter).digest('hex').slice(0,16)
 const alerts=concerns(draft,records,[draft]),blocked=blockers(draft).length!==0
 const span=draft.spans?.energy?.[0],box=span?.box
 let report=null
 try{report=replay([check(draft.row)])[0]}catch(e){if(!e.publicMessage)throw e}
 return {row,variant,ocr:draft.ocr,page:draft.page,endPage:draft.ocr?draft.page:draft.endPage,
  evidencePage:box?.right>box?.x&&box?.bottom>box?.y?span.page:null,
  excluded:!!draft.skip,aliasOK:draft.row.site===alias&&!('meter' in draft.row),
  scanWarning:alerts.includes('Check scan against source'),chargeWarning:alerts.includes('Energy charge difference'),
  blocked,ready:!blocked&&!alerts.length,report}
}
function challenge(suite,rows,mutate,reason){
 const copy=structuredClone(rows)
 mutate(copy)
 assert.throws(()=>evaluate(suite,copy,stats),reason)
}
function finish(suite,rows,timing={}){
 const result=evaluate(suite,rows,stats)
 console.log('EVAL',JSON.stringify({...result,...timing}))
 return result
}
const saved=Object.getOwnPropertyDescriptor(globalThis,'document')
globalThis.document={createElement:t=>t==='canvas'?createCanvas(1,1):{},head:{append:s=>s.onload()}}
const controller=new AbortController()
const session=reader.createReader(controller.signal,create)
const parse=bytes=>reader.pdf(bytes,noop,controller.signal,session,pdfjs)
const single=async bytes=>{
 const rows=await parse(bytes)
 assert.equal(rows.length,1,'Expected exactly one draft per single-invoice PDF')
 return rows[0]
}
async function exceptions(){
 const observed=[]
 for(const name of ['missing-tax','broken-sequence','duplicate-reference','duplicate-meter-month']){
  const d=await single(await invoice(false,1,900,name))
  await prepare(d,[],'eval')
  const existing=name==='duplicate-reference'?[{inputs:{reference:'EX-900'}}]:
    name==='duplicate-meter-month'?[{inputs:{reference:'OTHER',site:d.row.site,period:'2026-12'}}]:[]
  const alerts=concerns(d,existing,[d]),missing=blockers(d)
  const reason={
   'missing-tax':missing.includes('tax')&&d.row.tax==null,
   'broken-sequence':alerts.includes('Last page missing'),
   'duplicate-reference':alerts.includes('Duplicate reference'),
   'duplicate-meter-month':alerts.includes('Duplicate meter month')
  }[name]
  observed.push({name,ready:!alerts.length&&!missing.length,reason})
 }
 evaluateExceptions(observed)
 console.log('EVAL 4/4 exception controls accounted for')
}
async function portfolio(){
 const source=[]
 for(let i=0;i<50;i++){
  const variant=variants[i%7]
  const img=await distort(await render(await invoice(i%7===0,1,3000+i)),variant)
  source.push({bytes:img.toBuffer('image/png'),variant})
 }
 stats.starts=stats.reads=0
 const batch=reader.createReader(controller.signal,create)
 try{
  const start=performance.now(),rows=[],durations=[]
  for(const entry of source){
   const t=performance.now()
   const img=createCanvas(1200,1440)
   img.getContext('2d').drawImage(await loadImage(entry.bytes),0,0)
   rows.push(await observe(await batch.scan(img,noop,1),entry.variant))
   durations.push(Math.round(performance.now()-t))
  }
  const totalMs=Math.round(performance.now()-start)
  const ordered=durations.slice().sort((a,b)=>a-b)
  finish('portfolio',rows,{firstMs:durations[0],totalMs,p95Ms:ordered[Math.ceil(ordered.length*.95)-1]})
  challenge('portfolio',rows,r=>delete r[0].row.tax,/fields tax/)
  challenge('portfolio',rows,r=>r[0].report.energyDiff--,/calculation/)
  challenge('portfolio',rows,r=>r.pop(),/document count/)
  console.log('EVAL rejected 6 mutations on actual reader outputs')
 }finally{await batch.close()}
}
try{
 console.log('EVAL answers',answerDigest)
 const native=await Promise.all(Array.from({length:50},(_,i)=>invoice(false,1,1000+i)))
 const start=performance.now(),nativeResults=[]
 for(const bytes of native)nativeResults.push(await observe(await single(bytes),'digital'))
 finish('native',nativeResults,{totalMs:Math.round(performance.now()-start)})
 const bundle=await parse(await invoice(false,12))
 const grouped=await Promise.all(bundle.map(r=>observe(r,'digital')))
 finish('bundle',grouped)
 challenge('native',nativeResults,r=>r.forEach(d=>d.ready=false),/routing/)
 challenge('bundle',grouped,r=>r[0].row.meter=r[1].row.meter,/fields meter/)
 challenge('bundle',grouped,r=>r[0].report=r[1].report,/report identity/)
 finish('digitalDispute',[await observe(await single(await invoice(true)),'digital')])
 await exceptions()
 for(const [printed,expected,ready] of [
  [['Invoice date 2027-01-15','Service period 1 Dec 2026 to 31 Dec 2026'],'2026-12',true],
  [['Invoice date 2027-01-15'],'2027-01',false],
  [['Billing period 31/02/2026'],undefined,false],
  [['Billing period 12 Dec 2026 to 11 Jan 2027'],undefined,false]
 ]){
  const d=await single(await invoice(false,1,935,printed))
  const r=await observe(d,'digital')
  assert.equal(r.row.period,expected)
  assert.equal(r.ready,ready)
  if(ready){
   assert.equal(r.report.inputs.period,expected)
   assert.equal(d.spans.period[0].page,1)
   assert.match(d.spans.period[0].text,/Service period/)
  }else assert(d.issues.includes('period'))
 }
 console.log('EVAL billing month 4/4 PDF routing controls passed')
 assert.equal(stats.starts,0,'Digital controls must never need OCR')
 const good=await render(await invoice()),bad=await render(await invoice(true))
 const rows=[]
 let scanMs=0
 for(const variant of variants){
  const img=await distort(variant==='dispute'?bad:good,variant)
  const t=performance.now()
  const d=await session.scan(img,noop,1)
  scanMs+=Math.round(performance.now()-t)
  rows.push(await observe(d,variant))
 }
 finish('scans',rows,{scanMs})
 if(extended){
  const pairs=[],before=stats.reads
  for(const variant of variants.slice(0,7)){
   for(const original of [good,bad]){
    const img=await distort(original,variant)
    pairs.push(await observe(await session.scan(img,noop,1),variant))
   }
  }
  const work={starts:stats.starts,reads:stats.reads-before}
  console.log('EVAL',JSON.stringify(evaluate('paired',pairs,work)))
  for(const [index,change,reason] of [
   [1,x=>x.ready=true,/routing/],[2,x=>x.row.tax='0',/fields/],
   [3,x=>x.report.energyDiff=0,/calculation/],[4,x=>x.evidencePage=null,/provenance/],
   [5,x=>x.report.findings=[],/finding/],[6,x=>x.variant='mixed',/source type/]
  ]){
   const altered=structuredClone(pairs)
   change(altered[index])
   assert.throws(()=>evaluate('paired',altered,work),reason)
  }
  const second=[],priorReads=stats.reads
  for(const dispute of [false,true]){
   const bytes=await statement(dispute)
   second.push(await observe(await single(bytes),'digital'))
  }
  assert.equal(stats.reads,priorReads)
  console.log('EVAL',JSON.stringify(evaluate('statement',second)))
  const images=[await render(await statement(false)),await render(await statement(true))]
  const reordered=[],mark=stats.reads
  for(const variant of variants.slice(0,7)){
   for(const original of images){
    const img=await distort(original,variant)
    reordered.push(await observe(await session.scan(img,noop,1),variant))
   }
  }
  console.log('EVAL reordered',JSON.stringify(evaluate('paired',reordered,{starts:stats.starts,reads:stats.reads-mark})))
  await session.close()
  await portfolio()
 }
}finally{
 await session.close()
 if(saved)Object.defineProperty(globalThis,'document',saved)
 else delete globalThis.document
}
