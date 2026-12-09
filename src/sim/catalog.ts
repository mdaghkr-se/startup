import type { GameConfig } from './config'
import type { ProductConfig } from './config/products'
import { qualityCostMult } from './config/industries'
import type { Branch, GameState, IndustryId, MenuItem, SegmentId, Vnd } from './types'

/** Những gì quyết định giá tham chiếu: phân khúc và mặt bằng giá chung. */
export type PriceCtx = { segment: SegmentId; priceLevel: number }

const roundTo = (x: number, step: number) => Math.max(step, Math.round(x / step) * step)

export function productList(cfg: GameConfig, industry: IndustryId): ProductConfig[] {
  return cfg.products[industry]
}

export function productOf(cfg: GameConfig, industry: IndustryId, id: string): ProductConfig {
  const p = cfg.products[industry].find(x => x.id === id)
  if (!p) throw new Error(`Món không tồn tại: ${id}`)
  return p
}

/** Giá tham chiếu của một món trong phân khúc, theo mặt bằng giá hiện tại, làm tròn 1.000 đồng. */
export function itemRefPrice(cfg: GameConfig, c: PriceCtx, p: ProductConfig): Vnd {
  return roundTo(p.refPrice * cfg.segments[c.segment].priceMult * c.priceLevel, 1000)
}

/** Giá tham chiếu chung của ngành trong phân khúc lúc bắt đầu (dùng cho đối thủ). */
export function segmentRefPrice(cfg: GameConfig, industry: IndustryId, segment: SegmentId): Vnd {
  return roundTo(cfg.industries[industry].refPrice * cfg.segments[segment].priceMult, 1000)
}

/** Hệ số giá vốn của mức chất lượng so với mức chuẩn của phân khúc (ở mức chuẩn, giá vốn đúng bằng tỷ lệ giá vốn của món). */
export function qualityCostFactor(cfg: GameConfig, segment: SegmentId, quality: number): number {
  return qualityCostMult[quality - 1] / qualityCostMult[cfg.segments[segment].startQuality - 1]
}

/**
 * Giá vốn một đơn vị: giá tham chiếu × tỷ lệ giá vốn × hệ số chất lượng (so với mức chuẩn của phân khúc)
 * × hệ số nhà cung cấp × điều chỉnh tạm thời.
 */
export function itemUnitCost(cfg: GameConfig, s: PriceCtx, b: Pick<Branch, 'quality' | 'supplier'>, p: ProductConfig, cogsMult = 1): Vnd {
  const ref = itemRefPrice(cfg, s, p)
  const raw = (ref * p.costBp) / 10000 * qualityCostFactor(cfg, s.segment, b.quality) * cfg.suppliers[b.supplier].costMult * cogsMult
  return Math.max(1, Math.round(raw))
}

export function trendMult(s: Pick<GameState, 'trends' | 'turn'>, productId: string): number {
  return s.trends.filter(t => t.productId === productId && t.untilTurn >= s.turn).reduce((a, t) => a * (1 + t.pct / 100), 1)
}

/** Sức hút nền của một món ở khu vực và tháng cho trước (chưa tính giá). */
export function baseWeight(s: Pick<GameState, 'trends' | 'turn'>, cfg: GameConfig, p: ProductConfig, regionId: string, month: number): number {
  return p.popularity * cfg.seasonProfiles[p.season].months[month - 1] * (p.regionFit?.[regionId] ?? 1) * trendMult(s, p.id)
}

/** Độ nhạy giá khi khách chọn giữa các món trong cùng quán. */
export const ITEM_PRICE_ELASTICITY = 1.5

/** Tỷ lệ khách chọn mỗi món trong danh mục. */
export function itemWeights(s: GameState, cfg: GameConfig, b: Branch, month: number): number[] {
  return b.menu.map(m => {
    const p = productOf(cfg, s.industry, m.productId)
    const ref = itemRefPrice(cfg, s, p)
    return baseWeight(s, cfg, p, b.regionId, month) * Math.pow(ref / Math.max(1, m.price), ITEM_PRICE_ELASTICITY)
  })
}

/**
 * Mức hợp thị hiếu của danh mục: tổng sức hút nền các món đang bán / tổng của các món hấp dẫn nhất
 * với cùng số món tối đa. 1 = danh mục tốt nhất có thể ở khu vực và tháng này.
 */
export function menuFit(s: GameState, cfg: GameConfig, b: Branch, month: number): number {
  const all = productList(cfg, s.industry).map(p => baseWeight(s, cfg, p, b.regionId, month)).sort((x, y) => y - x)
  const best = all.slice(0, cfg.maxMenuItems[s.industry]).reduce((a, x) => a + x, 0)
  const mine = b.menu.reduce((a, m) => a + baseWeight(s, cfg, productOf(cfg, s.industry, m.productId), b.regionId, month), 0)
  return best > 0 ? Math.min(1, mine / best) : 0
}

/** Giá bán bình quân và giá tham chiếu bình quân theo tỷ lệ khách chọn món (để tính điểm giá của quán). */
export function priceIndex(s: GameState, cfg: GameConfig, b: Branch, month: number): { price: number; ref: number } {
  let price = 0
  let ref = 0
  b.menu.forEach(m => {
    const p = productOf(cfg, s.industry, m.productId)
    const w = baseWeight(s, cfg, p, b.regionId, month)
    price += w * m.price
    ref += w * itemRefPrice(cfg, s, p)
  })
  return { price: Math.max(1, price), ref: Math.max(1, ref) }
}

export function makeMenuItem(cfg: GameConfig, c: PriceCtx, p: ProductConfig): MenuItem {
  return { productId: p.id, price: itemRefPrice(cfg, c, p), stockUnits: 0, stockValue: 0, restockTarget: 0 }
}
