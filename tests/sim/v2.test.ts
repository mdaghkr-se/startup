import { describe, it, expect } from 'vitest'
import { cfg, game } from './helpers'
import { startMonth, resolveDelegated } from '../../src/sim/monthStart'
import { settleMonth, hqOverhead, spanLimit, spanPenalty, wasteRate } from '../../src/sim/settlement'
import { applyAction, canApply } from '../../src/sim/actions'
import { closeBranchPreview, openBranch } from '../../src/sim/expansion'
import { itemUnitCost, menuFit, productOf, qualityCostFactor } from '../../src/sim/catalog'
import { pauseReasons, lossStreak } from '../../src/sim/autoplay'
import { branchAdvice } from '../../src/sim/advice'
import { checkStatus } from '../../src/sim/endings'
import { endTurn, newGame } from '../../src/sim/turn'
import { getRuleSetById } from '../../src/sim/rules/rules'
import type { GameConfig } from '../../src/sim/config'
import type { GameState, MonthRecord, PlayerAction } from '../../src/sim/types'
import { emptyChannels } from '../../src/sim/save'

const settle = (s: GameState, c: GameConfig = cfg) => settleMonth(s, c, getRuleSetById(s.ruleSetId))
const act = (s: GameState, a: PlayerAction) => { const r = applyAction(s, a, cfg); if (!r.ok) throw new Error(r.message); return r.state }
/** Cấu hình không có yếu tố ngẫu nhiên: không giao thiếu, không xu hướng, không sự kiện. */
function calm(): GameConfig {
  const c: GameConfig = structuredClone(cfg)
  for (const k of Object.keys(c.suppliers) as (keyof typeof c.suppliers)[]) c.suppliers[k].shortageBp = 0
  c.trends.chanceBp = 0
  c.monthlyEventChanceBp = 0
  return c
}

describe('catalog', () => {
  it('unit cost = reference × cost ratio at the segment standard quality, scaled by quality and supplier', () => {
    const s = game()
    const b = s.branches[0]
    const pho = productOf(cfg, 'restaurant', 'pho')
    expect(itemUnitCost(cfg, s, b, pho)).toBe(Math.round(50_000 * 0.38))
    expect(itemUnitCost(cfg, s, { ...b, supplier: 'premium' }, pho)).toBe(Math.round(50_000 * 0.38 * 1.15))
    expect(qualityCostFactor(cfg, 'premium', 4)).toBe(1)
    expect(qualityCostFactor(cfg, 'mid', 4)).toBeCloseTo(1.15)
  })
  it('menu fit is 1 for the best possible menu and lower for a poor one', () => {
    const s = game()
    const b = s.branches[0]
    const full = { ...b, menu: cfg.products.restaurant.map(p => ({ productId: p.id, price: p.refPrice, stockUnits: 0, stockValue: 0, restockTarget: 0 })) }
    expect(menuFit(s, cfg, full, 12)).toBe(1)
    const tiny = { ...b, menu: [{ productId: 'che', price: 25_000, stockUnits: 0, stockValue: 0, restockTarget: 0 }] }
    expect(menuFit(s, cfg, tiny, 12)).toBeLessThan(0.2)
  })
  it('restaurant waste grows with each item beyond four', () => {
    const b = game().branches[0]
    const com = productOf(cfg, 'restaurant', 'com_tam')
    expect(wasteRate(b, com, cfg)).toBeCloseTo(0.03)
    const six = { ...b, menu: [...b.menu, ...b.menu.slice(0, 2).map(m => ({ ...m, productId: m.productId + 'x' }))] }
    expect(wasteRate(six, com, cfg)).toBeCloseTo(0.06)
  })
})

