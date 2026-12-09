import { describe, it, expect } from 'vitest'
import { cfg, game, toV3 } from './helpers'
import { startMonth } from '../../src/sim/monthStart'
import { settleMonth } from '../../src/sim/settlement'
import { applyAction, canApply } from '../../src/sim/actions'
import { endTurn } from '../../src/sim/turn'
import { checkStatus } from '../../src/sim/endings'
import { valuation } from '../../src/sim/ranking'
import { forcedSales, marketValue, movePrices, premisesOf, saleProceeds } from '../../src/sim/assets'
import { closeBranch, openBranch } from '../../src/sim/expansion'
import { deserialize, serialize, SAVE_APP } from '../../src/sim/save'
import { getRuleSetById } from '../../src/sim/rules/rules'
import type { GameState, PlayerAction } from '../../src/sim/types'
import { emptyFlows } from '../../src/sim/types'

const act = (s: GameState, a: PlayerAction) => { const r = applyAction(s, a, cfg); if (!r.ok) throw new Error(r.message); return r.state }
const rich = () => ({ ...startMonth(game(), cfg), cash: 10_000_000_000, cashMonthStart: 10_000_000_000 })
const settle = (s: GameState) => settleMonth(s, cfg, getRuleSetById(s.ruleSetId))

describe('buying premises', () => {
  it('costs rent × 12 / 5% plus 1% fee, refunds the deposit and removes rent and lease renewal', () => {
    const s = rich()
    const b = s.branches[0]
    const price = b.rent * 240
    const n = act(s, { kind: 'buyPremises', branchId: b.id })
    expect(n.cash).toBe(s.cash - price - price / 100 + b.deposit)
    expect(n.branches[0]).toMatchObject({ rent: 0, deposit: 0 })
    expect(marketValue(n, premisesOf(n, b.id)!)).toBe(price)
    expect(canApply(n, { kind: 'buyPremises', branchId: b.id }, cfg)).toMatchObject({ ok: false })
    // Không còn việc gia hạn hợp đồng thuê.
    const later = startMonth({ ...n, turn: b.leaseEndTurn - 1 }, cfg)
    expect(later.tasks.some(t => t.templateId === 'lease_renewal')).toBe(false)
  })
  it('is an investment, not an expense: profit unchanged, cash flow still matches cash', () => {
    const s = rich()
    const n = act(s, { kind: 'buyPremises', branchId: 'b1' })
    const a = settle(s).history.at(-1)!
    const m = settle(n)
    const rec = m.history.at(-1)!
    expect(rec.byBranch.b1.opex).toBe(a.byBranch.b1.opex - s.branches[0].rent)
    expect(rec.total.netCash).toBe(m.cash - n.cashMonthStart)
  })
})

describe('selling', () => {
  it('a quick sale of premises in use gets 75% of market value less 2%, then the branch rents again at market rent', () => {
    const s = act(rich(), { kind: 'buyPremises', branchId: 'b1' })
    const a = premisesOf(s, 'b1')!
    const proceeds = saleProceeds(s, cfg, a, 'quick')
    expect(proceeds).toBe(Math.round((marketValue(s, a) * 0.75 * 0.98) / 1000) * 1000)
    const n = act(s, { kind: 'sellAsset', assetId: a.id, mode: 'quick' })
    const rent = Math.round((marketValue(s, a) * 0.05) / 12 / 1000) * 1000
    expect(n.branches[0]).toMatchObject({ rent, deposit: rent * 2, leaseEndTurn: s.turn + 24 })
    expect(n.cash).toBe(s.cash + proceeds - rent * 2)
    expect(n.monthFlows.assetGain).toBe(proceeds - a.cost)
    expect(n.assets).toHaveLength(0)
  })
  it('a listed property sells after 3 months at the market price of that month, less 2%', () => {
    let s = act(rich(), { kind: 'buyAsset', asset: 'land', qty: 1 })
    const id = s.assets[0].id
    s = act(s, { kind: 'sellAsset', assetId: id, mode: 'list' })
    for (let i = 0; i < 2; i++) { s = endTurn(s, cfg); expect(s.assets).toHaveLength(1) }
    const before = { ...s, turn: s.turn + 1 }
    const expected = saleProceeds(movePrices(before, cfg), cfg, s.assets[0], 'normal')
    s = endTurn(s, cfg)
    expect(s.assets).toHaveLength(0)
    expect(s.monthEvents.some(e => e.startsWith('Đã bán 1 lô'))).toBe(true)
    expect(s.monthFlows.assetIn).toBe(expected)
    expect(expected).toBe(Math.round((marketValue(movePrices(before, cfg), before.assets[0]) * 0.98) / 1000) * 1000)
  })
  it('gold is bought at the selling price and sold back 3% lower', () => {
    const s = rich()
    const n = act(s, { kind: 'buyAsset', asset: 'gold', qty: 2 })
    expect(s.cash - n.cash).toBe(280_000_000)
    const back = act(n, { kind: 'sellAsset', assetId: n.assets[0].id, mode: 'quick' })
    expect(back.cash - n.cash).toBe(271_600_000)
    expect(back.monthFlows.assetGain).toBe(-8_400_000)
    expect(canApply(n, { kind: 'sellAsset', assetId: n.assets[0].id, mode: 'list' }, cfg)).toMatchObject({ ok: false })
  })
  it('savings pay 6% a year at maturity; early withdrawal only 0.2% a year', () => {
    const s = act(rich(), { kind: 'depositSavings', amount: 100_000_000 })
    const a = s.assets[0]
    expect(saleProceeds({ ...s, turn: s.turn + 6 }, cfg, a, 'quick')).toBe(100_100_000)
    expect(saleProceeds({ ...s, turn: s.turn + 12 }, cfg, a, 'normal')).toBe(106_000_000)
    expect(canApply(s, { kind: 'depositSavings', amount: 1_000_000 }, cfg)).toMatchObject({ ok: false })
  })
})

