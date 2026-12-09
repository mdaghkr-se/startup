import type { DelegateId, IndustryId, SegmentId, SupplierId, Vnd } from '../types'
export type { DelegateId, SegmentId, SupplierId } from '../types'

export interface SegmentConfig {
  id: SegmentId
  name: string
  description: string
  /** Nhân với giá tham chiếu của mọi món. */
  priceMult: number
  /** Trọng số giá và chất lượng trong sức hút (khách bình dân nhạy giá, khách cao cấp coi trọng chất lượng). */
  priceWeight: number
  qualityWeight: number
  /** Chất lượng khởi điểm 1..5 của chi nhánh mới. */
  startQuality: number
  /** Quy mô khách của phân khúc so với trung cấp (khách cao cấp ít hơn nhiều). */
  demandMult: number
  /** Quy mô thị trường theo khu vực. */
  regionFit: Record<string, number>
}

export const segments: Record<SegmentId, SegmentConfig> = {
  budget: {
    id: 'budget', name: 'Bình dân', priceMult: 0.75, priceWeight: 2, qualityWeight: 0.7, startQuality: 2, demandMult: 1.25,
    description: 'Giá thấp, khách đông và rất nhạy giá. Hợp khu dân cư và ngoại thành.',
    regionFit: { center: 0.8, office: 1, residential: 1.15, suburb: 1.25 },
  },
  mid: {
    id: 'mid', name: 'Trung cấp', priceMult: 1, priceWeight: 1.5, qualityWeight: 1, startQuality: 3, demandMult: 1,
    description: 'Giá vừa phải, cân bằng giữa giá và chất lượng. Hợp mọi khu vực.',
    regionFit: { center: 1, office: 1, residential: 1, suburb: 0.9 },
  },
  premium: {
    id: 'premium', name: 'Cao cấp', priceMult: 1.6, priceWeight: 1, qualityWeight: 1.5, startQuality: 4, demandMult: 0.55,
    description: 'Giá cao, ít khách hơn nhưng lời mỗi đơn lớn; khách đòi chất lượng. Hợp trung tâm và văn phòng.',
    regionFit: { center: 1.3, office: 1, residential: 0.7, suburb: 0.45 },
  },
}

/** Đổi phân khúc: chi phí sửa sang mỗi chi nhánh, và độ nhận biết thương hiệu mất đi. */
export const segmentChange = { costPerBranch: 40_000_000 as Vnd, awarenessLoss: 15 }

export interface SupplierConfig {
  id: SupplierId
  name: string
  description: string
  costMult: number
  /** Cộng vào điểm chất lượng (0..100) khi tính sức hút. */
  qualityBonus: number
  /** Xác suất giao thiếu hàng trong một tháng, phần vạn, và phần doanh số mất khi thiếu. */
  shortageBp: number
  shortageLossPct: number
  /** Hao hụt thêm (quán ăn) hoặc hàng hỏng thêm (bán lẻ), phần vạn. */
  wasteBp: number
}

export const suppliers: Record<SupplierId, SupplierConfig> = {
  market: { id: 'market', name: 'Chợ đầu mối', description: 'Rẻ nhất nhưng hàng không đều, hay giao thiếu.', costMult: 0.9, qualityBonus: -8, shortageBp: 1500, shortageLossPct: 20, wasteBp: 300 },
  distributor: { id: 'distributor', name: 'Nhà phân phối', description: 'Giá chuẩn, giao hàng khá ổn định.', costMult: 1, qualityBonus: 0, shortageBp: 500, shortageLossPct: 10, wasteBp: 0 },
  premium: { id: 'premium', name: 'Nhà cung cấp chất lượng cao', description: 'Đắt hơn, hàng tốt và gần như không giao thiếu.', costMult: 1.15, qualityBonus: 10, shortageBp: 100, shortageLossPct: 5, wasteBp: -100 },
}

/**
 * Mùa vụ chung của cả thị trường (số khách), tháng 1..12, theo ngành.
 * Căn cứ: doanh thu tăng mạnh 2–3 tháng cuối năm âm lịch, giảm sau Tết; mùa mưa khách ăn tại chỗ giảm.
 */
export const marketSeasons: Record<IndustryId, { months: number[]; notes: Record<number, string> }> = {
  restaurant: {
    months: [1.25, 1.05, 0.85, 0.95, 1, 1, 0.92, 0.9, 0.92, 1, 1.05, 1.18],
    notes: { 1: 'Tất niên, sắm Tết: khách đông', 2: 'Tết: nhiều ngày nghỉ, khách bình thường', 3: 'Sau Tết: khách thắt chặt chi tiêu', 7: 'Mùa mưa: khách ăn tại chỗ giảm, đơn giao tăng', 8: 'Mùa mưa', 9: 'Mùa mưa', 12: 'Cuối năm, tiệc tất niên' },
  },
  retail: {
    months: [1.45, 1.1, 0.8, 0.9, 0.95, 0.95, 0.95, 1, 1.1, 1, 1.02, 1.2],
    notes: { 1: 'Sắm Tết: cao điểm cả năm', 2: 'Tết', 3: 'Sau Tết: sức mua giảm', 9: 'Trung thu, tựu trường', 12: 'Bắt đầu sắm Tết' },
  },
}

