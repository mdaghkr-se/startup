import { createGame, type NewGameOptions } from '../../src/sim/newGame'
import { defaultConfig } from '../../src/sim/config'
import type { GameState } from '../../src/sim/types'

export const cfg = defaultConfig
export const baseOpts: NewGameOptions = { industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }
export function game(o: Partial<NewGameOptions> = {}, patch: Partial<GameState> = {}): GameState {
  return { ...createGame({ ...baseOpts, ...o }, cfg), ...patch }
}

/** Dựng lại hình dạng dữ liệu của phiên bản 2 (một giá bán, một kho hàng mỗi chi nhánh) từ một ván hiện tại. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toV2(s: GameState): any {
  const { segment: _a, priceLevel: _b, trends: _c, delegation: _d, adsBudget: _e, loyalty: _f, monthNotices: _g, ...rest } = s
  void _a; void _b; void _c; void _d; void _e; void _f; void _g
  return {
    ...rest, version: 2,
    monthFlows: { spend: 0, capex: 0, collected: 0, discounts: 0, loanIn: 0, repaid: 0, lateInterest: 0 },
    branches: s.branches.map(b => {
      const { menu, supplier: _s, delivery: _dl, deposit: _dp, leaseEndTurn: _l, managerWage: _m, ...br } = b
      void _s; void _dl; void _dp; void _l; void _m
      return { ...br, price: 45_000, stockUnits: 0, stockValue: menu.reduce((a, m) => a + m.stockValue, 0), restockTarget: 0 }
    }),
    history: s.history.map(h => { const { notices: _n, byItem: _i, channels: _ch, ...rec } = h; void _n; void _i; void _ch; return rec }),
  }
}
