// No network requests. Static answer values and prior-version replay digests
// must be reviewed independently of the implementation.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {check} from '../lib/prism.mjs'
import {replay} from '../lib/axiom.mjs'
import {bpcEntries} from '../lib/bpc-register.mjs'
import {register,resolveTariff,validateRegister,fullMonth} from '../lib/tariffs.mjs'

const sha=s=>createHash('sha256').update(s).digest('hex')
assert.equal(register.length,8)
const rates=[
 ['2025-07',13116,'kW',12,{small:[14286,22065],medium:[12589,3531668],large:[11350,3324329],mining:[12161,3561781]}],
 ['2026-08',14296,'kVA',6,{small:[15572,24051],medium:[13722,3849518],large:[12372,3623519],mining:[13255,3882341]}]
]
const select=(period,tariff='large',extra={})=>resolveTariff({utility:'BPC',period,tariff,...extra})
for(const [period,fixed,unit,months,classes] of rates){
 for(const [tariff,[energy,second]] of Object.entries(classes)){
  const {rule}=select(period,tariff)
  assert.equal(rule.energyRate4,energy)
  assert.equal(rule.fixedThebe,fixed)
  assert.equal(rule.levyThebePerKwh,10)
  assert.equal(rule.review.state,'reference-only')
  assert.equal(rule.review.reviewer,null)
  assert.equal(sha(readFileSync(new URL(rule.source.copy,import.meta.url))),rule.source.sha256)
  assert.throws(()=>{rule.source.kind='proposal'},TypeError)
  if(tariff==='small'){
   assert.equal(rule.band.aboveRate4,second)
   assert.equal(rule.band.throughKwh,500)
   assert.equal(rule.demand,null)
  }else{
   assert.equal(rule.demand.unit,unit)
   assert.equal(rule.demand.rate4,second)
   assert.equal(rule.demand.months,months)
   assert.equal(rule.demand.floorPercent,80)
  }
 }
}
const broken=[
 a=>a.push(a[0]),a=>a.pop(),a=>a[4].supersedes=a[1].id,
 a=>a[0].until=null,a=>a[0].until='2026-09-01',a=>a[4].from='2026-08-02',
 a=>a[7].reviewThrough='2027-01-31',a=>a[0].reviewThrough='2026-02-29',
 a=>a[0].review.state='approved',a=>a[0].source.kind='proposal',
 a=>a[0].source.sha256='0'.repeat(64),a=>a[0].energyRate4++,a=>a[2].demand.months=6,
 a=>a[4].tax='exclusive',a=>a[5].demand.unit='kW',a=>a[4].band.method='cliff',
 a=>a[2].rounding='truncate',a=>a[2].levyThebePerKwh=0
]
for(const mutate of broken){
 const rows=bpcEntries()
 mutate(rows)
 assert.throws(()=>validateRegister(rows),/Invalid tariff register/)
}
const old=select('2026-07').rule,newer=select('2026-08').rule
assert.equal(newer.supersedes,old.id)
assert.equal(old.until,newer.from)
assert.equal(newer.until,null)
assert.equal(select('2026-12').rule,newer)
for(const month of ['2025-06','2027-01','2027-04','2026-00','2026-09-01','2026-13',null]){
 assert(!select(month).rule)
}
assert.match(select('2027-01').reason,/reviewed through 2026-12-31/)
for(const name of ['TOU 8','constructor','mining ','government','pumping','__proto__'])assert(!select('2026-08',name).rule)
assert(!select('2026-08','large',{utility:'WUC'}).rule)
assert(fullMonth({period:'2024-02',serviceStart:'2024-02-01',serviceEnd:'2024-02-29'}))
assert(!fullMonth({period:'2026-02',serviceStart:'2026-02-01',serviceEnd:'2026-02-29'}))

const input={reference:'T',site:'North',period:'2026-08',tariff:'small',kwh:'501',
 opening:'0',charges:'1000',tax:'0',credits:'0',payments:'0',closing:'1000',adjustment:'0'}
