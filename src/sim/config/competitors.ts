import type { CompetitorStrategy, Vnd } from '../types'

export interface StrategyConfig {
  name: string
  priceMult: number
  quality: number
  locationBonus: number
  awareness: number
  service: number
  unitCostMult: number
  fixedMult: number
}

export const strategies: Record<CompetitorStrategy, StrategyConfig> = {
  cheap: { name: 'Giá rẻ', priceMult: 0.85, quality: 2, locationBonus: 0, awareness: 40, service: 45, unitCostMult: 0.85, fixedMult: 0.9 },
  quality: { name: 'Chất lượng cao', priceMult: 1.15, quality: 5, locationBonus: 0, awareness: 45, service: 70, unitCostMult: 1.3, fixedMult: 1.2 },
  location: { name: 'Vị trí đắc địa', priceMult: 1.05, quality: 3, locationBonus: 25, awareness: 45, service: 55, unitCostMult: 1, fixedMult: 1.5 },
  marketing: { name: 'Marketing mạnh', priceMult: 1.0, quality: 3, locationBonus: 0, awareness: 80, service: 55, unitCostMult: 1, fixedMult: 1.35 },
}

export const competitorsPerRegion = 2
export const competitorStartCash: Vnd = 400_000_000
export const competitorGrowthPerYear = 0.03

export const competitorNames = [
  'Bếp Nhà Mây', 'Quán Gió Sớm', 'Hạt Thóc Vàng', 'Phố Nhỏ', 'Góc Xanh', 'Bình An Mart',
  'Sao Mai', 'Ngõ Hạnh Phúc', 'Lá Tre', 'Mùa Gặt', 'Cánh Cam', 'Hoa Sữa',
]
