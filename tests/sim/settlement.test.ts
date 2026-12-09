import { describe, it, expect } from 'vitest'
import { settleMonth, sumStatements } from '../../src/sim/settlement'
import { startMonth } from '../../src/sim/monthStart'
import { getRuleSetById } from '../../src/sim/rules/rules'
import { cfg, game } from './helpers'
import type { GameState } from '../../src/sim/types'
import type { GameConfig } from '../../src/sim/config'

const rulesOf = (s: GameState) => getRuleSetById(s.ruleSetId)
const settle = (s: GameState, c: GameConfig = cfg) => settleMonth(s, c, rulesOf(s))

/** Cấu hình thử: bán lẻ một nhóm hàng giá 200.000 ₫, giá vốn 60%, không hư hỏng, nhà cung cấp không bao giờ giao thiếu. */
function oneItemRetail(): GameConfig {
  const c: GameConfig = structuredClone(cfg)
  c.industries.retail.creditShareBp = 10000
  c.products.retail = [{ id: 'do_kho', name: 'Hàng', refPrice: 200_000, costBp: 6000, popularity: 1, season: 'flat' }]
  for (const k of Object.keys(c.suppliers) as (keyof typeof c.suppliers)[]) c.suppliers[k].shortageBp = 0
  c.trends.chanceBp = 0
  return c
}

/** Bán lẻ không đối thủ, không chi phí cố định: 500 đơn × 200.000 ₫, bán chịu 100%, nhập lại 500 đơn giá 120.000 ₫ trả tiền ngay. */
function creditSale(): [GameState, GameConfig] {
  const c = oneItemRetail()
  const g = game({ industry: 'retail' })
  const b = { ...g.branches[0], rent: 0, wage: 0, utilities: 0, menu: [{ productId: 'do_kho', price: 200_000, stockUnits: 500, stockValue: 60_000_000, restockTarget: 500 }] }
  const s = { ...startMonth({ ...g, competitors: [], branches: [b] }, c), tasks: [], cash: 100_000_000, cashMonthStart: 100_000_000 }
  return [s, c]
}

describe('settleMonth', () => {
  it('profitable but cash-negative: credit sale 100tr, cost 60tr paid in cash', () => {
    const [s, c] = creditSale()
    const out = settle(s, c)
    const m = out.history.at(-1)!
    expect(m.total.revenue).toBe(100_000_000)
    expect(m.total.cogs).toBe(60_000_000)
    expect(m.total.profit).toBe(40_000_000)
    expect(m.total.netCash).toBe(-60_000_000)
    expect(m.receivables).toBe(100_000_000)
    expect(out.cash).toBe(40_000_000)
  })
  it('collects receivables when they fall due', () => {
    const [s, c] = creditSale()
    const out = settle({ ...s, receivables: [{ id: 'r1', amount: 30_000_000, dueTurn: 0 }] }, c)
    expect(out.history.at(-1)!.total.cashIn).toBe(30_000_000)
    expect(out.receivables.reduce((a, r) => a + r.amount, 0)).toBe(100_000_000)
  })
  it('branch statements add up to the total and net cash matches the cash change', () => {
    let s = startMonth(game(), cfg)
    for (let i = 0; i < 14; i++) {
      const out = settle(s)
      const m = out.history.at(-1)!
      expect(sumStatements(Object.values(m.byBranch))).toEqual(m.total)
      expect(m.total.netCash).toBe(out.cash - s.cash)
      expect(m.total.profit).toBe(m.total.revenue - m.total.cogs - m.total.opex - m.total.interest - m.total.taxExpense)
      s = startMonth({ ...out, turn: out.turn + 1 }, cfg)
    }
  })
  it('marks a missed loan payment when cash cannot cover it', () => {
    const g = startMonth(game(), cfg)
    const s = { ...g, cash: 0, cashMonthStart: 0, branches: [{ ...g.branches[0], rent: 500_000_000 }],
      loans: [{ id: 'l1', principal: 120_000_000, balance: 120_000_000, ratePctYear: 12, termMonths: 12, startTurn: 0, missedInRow: 0 }] }
    const out = settle(s)
    expect(out.history.at(-1)!.loanMissed).toBe(true)
    expect(out.loans[0].missedInRow).toBe(1)
  })
  it('pays interest and principal when cash allows', () => {
    const g = startMonth(game(), cfg)
    const s = { ...g, loans: [{ id: 'l1', principal: 120_000_000, balance: 120_000_000, ratePctYear: 12, termMonths: 12, startTurn: 0, missedInRow: 0 }] }
    const out = settle(s)
    expect(out.history.at(-1)!.total.interest).toBe(1_200_000)
    expect(out.loans[0].balance).toBe(110_000_000)
  })
  it('cash ending at exactly zero is computed exactly', () => {
    const c = oneItemRetail()
    const g = game({ industry: 'retail' })
    const b = { ...g.branches[0], rent: 20_000_000, wage: 0, utilities: 0, menu: [{ productId: 'do_kho', price: 200_000, stockUnits: 0, stockValue: 0, restockTarget: 0 }] }
    const s = { ...startMonth({ ...g, competitors: [], branches: [b] }, c), tasks: [], cash: 20_000_000, cashMonthStart: 20_000_000 }
    expect(settle(s, c).cash).toBe(0)
  })
  it('household under the threshold owes no VAT or PIT at quarter end', () => {
    const s = startMonth(game(), cfg) // tháng 12: cuối quý
    const out = settle(s)
    expect(out.history.at(-1)!.total.taxExpense).toBe(0)
    expect(out.taxes).toEqual([])
  })
  it('household above the threshold accrues a tax due at quarter end, payable next month', () => {
    const s0 = startMonth(game(), cfg)
    const s = { ...s0, ytdRevenue: 0, history: [] }
    const big: GameConfig = structuredClone(cfg); big.industries.restaurant.baseDemand = 60_000
    const out = settle({ ...s, competitors: [] }, big)
    const m = out.history.at(-1)!
    expect(m.total.revenue).toBeGreaterThan(1_000_000_000)
    expect(out.taxes).toHaveLength(1)
    expect(out.taxes[0]).toMatchObject({ filed: false, fileByTurn: 1, amount: m.total.taxExpense })
  })
  it('suspended branches get no customers', () => {
    const g = startMonth(game(), cfg)
    const out = settle({ ...g, branches: [{ ...g.branches[0], suspendedUntil: 1 }] })
    expect(out.history.at(-1)!.customers).toBe(0)
  })
  it('is deterministic and does not mutate input', () => {
    const s = startMonth(game(), cfg); const before = structuredClone(s)
    expect(settle(s)).toEqual(settle(s))
    expect(s).toEqual(before)
  })
})

describe('awareness', () => {
  it('drifts back toward the base level instead of zero', () => {
    const g = startMonth(game(), cfg)
    expect(settle({ ...g, awareness: 10 }).awareness).toBe(Math.round(45 + (10 - 45) * 0.9))
    expect(settle({ ...g, awareness: 80 }).awareness).toBe(Math.round(45 + 35 * 0.9))
    let s = g
    for (let i = 0; i < 24; i++) s = startMonth({ ...settle(s), turn: i + 1 }, cfg)
    expect(s.awareness).toBe(45)
  })
})
