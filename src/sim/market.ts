import type { GameConfig } from './config'
import type { AttractionFactors, GameState } from './types'
import { currentDate } from './types'

/**
 * Sức hút = tích các điểm (tối thiểu 1) lũy thừa trọng số, nhân (1 + đặc quyền).
 * Điểm giá = 100 × giá tham chiếu / giá bán.
 */
export function attraction(f: AttractionFactors, w: GameConfig['attractionWeights']): number {
  const priceScore = (100 * f.refPrice) / f.price
  const parts: [number, number][] = [
    [priceScore, w.price], [f.quality, w.quality], [f.location, w.location], [f.awareness, w.awareness], [f.service, w.service],
  ]
  // Chia cho 100 để các số nằm quanh 1, tránh tràn số.
  return parts.reduce((acc, [score, weight]) => acc * Math.pow(Math.max(score, 1) / 100, weight), 1) * (1 + f.perk)
}

/** Chia số khách nguyên theo tỷ lệ, phương pháp phần dư lớn nhất; hòa thì ưu tiên người đứng trước. */
export function splitCustomers(demand: number, attractions: number[]): number[] {
  if (attractions.length === 0) return []
  const total = attractions.reduce((a, b) => a + b, 0)
  if (demand <= 0 || total <= 0) return attractions.map(() => 0)
  const raw = attractions.map(a => (demand * a) / total)
  const out = raw.map(Math.floor)
  let left = demand - out.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (const [, i] of order) { if (left <= 0) break; out[i]++; left-- }
  return out
}

export function demandMultiplier(s: GameState): number {
  return s.modifiers.filter(m => m.kind === 'demandPct' && m.untilTurn >= s.turn).reduce((acc, m) => acc * (1 + m.pct / 100), 1)
}

/** Hệ số mùa vụ chung của thị trường trong tháng (1..12). */
export function marketSeason(s: Pick<GameState, 'industry'>, cfg: GameConfig, month: number): number {
  return cfg.marketSeasons[s.industry].months[month - 1]
}

/**
 * Số khách của khu vực trong tháng = nhu cầu nền × hệ số khu vực × mức hợp phân khúc × mùa vụ × các điều chỉnh tạm thời.
 */
export function regionDemand(s: GameState, regionId: string, cfg: GameConfig): number {
  const region = cfg.regions.find(r => r.id === regionId)
  if (!region) return 0
  const seg = cfg.segments[s.segment]
  const fit = (seg.regionFit[regionId] ?? 1) * seg.demandMult
  const season = marketSeason(s, cfg, currentDate(s).month)
  return Math.round(cfg.industries[s.industry].baseDemand * region.demandMult * fit * season * demandMultiplier(s))
}
