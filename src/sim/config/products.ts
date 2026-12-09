import type { IndustryId, Vnd } from '../types'

/** Nhãn mùa vụ của một món: mỗi nhãn là hệ số nhu cầu theo tháng 1..12. */
export type SeasonTag = 'cold' | 'hot' | 'rain' | 'tet_food' | 'tet_gift' | 'school' | 'office' | 'mid_autumn' | 'flat'

export const seasonProfiles: Record<SeasonTag, { name: string; months: number[] }> = {
  //               T1    T2    T3    T4    T5    T6    T7    T8    T9    T10   T11   T12
  flat:       { name: 'Ổn định quanh năm', months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  cold:       { name: 'Bán chạy mùa lạnh', months: [1.25, 1.2, 1.05, 0.95, 0.85, 0.85, 0.9, 0.9, 0.95, 1.05, 1.15, 1.25] },
  hot:        { name: 'Bán chạy mùa nóng', months: [0.7, 0.75, 0.9, 1.2, 1.4, 1.45, 1.35, 1.3, 1.1, 0.95, 0.8, 0.7] },
  rain:       { name: 'Bán chạy mùa mưa', months: [0.9, 0.9, 0.9, 0.95, 1.05, 1.15, 1.3, 1.35, 1.3, 1.15, 0.95, 0.9] },
  tet_food:   { name: 'Tăng mạnh dịp Tết', months: [1.6, 1.3, 0.85, 0.95, 1, 1, 1, 1, 1, 1, 1.05, 1.3] },
  tet_gift:   { name: 'Gần như chỉ bán dịp Tết', months: [6, 3, 0.3, 0.2, 0.2, 0.2, 0.2, 0.2, 0.5, 0.3, 0.6, 2.5] },
  school:     { name: 'Theo năm học', months: [1.05, 0.9, 1.05, 1.05, 1.05, 0.8, 0.75, 0.8, 1.2, 1.1, 1.1, 1.05] },
  office:     { name: 'Theo ngày làm việc văn phòng', months: [1.05, 0.65, 1.1, 1.05, 1.05, 1, 0.95, 0.95, 1.05, 1.05, 1.05, 1.05] },
  mid_autumn: { name: 'Tăng dịp Trung thu và Tết', months: [1.6, 1.2, 0.8, 0.8, 0.8, 0.8, 0.9, 1.2, 1.8, 0.9, 1, 1.3] },
}

export interface ProductConfig {
  id: string
  name: string
  /** Giá tham chiếu ở phân khúc trung cấp (một suất hoặc một đơn). */
  refPrice: Vnd
  /** Giá vốn trên giá tham chiếu, phần vạn. */
  costBp: number
  /** Mức phổ biến nền: khách chọn món theo tỷ lệ các mức này. */
  popularity: number
  season: SeasonTag
  /** Hệ số theo khu vực (thiếu = 1). */
  regionFit?: Partial<Record<string, number>>
  /** Bán lẻ: phần giá trị tồn kho hư hỏng hoặc phải giảm giá mỗi tháng, phần vạn. */
  spoilBp?: number
  /** Quán ăn: hao hụt nguyên liệu thêm của món này, phần vạn. */
  wasteBp?: number
}

export const products: Record<IndustryId, ProductConfig[]> = {
  restaurant: [
    { id: 'pho', name: 'Phở bò', refPrice: 50_000, costBp: 3800, popularity: 10, season: 'cold', wasteBp: 300 },
    { id: 'com_tam', name: 'Cơm tấm sườn', refPrice: 45_000, costBp: 3500, popularity: 10, season: 'flat', regionFit: { office: 1.2, residential: 1.1 } },
    { id: 'com_vp', name: 'Cơm văn phòng', refPrice: 40_000, costBp: 3900, popularity: 8, season: 'office', regionFit: { office: 1.8, center: 1.2, residential: 0.7, suburb: 0.6 } },
    { id: 'bun_bo', name: 'Bún bò Huế', refPrice: 50_000, costBp: 3700, popularity: 7, season: 'cold', wasteBp: 200 },
    { id: 'banh_mi', name: 'Bánh mì', refPrice: 25_000, costBp: 3300, popularity: 8, season: 'school', regionFit: { office: 1.3, center: 1.1 }, wasteBp: 400 },
    { id: 'lau', name: 'Lẩu (một suất)', refPrice: 120_000, costBp: 4200, popularity: 3, season: 'rain', regionFit: { center: 1.4, residential: 1.1, office: 0.6 }, wasteBp: 500 },
    { id: 'che', name: 'Chè, đồ ngọt', refPrice: 25_000, costBp: 2800, popularity: 5, season: 'hot', regionFit: { center: 1.2 } },
    { id: 'nuoc', name: 'Nước giải khát, trà', refPrice: 20_000, costBp: 2200, popularity: 7, season: 'hot' },
  ],
  retail: [
    { id: 'do_kho', name: 'Mì gói, đồ khô', refPrice: 80_000, costBp: 8500, popularity: 10, season: 'tet_food' },
    { id: 'do_uong', name: 'Nước giải khát, bia', refPrice: 150_000, costBp: 7800, popularity: 9, season: 'hot', spoilBp: 50 },
    { id: 'banh_keo', name: 'Bánh kẹo', refPrice: 120_000, costBp: 7400, popularity: 6, season: 'mid_autumn', spoilBp: 150 },
    { id: 'sua', name: 'Sữa, đồ uống dinh dưỡng', refPrice: 200_000, costBp: 8200, popularity: 7, season: 'school', spoilBp: 300 },
    { id: 'gia_vi', name: 'Gia vị, dầu ăn', refPrice: 100_000, costBp: 8000, popularity: 7, season: 'tet_food', regionFit: { residential: 1.2, suburb: 1.2, office: 0.6 } },
    { id: 'hoa_my_pham', name: 'Hóa mỹ phẩm', refPrice: 220_000, costBp: 7000, popularity: 5, season: 'flat', regionFit: { center: 1.2 } },
    { id: 'gia_dung', name: 'Đồ gia dụng', refPrice: 250_000, costBp: 6800, popularity: 4, season: 'tet_food', regionFit: { residential: 1.2, suburb: 1.3, center: 0.7 } },
    { id: 'qua_tet', name: 'Giỏ quà Tết', refPrice: 600_000, costBp: 7200, popularity: 1, season: 'tet_gift', regionFit: { office: 1.5, center: 1.3 }, spoilBp: 200 },
  ],
}

/** Danh mục mặc định khi mở chi nhánh. */
export const defaultMenu: Record<IndustryId, string[]> = {
  restaurant: ['pho', 'com_tam', 'bun_bo', 'nuoc'],
  retail: ['do_kho', 'do_uong', 'banh_keo', 'sua', 'gia_vi'],
}

/** Số món tối đa của một chi nhánh (bếp, kệ hàng có hạn). */
export const maxMenuItems: Record<IndustryId, number> = { restaurant: 6, retail: 8 }
