import {handler} from '../lib/workspace.mjs'
import {ledgerStore} from '../lib/store.mjs'
const store=ledgerStore(JSON.parse(process.env.LEDGER_STORE))
export default handler(store,JSON.parse(process.env.EXENOS_PLANS||'{}'))
