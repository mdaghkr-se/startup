import { describe, it, expect } from 'vitest'
import { checkStatus, classifyEnding, buildEndingReport } from '../../src/sim/endings'
import { valuation, rankings } from '../../src/sim/ranking'
import { emptyStatement, finalize } from '../../src/sim/settlement'
import { emptyChannels } from '../../src/sim/save'
import { cfg, game } from './helpers'
import type { GameState, MonthRecord, Statement } from '../../src/sim/types'

const st = (o: Partial<Statement>): Statement => finalize({ ...emptyStatement(), ...o })
function rec(turn: number, o: Partial<MonthRecord> & { st?: Partial<Statement> } = {}): MonthRecord {
  const total = st(o.st ?? { revenue: 100, cogs: 40, opex: 50 })
  return { turn, date: { year: 2027, month: (turn % 12) + 1 }, ruleSetId: 'vn@2026-12', byBranch: { b1: total }, total, cashEnd: 0, inventory: 0,
    receivables: 0, debt: 0, customers: 100, customerShare: 0.3, penalties: 0, loanMissed: false, events: [], notices: [], byItem: {}, channels: emptyChannels(), ...o }
}
const months = (n: number, f: (i: number) => Partial<MonthRecord> & { st?: Partial<Statement> } = () => ({})) => Array.from({ length: n }, (_, i) => rec(i, f(i)))
const broke = (patch: Partial<GameState>): GameState => ({ ...game(), turn: 7, cash: -1, ...patch })

describe('checkStatus', () => {
  it('cash exactly zero keeps playing', () => {
    expect(checkStatus({ ...game(), cash: 0 }, cfg)).toEqual({ kind: 'playing' })
  })
  it('negative cash loses', () => {
    expect(checkStatus({ ...game(), cash: -1, history: months(1) }, cfg).kind).toBe('lost')
  })
  it('two missed loan payments in a row lose even with positive cash', () => {
    const s = { ...game(), loans: [{ id: 'l', principal: 1, balance: 1, ratePctYear: 12, termMonths: 12, startTurn: 0, missedInRow: 2 }], history: months(1, () => ({ loanMissed: true })) }
    expect(checkStatus(s, cfg)).toEqual({ kind: 'lost', ending: 'debt_default' })
  })
  it('last turn with negative cash loses even if goals are met', () => {
    const s = { ...game(), turn: 119, cash: -1, history: months(12, () => ({ st: { revenue: 100_000_000_000 } })) }
    expect(checkStatus(s, cfg).kind).toBe('lost')
  })
  it('surviving to the last turn wins', () => {
    expect(checkStatus({ ...game(), turn: 119, cash: 1, history: months(1) }, cfg)).toEqual({ kind: 'won', reason: 'survived' })
  })
  it('meeting every goal wins early', () => {
    const g = game()
    const branches = Array.from({ length: 5 }, (_, i) => ({ ...g.branches[0], id: `b${i}` }))
    const s = { ...g, cash: 1_000_000_000, branches, history: months(12, () => ({ st: { revenue: 2_000_000_000, cogs: 1_000_000_000, opex: 400_000_000 } })) }
    expect(checkStatus(s, cfg)).toEqual({ kind: 'won', reason: 'goal' })
  })
})

describe('classifyEnding', () => {
  it('debt_default when a loan payment was missed last month', () => {
    expect(classifyEnding(broke({ history: months(7, i => ({ loanMissed: i === 6 })) }), cfg)).toBe('debt_default')
  })
  it('penalty_suspension when fines are ≥ 15% of costs over 6 months', () => {
    expect(classifyEnding(broke({ history: months(7, () => ({ penalties: 20, st: { revenue: 100, cogs: 40, opex: 60 } })) }), cfg)).toBe('penalty_suspension')
  })
  it('penalty_suspension when a branch is suspended now', () => {
    const g = game()
    expect(classifyEnding(broke({ branches: [{ ...g.branches[0], suspendedFrom: 7, suspendedUntil: 8 }], history: months(7, () => ({ st: { revenue: 10, cogs: 40, opex: 60 } })) }), cfg)).toBe('penalty_suspension')
  })
  it('profitable_but_broke when the last 3 months show a profit', () => {
    expect(classifyEnding(broke({ history: months(7, () => ({ st: { revenue: 200, cogs: 40, opex: 50 } })) }), cfg)).toBe('profitable_but_broke')
  })
  it('lost_customers when share drops ≥ 40% in 6 months', () => {
    expect(classifyEnding(broke({ history: months(7, i => ({ customerShare: 0.4 - i * 0.04, st: { revenue: 50, cogs: 40, opex: 50 } })) }), cfg)).toBe('lost_customers')
  })
  it('cash_out when costs grow ≥ 10 points faster than revenue', () => {
    expect(classifyEnding(broke({ history: months(7, i => ({ st: { revenue: 100, cogs: 40, opex: 70 + i * 10 } })) }), cfg)).toBe('cash_out')
  })
  it('cashflow_chaos otherwise', () => {
    expect(classifyEnding(broke({ history: months(7, () => ({ st: { revenue: 100, cogs: 40, opex: 70 } })) }), cfg)).toBe('cashflow_chaos')
  })
})

describe('ending report and ranking', () => {
  it('lists the 3 most harmful months in time order', () => {
    const s = broke({
      status: { kind: 'lost', ending: 'cash_out' }, history: months(7),
      decisions: [
        { turn: 1, label: 'a', cashImpact: -50 }, { turn: 2, label: 'b', cashImpact: -10 }, { turn: 3, label: 'c', cashImpact: -80 },
        { turn: 3, label: 'c2', cashImpact: -5 }, { turn: 5, label: 'd', cashImpact: -60 }, { turn: 6, label: 'e', cashImpact: 500 },
      ],
    })
    const r = buildEndingReport(s, cfg)
    expect(r.decisiveTurns.map(d => d.turn)).toEqual([1, 3, 5])
    expect(r.decisiveTurns[1].cashImpact).toBe(-85)
    expect(r.decisiveTurns[1].decisions).toHaveLength(2)
    expect(r.cause).toBe(cfg.endings.cash_out.cause)
  })
  it('valuation follows the approved formula', () => {
    const s = { ...game(), cash: 100, receivables: [{ id: 'r', amount: 50, dueTurn: 3 }], loans: [{ id: 'l', principal: 30, balance: 30, ratePctYear: 12, termMonths: 12, startTurn: 0, missedInRow: 0 }],
      branches: [{ ...game().branches[0], deposit: 7, menu: game().branches[0].menu.map((m, i) => ({ ...m, stockValue: i === 0 ? 20 : 0 })) }], history: months(12, () => ({ st: { revenue: 100, cogs: 40, opex: 50 } })) }
    // tiền mặt + hàng tồn + phải thu + cọc − nợ vay + 3 × lợi nhuận 12 tháng
    expect(valuation(s, cfg)).toBe(100 + 20 + 50 + 7 - 30 + 3 * 120)
  })
  it('ranking is sorted by value with exactly one player row', () => {
    const r = rankings({ ...game(), history: months(3) }, cfg)
    expect(r.map(x => x.value)).toEqual([...r.map(x => x.value)].sort((a, b) => b - a))
    expect(r.filter(x => x.isPlayer)).toHaveLength(1)
  })
})
