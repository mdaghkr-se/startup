import type { GameConfig } from './config'
import type { Competitor, GameState, Statement } from './types'
import { emptyStatement, finalize } from './settlement'

export function grossMargin(c: Competitor): number {
  return (c.factors.price - c.unitCost) / c.factors.price
}

/**
 * Đối thủ quyết toán đơn giản theo số khách đã chia ở bước quyết toán: doanh thu = khách × giá,
 * giá vốn = khách × giá vốn đơn vị, chi phí cố định theo chiến lược; thu chi bằng tiền mặt.
 * Cạn tiền thì rời thị trường. Có lãi 12 tháng thì sức hút tăng theo năm.
 */
export function stepCompetitors(s: GameState, cfg: GameConfig): GameState {
  const competitors = s.competitors.map(c0 => {
    if (!c0.active) return { ...c0, history: [...c0.history, emptyStatement()] }
    const n = c0.lastCustomers
    const st = emptyStatement()
    st.revenue = n * c0.factors.price
    st.cogs = n * c0.unitCost
    st.opex = c0.fixedCost
    st.cashIn = st.revenue
    st.cashOut = st.cogs + st.opex
    const done = finalize(st)
    const history = [...c0.history, done]
    const cash = c0.cash + done.netCash
    let scale = c0.scale
    if (history.length % 12 === 0 && history.slice(-12).reduce((a, h) => a + h.profit, 0) > 0) scale += cfg.competitorGrowthPerYear
    return { ...c0, history, cash, scale, active: cash >= 0 }
  })
  return { ...s, competitors }
}

export function competitorStatement(c: Competitor, turn: number): Statement {
  return c.history[turn] ?? emptyStatement()
}
