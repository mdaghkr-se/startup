import { describe, it, expect } from 'vitest'
import { vnd, mulPct, formatVnd } from '../../src/sim/money'
import { addMonths } from '../../src/sim/types'

describe('money', () => {
  it('formats VND with dot separators', () => {
    expect(formatVnd(1234567)).toBe('1.234.567 ₫')
    expect(formatVnd(-60000000)).toBe('-60.000.000 ₫')
    expect(formatVnd(0)).toBe('0 ₫')
  })
  it('rejects non-integers', () => {
    expect(() => vnd(1.5)).toThrow()
    expect(() => vnd(Number.NaN)).toThrow()
  })
  it('applies basis points with round-half-up', () => {
    expect(mulPct(1_000_000_000, 150)).toBe(15_000_000)
    expect(mulPct(333, 5000)).toBe(167)
    expect(mulPct(-333, 5000)).toBe(-167)
  })
  it('stays exact over 20 years of large chains', () => {
    let t = 0
    for (let i = 0; i < 240 * 20; i++) t += vnd(5_000_000_000)
    expect(t).toBe(24_000_000_000_000)
  })
  it('adds months across years', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2026, month: 1 }, 239)).toEqual({ year: 2045, month: 12 })
  })
})
