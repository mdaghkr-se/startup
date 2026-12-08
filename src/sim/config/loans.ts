import type { Vnd } from '../types'

export interface LoanPolicy { revenueMultiple: number; cap: Vnd; rateBpYear: number; terms: number[] }

export const loanPolicies: { household: LoanPolicy; company: LoanPolicy; missedLimit: number } = {
  household: { revenueMultiple: 3, cap: 500_000_000, rateBpYear: 1200, terms: [12, 24, 36] },
  company: { revenueMultiple: 6, cap: 5_000_000_000, rateBpYear: 1000, terms: [12, 24, 36, 48, 60] },
  /** Lỡ hạn trả nợ bao nhiêu tháng liên tiếp thì thua. */
  missedLimit: 2,
}
