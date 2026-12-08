import data from './vn-rules.json'
import type { GameDate, IndustryId, Vnd } from '../types'
import { mulPct } from '../money'

export type RuleKey =
  | 'household.vat_pit_threshold'
  | 'household.lump_sum_tax'
  | 'household.license_fee'
  | 'household.einvoice_above'
  | 'household.vat_rate.restaurant'
  | 'household.vat_rate.retail'
  | 'household.pit_rate.restaurant'
  | 'household.pit_rate.retail'
  | 'household.filing_months'
  | 'household.revenue_notice_month'
  | 'company.vat_rate'
  | 'company.cit_rate_small'
  | 'company.cit_rate_medium'
  | 'company.cit_rate'
  | 'company.cit_band_small'
  | 'company.cit_band_medium'

export interface RuleRecord {
  id: string
  key: RuleKey
  value: number | boolean
  effectiveFrom: string
  supersedes?: string[]
  verified: boolean
  source: { title: string; article: string; url: string }
}

export interface RuleSet {
  id: string
  asOf: GameDate
  /** Các bản ghi đã chọn, mỗi khóa một bản. Được chép vào GameState để chốt luật lúc tạo ván. */
  records: RuleRecord[]
  get(key: RuleKey): RuleRecord
}

export const RULE_RECORDS = data as RuleRecord[]

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Với mỗi khóa: bỏ các bản ghi đã bị thay thế, giữ bản có hiệu lực không muộn hơn ngày đầu tháng,
 * rồi lấy bản có ngày hiệu lực muộn nhất.
 */
export function getRuleSet(date: GameDate, records: RuleRecord[] = RULE_RECORDS): RuleSet {
  const day = `${date.year}-${pad(date.month)}-01`
  const superseded = new Set(records.flatMap(r => r.supersedes ?? []))
  const chosen = new Map<RuleKey, RuleRecord>()
  for (const r of records) {
    if (superseded.has(r.id) || r.effectiveFrom > day) continue
    const cur = chosen.get(r.key)
    if (!cur || r.effectiveFrom > cur.effectiveFrom) chosen.set(r.key, r)
  }
  if (chosen.size === 0) throw new Error('RuleSetMissing')
  return ruleSetFromRecords(`vn@${date.year}-${pad(date.month)}`, date, [...chosen.values()])
}

export function ruleSetFromRecords(id: string, asOf: GameDate, records: RuleRecord[]): RuleSet {
  const byKey = new Map(records.map(r => [r.key, r] as const))
  return {
    id,
    asOf,
    records,
    get(key) {
      const r = byKey.get(key)
      if (!r) throw new Error(`RuleMissing: ${key}`)
      return r
    },
  }
}

/** Bộ luật của một ván: dựng từ các bản ghi đã chốt trong state, không đọc lại dữ liệu luật đang phát hành. */
export function rulesOf(s: { ruleSetId: string; rules: RuleRecord[] }): RuleSet {
  const m = /^vn@(\d{4})-(\d{2})$/.exec(s.ruleSetId)
  return ruleSetFromRecords(s.ruleSetId, m ? { year: Number(m[1]), month: Number(m[2]) } : { year: 0, month: 1 }, s.rules)
}

export const ALL_RULE_KEYS: RuleKey[] = [...new Set(RULE_RECORDS.map(r => r.key))]

export function getRuleSetById(id: string): RuleSet {
  const m = /^vn@(\d{4})-(\d{2})$/.exec(id)
  if (!m) throw new Error(`RuleSetMissing: ${id}`)
  return getRuleSet({ year: Number(m[1]), month: Number(m[2]) })
}

const num = (rs: RuleSet, k: RuleKey) => rs.get(k).value as number

export function householdTax(annualRevenue: Vnd, industry: IndustryId, rules: RuleSet): { vat: Vnd; pit: Vnd } {
  const thr = num(rules, 'household.vat_pit_threshold')
  if (annualRevenue <= thr) return { vat: 0, pit: 0 }
  return {
    vat: mulPct(annualRevenue, num(rules, `household.vat_rate.${industry}`)),
    pit: mulPct(annualRevenue - thr, num(rules, `household.pit_rate.${industry}`)),
  }
}

/** Thuế của một kỳ: GTGT trên doanh thu kỳ khi lũy kế năm đã vượt ngưỡng; TNCN chỉ trên phần vượt mới phát sinh. */
export function householdQuarterTax(ytdBefore: Vnd, periodRevenue: Vnd, industry: IndustryId, rules: RuleSet): { vat: Vnd; pit: Vnd } {
  const thr = num(rules, 'household.vat_pit_threshold')
  const after = ytdBefore + periodRevenue
  if (after <= thr) return { vat: 0, pit: 0 }
  const excess = after - Math.max(thr, ytdBefore)
  return {
    vat: mulPct(periodRevenue, num(rules, `household.vat_rate.${industry}`)),
    pit: mulPct(excess, num(rules, `household.pit_rate.${industry}`)),
  }
}

export function companyTax(annualProfit: Vnd, annualRevenue: Vnd, rules: RuleSet): Vnd {
  if (annualProfit <= 0) return 0
  const rate = annualRevenue <= num(rules, 'company.cit_band_small') ? num(rules, 'company.cit_rate_small')
    : annualRevenue <= num(rules, 'company.cit_band_medium') ? num(rules, 'company.cit_rate_medium')
    : num(rules, 'company.cit_rate')
  return mulPct(annualProfit, rate)
}
