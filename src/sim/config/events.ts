import type { Effect, IndustryId } from '../types'

export interface EventConfig {
  id: string
  title: string
  icon: string
  industries?: IndustryId[]
  weight: number
  /** Áp lên một chi nhánh ngẫu nhiên (chất lượng, dịch vụ, nhân viên) hay toàn doanh nghiệp. */
  branchScoped: boolean
  effects: Effect[]
}

export const events: EventConfig[] = [
  { id: 'ingredient_up', title: 'Giá nguyên liệu, hàng nhập tăng 15% trong 3 tháng', icon: 'trending-up', weight: 3, branchScoped: false, effects: [{ kind: 'cogsPct', pct: 15, months: 3 }] },
  { id: 'food_inspection', title: 'Thanh tra an toàn thực phẩm', icon: 'search-check', industries: ['restaurant'], weight: 2, branchScoped: true, effects: [{ kind: 'inspection', check: 'food_safety', fine: 20_000_000 }] },
  { id: 'invoice_check', title: 'Kiểm tra hóa đơn', icon: 'search-check', industries: ['retail'], weight: 2, branchScoped: false, effects: [{ kind: 'inspection', check: 'einvoice', fine: 20_000_000 }] },
  { id: 'rent_up', title: 'Chủ nhà tăng tiền thuê 10%', icon: 'house', weight: 2, branchScoped: true, effects: [{ kind: 'rentPct', pct: 10 }] },
  { id: 'staff_quit', title: 'Một nhân viên nghỉ việc', icon: 'user-minus', weight: 2, branchScoped: true, effects: [{ kind: 'staff', delta: -1 }, { kind: 'service', delta: -10 }] },
  { id: 'competitor_promo', title: 'Đối thủ khai trương khuyến mãi', icon: 'swords', weight: 2, branchScoped: false, effects: [{ kind: 'competitorBoost', pct: 20, months: 2 }] },
  { id: 'late_payer', title: 'Khách sỉ chậm trả thêm 1 tháng', icon: 'clock', industries: ['retail'], weight: 2, branchScoped: false, effects: [{ kind: 'receivableDelay', months: 1 }] },
]

export const monthlyEventChanceBp = 3500

export interface SeasonConfig { months: number[]; title: string; icon: string; demandPct: number }
export const seasons: SeasonConfig[] = [
  { months: [2], title: 'Mùa Tết: khách tăng 40%', icon: 'sparkles', demandPct: 40 },
  { months: [7, 8, 9], title: 'Mùa mưa: khách giảm 10%', icon: 'cloud-rain', demandPct: -10 },
]
