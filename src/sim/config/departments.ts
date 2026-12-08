import type { DeptId, Vnd } from '../types'

export interface DeptConfig {
  id: DeptId
  name: string
  icon: string
  unlockedAtStart: boolean
  unlock?: { cost: Vnd; monthly: Vnd; minBranches?: number; minMonthlyRevenue?: Vnd; minStockValue?: Vnd; text: string }
}

export const departments: DeptConfig[] = [
  { id: 'purchasing', name: 'Mua hàng', icon: 'shopping-cart', unlockedAtStart: true },
  { id: 'premises', name: 'Mặt bằng', icon: 'building', unlockedAtStart: true },
  { id: 'legal', name: 'Pháp lý', icon: 'scale', unlockedAtStart: true },
  { id: 'finance', name: 'Tài chính', icon: 'wallet', unlockedAtStart: true },
  { id: 'hr', name: 'Nhân sự', icon: 'users', unlockedAtStart: false,
    unlock: { cost: 30_000_000, monthly: 15_000_000, minBranches: 2, text: 'Có từ 2 chi nhánh' } },
  { id: 'marketing', name: 'Marketing', icon: 'megaphone', unlockedAtStart: false,
    unlock: { cost: 30_000_000, monthly: 15_000_000, minMonthlyRevenue: 150_000_000, text: 'Doanh thu tháng từ 150.000.000 ₫' } },
  { id: 'logistics', name: 'Kho vận', icon: 'warehouse', unlockedAtStart: false,
    unlock: { cost: 50_000_000, monthly: 15_000_000, minBranches: 3, minStockValue: 300_000_000, text: 'Có từ 3 chi nhánh, hoặc tồn kho từ 300.000.000 ₫' } },
]
