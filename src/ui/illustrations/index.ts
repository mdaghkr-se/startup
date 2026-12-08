import restaurant from './industry-restaurant.svg'
import retail from './industry-retail.svg'
import cash_out from './ending-cash_out.svg'
import debt_default from './ending-debt_default.svg'
import cashflow_chaos from './ending-cashflow_chaos.svg'
import penalty_suspension from './ending-penalty_suspension.svg'
import profitable_but_broke from './ending-profitable_but_broke.svg'
import lost_customers from './ending-lost_customers.svg'
import won from './ending-won.svg'
import type { EndingId, IndustryId } from '../../sim/types'

export const industryArt: Record<IndustryId, string> = { restaurant, retail }
export const endingArt: Record<EndingId | 'won', string> = { cash_out, debt_default, cashflow_chaos, penalty_suspension, profitable_but_broke, lost_customers, won }
