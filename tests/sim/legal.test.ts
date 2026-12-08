import { describe, it, expect } from 'vitest'
import { applyLegalDeadlines, convertLegalForm, ruleNote } from '../../src/sim/legal'
import { applyAction, canApply } from '../../src/sim/actions'
import { settleMonth } from '../../src/sim/settlement'
import { startMonth } from '../../src/sim/monthStart'
import { getRuleSetById } from '../../src/sim/rules/rules'
import { cfg, game } from './helpers'
import type { GameState, TaxDue } from '../../src/sim/types'

const tax = (o: Partial<TaxDue> = {}): TaxDue => ({ id: 'x1', label: 'Thuế', amount: 10_000_000, periodLabel: 'Quý 4/2026', fileByTurn: 1, filed: false, paid: 0, lateInterest: 0, lateFined: false, ...o })
const rules = (s: GameState) => getRuleSetById(s.ruleSetId)

describe('legal deadlines', () => {
  it('fines a late tax filing once and records a violation', () => {
    const s = { ...startMonth(game(), cfg), turn: 1, taxes: [tax()] }
    const a = applyLegalDeadlines(s, cfg, rules(s))
    expect(a.pendingFines).toEqual([{ amount: cfg.fines.lateFiling, reason: expect.stringContaining('Kê khai thuế trễ') }])
    expect(a.violations).toHaveLength(1)
    const b = applyLegalDeadlines({ ...a, turn: 2 }, cfg, rules(s))
    expect(b.pendingFines).toHaveLength(1)
  })
  it('penalties flow into the month record', () => {
    const s = { ...startMonth(game(), cfg), turn: 1, taxes: [tax()] }
    const a = applyLegalDeadlines(s, cfg, rules(s))
    expect(settleMonth(a, cfg, rules(s)).history.at(-1)!.penalties).toBe(cfg.fines.lateFiling)
  })
  it('adds 1%/month late interest on unpaid tax after its due month', () => {
    const s = { ...startMonth(game(), cfg), turn: 2, taxes: [tax({ filed: true })] }
    expect(applyLegalDeadlines(s, cfg, rules(s)).taxes[0].lateInterest).toBe(100_000)
  })
  it('repeated violations suspend a branch for one month and reset the count', () => {
    const g = startMonth(game(), cfg)
    const s = { ...g, turn: 5, violations: [{ turn: 1, reason: 'a' }, { turn: 4, reason: 'b' }] }
    const out = applyLegalDeadlines(s, cfg, rules(s))
    expect(out.branches[0].suspendedUntil).toBe(7)
    expect(out.violations).toEqual([])
    const settled = settleMonth({ ...startMonth({ ...out, turn: 6 }, cfg) }, cfg, rules(s))
    expect(settled.history.at(-1)!.byBranch.b1.revenue).toBe(0)
    expect(settled.history.at(-1)!.byBranch.b1.opex).toBeGreaterThan(0)
  })
  it('violations older than 12 months do not count', () => {
    const s = { ...startMonth(game(), cfg), turn: 20, violations: [{ turn: 2, reason: 'a' }, { turn: 19, reason: 'b' }] }
    expect(applyLegalDeadlines(s, cfg, rules(s)).branches[0].suspendedUntil).toBeNull()
  })
})

describe('legal form conversion', () => {
  it('converts to a single-member LLC after one month and switches tax', () => {
    const s = startMonth(game(), cfg)
    const c = convertLegalForm(s, 'llc_single', cfg)
    expect(c.cash).toBe(s.cash - cfg.legalForms.conversionCost)
    expect(c.pendingLegalForm).toEqual({ to: 'llc_single', effectiveTurn: 1 })
    const later = applyLegalDeadlines({ ...c, turn: 1 }, cfg, rules(s))
    expect(later.legalForm).toBe('llc_single')
    expect(later.pendingLegalForm).toBeNull()
  })
  it('is reachable as an action; disallowed forms are refused', () => {
    const s = startMonth(game(), cfg)
    expect(applyAction(s, { kind: 'convertLegalForm', to: 'llc_single' }, cfg).ok).toBe(true)
    expect(canApply(s, { kind: 'convertLegalForm', to: 'joint_stock' }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
    expect(canApply({ ...s, cash: 1_000 }, { kind: 'convertLegalForm', to: 'llc_single' }, cfg)).toMatchObject({ ok: false, reason: 'not_enough_cash' })
    const pending = convertLegalForm(s, 'llc_single', cfg)
    expect(canApply(pending, { kind: 'convertLegalForm', to: 'llc_single' }, cfg)).toMatchObject({ ok: false, reason: 'not_allowed' })
  })
  it('a company raises the loan cap', () => {
    const s = { ...startMonth(game(), cfg), legalForm: 'llc_single' as const, history: [1, 2, 3].map(() => ({ total: { revenue: 1_000_000_000 } }) as never) }
    expect(canApply(s, { kind: 'takeLoan', amount: 2_000_000_000, termMonths: 60 }, cfg).ok).toBe(true)
  })
})

describe('ruleNote', () => {
  it('returns source, url and effective date', () => {
    const s = game()
    const n = ruleNote('household.vat_pit_threshold', rules(s))
    expect(n.url).toMatch(/^https:\/\//)
    expect(n.effectiveFrom).toBe('2026-01-01')
    expect(n.verified).toBe(false)
  })
})
