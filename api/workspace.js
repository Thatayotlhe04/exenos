import {handler} from '../lib/workspace.mjs'
import {ledgerStore} from '../lib/store.mjs'
const store=ledgerStore(JSON.parse(process.env.LEDGER_STORE))
// Email delivery is opt-in and never receives invoice data.
const mailer=process.env.RESEND_API_KEY&&process.env.RECOVERY_FROM?async(to,code,purpose)=>{
 const r=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
 headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
 body:JSON.stringify({from:process.env.RECOVERY_FROM,to:[to],subject:'EXENOS '+(purpose==='bind'?'email verification':'password reset'),
 text:'Your one-time EXENOS code is valid for 15 minutes. Never share this code. Ignore this email if you did not request it.\n\n'+code})})
 if(!r.ok)throw Error('Delivery failed')
}:null
export default handler(store,{},mailer)
