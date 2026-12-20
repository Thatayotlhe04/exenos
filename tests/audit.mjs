// npm audit can return nonzero both for findings and transport failure.
// Require a usable summary. Never print registry error bodies or credentials.
export function assessAudit(status,body){
 let metadata
 try{metadata=JSON.parse(body).metadata}catch{}
 const counts=metadata?.vulnerabilities
 const severity=['info','low','moderate','high','critical']
 const valid=n=>Number.isSafeInteger(n)&&n>=0
 if(!counts||!valid(counts.total)||!severity.every(k=>valid(counts[k]))||
    severity.reduce((sum,k)=>sum+counts[k],0)!==counts.total||
    ![0,1].includes(status)||status===1&&counts.total===0||
    !valid(metadata.dependencies?.total)||metadata.dependencies.total<1)
  throw Error('Dependency audit unknown. Release blocked.')
 if(counts.high||counts.critical)throw Error('High or critical dependency finding. Release blocked.')
 return Object.fromEntries([...severity,'total'].map(k=>[k,counts[k]]))
}
