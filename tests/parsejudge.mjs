// Use generated invoices only. Exercise real PDF rendering and Tesseract,
// with Node canvas in place of a browser canvas. Never log document content.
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
const invoice=async(bad=false,count=1,offset=425)=>{
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica)
 const expected={kind:'invoice',reference:'EX-425',period:'2026-12',meter:'MT-425',opening:'10000.00',charges:'170000.00',taxable:'170000.00',tax:'23800.00',vatRate:'14',credits:'3500.00',payments:'1500.00',closing:'198800.00',kwh:'100000',rate:'1.10',energy:bad?'170000.00':'110000.00'}
 for(let i=0;i<count;i++){
  const page=pdf.addPage([600,720])
  const lines=['Electricity invoice','Invoice number EX-'+(offset+i),'Meter number MT-'+(offset+i),'Billing month December 2026','Opening balance 10,000.00','Current charges 170,000.00','Taxable base 170,000.00','VAT 14% 23,800.00','Credits 3,500.00','Payments 1,500.00','Amount due 198,800.00','Usage 100000','Unit rate 1.10','Energy charge '+(bad?'170,000.00':'110,000.00'),'Page 1 of 1']
  for(const [j,text] of lines.entries())page.drawText(text,{x:44,y:660-j*42,size:18,font})
 }
 return {bytes:await pdf.save(),expected}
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
const stats={fields:0,exact:0,wrongPass:0,ready:0,verified:0,disputes:0,starts:0,reads:0,ms:0}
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
const names=['document']
const saved=names.map(k=>Object.getOwnPropertyDescriptor(globalThis,k))
globalThis.document={createElement:t=>t==='canvas'?createCanvas(1,1):{},head:{append:s=>s.onload()}}
const controller=new AbortController()
const session=reader.createReader(controller.signal,create)
try{
 const standard=await invoice(),bad=await invoice(true)
 const goodPage=await render(standard.bytes),badPage=await render(bad.bytes)
 {
  const bundle=await invoice(false,12)
  const native=await Promise.all(Array.from({length:50},(_,i)=>invoice(false,1,1000+i)))
  const start=performance.now()
  let count=0
  for(const [i,input] of native.entries()){
   const [r]=await reader.pdf(input.bytes,()=>{},controller.signal,session,pdfjs)
   assert.equal(r.row.reference,'EX-'+(1000+i))
   assert.equal(r.row.meter,'MT-'+(1000+i))
   await prepare(r,[],'native')
   assert.deepEqual(blockers(r),[])
   assert.deepEqual(concerns(r,[],[r]),[])
   assert.equal(replay([check(r.row)])[0].outcome,'Verified')
   count++
  }
  console.log('ParseJudge native',count,'PDFs in',Math.round(performance.now()-start),'ms')
  const rows=await reader.pdf(bundle.bytes,()=>{},controller.signal,session,pdfjs)
  assert.equal(rows.length,12)
  assert.equal(stats.starts,0)
  rows.forEach((r,i)=>{assert.equal(r.row.reference,'EX-'+(425+i));assert.equal(r.row.energy,'110000.00');assert.equal(r.page,i+1);assert(r.spans.energy?.length)})
 }
 for(const name of variants){
  const dispute=name==='dispute',expected=dispute?bad.expected:standard.expected
  const img=await distort(dispute?badPage:goodPage,name)
  const t=performance.now()
  const data=await session.scan(img,()=>{},1)
  const elapsed=Math.round(performance.now()-t)
  stats.ms+=elapsed
  const draft=data
  draft.source={ocr:true}
  const keys=Object.keys(expected),missed=keys.filter(k=>draft.row[k]!==expected[k])
  stats.fields+=keys.length;stats.exact+=keys.length-missed.length
  await prepare(draft,[],'benchmark')
  const ready=!blockers(draft).length&&!concerns(draft,[],[draft]).length
  let outcome='Incomplete'
  try{outcome=replay([check(draft.row)])[0].outcome}catch(e){if(!e.publicMessage)throw e}
  if(ready)stats.ready++
  if(outcome==='Verified'&&!missed.length)stats.verified++
  if(ready&&(missed.length||dispute))stats.wrongPass++
  if(dispute&&outcome==='Discrepancy'&&draft.row.energy===expected.energy)stats.disputes++
  console.log('ParseJudge',name,elapsed,'ms',outcome,'missed',missed.join(',')||'none','ready',ready)
 }
 console.log('ParseJudge summary',JSON.stringify(stats))
 {
  assert.equal(stats.starts,1)
  assert.equal(stats.wrongPass,0)
  assert.equal(stats.disputes,1)
  assert(stats.exact===stats.fields)
 }
 if(extended){
  await session.close()
  const batch=reader.createReader(controller.signal,create)
  const result={docs:0,ready:0,verified:0,exact:0,fields:0,wrongPass:0,disputes:0,caught:0,firstMs:0,totalMs:0}
  const source=[]
  for(let i=0;i<50;i++){
   const id=3000+i,dispute=i%7===0
   const {bytes,expected}=await invoice(dispute,1,id)
   const img=await distort(await render(bytes),variants[i%7])
   source.push({bytes:img.toBuffer('image/png'),dispute,expected:{...expected,reference:'EX-'+id,meter:'MT-'+id}})
  }
  try{
   const start=performance.now()
   for(const entry of source){
    const img=createCanvas(1200,1440)
    img.getContext('2d').drawImage(await loadImage(entry.bytes),0,0)
    const d=await batch.scan(img,()=>{},1)
    d.source={ocr:true}
    const keys=Object.keys(entry.expected),wrong=keys.filter(k=>entry.expected[k]!==d.row[k])
    result.exact+=keys.length-wrong.length;result.fields+=keys.length
    await prepare(d,[],'test')
    const ready=!blockers(d).length&&!concerns(d,[],[d]).length
    if(ready)result.ready++
    if(ready&&(wrong.length||entry.dispute))result.wrongPass++
    if(entry.dispute)result.disputes++
    try{
     const r=replay([check(d.row)])[0]
     if(entry.dispute&&r.energyDiff===6000000)result.caught++
     if(!wrong.length&&r.outcome==='Verified')result.verified++
    }catch(e){if(!e.publicMessage)throw e}
    if(!result.docs++)result.firstMs=Math.round(performance.now()-start)
   }
   result.totalMs=Math.round(performance.now()-start)
   console.log('ParseJudge 50 scans',JSON.stringify(result))
   assert.equal(result.wrongPass,0)
  }finally{await batch.close()}
 }
}finally{
 await session?.close()
 names.forEach((k,i)=>{if(saved[i])Object.defineProperty(globalThis,k,saved[i]);else delete globalThis[k]})
}