const report=extra=>replay([check({...input,...extra})])[0]
for(const extra of [{utility:'WUC'},{serviceStart:'2026-08-01'},{serviceEnd:'2026-08-31'},
 {serviceStart:'2026-08-31',serviceEnd:'2026-08-01'},{serviceStart:'2026-08-01',serviceEnd:'2026-08-32'},
 {specialTerms:'false'},{estimatedDemand:1}])assert.throws(()=>report(extra),e=>e.status===400)
for(const extra of [{period:'2027-01'},{specialTerms:true},
 {serviceStart:'2026-07-31',serviceEnd:'2026-08-30'},
 {serviceStart:'2026-08-02',serviceEnd:'2026-08-31'},
 {serviceStart:'2026-07-01',serviceEnd:'2026-07-31'}]){
 const result=report(extra)
 assert.equal(result.bpc,undefined)
 assert.equal(result.balanceDiff,0)
 assert(result.findings.some(f=>f.rule==='BPC schedule'&&f.type==='Insufficient evidence'))
}
const complete=report({serviceStart:'2026-08-01',serviceEnd:'2026-08-31',ruleId:'wrong',energyRate4:1,utility:'BPC'})
assert.equal(complete.bpc.serviceBasis,'supplied-calendar-month')
assert.equal(complete.bpc.ruleHash,select('2026-08','small').rule.fingerprint)
assert.equal(complete.bpc.energy,78101)
assert.equal(report({}).bpc.serviceBasis,'assumed-calendar-month')

function history(period,tariff,unit,months){
 const [year,month]=period.split('-').map(Number)
 return Array.from({length:months+2},(_,i)=>{
  const date=new Date(Date.UTC(year,month-1-months-1+i,1)).toISOString().slice(0,7)
  return check({...input,reference:'T-'+date,period:date,tariff,unit,
   peak:i===0?'9999':i===1?'400':'120',kwh:'102345.678',adjustment:'-2.51'})
 })
}
for(const [period,unit,months] of [['2026-07','kW',12],['2026-08','kVA',6],['2026-12','kVA',6]]){
 const records=history(period,'large',unit,months)
 const target=replay(records).at(-1)
 assert.equal(target.sources.length,months)
 assert.equal(target.sources[0].period,target.bpc.peakMonth)
 assert.equal(target.bpc.peakMonth,records[1].inputs.period)
 assert.equal(target.bpc.demand,months===6?11595261:10637853)
 for(const change of [{unit:unit==='kW'?'kVA':'kW'},{tariff:'mining'},
  {estimatedDemand:true},{specialTerms:true},{site:'Other'},
  {serviceStart:records[1].inputs.period+'-02',serviceEnd:records[1].inputs.period+'-20'}]){
  const copy=structuredClone(records)
  Object.assign(copy[1].inputs,change)
  const r=replay(copy).at(-1)
  assert.equal(r.bpc.demand,undefined)
  assert.equal(r.bpc.total,undefined)
  assert.equal(r.bpc.energy,target.bpc.energy)
  assert(r.findings.some(f=>f.rule==='BPC demand'&&f.type==='Insufficient evidence'))
 }
 records.at(-1).inputs.estimatedDemand=true
 assert.equal(replay(records).at(-1).bpc.total,undefined)
}

