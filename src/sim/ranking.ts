import type { GameConfig } from './config'
import type { Competitor, GameState, Vnd } from './types'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Giá trị = tiền mặt + hàng tồn + công nợ phải thu − nợ vay + hệ số × max(0, lợi nhuận 12 tháng gần nhất). */
export function valuation(s: GameState, cfg: GameConfig): Vnd {
  const profit12 = sum(s.history.slice(-12).map(h => h.total.profit))
  return s.cash
    + sum(s.branches.map(b => b.stockValue))
    + sum(s.receivables.map(r => r.amount))
    - sum(s.loans.map(l => l.balance))
    + cfg.valuationMultiple * Math.max(0, profit12)
}

export function competitorValuation(c: Competitor, cfg: GameConfig): Vnd {
  const profit12 = sum(c.history.slice(-12).map(h => h.profit))
  return c.cash + cfg.valuationMultiple * Math.max(0, profit12)
}

export interface RankingRow { id: string; name: string; isPlayer: boolean; branches: number; revenue12m: Vnd; value: Vnd; strategy?: string; regionId?: string }

export function rankings(s: GameState, cfg: GameConfig): RankingRow[] {
  const rows: RankingRow[] = [
    { id: 'player', name: 'Doanh nghiệp của bạn', isPlayer: true, branches: s.branches.length, revenue12m: sum(s.history.slice(-12).map(h => h.total.revenue)), value: valuation(s, cfg) },
    ...s.competitors.filter(c => c.active).map(c => ({
      id: c.id, name: c.name, isPlayer: false, branches: 1, revenue12m: sum(c.history.slice(-12).map(h => h.revenue)),
      value: competitorValuation(c, cfg), strategy: cfg.strategies[c.strategy].name, regionId: c.regionId,
    })),
  ]
  return rows.sort((a, b) => b.value - a.value || Number(b.isPlayer) - Number(a.isPlayer))
}
