// Accept a single spreadsheet column. Reject extra columns instead of
// guessing whether they contain supply labels, accounts or physical meters.
export function readLabels(text,csv=false){
 const rows=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
 while(rows.length&&!rows.at(-1).trim())rows.pop()
 if(csv){
  if(!/^(?:supply_id|"supply_id")$/i.test(rows.shift()?.trim()||''))throw Error('The CSV needs one column headed supply_id.')
  return rows.map(x=>x.trim().replace(/^"([^"]*)"$/,'$1'))
 }
 return rows.map(x=>x.trim())
}

function cell(value){
 let text=String(value??'')
 if(/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(text)||/^[\t\r\n]/.test(text))text="'"+text
 return '"'+text.replaceAll('"','""')+'"'
}
const money=n=>n==null?'':(n/100).toFixed(2)
function details(f){
 const {rule,type,observedThebe,expectedThebe,rangeThebe,deltaThebe,note}=f
 const parts=[type+' / '+rule]
 if(observedThebe!=null)parts.push('observed '+money(observedThebe))
 if(expectedThebe!=null)parts.push('calculated '+money(expectedThebe))
 if(rangeThebe)parts.push('range '+rangeThebe.map(money).join(' to '))
 if(deltaThebe!=null)parts.push(deltaThebe===0?'within calculation':(deltaThebe>0?'above ':'below ')+money(Math.abs(deltaThebe)))
 parts.push(note)
 return parts.join(' · ')
}

// One row per supply gap or invoice, regardless of overlapping findings.
export function monthCSV({report,event}){
 const rows=[['Month','Supply ID','Match','Invoice','Outcome','Review','Enquiry','Next action',
  'Tariff comparison','Findings and calculations (BWP)','Document ID','Origin','SHA-256','Page','Sheet','Line',
  'Rule ID','Rule digest','Prior document IDs','Review snapshot','Register revision','Report digest']]
 for(const c of report.cases){
  const d=c.document||{}
  rows.push([report.period,c.site,c.match,d.reference,c.outcome,c.review,c.enquiry,c.next,
   c.tariffStatus,c.findings.map(details).join(' | '),d.id,d.origin,d.hash,d.page,d.sheet,d.line,
   c.rule?.ruleId,c.rule?.ruleHash,c.prior?.map(p=>p.id).join(' '),c.reportVersion,report.register.revision,event.digest])
 }
 for(const d of report.undated){
  rows.push(['','','Undated (excluded)',d.reference,'','','','Confirm the billing month','','',d.id,d.origin,
   d.hash,d.page,d.sheet,d.line,'','','','',report.register.revision,event.digest])
 }
 return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n'
}

export function download(name,type,content){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([content],{type}))
 link.download=name
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
