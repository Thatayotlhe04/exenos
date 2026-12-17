import {check} from './prism.mjs'
import {randomUUID} from 'node:crypto'
// Fictional hotel portfolio. No supplier rates or customer information.
export function hotel(){
 const rows=[
  ['NH-1204','North Hotel','12',240000,1200000,120000,240000,1380000,600000,{altRate:'1.92',confirmed:'240000'}],
  ['RP-1203','River Park','12',400000,1800000,180000,400000,1980000,900000,{confirmed:'400000'}],
  ['CS-1202','City Suites','12',100000,660000,66000,100000,726000,300000,{peak:'300',floor:'350',demandRate:'120',demand:'60000',confirmed:'140000'}],
  ['NH-1104','North Hotel','11',275000,220000,20000,275000,240000,110000,{}],
  ['NH-1004','North Hotel','10',264000,250000,25000,264000,275000,125000,{}],
  ['NH-0904','North Hotel','09',0,240000,24000,0,264000,120000,{}],
  ['ES-1201','East Suites','12',0,340000,34000,0,374000,null,{}]
 ]
 return rows.map(([reference,site,m,opening,charges,tax,payments,closing,kwh,extra])=>{
  const data=check({reference,site,period:'2026-'+m,opening:String(opening),charges:String(charges),tax:String(tax),
   credits:'0',payments:String(payments),closing:String(closing),...extra,
   ...(kwh?{kwh:String(kwh),rate:'2',energy:String(kwh*2)}:{})})
  data.evidence.origin='Hotel example'
  return {...data,id:randomUUID(),time:new Date().toISOString()}
 })
}