describe('settlement per item and channel', () => {
  it('item revenue and cost add up to the branch statement', () => {
    const c = calm()
    const s = startMonth(game(), c)
    const m = settle(s, c).history.at(-1)!
    const items = m.byItem.b1
    expect(items.reduce((a, x) => a + x.revenue, 0)).toBe(m.byBranch.b1.revenue)
    expect(items.reduce((a, x) => a + x.cogs, 0)).toBe(m.byBranch.b1.cogs)
    expect(items.every(x => x.units > 0)).toBe(true)
  })
  it('delivery adds about 30% orders and charges commission and packaging on them', () => {
    const c = calm()
    const s = startMonth(game(), c)
    const off = settle(s, c).history.at(-1)!
    const on = settle({ ...s, branches: [{ ...s.branches[0], delivery: true }] }, c).history.at(-1)!
    expect(on.channels.onlineOrders).toBeGreaterThan(0)
    const units = (r: MonthRecord) => r.byItem.b1.reduce((a, x) => a + x.units, 0)
    expect(units(on) / units(off)).toBeCloseTo(1.3, 1)
    expect(on.channels.onlineCommission).toBeGreaterThan(0)
    expect(on.byBranch.b1.opex - off.byBranch.b1.opex).toBeGreaterThan(on.channels.onlineCommission)
  })
  it('an ads budget is spent at headquarters and brings measurable customers', () => {
    const c = calm()
    const s = startMonth(game(), c)
    const m = settle({ ...s, adsBudget: 20_000_000 }, c).history.at(-1)!
    expect(m.channels.adsSpend).toBe(20_000_000)
    expect(m.channels.adsCustomers).toBeGreaterThan(0)
    expect(m.byBranch.hq.opex).toBeGreaterThanOrEqual(20_000_000)
  })
  it('retail sells only what is in stock and records the shortfall', () => {
    const c = calm()
    const g = startMonth(game({ industry: 'retail' }), c)
    const b = { ...g.branches[0], menu: g.branches[0].menu.map(m => ({ ...m, stockUnits: 1, stockValue: 100_000, restockTarget: 0 })) }
    const m = settle({ ...g, branches: [b] }, c).history.at(-1)!
    expect(m.byItem[b.id].every(x => x.units <= 1)).toBe(true)
    expect(m.byItem[b.id].some(x => x.lostUnits > 0)).toBe(true)
  })
  it('a supplier shortage removes part of the sales', () => {
    const c = calm()
    const s = startMonth(game(), c)
    const short = { ...s, modifiers: [{ kind: 'supplyPct' as const, pct: -20, untilTurn: s.turn, branchId: 'b1', label: 'thiếu hàng' }] }
    const a = settle(s, c).history.at(-1)!.byItem.b1
    const b = settle(short, c).history.at(-1)!.byItem.b1
    expect(b.reduce((x, i) => x + i.units, 0)).toBeLessThan(a.reduce((x, i) => x + i.units, 0))
    expect(b.reduce((x, i) => x + i.lostUnits, 0)).toBeGreaterThan(0)
  })
})

describe('growth costs', () => {
  it('headquarters overhead grows faster than the branch count; span limits management', () => {
    const s = game()
    const withN = (n: number) => ({ ...s, branches: Array.from({ length: n }, (_, i) => ({ ...s.branches[0], id: `b${i}` })) })
    expect(hqOverhead(withN(1), cfg)).toBe(0)
    expect(hqOverhead(withN(2), cfg)).toBe(2_000_000)
    expect(hqOverhead(withN(5), cfg)).toBe(16_000_000)
    expect(spanLimit(s, cfg)).toBe(3)
    expect(spanPenalty(withN(3), cfg)).toBe(0)
    expect(spanPenalty(withN(5), cfg)).toBeCloseTo(0.16)
    expect(spanLimit({ ...s, delegation: { accounting: false, operations: true } }, cfg)).toBe(5)
  })
  it('closing a branch early loses half the deposit, pays severance and liquidates retail stock at 60%', () => {
    const g = startMonth(game({ industry: 'retail' }), cfg)
    const s = openBranch({ ...g, cash: 2_000_000_000, cashMonthStart: 2_000_000_000 }, 'office', cfg)
    const b = s.branches[1]
    const p = closeBranchPreview(s, b.id, cfg)!
    const stock = b.menu.reduce((a, m) => a + m.stockValue, 0)
    expect(p.depositLost).toBe(b.deposit / 2)
    expect(p.severance).toBe(b.staff * b.wage + b.managerWage)
    expect(p.stockBack).toBe(Math.round(stock * 0.6))
    const n = act(s, { kind: 'closeBranch', branchId: b.id })
    expect(n.branches).toHaveLength(1)
    expect(n.cash).toBe(s.cash + p.cashNow)
    expect(n.monthFlows.writeOff).toBe(p.depositLost + p.stockLost)
    // Gần hết hợp đồng thì được hoàn đủ cọc.
    expect(closeBranchPreview({ ...s, turn: b.leaseEndTurn - 2 }, b.id, cfg)!.depositLost).toBe(0)
    // Lợi nhuận tháng ghi nhận khoản lỗ; dòng tiền khớp tiền mặt.
    const m = settle(n).history.at(-1)!
    expect(m.total.netCash).toBe(settle(n).cash - n.cashMonthStart)
  })
  it('the last branch cannot be closed', () => {
    expect(canApply(startMonth(game(), cfg), { kind: 'closeBranch', branchId: 'b1' }, cfg)).toMatchObject({ ok: false })
  })
})

