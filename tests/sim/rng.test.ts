import { describe, it, expect } from 'vitest'
import { createRng, rngFromState } from '../../src/sim/rng'

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(42), b = createRng(42)
    expect([a.next(), a.next()]).toEqual([b.next(), b.next()])
  })
  it('resumes from saved state', () => {
    const r = createRng(7); r.next(); const s = r.state()
    expect(rngFromState(s).next()).toBe(r.next())
  })
  it('int stays in inclusive range', () => {
    const r = createRng(3)
    for (let i = 0; i < 500; i++) { const v = r.int(2, 5); expect(v).toBeGreaterThanOrEqual(2); expect(v).toBeLessThanOrEqual(5) }
  })
})
