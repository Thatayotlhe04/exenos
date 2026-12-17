import {mkdirSync,copyFileSync,readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
const dest='public/readers/'
mkdirSync(dest,{recursive:true})
const copy=(from,to)=>copyFileSync('node_modules/'+from,dest+to)
for(const file of ['pdf.mjs','pdf.worker.mjs'])copy('pdfjs-dist/legacy/build/'+file,file)
for(const file of ['worker.min.js','tesseract.min.js'])copy('tesseract.js/dist/'+file,file)
for(const name of readdirSync('node_modules/tesseract.js-core')){
 if(name.endsWith('lstm.wasm.js'))copy('tesseract.js-core/'+name,name)
}
const lang='node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
writeFileSync(dest+'eng.traineddata',gunzipSync(readFileSync(lang)))
for(const name of ['tesseract.js','tesseract.js-core','pdfjs-dist','@tesseract.js-data/eng']){
 for(const path of ['LICENSE','LICENSE.md','LICENSE.txt'])if(existsSync('node_modules/'+name+'/'+path)){
  copy(name+'/'+path,name.split('/').at(-1)+'-LICENSE.txt')
  break
 }
}
console.log('Local assets',readdirSync(dest))
for(const file of readdirSync('public').filter(f=>/\.m?js$/.test(f)))execFileSync(process.execPath,['--check','public/'+file])
await import('./parsejudge.mjs')
await import('./startup.test.mjs')
await import('./reader.test.mjs')
await import('./portfolio.test.mjs')
await import('./billing.test.mjs')
await import('./public-bill.test.mjs')
if(process.env.VERCEL_ENV==='production')await import('./storage.mjs')
else {await import('./engine.test.mjs');await import('./api.test.mjs')}
try{
 const status=JSON.parse(execFileSync('npm',['audit','--omit=dev','--json'],{timeout:20000,stdio:['ignore','pipe','ignore']}))
 console.log('Dependency audit',status.metadata.vulnerabilities)
}catch(e){
 let summary
 try{summary=JSON.parse(e.stdout)}catch{}
 if(summary?.metadata){console.log('Dependency findings',summary.metadata.vulnerabilities,Object.keys(summary.vulnerabilities));if(summary.metadata.vulnerabilities.high||summary.metadata.vulnerabilities.critical)throw Error('Review dependencies')}
 else console.log('Dependency audit unavailable')
}
