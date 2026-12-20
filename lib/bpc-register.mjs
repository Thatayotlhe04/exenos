// Evidence for the existing v9 comparisons. A BPC publication is evidence
// of a price, not approval of our interpretation or of a customer's class.
const notice='https://www.bera.co.bw/downloads/Electricity/BPC%202026-27%20Tariff%20Application%20-%20Public%20Notice/Press%20Release%20-%20Electricity%20Tariff%20Adjustments%20For%202026_27%20-%20signed.pdf'
const editions=[
 {
  from:'2025-07-01',until:'2026-08-01',reviewThrough:'2026-07-31',
  source:{kind:'published-sheet',copy:'bpc-2025.jpg',
   url:'https://www.bpc.bw/wp-content/uploads/2025/07/2025-BPC-TARIFF.jpg',
   sha256:'2cb6070994bc845d17ed6c6dc26a3887eebfa50fed8e0912aa0af0af612b1034'},
  fixedThebe:13116,months:12,unit:'kW',previous:null,
  rates:{small:[14286,22065],medium:[12589,3531668],large:[11350,3324329],mining:[12161,3561781]}
 },
 {
  from:'2026-08-01',until:null,reviewThrough:'2026-12-31',
  source:{kind:'published-sheet',copy:'bpc-2026.jpg',
   url:'https://www.bpc.bw/wp-content/uploads/2026/07/BPC-TARIFF-2026-scaled.jpg',
   sha256:'5aab743e16f9d2f23b07f27e9569787cb5aafc8c53613fb9b36abeb7b100fde1'},
  fixedThebe:14296,months:6,unit:'kVA',previous:'2025-07',
  rates:{small:[15572,24051],medium:[13722,3849518],large:[12372,3623519],mining:[13255,3882341]}
 }
]
const codes={small:6,medium:7,large:8,mining:8}
const ruleId=(edition,tariff)=>'BPC-'+edition+'-'+tariff+'-r1'

// The register compiler takes a private copy before any caller can modify it.
// All rates are in ten-thousandths of a pula per stated unit.
export function bpcEntries(){
 return editions.flatMap(e=>Object.entries(e.rates).map(([tariff,[energy,second]])=>{
  const small=tariff==='small'
  return {
   id:ruleId(e.from.slice(0,7),tariff),utility:'BPC',tariff,tou:codes[tariff],
   supersedes:e.previous?ruleId(e.previous,tariff):null,
   from:e.from,until:e.until,reviewThrough:e.reviewThrough,
   service:'full-calendar-month',transition:'no-proration-or-unit-conversion',
   currency:'BWP',tax:'VAT-inclusive',rounding:'half-up-per-component-thebe',
   fixedThebe:e.fixedThebe,levyThebePerKwh:10,energyUnit:'kWh',energyRate4:energy,
   band:small?{throughKwh:500,aboveRate4:second,method:'marginal'}:null,
   demand:small?null:{months:e.months,unit:e.unit,rate4:second,floorPercent:80,
    history:'preceding-consecutive-months-same-class-and-unit'},
   exceptions:['special-terms','partial-period','estimated-demand'],
   source:{...e.source,row:tariff+' / TOU '+codes[tariff]+' / new tariff'},
   demandNotice:small?null:notice,
   review:{state:'reference-only',reviewer:null,approvedAt:null,checkedOn:'2026-12-20',
    checkedBy:'EXENOS source review (AI)',basis:'v9 published-rate comparison only'}
  }
 }))
}
