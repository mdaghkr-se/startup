import { describe, it, expect } from 'vitest'
import { createGame, maxTurns, unlockedDepts, type NewGameOptions } from '../../src/sim/newGame'
import { defaultConfig as cfg } from '../../src/sim/config'
import { getRuleSet } from '../../src/sim/rules/rules'

const opts: NewGameOptions = { industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }

describe('createGame', () => {
  it('sets the game length from the chosen years', () => {
    expect(maxTurns(createGame(opts, cfg))).toBe(120)
    expect(maxTurns(createGame({ ...opts, lengthYears: 20 }, cfg))).toBe(240)
  })
  it('starts as a household with one branch and four departments', () => {
    const g = createGame(opts, cfg)
    expect(g.turn).toBe(0)
    expect(g.legalForm).toBe('household')
    expect(g.branches).toHaveLength(1)
    expect(g.branches[0].regionId).toBe(cfg.startRegion)
    expect(unlockedDepts(g).sort()).toEqual(['finance', 'legal', 'premises', 'purchasing'])
    expect(g.status).toEqual({ kind: 'playing' })
    expect(g.history).toEqual([])
  })
  it('pays the setup cost out of starting cash (and initial stock for retail)', () => {
    expect(createGame(opts, cfg).cash).toBe(300_000_000 - 150_000_000)
    const r = createGame({ ...opts, industry: 'retail' }, cfg)
    expect(r.cash).toBe(500_000_000 - 150_000_000 - 200_000_000)
    expect(r.branches[0].stockValue).toBe(200_000_000)
    expect(r.branches[0].stockUnits).toBeGreaterThan(0)
  })
  it('freezes the rule set at the start date', () => {
    expect(createGame(opts, cfg).ruleSetId).toBe(getRuleSet({ year: 2026, month: 12 }).id)
  })
  it('creates competitors in every region with distinct strategies per region', () => {
    const g = createGame(opts, cfg)
    expect(g.competitors).toHaveLength(cfg.regions.length * cfg.competitorsPerRegion)
    for (const r of cfg.regions) {
      const here = g.competitors.filter(c => c.regionId === r.id)
      expect(new Set(here.map(c => c.strategy)).size).toBe(here.length)
    }
  })
  it('restaurant starts with a valid food safety permit', () => {
    expect(createGame(opts, cfg).branches[0].permits.food_safety).toBeGreaterThan(12)
  })
  it('is deterministic for a seed', () => {
    expect(createGame(opts, cfg)).toEqual(createGame(opts, cfg))
  })
})