describe('prices', () => {
  it('move each month on a fixed path for the seed, and keep 13 months of history', () => {
    let s = rich()
    let t = s
    for (let i = 0; i < 20; i++) { s = movePrices({ ...s, turn: i + 1 }, cfg); t = movePrices({ ...t, turn: i + 1 }, cfg) }
    expect(s.assetPrices).toEqual(t.assetPrices)
    expect(s.assetPrices.gold).not.toBe(1)
    expect(s.assetPriceHistory).toHaveLength(13)
  })
  it('owned assets count in the valuation at their normal sale value', () => {
    const s = rich()
    const n = act(s, { kind: 'buyAsset', asset: 'land', qty: 2 })
    expect(valuation(n, cfg) - valuation(s, cfg)).toBe(saleProceeds(n, cfg, n.assets[0], 'normal') - (s.cash - n.cash))
  })
})

describe('debt enforcement', () => {
  const defaulted = (s: GameState, balance: number): GameState => ({
    ...s, loans: [{ id: 'l1', principal: balance, balance, ratePctYear: 12, termMonths: 12, startTurn: 0, missedInRow: cfg.loans.missedLimit }],
  })
  it('the bank sells assets at 60% of market value to clear a defaulted loan, and the game continues', () => {
    let s = act(rich(), { kind: 'buyAsset', asset: 'land', qty: 1 })
    s = settle(defaulted({ ...s, cash: 0, cashMonthStart: 0, monthFlows: emptyFlows() }, 500_000_000))
    const cashBefore = s.cash
    const owed = s.loans[0].balance
    expect(owed).toBe(505_000_000) // lại lỡ kỳ này: lãi 1%/tháng nhập vào gốc
    const land = s.assets[0]
    const got = saleProceeds(s, cfg, land, 'seized')
    expect(got).toBe(Math.round((marketValue(s, land) * 0.6 * 0.98) / 1000) * 1000)
    const r = forcedSales(s, cfg)
    expect(r.state.loans).toHaveLength(0)
    expect(r.state.assets).toHaveLength(0)
    expect(r.state.cash).toBe(cashBefore + got - owed)
    expect(checkStatus(r.state, cfg).kind).toBe('playing')
    expect(r.events[0]).toMatch(/^Ngân hàng siết nợ: 1 lô/)
    const rec = r.state.history.at(-1)!
    expect(rec.cashEnd).toBe(r.state.cash)
    expect(rec.total.otherIncome).toBe(got - land.cost)
    expect(rec.total.netCash).toBe(r.state.cash - s.cashMonthStart)
  })
  it('sells savings and gold before property, and in-use premises last', () => {
    let s = act(rich(), { kind: 'buyPremises', branchId: 'b1' })
    s = act(s, { kind: 'buyAsset', asset: 'gold', qty: 1 })
    s = act(s, { kind: 'depositSavings', amount: 50_000_000 })
    const r = forcedSales({ ...s, cash: -100_000_000 }, cfg)
    expect(r.state.assets.map(a => a.kind)).toEqual(['premises'])
    expect(r.state.cash).toBeGreaterThanOrEqual(0)
  })
  it('with no assets left the game is still lost', () => {
    const s = defaulted({ ...rich(), cash: 0 }, 500_000_000)
    expect(forcedSales(s, cfg).state).toBe(s)
    expect(checkStatus(s, cfg)).toMatchObject({ kind: 'lost', ending: 'debt_default' })
  })
  it('endTurn reports the seizure as an event of the next month', () => {
    let s = act(rich(), { kind: 'buyAsset', asset: 'gold', qty: 5 })
    s = { ...s, cash: -50_000_000, cashMonthStart: -50_000_000 }
    const n = endTurn(s, cfg)
    expect(n.status.kind).toBe('playing')
    expect(n.monthEvents[0]).toMatch(/^Thiếu tiền mặt, bán tài sản/)
  })
})

describe('closing and saving', () => {
  it('closing a branch keeps its owned premises as an empty property', () => {
    let s = openBranch(rich(), 'office', cfg)
    s = act(s, { kind: 'buyPremises', branchId: s.branches[1].id })
    const n = closeBranch(s, s.branches[1].id, cfg)
    expect(n.assets[0]).toMatchObject({ kind: 'premises', branchId: null, regionId: 'office' })
  })
  it('assets survive a save and a v3 save loads with none', () => {
    let s = act(rich(), { kind: 'buyPremises', branchId: 'b1' })
    s = act(s, { kind: 'buyAsset', asset: 'gold', qty: 1 })
    const r = deserialize(serialize(s), cfg)
    expect(r.ok && r.state.assets).toEqual(s.assets)
    const old = JSON.stringify({ app: SAVE_APP, version: 3, state: toV3(endTurn(game(), cfg)) })
    const m = deserialize(old, cfg)
    expect(m.ok && m.state.assets).toEqual([])
    expect(m.ok && m.state.history[0].total.otherIncome).toBe(0)
  })
  it('rejects premises tied to a branch that does not exist', () => {
    const s = act(rich(), { kind: 'buyPremises', branchId: 'b1' })
    const bad = { ...s, assets: [{ ...s.assets[0], branchId: 'b9' }] }
    expect(deserialize(serialize(bad), cfg)).toMatchObject({ ok: false })
  })
})
