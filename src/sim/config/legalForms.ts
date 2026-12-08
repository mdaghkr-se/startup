import type { LegalForm, Vnd } from '../types'

export const legalFormNames: Record<LegalForm, string> = {
  household: 'Hộ kinh doanh',
  sole_proprietorship: 'Doanh nghiệp tư nhân',
  llc_single: 'Công ty TNHH một thành viên',
  llc_multi: 'Công ty TNHH hai thành viên trở lên',
  joint_stock: 'Công ty cổ phần',
  partnership: 'Công ty hợp danh',
}

export const legalForms: {
  allowedConversions: LegalForm[]
  conversionCost: Vnd
  conversionWaitMonths: number
  companyAccountingMonthly: Vnd
  householdMaxBranches: number
  source: { title: string; url: string; article: string; effectiveFrom: string; verified: boolean }
} = {
  allowedConversions: ['llc_single'],
  conversionCost: 10_000_000,
  conversionWaitMonths: 1,
  companyAccountingMonthly: 5_000_000,
  householdMaxBranches: 3,
  source: { title: 'Phân biệt các loại hình doanh nghiệp theo Luật Doanh nghiệp 2020 (MISA AMIS)', url: 'https://amis.misa.vn/219367/phan-biet-cac-loai-hinh-doanh-nghiep/', article: 'Luật Doanh nghiệp 2020 (Luật số 59/2020/QH14), các loại hình doanh nghiệp', effectiveFrom: '2021-01-01', verified: false },
}

export const fines = {
  lateFiling: 5_000_000 as Vnd,
  lateInterestBpPerMonth: 100,
  repeatViolations: 2,
  violationWindowMonths: 12,
  suspensionMonths: 1,
}
