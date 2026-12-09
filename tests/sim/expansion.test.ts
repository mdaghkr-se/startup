import { describe, it, expect } from 'vitest'
import { canUnlockDept, unlockDept, openBranch, canOpenBranch } from '../../src/sim/expansion'
import { applyAction } from '../../src/sim/actions'
import { startMonth } from '../../src/sim/monthStart'
import { settleMonth } from '../../src/sim/settlement'
import { getRuleSetById } from '../../src/sim/rules/rules'
import { cfg, game } from './helpers'

const rev = (r: number) => ({ date: { year: 2026, month: 11 }, total: { revenue: r } }) as never

describe('departments', () => {
  it('refuses until the condition is met, naming it', () => {
    const s = startMonth(game(), cfg)
    const r = canUnlockDept(s, 'hr', cfg)
    expect(r).toEqual({ ok: false, message: expect.stringContaining('Có từ 2 chi nhánh') })
  })
  it('unlocks marketing at 150tr monthly revenue, charges the fee, adds capacity, and generates tasks next month', () => {
    const s = { ...startMonth(game(), cfg), history: [rev(150_000_000)] }
    expect(canUnlockDept(s, 'marketing', cfg)).toEqual({ ok: true })
    const u = unlockDept(s, 'marketing', cfg)
    expect(u.depts).toContain('marketing')
    expect(u.cash).toBe(s.cash - 30_000_000)
    expect(u.capacityLeft).toBe(s.capacityLeft + 2)
    const next = startMonth({ ...u, turn: 1 }, cfg)
    expect(next.tasks.some(t => t.dept === 'marketing')).toBe(true)
  })
  it('logistics opens on stock value alone', () => {
    const g = startMonth(game({ industry: 'retail' }), cfg)
    const s = { ...g, branches: [{ ...g.branches[0], menu: g.branches[0].menu.map((m, i) => ({ ...m, stockValue: i === 0 ? 300_000_000 : 0 })) }] }
    expect(canUnlockDept(s, 'logistics', cfg)).toEqual({ ok: true })
  })
  it('works through applyAction', () => {
    const s = { ...startMonth(game(), cfg), history: [rev(200_000_000)] }
    expect(applyAction(s, { kind: 'unlockDept', dept: 'marketing' }, cfg).ok).toBe(true)
    expect(applyAction(s, { kind: 'unlockDept', dept: 'purchasing' }, cfg).ok).toBe(false)
  })
})

describe('branches', () => {
  it('opens a branch, charging setup cost and a 2-month rent deposit as capex', () => {
    const s = { ...startMonth(game(), cfg), cash: 500_000_000 }
    const o = openBranch(s, 'center', cfg)
    expect(o.branches).toHaveLength(2)
    expect(o.branches[1].regionId).toBe('center')
    // Trung tâm: tiền thuê 15tr × 2 = 30tr, cọc 2 tháng = 60tr; chi phí mở 200tr.
    expect(o.branches[1].deposit).toBe(60_000_000)
    expect(o.branches[1].managerWage).toBe(cfg.expansion.managerWage)
    expect(o.branches[1].leaseEndTurn).toBe(s.turn + 24)
    expect(o.cash).toBe(500_000_000 - 260_000_000)
    expect(o.monthFlows.capex).toBe(260_000_000)
    const settled = settleMonth(o, cfg, getRuleSetById(o.ruleSetId))
    expect(Object.keys(settled.history.at(-1)!.byBranch)).toContain(o.branches[1].id)
  })
  it('two branches in one region share that region', () => {
    const s = { ...startMonth(game(), cfg), cash: 500_000_000 }
    const o = openBranch(s, 'residential', cfg)
    const m = settleMonth(o, cfg, getRuleSetById(o.ruleSetId)).history.at(-1)!
    expect(m.byBranch.b1.revenue).toBeGreaterThan(0)
    expect(m.byBranch[o.branches[1].id].revenue).toBeGreaterThan(0)
  })
  it('a household is capped at 3 locations; cash and region are checked', () => {
    let s = { ...startMonth(game(), cfg), cash: 2_000_000_000 }
    s = openBranch(openBranch(s, 'center', cfg), 'office', cfg)
    expect(canOpenBranch(s, 'suburb', cfg)).toEqual({ ok: false, message: expect.stringContaining('3') })
    expect(canOpenBranch({ ...s, legalForm: 'llc_single' }, 'suburb', cfg)).toEqual({ ok: true })
    expect(canOpenBranch({ ...s, legalForm: 'llc_single', cash: 1 }, 'suburb', cfg)).toMatchObject({ ok: false })
    expect(canOpenBranch({ ...s, legalForm: 'llc_single' }, 'mars', cfg)).toMatchObject({ ok: false })
  })
})
