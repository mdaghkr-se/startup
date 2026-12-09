/**
 * Tài sản mua bán được. Mọi con số là ước tính của game, chưa đối chiếu nguồn chính thức:
 * - Mặt bằng: giá = tiền thuê năm / tỷ suất cho thuê 5%/năm (nhà phố kinh doanh thường 3–6%/năm).
 * - Vàng: khoảng 140 triệu/lượng giá bán ra cuối 2026, chênh lệch mua–bán khoảng 3% (2–5 triệu/lượng trong năm 2026).
 * - Tiết kiệm 12 tháng 6%/năm (phổ biến 4,75–7,5%/năm cuối 2026); rút trước hạn chỉ hưởng lãi không kỳ hạn 0,2%/năm.
 * - Ngân hàng xử lý tài sản bảo đảm: thường chào bằng giá định giá rồi hạ dần, có ca giảm khoảng 40% sau nhiều phiên.
 */
export type AssetKind = 'premises' | 'land' | 'gold' | 'savings'
export type PriceIndexId = 'property' | 'land' | 'gold'

export interface PriceIndexConfig {
  name: string
  /** Mức tăng bình quân mỗi tháng (%). */
  driftPct: number
  /** Độ dao động mỗi tháng (%): giá tháng sau = giá × (1 + drift + ngẫu nhiên đều trong ±swing). */
  swingPct: number
  note: string
}

export const priceIndices: Record<PriceIndexId, PriceIndexConfig> = {
  property: { name: 'Nhà phố, mặt bằng', driftPct: 0.5, swingPct: 1.5, note: 'Tăng chậm, ít dao động' },
  land: { name: 'Đất nền ngoại thành', driftPct: 0.6, swingPct: 3, note: 'Có lúc sốt, có lúc đóng băng' },
  gold: { name: 'Vàng miếng', driftPct: 0.5, swingPct: 5, note: 'Dao động mạnh theo giá thế giới' },
}

export const assetRules = {
  premises: {
    name: 'Mặt bằng',
    /** Giá = tiền thuê tháng × 12 / tỷ suất. */
    yieldPctYear: 5,
    buyFeePct: 1,
    sellFeePct: 2,
  },
  land: { name: 'Đất nền ngoại thành', unitName: 'lô', unitPrice: 1_500_000_000, buyFeePct: 1, sellFeePct: 2 },
  gold: { name: 'Vàng miếng', unitName: 'lượng', unitPrice: 140_000_000, spreadPct: 3 },
  savings: { name: 'Tiết kiệm 12 tháng', termMonths: 12, ratePctYear: 6, earlyRatePctYear: 0.2, minAmount: 10_000_000 },
  /** Rao bán bình thường: bán xong sau số tháng này, theo giá thị trường lúc đó. */
  listingMonths: 3,
  /** Bán gấp nhà đất: nhận phần trăm này của giá thị trường, trước phí. */
  quickSalePct: 75,
  /** Ngân hàng siết nợ nhà đất: nhận phần trăm này của giá thị trường, trước phí. */
  seizurePct: 60,
  /** Số tháng giá được giữ lại để vẽ bảng. */
  historyMonths: 13,
}

export type AssetRules = typeof assetRules