// Compare every pre-existing result property, including text and prior bills,
// with hashes computed from unchanged v9. Only new provenance keys are omitted.
const expected=[
 "1ad9336c77c052b0668e3a230b7c72d91751d0312ceab419939637c69c4d4cbd",
 "430edf3c2c84241ccb5e833b21bafc3aab100e78b3a737671f9f6634211f1719",
 "b3abd8e33bd07e70545565c0a86785f2886a0a3390efc6bb62abddc8ed6d4c5f",
 "d8de86b78852b32213d74134446c2eba7d0ecab1097b62b7354555195b8b99ea",
 "344b06f2955957346669832af0795d52e98fb77c70c0e0b06c5ba200e4afe1ab",
 "ce7a293f0582de782c19f7bd98e94d33d1a9743835aed67ff7d8abb3b09a1431",
 "7f8369f8506fd91fb663bb7db735f6245a3d50a705397219244d98f2e6e0d821",
 "97f762df4edd43cddb7d501f553c10ee9bf111dcc8d2c80e937f33f52eda02d8",
 "187e1a558a136a25edba6c3d129c8f7148835c1a4de5af8e29ec560d8a21a508",
 "68fd7722aa4a9c5781c5ea70d20645badad6e3cbe4d8c5157fa7ca88c50d01e9",
 "2e484f15335e6d7f006878a1521dc2b49829f2e4cd941ae115b54d59abe1d3b7",
 "971ed784f216a101c058e12d7ad75aa1cca4b64e9fc1043fb5821ca4e7ff8e27",
 "405c0e8db54ee3dedf7efc0a8f12bf40574a3b5d21378bfd65708c8f20487a60",
 "7689b2eb2f28d261babf6fe4f284c97f7d8640f0d0e0c7dac9f8f49e87135f64",
 "bfdbf0fa7a5f318717bcb35043dc652912c21a292480787be5dd3f44d8be7018",
 "7eac026c19ef02a8bf3509f82603c25fbbe2654de232074f6de765982730ce44",
 "2f65eced34e3e952328e910048c3ca873b862275c980f7348170a9180fbc8dd2",
 "b3fea4e55a2ba67c58072e8e89fd03dc2bcf0920214ade584e3bde6eabb3fa2b",
 "5975638fbc7a9e8a97a361ad7e2c61ed1647215f222442865bdc768ec22f149a",
 "df950838ccc33d9e5b80ab837a1a0bb10c36225ec9b480c7942dea0ff381122f",
 "1bba67a2b1c539602ba5a6db8da92c7b09c0376bd237598ccf207820aac90fd8",
 "00f6458c594491c76ab58fc6751cb6c2b216cfde8ed29f4f8a479352aee4694b",
 "8263ba5ec7c67bdafa67391655abc4ecd606c1e66115c3345d34a2a37e2256d5",
 "671619d546eaebff5d7d0f8f4b3cf5b09cdcb4b7d5cec221986d5fcd1f689c19",
 "b518ed3902aaf8d62952f203528fa6af29f0a0ade2b86b9ad469838508efc5d6",
 "a0e2b0c05b1aa3bc33029a9693b08f5b894bd5309805c5ce44f6e9d97022d732",
 "639d7e90ab8fb6afe64be410c621887bcb390c7d028e1e2800c334b5c25c7496",
 "ac864a9bba8962e3d3a49dcf3eb26f2f7f2e3461238c98c5c7bb6023419a1a82",
 "fbb81a6d3549f92407241f34a5ee7846eeac3e2b92a2379950cc6749bce81baf",
 "1641f4bda0fbfb5b5dfa4f29e04a8cdc40e91f5d3875b2d4e3474ba97404c6a2",
 "a497bc39b139acc03fa343488e48fa539add92b50df0ec30a1f47f0f755e8c12",
 "64b78400eb1669bae32a84591453f0cc131e456f41ad4eed7425904879cf060a",
 "bc16e8ecb1430d64bc95c054c9260e00f349928b20c0c282e03cb683192e7a45",
 "3f0e021e7bcc5fb42f4d09ab21d3400dbb751506237e3824a5b9886e0ca95e47",
 "1c1d077e8fc3fb4edc4b83cb9b0c617183cfeb6644c39cadef532729fb87295c",
 "ddc75c8aceb0e4fc3275e7234367a99de717ac2f9e9f73cf38248c145380ec4e",
 "3902cdb23da12835c5ca12e07c64693f5f899cac3b6e51a60b98db2c9693df27",
 "f4dbf8488146616e259f675c7d505b2dfa532c84798fcd7a94d8d8012df0f70f",
 "e89becdaed254c2228eede8cc88875e32f38a9723ed89e2757cc462f553621bb",
 "0e9bb909c5a3e8988619f21f3447644e40ae5cac076236d29e3330f52f1f592d",
 "9a7a3ba5ca3a4395d01734d2e57e8e7b5d26713edd30f4122a76022b60659468",
 "baeb6780cdfc990a098806e33d0e4b468a9bdd221b5479c80343001205eeec49",
 "7e6179b7b2b9d112c451468a4c2c4df4596d6f13dc3859511001ad3558183a6a",
 "3c34332348bbf34e7dd193f2dc0da4b13f97187aa330b32a1627b13158ddb625",
 "6132dbb8451076ab942d0b35f35b1273474ed5f2c7002a79b729d1b420955503",
 "b13ac0ab7f27086c75cb1dbebf9b82ff197e10c30f171ee82b3512ea6381f840",
 "9c3fdd0b95da7f5619941035e77e2dba7ce9d664f37dc512ed509b20a640edff",
 "d8d1dbf1c3faca78d72d48b0728b2737f1040446c6cd207033395ce3d7009500",
 "059a7e37f7dea816c82128f341bbd06081b4fd1e127b2c4769d62dbdd8927f51",
 "48e52726dc1e9752db37618ff4c08354361ae04396f18055772a67285c1dcf02",
 "09032a6f18f02fb2e033318a7e7186d286e95a2d4f23771a03a4de6be21cef11",
 "c9ed821af7182f2b9cf7b03059d5386360112784ea996a61d5f61409e29a2d5a",
 "2fbd5feb47410a8ef2fb912d1772f0ff074b0e1693e4de3cca2146030827fe94",
 "ba8f5234c2182e2cd720c243374009e4ac821277892c346abb56b5e3151e6401",
 "f1f87dae34640059880f49c1c46b7034eede8d8157cd8568af9eb68e3a225616",
 "8a64756d547abe0dba4761f811a70b29930d45fdd2222a1d66ecb0b2c439509d",
 "586699b636b37203b523d584b8a07a4df1f4767a4e91ffb606cdb760dc2780d1",
 "9bbe507588b274b7b105b522cfd6e627518137f538096010c8ca170a5dfc4d42",
 "d39e268b32f251916bba0387061fce5ec83aedb58fb7de83f6da2afe84de266c",
 "1ed67a8b3ab5d3fa3e1c9d63b2c303a54b5193284d8088ebfbdadc80d6d9da82",
 "9dc862ae4dedd5c00826571228613343e98234e07f12b0ce6875690bbecd3766",
 "fb2960cc59c1690944b6410d9d5f38208143d5236c0591f16548f294113ecd41",
 "7a35bd9d3af1608d14e742fd4886c5ce8c59c27c35dd62706f903135cf330fba",
 "1cf8b0ea1af41890c413892befda489ba2d264043b5d145e54de378856cac712",
 "91706965056cf0babefa13a432e9c38b072c475da4f4cfeab08093d6cb6625a7",
 "5274963521b5f28f8ab68049b5f69e1ef103a1c34e8b985bc29d9f2828159f66",
 "aa520b7acd847adde77a15e086e0555583edee7f7e22b096dde4cce106e02665",
 "08cb0549a6f00a75f63f7dd63c506f8991b8a08d44dbabb767dbb34542e02da7",
 "800d1472077378fe39013e041535c3ad7662d10cb21fb41c82ff0601e8b16b4e",
 "8ab211ea15f72264ffe9bcaada573ed86d3d297ffd82b78d387b7fec8a6d359b",
 "525879eac3f5c7d5ca7ed5fe422cd439a080358d2a17b46737de0f3ee7262400",
 "0667f56af083e5f5d87b257105d1a9a198e3a467d7fb07d21f6ba46097456035"
]
let count=0
for(let offset=0;offset<18;offset++){
 const period=new Date(Date.UTC(2025,6+offset,1)).toISOString().slice(0,7)
 for(const tariff of ['small','medium','large','mining']){
  const recent=offset>=13
  const records=history(period,tariff,recent?'kVA':'kW',recent?6:12)
  const r=replay(records).at(-1)
  const {ruleHash,ruleId,reviewThrough,status,serviceBasis,...legacy}=r.bpc
  assert.equal(ruleId,select(period,tariff).rule.id)
  assert.equal(sha(JSON.stringify({...r,bpc:legacy})),expected[count++],period+' '+tariff)
 }
}
assert.equal(count,expected.length)
console.log('Tariff register passed',count,'historical invoice comparisons and',broken.length,'invalid register checks')
