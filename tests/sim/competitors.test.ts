import { describe, it, expect } from 'vitest'
import { stepCompetitors, competitorStatement, grossMargin } from '../../src/sim/competitors'
import { settleMonth } from '../../src/sim/settlement'
import { startMonth } from '../../src/sim/monthStart'
import { getRuleSetById } from '../../src/sim/rules/rules'
import { createGame } from '../../src/sim/newGame'
import { cfg, game, baseOpts } from './helpers'
import type { GameState } from '../../src/sim/types'

const month = (s: GameState) => stepCompetitors(settleMonth(startMonth(s, cfg), cfg, getRuleSetById(s.ruleSetId)), cfg)

describe('competitors', () => {
  it('cheap strategy prices below reference with a thinner margin than quality', () => {
    for (const industry of ['restaurant', 'retail'] as const) {
      const g = createGame({ ...baseOpts, industry, seed: 5 }, cfg)
      const all = [...g.competitors, ...createGame({ ...baseOpts, industry, seed: 6 }, cfg).competitors, ...createGame({ ...baseOpts, industry, seed: 7 }, cfg).competitors]
      const cheap = all.find(c => c.strategy === 'cheap')!
      const quality = all.find(c => c.strategy === 'quality')!
      expect(cheap.factors.price).toBeLessThan(cheap.factors.refPrice)
      expect(grossMargin(cheap)).toBeLessThan(grossMargin(quality))
    }
  })
  it('each month produces a statement with separate profit and net cash', () => {
    const s = month(game())
    const c = s.competitors[0]
    const st = competitorStatement(c, 0)
    expect(st.revenue).toBe(c.lastCustomers * c.factors.price)
    expect(st.profit).toBe(st.revenue - st.cogs - st.opex)
    expect(c.cash).toBe(cfg.competitorStartCash + st.netCash)
  })
  it('is deterministic', () => {
    expect(month(game())).toEqual(month(game()))
  })
  it('a competitor that runs out of cash leaves and its customers go to the others', () => {
    const g = game()
    const victim = g.competitors.find(c => c.regionId === 'residential')!
    const s = { ...g, competitors: g.competitors.map(c => (c.id === victim.id ? { ...c, cash: -1_000_000_000 } : c)) }
    const after = month(s)
    expect(after.competitors.find(c => c.id === victim.id)!.active).toBe(false)
    const next = month({ ...after, turn: 1 })
    expect(next.competitors.find(c => c.id === victim.id)!.lastCustomers).toBe(0)
    expect(next.history.at(-1)!.customers).toBeGreaterThan(after.history.at(-1)!.customers)
  })
})
