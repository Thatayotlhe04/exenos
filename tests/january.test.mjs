import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {check,importRow} from '../lib/prism.mjs'
import {replay} from '../lib/axiom.mjs'
import {resolveTariff} from '../lib/tariffs.mjs'
import {extract,sheet} from '../public/extract.mjs'
import {fromLines} from '../public/layout.mjs'
import {blockers} from '../public/batch.mjs'

const worksheet=JSON.parse(readFileSync(new URL('worksheet.json',import.meta.url)))
assert.equal(worksheet.length,32)
function bill(period,extra={}){
 const [year,m]=period.split('-').map(Number)
 return {reference:'B-'+period,site:'Site 1',period,tariff:'large',kwh:'300000',
  serviceStart:period+'-01',serviceEnd:new Date(Date.UTC(year,m,0)).toISOString().slice(0,10),
  unit:'kVA',peak:'100',adjustment:'0',charges:'120000',tax:'10000',
  payments:'130000',opening:'0',closing:'0',credits:'0',...extra}
}
function previous(period,count){
 const [year,m]=period.split('-').map(Number)
 return Array.from({length:count},(_,i)=>new Date(Date.UTC(year,m-1-count+i,1)).toISOString().slice(0,7))
}
const result=rows=>replay(rows.map(row=>check(row))).at(-1)
const finding=(report,rule)=>report.findings.find(f=>f.rule===rule)
for(const [period,tariff,kwh,peak,max,adjustment,energy,demand,levy,fixed,total] of worksheet){
 // Exercise January quantities only through an in-range December replay.
 // No test can turn a future price on via a runtime flag.
 const shadow=period==='2027-01'
 const month=shadow?'2026-12':period
 const old=month==='2026-07',unit=old?'kW':'kVA'
 const prior=previous(month,old?12:6).map((p,i)=>bill(p,{tariff,unit,peak:i?'1':max}))
 const current=bill(month,{tariff,kwh,peak,unit,adjustment,tax:'0'})
 for(const delta of [-1,0,1]){
  const charges=((total+delta)/100).toFixed(2)
  const r=result([...prior,{...current,charges,payments:charges}])
  assert.deepEqual([r.bpc.energy,r.bpc.demand??0,r.bpc.levy,r.bpc.fixed,r.bpc.total],
   [energy,demand,levy,fixed,total],period+' '+tariff+' '+kwh+' '+peak)
  const f=finding(r,'BPC current charges')
  assert.equal(f.type,delta?'Query':'Verified')
  assert.equal(f.amount,delta?1:undefined)
  if(delta)assert(f.note.includes(delta>0?'Above':'Below'))
  if(max==='400')assert.equal(r.bpc.floorActive,Number(peak)<320)
 }
 if(shadow){
  const jan=result([...prior.slice(1),current,bill(period,{tariff,kwh,peak,unit,adjustment})])
  assert.equal(jan.bpc,undefined)
  assert.equal(jan.bpcEvidence.demand===null,tariff==='small')
  assert.match(finding(jan,'BPC terms').note,tariff==='small'?/bands/:/80%/)
 }
}
const months=['2026-07','2026-08','2026-09','2026-10','2026-11','2026-12','2027-01']
const series=months.map(p=>bill(p))
const jan=(july={},current={})=>result([{...series[0],...july},...series.slice(1,-1),{...series.at(-1),...current}])
const mixed=jan({unit:'kW'},{floor:'100',demand:'200',demandRate:'2',ruleId:'override',reviewThrough:'2028-01-01'})
assert.equal(mixed.balanceDiff,0)
assert.equal(mixed.outcome,'Insufficient evidence')
assert.equal(mixed.demandDiff,0)
assert.equal(finding(mixed,'Supplied demand arithmetic only').type,'Verified')
assert.equal(finding(mixed,'BPC demand').type,'Insufficient evidence')
assert.match(finding(mixed,'BPC demand').note,/2026-07 .*kW only.*measured kVA.*written transition/)
assert.equal(mixed.bpc,undefined)
assert.deepEqual(mixed.sources.map(s=>s.period),months.slice(0,6))
assert.equal(mixed.bpcEvidence.ruleHash,resolveTariff({...series[5],utility:'BPC'}).rule.fingerprint)
assert(!('rate4' in mixed.bpcEvidence.demand))
assert(!('total' in mixed.bpcEvidence))
assert.deepEqual(jan().bpcEvidence.gaps,[])
assert.equal(jan().bpc,undefined)
assert.equal(jan({}, {closing:'0.01'}).balanceDiff,1)
assert.equal(jan({}, {closing:'0.01'}).outcome,'Discrepancy')
assert.match(finding(jan({}, {adjustment:''}),'BPC terms').note,/signed adjustment/)
for(const [change,reason] of [
 [{site:'Other'},'missing bill'],[{tariff:'mining'},'class'],[{estimatedDemand:true},'estimated peak'],
 [{specialTerms:true},'special terms'],[{peak:''},'missing peak'],[{serviceStart:'2026-07-02'},'partial'],
 [{serviceStart:undefined,serviceEnd:undefined},'service dates']
]){
 const gaps=jan(change).bpcEvidence.gaps
 assert.deepEqual(gaps.map(g=>g.period),['2026-07'])
 assert(gaps[0].reasons.some(x=>x.includes(reason)))
}
assert.deepEqual(jan({unit:'kW'},{estimatedDemand:true}).bpcEvidence.gaps.map(g=>g.period),['2026-07','2027-01'])
assert.deepEqual(result([bill('2026-06'),...series.slice(1)]).bpcEvidence.gaps[0].reasons,['missing bill'])
const feb=result([{...series[0],unit:'kW'},...series.slice(1),bill('2027-02')])
assert.deepEqual(feb.bpcEvidence.gaps,[])
assert.deepEqual(feb.sources.map(s=>s.period),months.slice(1))
assert.equal(feb.bpc,undefined)
for(const extra of [{specialTerms:true},{serviceStart:'2026-12-21'},{serviceEnd:'2027-01-30'},{period:'2027-04',serviceStart:'2027-04-01',serviceEnd:'2027-04-30'}]){
 const r=jan({},extra)
 assert.equal(r.bpc,undefined)
 assert.equal(r.bpcEvidence,undefined)
 assert.equal(finding(r,'BPC schedule').type,'Insufficient evidence')
}
const draft=extract('Service period: 2027-01-01 to 2027-01-31')
assert.equal(draft.row.period,'2027-01')
const line={text:'Billing period 2027-01-01 – 2027-01-31',page:2}
const parsed=fromLines([line])
for(const k of ['serviceStart','serviceEnd','period'])assert.deepEqual(parsed.spans[k],[line])
const conflict=extract(line.text+'\nService start: 2027-01-02')
assert.equal(conflict.row.serviceStart,undefined)
assert(conflict.issues.includes('serviceStart'))
const crossed=extract('Service period: 2026-12-25 to 2027-01-24')
assert.equal(crossed.row.period,undefined)
assert.equal(jan({},crossed.row).bpcEvidence,undefined)
const [csv]=sheet([['Charges','Tax','Service start','Service end'],['123','2','2027-01-01','2027-01-31']])
assert.equal(csv.row.period,'2027-01')
const bad=extract('Service start: 2027-02-29')
assert(bad.issues.includes('serviceStart'))
assert(blockers({...bad,row:{...bill('2027-02'),serviceStart:undefined}}).includes('serviceStart'))
assert(blockers({row:bill('2027-01',{serviceEnd:'2026-12-31'})}).includes('serviceEnd'))
const scan=importRow({row:series[0],source:{format:'pdf',hash:'a'.repeat(64),ocr:true,page:1}})
assert.equal(finding(replay([scan,...series.slice(1).map(r=>check(r))]).at(-1),'Prior scan evidence').type,'Query')
console.log('January evidence checks passed, 32 worksheet rows and 96 printed-amount checks including December proxies')