describe('month start', () => {
  it('January raises the market price level and wages, and says so', () => {
    const s = newGame({ industry: 'restaurant', lengthYears: 10, seed: 3, startDate: { year: 2026, month: 12 } }, cfg)
    const n = endTurn(s, cfg)
    expect(n.priceLevel).toBeCloseTo(1.04)
    expect(n.branches[0].wage).toBe(Math.round(s.branches[0].wage * 1.07))
    expect(n.monthEvents.some(e => e.startsWith('Năm mới'))).toBe(true)
  })
  it('delegated tasks are handled automatically without using capacity', () => {
    const s = startMonth(game(), cfg)
    const tpl = cfg.taskTemplates.find(t => t.id === 'tax_filing')!
    const task = { id: 'tx', templateId: 'tax_filing', dept: tpl.dept, title: tpl.title, icon: tpl.icon, branchId: null, createdTurn: 0, dueTurn: 1, cost: 2, choices: tpl.choices, expire: tpl.expire, carriedOver: false }
    const withTask = { ...s, tasks: [task], taxes: [{ id: 'x', label: 'Thuế', amount: 1, periodLabel: 'Q', fileByTurn: 1, filed: false, paid: 0, lateInterest: 0, lateFined: false }] }
    const off = resolveDelegated(withTask, cfg)
    expect(off.tasks).toHaveLength(1)
    const on = resolveDelegated({ ...withTask, delegation: { accounting: true, operations: false } }, cfg)
    expect(on.tasks).toHaveLength(0)
    expect(on.taxes[0].filed).toBe(true)
    expect(on.capacityLeft).toBe(withTask.capacityLeft)
    expect(on.monthNotices.some(x => x.includes('Dịch vụ kế toán'))).toBe(true)
  })
  it('a lease about to end creates a renewal task that extends the lease', () => {
    const s = startMonth({ ...game(), turn: 22 }, cfg)
    const t = s.tasks.find(x => x.templateId === 'lease_renewal')
    expect(t).toBeDefined()
    const n = act({ ...s, capacityLeft: 10 }, { kind: 'resolveTask', taskId: t!.id, choiceId: 'accept' })
    expect(n.branches[0].leaseEndTurn).toBe(48)
  })
})

