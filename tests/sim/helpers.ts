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
/** Ván hiện tại ở dạng file lưu phiên bản 3: chưa có tài sản và dòng thu nhập khác. */
export function toV3(s: GameState): any {
  const { assets: _a, assetPrices: _b, assetPriceHistory: _c, ...rest } = s
  void _a; void _b; void _c
  const st = ({ otherIncome: _o, ...x }: GameState['history'][number]['total']) => { void _o; return x }
  const { assetGain: _g, ...flows } = s.monthFlows
  void _g
  return {
    ...rest, version: 3, monthFlows: flows,
    history: s.history.map(h => ({ ...h, total: st(h.total), byBranch: Object.fromEntries(Object.entries(h.byBranch).map(([k, v]) => [k, st(v)])) })),
    competitors: s.competitors.map(c => ({ ...c, history: c.history.map(st) })),
  }
}

export function toV2(s0: GameState): any {
  const s = toV3(s0)
  const { segment: _a, priceLevel: _b, trends: _c, delegation: _d, adsBudget: _e, loyalty: _f, monthNotices: _g, ...rest } = s
  void _a; void _b; void _c; void _d; void _e; void _f; void _g
  return {
    ...rest, version: 2,
    monthFlows: { spend: 0, capex: 0, collected: 0, discounts: 0, loanIn: 0, repaid: 0, lateInterest: 0 },
    branches: (s.branches as GameState['branches']).map(b => {
      const { menu, supplier: _s, delivery: _dl, deposit: _dp, leaseEndTurn: _l, managerWage: _m, ...br } = b
      void _s; void _dl; void _dp; void _l; void _m
      return { ...br, price: 45_000, stockUnits: 0, stockValue: menu.reduce((a, m) => a + m.stockValue, 0), restockTarget: 0 }
    }),
    history: (s.history as GameState['history']).map(h => { const { notices: _n, byItem: _i, channels: _ch, ...rec } = h; void _n; void _i; void _ch; return rec }),
  }
}
