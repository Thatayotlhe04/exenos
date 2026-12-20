// Offline metadata review only. No raw documents, credentials, workspace hooks,
// training, release access or self-approval. Supply rights from a separate register.
const token=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const fields=['invoice','source','organisation','meter','layout','origin','partition','label','rights']
const requireValid=(ok,reason)=>{if(!ok)throw Error('Invoice manifest rejected: '+reason)}
// Dates come from the custodian, never from the reader under evaluation.
// availableOn is the latest availability of the original, derivative and label.
const date=s=>typeof s==='string'&&/^(?:19|20)\d{2}-\d{2}-\d{2}$/.test(s)&&
 Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export function inspectInvoices(rows,permissions,cutoff){
 requireValid(date(cutoff),'invoice cutoff')
 requireValid(Array.isArray(rows)&&rows.length&&permissions instanceof Map,'missing inventory')
 const sets={train:0,development:0},partitions=new Map(),seen=new Set()
 for(const r of rows){
  requireValid(r&&Object.keys(r).length===fields.length&&fields.every(k=>Object.hasOwn(r,k)),'metadata schema')
  requireValid(Object.hasOwn(sets,r.partition)&&typeof r.partition==='string','partition')
  const training=r.partition==='train'
  for(const k of ['invoice','source','organisation','meter','layout','rights'])requireValid(token(r[k]),'opaque identifiers only')
  requireValid(!seen.has(r.source),'duplicate source')
  seen.add(r.source)
  // Group re-renders, related invoices and meters even if file bytes differ.
  // Template overlap is permitted for familiar-layout tests and reported below.
  for(const k of ['invoice','organisation','meter']){
   const key=k+'|'+r[k]
   requireValid(!partitions.has(key)||partitions.get(key)===r.partition,'partition overlap')
   partitions.set(key,r.partition)
  }
  const rights=permissions.get(r.rights)
  requireValid(rights?.active===true&&rights[r.partition]===true&&
   ['source','origin','invoice','organisation','meter','layout','label'].every(k=>rights[k]===r[k]),'source rights')
  requireValid(token(rights.statementFamily),'statement family')
  const family='family|'+rights.statementFamily
  requireValid(!partitions.has(family)||partitions.get(family)===r.partition,'statement family overlap')
  partitions.set(family,r.partition)
  const {serviceStart,serviceEnd,availableOn}=rights
  requireValid(date(serviceStart)&&date(serviceEnd)&&date(availableOn)&&
   serviceStart<=serviceEnd&&serviceEnd<=availableOn,'invoice dates')
  requireValid(training?availableOn<=cutoff:serviceStart>cutoff,'chronology')
  if(r.origin==='render'){
   requireValid(training&&r.label==='generator','generated material in evaluation')
  }else{
   requireValid(r.origin==='invoice'&&r.label==='adjudicated','unchecked label')
   requireValid(token(rights.reviewer)&&token(rights.checker)&&rights.reviewer!==rights.checker,'independent check')
  }
  sets[r.partition]++
 }
 requireValid(sets.train&&sets.development,'incomplete split')
 const layouts=new Set(rows.filter(r=>r.partition==='train').map(r=>r.layout))
 const unseen=rows.filter(r=>r.partition==='development'&&!layouts.has(r.layout)).length
 return {...sets,unseenLayoutDocuments:unseen}
}
