import { describe, it, expect } from 'vitest'
import { applyAction, canApply, loanLimit } from '../../src/sim/actions'
import { startMonth } from '../../src/sim/monthStart'
import { cfg, game } from './helpers'
import type { GameState, Task } from '../../src/sim/types'

const task = (over: Partial<Task> = {}): Task => ({
  id: 'tx', templateId: 'training', dept: 'purchasing', title: 'Đào tạo', icon: 'x', branchId: 'b1', createdTurn: 0, dueTurn: 1, cost: 2,
  choices: [
    { id: 'cheap', label: 'Rẻ', cashCost: 10_000_000, effects: [{ kind: 'service', delta: 10 }] },
    { id: 'costs200', label: 'Đắt', cashCost: 200_000_000, effects: [] },
    { id: 'lot', label: 'Nhập hàng', cashCost: 50_000_000, effects: [{ kind: 'restock', value: 50_000_000 }] },
  ],
  expire: [], carriedOver: false, ...over,
})
const withTask = (patch: Partial<GameState> = {}) => ({ ...startMonth(game(), cfg), tasks: [task()], ...patch })

describe('actions', () => {
  it('refuses when capacity is used up, leaving state untouched', () => {
    const s = withTask({ capacityLeft: 0 }); const before = structuredClone(s)
    expect(applyAction(s, { kind: 'resolveTask', taskId: 'tx', choiceId: 'cheap' }, cfg)).toMatchObject({ ok: false, reason: 'no_capacity', message: 'Hết sức xử lý tháng này' })
    expect(s).toEqual(before)
  })
  it('refuses when cash is short', () => {
    const s = withTask({ cash: 100_000_000 })
    expect(applyAction(s, { kind: 'resolveTask', taskId: 'tx', choiceId: 'costs200' }, cfg)).toMatchObject({ ok: false, reason: 'not_enough_cash', message: 'Không đủ tiền mặt' })
  })
  it('resolves a task: capacity, cash, effects, decision log, task removed', () => {
    const s = withTask(); const before = structuredClone(s)
    const r = applyAction(s, { kind: 'resolveTask', taskId: 'tx', choiceId: 'cheap' }, cfg)
    if (!r.ok) throw new Error(r.message)
    expect(r.state.capacityLeft).toBe(s.capacityLeft - 2)
    expect(r.state.cash).toBe(s.cash - 10_000_000)
    expect(r.state.monthFlows.spend).toBe(10_000_000)
    expect(r.state.branches[0].service).toBe(s.branches[0].service + 10)
    expect(r.state.tasks.find(t => t.id === 'tx')).toBeUndefined()
    expect(r.state.decisions.at(-1)).toMatchObject({ turn: 0, cashImpact: -10_000_000 })
    expect(s).toEqual(before)
  })
  it('counts stock purchases as capex, not expense', () => {
    const r = applyAction(withTask(), { kind: 'resolveTask', taskId: 'tx', choiceId: 'lot' }, cfg)
    if (!r.ok) throw new Error(r.message)
    expect(r.state.monthFlows.capex).toBe(50_000_000)
    expect(r.state.monthFlows.spend).toBe(0)
  })
  it('rejects unknown tasks and finished games', () => {
    expect(canApply(withTask(), { kind: 'resolveTask', taskId: 'nope', choiceId: 'cheap' }, cfg)).toMatchObject({ ok: false, reason: 'unknown_target' })
    expect(canApply(withTask({ status: { kind: 'lost', ending: 'cash_out' } }), { kind: 'resolveTask', taskId: 'tx', choiceId: 'cheap' }, cfg)).toMatchObject({ ok: false, reason: 'game_over' })
  })
  it('sets an item price freely: from 1.000 ₫ up to 100 × the reference price, whole đồng only', () => {
    const s = withTask()
    const ok = applyAction(s, { kind: 'setItemPrice', branchId: 'b1', productId: 'pho', price: 150_000 }, cfg)
    expect(ok.ok && ok.state.branches[0].menu.find(m => m.productId === 'pho')!.price).toBe(150_000)
    expect(canApply(s, { kind: 'setItemPrice', branchId: 'b1', productId: 'pho', price: 10_000 }, cfg)).toEqual({ ok: true })
    expect(canApply(s, { kind: 'setItemPrice', branchId: 'b1', productId: 'pho', price: 500 }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
    expect(canApply(s, { kind: 'setItemPrice', branchId: 'b1', productId: 'pho', price: 5_000_001 }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
    expect(canApply(s, { kind: 'setItemPrice', branchId: 'b1', productId: 'pho', price: 45_500.5 }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
    expect(canApply(s, { kind: 'setItemPrice', branchId: 'b1', productId: 'lau', price: 45_000 }, cfg)).toMatchObject({ ok: false, reason: 'unknown_target' })
  })
  it('loans: limited by 3 × average revenue of the last 3 months, capped', () => {
    const s = withTask()
    expect(loanLimit(s, cfg)).toBe(0)
    const withHist = { ...s, history: [1, 2, 3].map(() => ({ total: { revenue: 100_000_000 } }) as never) }
    expect(loanLimit(withHist, cfg)).toBe(300_000_000)
    const r = applyAction(withHist, { kind: 'takeLoan', amount: 200_000_000, termMonths: 24 }, cfg)
    if (!r.ok) throw new Error(r.message)
    expect(r.state.cash).toBe(s.cash + 200_000_000)
    expect(r.state.loans[0]).toMatchObject({ principal: 200_000_000, balance: 200_000_000, ratePctYear: 12, termMonths: 24 })
    expect(canApply(withHist, { kind: 'takeLoan', amount: 400_000_000, termMonths: 24 }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
    expect(canApply(withHist, { kind: 'takeLoan', amount: 100_000_000, termMonths: 7 }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
  })
  it('repays part of a loan', () => {
    const base = { ...withTask(), loans: [{ id: 'l1', principal: 100_000_000, balance: 100_000_000, ratePctYear: 12, termMonths: 12, startTurn: 0, missedInRow: 0 }] }
    const r = applyAction(base, { kind: 'repayLoan', loanId: 'l1', amount: 40_000_000 }, cfg)
    if (!r.ok) throw new Error(r.message)
    expect(r.state.loans[0].balance).toBe(60_000_000)
    expect(r.state.cash).toBe(base.cash - 40_000_000)
  })
})
