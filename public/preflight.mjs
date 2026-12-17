// Independent, read-only checks in the browser. Never derive an observed value.
// Quantities use thousandths, prices millionths, VAT ten-thousandths of a percent.
function scaled(raw,places){
 if(!/^-?\d{1,10}(?:\.\d+)?$/.test(raw))return null
 const [a,b='']=String(raw).split('.')
 return b.length>places?null:BigInt(a+b.padEnd(places,'0'))
}
export function preflight(v){
 const checks=[]
 function test(label,keys,identity){
  const fields=keys.split(' ')
  if(fields.some(k=>v[k]==null||v[k]===''))return
  const values=fields.map(k=>scaled(v[k],({kwh:3,rate:6,peak:3,floor:3,demandRate:6,vatRate:4})[k]??2))
  const bad=values.some((x,i)=>x===null||(x<0n&&!['opening','closing'].includes(fields[i])))
  checks.push({label,fields,ok:!bad&&identity(...values)})
 }
 const cost=(a,b)=>(a*b+5000000n)/10000000n
 if(v.kind==='quote')test('Quote total','charges tax closing',(a,b,c)=>a+b===c)
 else test('Balance','opening charges tax payments credits closing',(a,b,c,d,e,f)=>a+b+c-d-e===f)
 test('Energy charge','kwh rate energy',(q,r,n)=>cost(q,r)===n)
 test('VAT','taxable vatRate tax',(base,pct,n)=>pct<=1000000n&&(base*pct+500000n)/1000000n===n)
 test('Demand charge','peak floor demandRate demand',(a,b,r,n)=>cost(a>b?a:b,r)===n)
 test('Payments','payments confirmed',(a,b)=>a===b)
 return checks
}
