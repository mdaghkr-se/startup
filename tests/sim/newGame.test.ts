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
  it('pays setup cost, a 2-month rent deposit (and initial stock for retail) out of starting cash', () => {
    const g = createGame(opts, cfg)
    expect(g.cash).toBe(300_000_000 - 150_000_000 - 30_000_000)
    expect(g.branches[0]).toMatchObject({ deposit: 30_000_000, managerWage: 0, supplier: 'distributor', delivery: false, leaseEndTurn: 24, quality: 3 })
    expect(g.branches[0].menu.map(m => m.productId)).toEqual(cfg.defaultMenu.restaurant)
    const r = createGame({ ...opts, industry: 'retail' }, cfg)
    const stock = r.branches[0].menu.reduce((a, m) => a + m.stockValue, 0)
    expect(stock).toBeLessThanOrEqual(200_000_000)
    expect(stock).toBeGreaterThan(199_000_000)
    expect(r.cash).toBe(500_000_000 - 150_000_000 - 30_000_000 - stock)
    expect(r.branches[0].menu.every(m => m.stockUnits > 0 && m.restockTarget === m.stockUnits)).toBe(true)
  })
  it('segment and start region change prices, quality and the first shop', () => {
    const p = createGame({ ...opts, segment: 'premium', startRegion: 'center' }, cfg)
    expect(p.segment).toBe('premium')
    expect(p.branches[0].regionId).toBe('center')
    expect(p.branches[0].quality).toBe(4)
    expect(p.branches[0].menu.find(m => m.productId === 'pho')!.price).toBe(80_000)
    const b = createGame({ ...opts, segment: 'budget' }, cfg)
    expect(b.branches[0].menu.find(m => m.productId === 'pho')!.price).toBe(38_000)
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