/** Kênh bán thêm: app giao đồ ăn (quán ăn) hoặc sàn thương mại điện tử (bán lẻ). */
export const onlineChannel: Record<IndustryId, { name: string; extraShare: number; commissionBp: number; packagingBp: number; rainBoost: number; rainMonths: number[] }> = {
  restaurant: { name: 'App giao đồ ăn', extraShare: 0.3, commissionBp: 2500, packagingBp: 500, rainBoost: 1.35, rainMonths: [6, 7, 8, 9, 10] },
  retail: { name: 'Sàn thương mại điện tử', extraShare: 0.2, commissionBp: 1500, packagingBp: 200, rainBoost: 1.1, rainMonths: [6, 7, 8, 9, 10] },
}

/** Quảng cáo mạng xã hội: độ nhận biết tăng theo căn bậc hai ngân sách (càng chi nhiều, hiệu quả mỗi đồng càng giảm). */
export const ads = {
  /** Độ nhận biết cộng thêm mỗi tháng cho mỗi căn bậc hai triệu đồng. */
  awarenessPerSqrtMillion: 1.5,
  /** Phòng Marketing đã mở thì hiệu quả nhân thêm. */
  marketingDeptMult: 1.3,
  maxBudget: 500_000_000 as Vnd,
}

/** Chương trình khách quen: chi phí mỗi chi nhánh mỗi tháng, sức hút cộng thêm. */
export const loyalty = { costPerBranch: 3_000_000 as Vnd, bonus: 0.08 }

/** Giao việc định kỳ cho người làm thay. */
export const delegates: Record<DelegateId, { name: string; description: string; monthly: Vnd; templates: Record<string, string> }> = {
  accounting: {
    name: 'Dịch vụ kế toán', monthly: 3_000_000,
    description: 'Tự kê khai thuế, thông báo doanh thu, đăng ký hóa đơn điện tử. Công ty đã trả phí kế toán nên được miễn phí này.',
    templates: { tax_filing: 'self', revenue_notice: 'do', einvoice_register: 'do' },
  },
  operations: {
    name: 'Quản lý vận hành', monthly: 8_000_000,
    description: 'Tự gia hạn giấy phép, hợp đồng thuê, sửa chữa cửa hàng, trang bị phòng cháy. Cũng nâng sức quản lý thêm 2 chi nhánh.',
    templates: { food_permit: 'do', lease_renewal: 'accept', repair: 'fix', fire_safety: 'do' },
  },
}

/** Mở rộng: quản lý chi nhánh, chi phí trụ sở, sức quản lý, cọc và hợp đồng thuê. */
export const expansionEconomics = {
  /** Phụ cấp quản lý cửa hàng mỗi chi nhánh từ chi nhánh thứ hai (chủ không tự đứng quán được nữa). */
  managerWage: 6_000_000 as Vnd,
  /** Chi phí trụ sở = hệ số × (số chi nhánh − 1)^1,5. */
  overheadPerBranch: 2_000_000 as Vnd,
  overheadExponent: 1.5,
  /** Số chi nhánh quản lý được; mỗi nguồn hỗ trợ cộng thêm. */
  span: { base: 3, hrDept: 2, operationsDelegate: 2, logisticsDept: 1 },
  /** Vượt sức quản lý: sức hút mọi chi nhánh giảm theo mỗi chi nhánh vượt, tối đa maxSpanPenalty. */
  spanPenaltyPerBranch: 0.08,
  maxSpanPenalty: 0.5,
  /** Hết hạn hợp đồng thuê mà không gia hạn kịp: tiền thuê tăng thêm. */
  leaseRenewMonths: 24,
  depositMonths: 2,
  leaseMonths: 24,
  /** Còn từ chừng này tháng trở xuống đến hết hợp đồng thì được hoàn đủ cọc khi đóng. */
  fullRefundMonthsLeft: 2,
  /** Đóng sớm trước hạn hợp đồng thì mất phần cọc này, phần vạn. */
  earlyCloseDepositLossBp: 5000,
  /** Thanh lý hàng tồn khi đóng chi nhánh bán lẻ thu về, phần vạn giá vốn. */
  liquidationBp: 6000,
  /** Trợ cấp khi cho nghỉ việc, số tháng lương mỗi người. */
  severanceMonths: 1,
}

/** Lương tăng vào tháng 1 hằng năm, theo mức tăng lương tối thiểu vùng gần đây (khoảng 7%/năm). */
export const yearlyWageRisePct = 7

/** Mặt bằng giá (giá bán thị trường và giá nhập) tăng vào tháng 1 hằng năm, gần mức lạm phát gần đây. */
export const yearlyPriceRisePct = 4

/** Xu hướng thị trường: mỗi tháng có xác suất một món nổi lên hoặc chững lại. */
export const trends = { chanceBp: 1500, upPct: [30, 70] as [number, number], downPct: [-35, -15] as [number, number], months: [3, 6] as [number, number] }

/** Mức tiền mặt an toàn: số tháng chi phí cố định (dùng cho Chạy tiếp). */
export const safeCashMonths = 2