describe('actions', () => {
  it('changing segment re-prices the menu, resets quality and costs money per branch', () => {
    const s = startMonth(game(), cfg)
    const n = act(s, { kind: 'changeSegment', segment: 'premium' })
    expect(n.segment).toBe('premium')
    expect(n.branches[0].menu.find(m => m.productId === 'pho')!.price).toBe(80_000)
    expect(n.branches[0].quality).toBe(4)
    expect(n.cash).toBe(s.cash - cfg.segmentChange.costPerBranch)
  })
  it('scales every price by a percentage', () => {
    const s = startMonth(game(), cfg)
    const n = act(s, { kind: 'scalePrices', pct: 10 })
    expect(n.branches[0].menu.find(m => m.productId === 'pho')!.price).toBe(55_000)
  })
  it('a menu holds at most the maximum number of items and at least one', () => {
    let s = startMonth(game(), cfg)
    s = act(s, { kind: 'addMenuItem', branchId: 'b1', productId: 'lau' })
    s = act(s, { kind: 'addMenuItem', branchId: 'b1', productId: 'che' })
    expect(canApply(s, { kind: 'addMenuItem', branchId: 'b1', productId: 'banh_mi' }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
    const one = { ...s, branches: [{ ...s.branches[0], menu: s.branches[0].menu.slice(0, 1) }] }
    expect(canApply(one, { kind: 'removeMenuItem', branchId: 'b1', productId: one.branches[0].menu[0].productId }, cfg)).toMatchObject({ ok: false })
  })
})

describe('win and auto-run', () => {
  const hist = (n: number, revenue: number, profit: number): MonthRecord[] => Array.from({ length: n }, (_, i) => ({
    turn: i, date: { year: 2027, month: 1 }, ruleSetId: 'x', byBranch: {},
    total: { revenue, cogs: 0, opex: revenue - profit, interest: 0, taxExpense: 0, otherIncome: 0, profit, cashIn: 0, cashOut: 0, netCash: 0 },
    cashEnd: 0, inventory: 0, receivables: 0, debt: 0, customers: 0, customerShare: 0, penalties: 0, loanMissed: false,
    events: [], notices: [], byItem: {}, channels: emptyChannels(),
  }))
  it('wins on value plus a 12-month margin, with no branch-count condition', () => {
    const s = { ...game(), turn: 20, cash: 16_000_000_000 }
    expect(checkStatus({ ...s, history: hist(12, 1_000_000_000, 150_000_000) }, cfg)).toEqual({ kind: 'won', reason: 'goal' })
    expect(checkStatus({ ...s, history: hist(12, 1_000_000_000, 50_000_000) }, cfg)).toEqual({ kind: 'playing' })
    expect(checkStatus({ ...s, history: hist(6, 1_000_000_000, 150_000_000) }, cfg)).toEqual({ kind: 'playing' })
  })
  it('pauses on events, urgent tasks, falling cash and a third loss month; not on quiet months', () => {
    const s = startMonth(game(), cfg)
    const quiet = { ...s, tasks: [], monthEvents: [] }
    expect(pauseReasons(quiet, quiet, cfg)).toEqual([])
    expect(pauseReasons(quiet, { ...quiet, monthEvents: ['Đối thủ khai trương'] }, cfg)).toEqual(['Đối thủ khai trương'])
    const tpl = cfg.taskTemplates.find(t => t.id === 'repair')!
    const urgent = { id: 't', templateId: 'repair', dept: tpl.dept, title: tpl.title, icon: tpl.icon, branchId: 'b1', createdTurn: 0, dueTurn: s.turn, cost: 1, choices: tpl.choices, expire: tpl.expire, carriedOver: true }
    expect(pauseReasons(quiet, { ...quiet, tasks: [urgent] }, cfg)[0]).toMatch(/Việc cần xử lý/)
    const optional = { ...urgent, templateId: 'training', expire: [] }
    expect(pauseReasons(quiet, { ...quiet, tasks: [optional] }, cfg)).toEqual([])
    expect(pauseReasons(quiet, { ...quiet, cash: 0 }, cfg)[0]).toMatch(/Tiền mặt/)
    expect(pauseReasons({ ...quiet, cash: 0 }, { ...quiet, cash: 0 }, cfg)).toEqual([])
    const loss = hist(3, 100, -10).map(h => ({ ...h, byBranch: { b1: h.total } }))
    const losing = { ...quiet, history: loss }
    expect(lossStreak(losing, 'b1')).toBe(3)
    expect(pauseReasons(quiet, losing, cfg)).toContain('Cửa hàng 1 lỗ 3 tháng liền')
  })
})

describe('advice', () => {
  it('flags selling below cost, a long losing streak and an unpopular menu', () => {
    const s = startMonth(game(), cfg)
    const b = { ...s.branches[0], menu: [{ productId: 'che', price: 1000, stockUnits: 0, stockValue: 0, restockTarget: 0 }] }
    const loss = Array.from({ length: 2 }, (_, i) => ({ turn: i, byBranch: { b1: { profit: -1 } }, byItem: {} }) as unknown as MonthRecord)
    const tips = branchAdvice({ ...s, branches: [b], history: loss }, cfg, b)
    expect(tips.some(t => t.includes('dưới giá vốn'))).toBe(true)
    expect(tips.some(t => t.startsWith('Lỗ 2 tháng liền'))).toBe(true)
    expect(tips.some(t => t.includes('Danh mục mới hợp'))).toBe(true)
  })
})
