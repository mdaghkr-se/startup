import { describe, it, expect } from 'vitest'
import { attraction, splitCustomers, regionDemand } from '../../src/sim/market'
import { cfg, game } from './helpers'

const w = cfg.attractionWeights
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const base = { price: 50_000, refPrice: 50_000, quality: 50, location: 50, awareness: 50, service: 50, perk: 0 }

describe('market', () => {
  it('splits integer customers by largest remainder', () => {
    expect(splitCustomers(1000, [1, 1, 1])).toEqual([334, 333, 333])
    expect(splitCustomers(0, [1, 2])).toEqual([0, 0])
    expect(sum(splitCustomers(997, [3.2, 1.1, 5.7]))).toBe(997)
    expect(splitCustomers(10, [])).toEqual([])
  })
  it('lower price and higher scores attract more', () => {
    expect(attraction({ ...base, price: 40_000 }, w)).toBeGreaterThan(attraction(base, w))
    expect(attraction({ ...base, quality: 80 }, w)).toBeGreaterThan(attraction(base, w))
    expect(attraction({ ...base, location: 80 }, w)).toBeGreaterThan(attraction(base, w))
    expect(attraction({ ...base, perk: 0.1 }, w)).toBeCloseTo(attraction(base, w) * 1.1)
  })
  it('never divides by zero', () => {
    expect(attraction({ ...base, quality: 0, service: 0, awareness: 0, location: 0 }, w)).toBeGreaterThan(0)
  })
  it('region demand scales with region and modifiers', () => {
    const g = game()
    expect(regionDemand(g, 'residential', cfg)).toBe(6_000)
    expect(regionDemand(g, 'center', cfg)).toBe(9_600)
    const boosted = { ...g, modifiers: [{ kind: 'demandPct' as const, pct: 40, untilTurn: 0, branchId: null, label: 'Tết' }] }
    expect(regionDemand(boosted, 'residential', cfg)).toBe(8_400)
  })
})
