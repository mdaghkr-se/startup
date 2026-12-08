import type { IndustryId, Vnd } from '../types'

export type Perk =
  | { kind: 'loyalty'; streak: number; minQuality: number; bonus: number }
  | { kind: 'bulk'; minLot: Vnd; discountBp: number }

export interface IndustryConfig {
  id: IndustryId
  name: string
  icon: string
  unitName: string
  description: string
  perkName: string
  perkDescription: string
  lesson: string
  startingCash: Vnd
  setupCost: Vnd
  initialStockValue: Vnd
  refPrice: Vnd
  /** Giá vốn ở chất lượng trung bình, theo điểm cơ bản của giá tham chiếu. */
  cogsBp: number
  creditShareBp: number
  creditMonths: number
  baseDemand: number
  perishable: boolean
  branchCost: Vnd
  staff: number
  wage: Vnd
  rent: Vnd
  utilities: Vnd
  perk: Perk
}

export const industries: Record<IndustryId, IndustryConfig> = {
  restaurant: {
    id: 'restaurant',
    name: 'Quán ăn',
    icon: 'utensils',
    unitName: 'suất',
    description: 'Bán suất ăn, thu tiền ngay. Nguyên liệu hỏng nếu không dùng hết trong tháng.',
    perkName: 'Khách quen',
    perkDescription: 'Giữ chất lượng từ mức khá trở lên 3 tháng liền thì sức hút tăng 10%.',
    lesson: 'Biên lợi nhuận và chi phí cố định',
    startingCash: 300_000_000,
    setupCost: 150_000_000,
    initialStockValue: 0,
    refPrice: 45_000,
    cogsBp: 4000,
    creditShareBp: 0,
    creditMonths: 0,
    baseDemand: 6_000,
    perishable: true,
    branchCost: 200_000_000,
    staff: 3,
    wage: 7_000_000,
    rent: 15_000_000,
    utilities: 5_000_000,
    perk: { kind: 'loyalty', streak: 3, minQuality: 4, bonus: 0.1 },
  },
  retail: {
    id: 'retail',
    name: 'Buôn bán nhỏ lẻ',
    icon: 'store',
    unitName: 'đơn',
    description: 'Bán hàng hóa; 30% doanh thu bán chịu cho khách sỉ, thu sau 2 tháng. Hàng tồn giữ tiền trong kho.',
    perkName: 'Mua sỉ',
    perkDescription: 'Nhập lô từ 300.000.000 ₫ trở lên thì giá vốn lô đó giảm 5%.',
    lesson: 'Hàng tồn và công nợ: có lãi mà vẫn hết tiền',
    startingCash: 500_000_000,
    setupCost: 150_000_000,
    initialStockValue: 200_000_000,
    refPrice: 200_000,
    cogsBp: 7800,
    creditShareBp: 3000,
    creditMonths: 2,
    baseDemand: 3_000,
    perishable: false,
    branchCost: 350_000_000,
    staff: 2,
    wage: 7_000_000,
    rent: 15_000_000,
    utilities: 3_000_000,
    perk: { kind: 'bulk', minLot: 300_000_000, discountBp: 500 },
  },
}

/** Hệ số giá vốn theo mức chất lượng 1..5. */
export const qualityCostMult = [0.75, 0.88, 1, 1.15, 1.32] as const
export const qualityNames = ['Rất thấp', 'Thấp', 'Trung bình', 'Khá', 'Cao'] as const
