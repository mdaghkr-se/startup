import { describe, it, expect } from 'vitest'
import { endTurn, newGame } from '../../src/sim/turn'
import { cfg, baseOpts } from './helpers'
import type { GameState } from '../../src/sim/types'

describe('endTurn', () => {
  it('a rich 10-year game ends exactly at the last turn, survived', () => {
    let s: GameState = { ...newGame(baseOpts, cfg), cash: 10_000_000_000 }
    while (s.status.kind === 'playing') s = endTurn(s, cfg)
    expect(s.status).toEqual({ kind: 'won', reason: 'survived' })
    expect(s.turn).toBe(119)
    expect(s.history).toHaveLength(120)
    expect(endTurn(s, cfg)).toBe(s)
    expect(s.history.every(h => h.ruleSetId === s.ruleSetId)).toBe(true)
  })
  it('advances one month and generates new tasks', () => {
    const s0 = newGame(baseOpts, cfg)
    const s1 = endTurn(s0, cfg)
    expect(s1.turn).toBe(1)
    expect(s1.history).toHaveLength(1)
    expect(s1.capacityLeft).toBeGreaterThan(0)
  })
  it('a broke game ends in a loss', () => {
    const s0 = { ...newGame(baseOpts, cfg), cash: -1_000_000_000 }
    expect(endTurn(s0, cfg).status.kind).toBe('lost')
  })
  it('is deterministic', () => {
    const run = () => { let s = newGame(baseOpts, cfg); for (let i = 0; i < 24; i++) s = endTurn(s, cfg); return s }
    expect(run()).toEqual(run())
  })
})
