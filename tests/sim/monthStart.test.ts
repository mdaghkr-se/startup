import { describe, it, expect } from 'vitest'
import { startMonth, capacityFor } from '../../src/sim/monthStart'
import { cfg, game } from './helpers'
import type { Task } from '../../src/sim/types'

describe('startMonth', () => {
  it('generates tasks only for unlocked departments', () => {
    const s = startMonth(game(), cfg)
    expect(s.tasks.length).toBeGreaterThan(0)
    for (const t of s.tasks) expect(s.depts).toContain(t.dept)
  })
  it('sets capacity from unlocked departments', () => {
    const g = game()
    expect(capacityFor(g, cfg)).toBe(6)
    expect(capacityFor({ ...g, depts: [...g.depts, 'hr'] }, cfg)).toBe(8)
    expect(startMonth(g, cfg).capacityLeft).toBe(6)
  })
  it('carries unfinished tasks into the next month and expires overdue ones', () => {
    const s0 = startMonth(game(), cfg)
    const t0 = s0.tasks[0]
    const s1 = startMonth({ ...s0, turn: 1 }, cfg)
    const carried = s1.tasks.find(t => t.id === t0.id) as Task
    expect(carried.carriedOver).toBe(true)
    expect(carried.dueTurn).toBeGreaterThanOrEqual(1)
    const s2 = startMonth({ ...s1, turn: t0.dueTurn + 1 }, cfg)
    expect(s2.tasks.find(t => t.id === t0.id)).toBeUndefined()
  })
  it('applies expire effects of overdue tasks', () => {
    const s0 = startMonth(game(), cfg)
    const overdue: Task = { id: 'x1', templateId: 'repair', dept: 'premises', title: 'Sửa', icon: 'hammer', branchId: 'b1', createdTurn: 0, dueTurn: 0,
      cost: 1, choices: [], expire: [{ kind: 'service', delta: -10 }], carriedOver: false }
    const s1 = startMonth({ ...s0, turn: 1, tasks: [overdue] }, cfg)
    expect(s1.branches[0].service).toBe(s0.branches[0].service - 10)
  })
  it('is deterministic for the same state', () => {
    expect(startMonth(game(), cfg)).toEqual(startMonth(game(), cfg))
  })
  it('every task is due no earlier than it was created', () => {
    let s = startMonth(game(), cfg)
    for (let i = 1; i < 12; i++) s = startMonth({ ...s, turn: i }, cfg)
    for (const t of s.tasks) expect(t.dueTurn).toBeGreaterThanOrEqual(t.createdTurn)
  })
  it('creates a tax filing task for each unfiled tax', () => {
    const g = game({}, { taxes: [{ id: 't1', label: 'Thuế quý 4/2026', amount: 1_000_000, periodLabel: 'Q4/2026', fileByTurn: 1, filed: false, paid: 0, lateInterest: 0, lateFined: false }] })
    const s = startMonth(g, cfg)
    expect(s.tasks.filter(t => t.templateId === 'tax_filing')).toHaveLength(1)
    expect(startMonth({ ...s, turn: 1 }, cfg).tasks.filter(t => t.templateId === 'tax_filing')).toHaveLength(1)
  })
  it('asks for a food permit renewal two months before expiry', () => {
    const g = game()
    const b = { ...g.branches[0], permits: { food_safety: 2 } }
    expect(startMonth({ ...g, branches: [b] }, cfg).tasks.some(t => t.templateId === 'food_permit')).toBe(true)
  })
  it('does not mutate the input state', () => {
    const g = game(); const before = structuredClone(g)
    startMonth(g, cfg)
    expect(g).toEqual(before)
  })
})

describe('cooldowns and awareness', () => {
  it('lease renewal does not come back for the same branch within 12 months', () => {
    let s = startMonth(game(), cfg)
    const created: number[] = []
    for (let i = 1; i < 36; i++) {
      s = startMonth({ ...s, turn: i }, cfg)
      for (const t of s.tasks) if (t.templateId === 'lease_renewal' && t.createdTurn === i) created.push(i)
    }
    for (let k = 1; k < created.length; k++) expect(created[k] - created[k - 1]).toBeGreaterThanOrEqual(12)
  })
})
