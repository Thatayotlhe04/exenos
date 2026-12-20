import {createHash} from 'node:crypto'
import {bpcEntries} from './bpc-register.mjs'

const digest=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
const freeze=o=>{
 if(o&&typeof o==='object'){
  for(const child of Object.values(o))freeze(child)
  Object.freeze(o)
 }
 return o
}
export const bpcClasses=Object.freeze(['small','medium','large','mining'])
const validMonth=p=>typeof p==='string'&&/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(p)
export function validDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date))return false
 const d=new Date(date+'T00:00:00Z')
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date
}
function lastDay(period){
 const [y,m]=period.split('-').map(Number)
 return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)
}
// Service dates are inclusive, whereas the schedule replacement date is exclusive.
export function fullMonth(v){
 if(!validMonth(v.period))return false
 return (v.serviceStart===undefined&&v.serviceEnd===undefined)||
  (v.serviceStart===v.period+'-01'&&v.serviceEnd===lastDay(v.period))
}
const ensure=(ok,field)=>{if(!ok)throw Error('Invalid tariff register: '+field)}
const price=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000
// Only the eight frozen, indicative reference entries may be loaded. There
// is intentionally no runtime path to grant an approval or fetch remote rates.
export function validateRegister(rows){
 ensure(Array.isArray(rows)&&rows.length>0,'empty')
 const ids=new Set(),latest=new Map()
 for(const e of rows){
  ensure(e?.utility==='BPC'&&bpcClasses.includes(e.tariff)&&
   e.tou===({small:6,medium:7,large:8,mining:8})[e.tariff],'class')
  ensure(typeof e.id==='string'&&e.id.startsWith('BPC-'+e.from.slice(0,7)+'-'+e.tariff+'-r')&&!ids.has(e.id),'identity')
  ids.add(e.id)
  ensure(validDate(e.from)&&e.from.endsWith('-01')&&
   (e.until===null||(validDate(e.until)&&e.until.endsWith('-01')&&e.from<e.until))&&
   validDate(e.reviewThrough)&&e.reviewThrough>=e.from&&
   (!e.until||e.reviewThrough<e.until),'interval')
  const previous=latest.get(e.tariff)
  ensure(previous?previous.until===e.from&&e.supersedes===previous.id:e.supersedes===null,'lineage')
  latest.set(e.tariff,e)
  ensure(e.source?.kind==='published-sheet'&&/^bpc-\d{4}\.jpg$/.test(e.source.copy)&&
   /^[a-f0-9]{64}$/.test(e.source.sha256)&&e.source.url.startsWith('https://www.bpc.bw/')&&
   e.source.row&&e.review?.state==='reference-only'&&e.review.approvedAt===null&&
   e.review.reviewer===null&&validDate(e.review.checkedOn),'authority')
  ensure(e.service==='full-calendar-month'&&e.transition==='no-proration-or-unit-conversion'&&
   e.currency==='BWP'&&e.tax==='VAT-inclusive'&&e.rounding==='half-up-per-component-thebe'&&
   e.energyUnit==='kWh'&&price(e.energyRate4)&&price(e.fixedThebe)&&price(e.levyThebePerKwh),'basis')
  const {band,demand}=e
  if(e.tariff==='small'){
   ensure(demand===null&&band?.method==='marginal'&&price(band.throughKwh)&&price(band.aboveRate4),'band')
  }else{
   ensure(band===null&&price(demand?.rate4)&&['kW','kVA'].includes(demand.unit)&&
    [6,12].includes(demand.months)&&demand.history==='preceding-consecutive-months-same-class-and-unit'&&
    demand.floorPercent===80&&e.demandNotice?.startsWith('https://www.bera.co.bw/'),'demand')
  }
 }
 ensure(digest(rows)===REGISTER_DIGEST,'unreviewed edition or change')
}
export const REGISTER_DIGEST='6eb9a2923024397c194490dd517de1f5f79f372e103101da1ec2df402c782e05'
const entries=bpcEntries()
validateRegister(entries)
export const register=freeze(entries.map(rule=>({...rule,fingerprint:digest(rule)})))

const decline=reason=>({reason})
export function resolveTariff(v){
 if(v.utility!=='BPC'||!bpcClasses.includes(v.tariff))return decline('Unsupported utility or customer class.')
 if(!fullMonth(v))return decline('Need one complete calendar month. Split or partial periods require a separate review.')
 if(v.specialTerms!==undefined&&v.specialTerms!==false)return decline('Check the individual supply agreement before comparing charges.')
 const start=v.period+'-01',end=lastDay(v.period)
 const rule=register.find(e=>e.utility===v.utility&&e.tariff===v.tariff&&e.from<=start&&(!e.until||end<e.until))
 if(!rule)return decline('No published reference in the register for this period and class.')
 if(end>rule.reviewThrough){
  const result=decline('Reference reviewed through '+rule.reviewThrough+'. Confirm the schedule for this period.')
  // A bounded checklist for the rollover. Never pass a price or a usable
  // edition to the calculator for a month outside the reviewed interval.
  if(rule.reviewThrough==='2026-12-31'&&['2027-01','2027-02'].includes(v.period)){
   const d=rule.demand
   result.evidenceOnly={ruleId:rule.id,ruleHash:rule.fingerprint,source:rule.source.url,
    demand:d?{months:d.months,unit:d.unit,floorPercent:d.floorPercent}:null}
  }
  return result
 }
 return {rule}
}
