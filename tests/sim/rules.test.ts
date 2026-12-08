import { describe, it, expect } from 'vitest'
import { getRuleSet, getRuleSetById, householdTax, householdQuarterTax, companyTax, RULE_RECORDS } from '../../src/sim/rules/rules'

const rs = getRuleSet({ year: 2026, month: 12 })

describe('rule set', () => {
  it('uses the 1 tỷ threshold (ND 141 supersedes ND 68) from 1/1/2026', () => {
    expect(rs.get('household.vat_pit_threshold').value).toBe(1_000_000_000)
    expect(getRuleSet({ year: 2026, month: 3 }).get('household.vat_pit_threshold').value).toBe(1_000_000_000)
    expect(getRuleSet({ year: 2026, month: 1 }).get('household.vat_pit_threshold').value).toBe(1_000_000_000)
  })
  it('has no lump-sum tax and no license fee', () => {
    expect(rs.get('household.lump_sum_tax').value).toBe(false)
    expect(rs.get('household.license_fee').value).toBe(0)
  })
  it('every record carries an https source and an effective date', () => {
    for (const r of RULE_RECORDS) {
      expect(r.source.url).toMatch(/^https:\/\//)
      expect(r.effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
    expect(rs.get('household.vat_pit_threshold').source.url).toMatch(/^https:\/\//)
  })
  it('throws before any record is in force', () => {
    expect(() => getRuleSet({ year: 2025, month: 6 })).toThrow('RuleSetMissing')
  })
  it('round-trips by id', () => {
    expect(getRuleSetById(rs.id).get('household.vat_pit_threshold').value).toBe(1_000_000_000)
    expect(getRuleSetById(rs.id).id).toBe(rs.id)
  })
  it('throws on unknown keys', () => {
    expect(() => rs.get('nope' as never)).toThrow()
  })
})

describe('tax', () => {
  it('charges nothing at or below the threshold', () => {
    expect(householdTax(1_000_000_000, 'restaurant', rs)).toEqual({ vat: 0, pit: 0 })
    expect(householdQuarterTax(700_000_000, 300_000_000, 'retail', rs)).toEqual({ vat: 0, pit: 0 })
  })
  it('above threshold: VAT on revenue, PIT on the part above the threshold', () => {
    const vatRate = rs.get('household.vat_rate.restaurant').value as number
    const pitRate = rs.get('household.pit_rate.restaurant').value as number
    expect(householdTax(1_200_000_000, 'restaurant', rs)).toEqual({
      vat: Math.round(1_200_000_000 * vatRate / 10000),
      pit: Math.round(200_000_000 * pitRate / 10000),
    })
  })
  it('quarter crossing the threshold: VAT on that quarter, PIT on the excess only', () => {
    const vatRate = rs.get('household.vat_rate.restaurant').value as number
    const pitRate = rs.get('household.pit_rate.restaurant').value as number
    expect(householdQuarterTax(810_000_000, 270_000_000, 'restaurant', rs)).toEqual({
      vat: Math.round(270_000_000 * vatRate / 10000),
      pit: Math.round(80_000_000 * pitRate / 10000),
    })
  })
  it('company tax uses the revenue band and never goes negative', () => {
    expect(companyTax(-5_000_000, 2_000_000_000, rs)).toBe(0)
    const small = rs.get('company.cit_rate_small').value as number
    expect(companyTax(100_000_000, 2_000_000_000, rs)).toBe(100_000_000 * small / 10000)
    const std = rs.get('company.cit_rate').value as number
    expect(companyTax(100_000_000, 60_000_000_000, rs)).toBe(100_000_000 * std / 10000)
  })
})
