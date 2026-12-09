import type { GameConfig } from './config'
import type { Competitor, GameState, Vnd } from './types'
import { branchStockValue } from './types'
import { assetsValue } from './assets'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Giá trị = tiền mặt + hàng tồn + công nợ phải thu + tiền cọc + tài sản (giá bán bình thường) − nợ vay + hệ số × max(0, lợi nhuận 12 tháng gần nhất). */
export function valuation(s: GameState, cfg: GameConfig): Vnd {
  const profit12 = sum(s.history.slice(-12).map(h => h.total.profit))
  return s.cash
    + sum(s.branches.map(branchStockValue))
    + sum(s.receivables.map(r => r.amount))
    + sum(s.branches.map(b => b.deposit))
    + assetsValue(s, cfg)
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

/** Biên lợi nhuận 12 tháng gần nhất (lợi nhuận / doanh thu); 0 khi chưa đủ 12 tháng hoặc chưa có doanh thu. */
export function margin12(s: GameState): number {
  if (s.history.length < 12) return 0
  const last = s.history.slice(-12)
  const revenue = sum(last.map(h => h.total.revenue))
  return revenue > 0 ? sum(last.map(h => h.total.profit)) / revenue : 0
}
