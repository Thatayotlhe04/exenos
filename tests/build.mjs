import {mkdirSync,copyFileSync,readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {assessAudit} from './audit.mjs'
import {strict as assert} from 'node:assert'
const baseline=JSON.parse(readFileSync('tests/baseline.json','utf8'))
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
for(const [file,digest] of Object.entries(baseline.lockedFiles))assert.equal(hash(file),digest,file)
const prod=process.env.VERCEL_ENV==='production'
if(prod&&!process.env.LEDGER_STORE)throw Error('Missing runtime storage configuration')
const full=prod||process.argv.includes('--portfolio')
const env={PATH:process.env.PATH,LANG:'C.UTF-8',TZ:'UTC'}
const options={env,stdio:'inherit',timeout:240000}
const run=(file,...args)=>execFileSync(process.execPath,
 ['--permission','--allow-fs-read='+process.cwd(),...(file==='tests/parsejudge.mjs'?['--allow-worker','--allow-addons']:[]),file,...args],options)
console.log('EVAL runtime',process.version,process.arch,process.platform,full?'full':'quick')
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
const readerFiles=readdirSync(dest).filter(f=>!f.includes('LICENSE')).sort()
assert.deepEqual(readerFiles,Object.keys(baseline.readerAssets).sort())
for(const f of readerFiles)assert.equal(hash(dest+f),baseline.readerAssets[f],f)
console.log('EVAL pins verified',readerFiles.length,'assets, answers and lock')
for(const file of readdirSync('public').filter(f=>/\.m?js$/.test(f)))
 execFileSync(process.execPath,['--check','public/'+file],options)
for(const test of ['eval','reader','public-bill','engine','tariffs','january','startup','api','portfolio','billing','settings','trace'])
 run('tests/'+test+'.test.mjs')
run('tests/parsejudge.mjs',...(full?['--portfolio']:[]))
// Separate networked step. Never give registry commands workspace credentials.
const audit=spawnSync('npm',['audit','--json'],{env,timeout:30000,encoding:'utf8',maxBuffer:3000000})
console.log('Dependency audit',assessAudit(audit.status,audit.stdout))
