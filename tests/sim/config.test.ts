import { describe, it, expect } from 'vitest'
import { defaultConfig, validateConfig } from '../../src/sim/config'

describe('config', () => {
  it('default config is valid', () => {
    expect(validateConfig(defaultConfig)).toEqual([])
  })
  it('has exactly the two industries', () => {
    expect(Object.keys(defaultConfig.industries).sort()).toEqual(['restaurant', 'retail'])
  })
  it('starts with four departments and unlocks three later', () => {
    expect(defaultConfig.departments.filter(d => d.unlockedAtStart).map(d => d.id).sort())
      .toEqual(['finance', 'legal', 'premises', 'purchasing'])
    expect(defaultConfig.departments.filter(d => !d.unlockedAtStart).map(d => d.id).sort())
      .toEqual(['hr', 'logistics', 'marketing'])
  })
  it('uses the approved starting numbers', () => {
    expect(defaultConfig.industries.restaurant.startingCash).toBe(300_000_000)
    expect(defaultConfig.industries.retail.startingCash).toBe(500_000_000)
    expect(defaultConfig.capacity).toEqual({ base: 6, perExtraDept: 2 })
    expect(defaultConfig.valuationMultiple).toBe(3)
  })
  it('flags broken configs', () => {
    const bad = structuredClone(defaultConfig); bad.taskTemplates = []
    expect(validateConfig(bad).length).toBeGreaterThan(0)
    const bad2 = structuredClone(defaultConfig); bad2.industries.retail.startingCash = 1.5
    expect(validateConfig(bad2).length).toBeGreaterThan(0)
    const bad3 = structuredClone(defaultConfig); bad3.events[0].icon = ''
    expect(validateConfig(bad3).length).toBeGreaterThan(0)
  })
})
