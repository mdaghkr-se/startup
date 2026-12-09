import type { GameConfig } from './config'
import type { Branch, GameState } from './types'
import { addMonths, currentDate } from './types'
import { baseWeight, itemRefPrice, itemUnitCost, menuFit, productOf, priceIndex } from './catalog'
import { spanLimit, spanPenalty } from './settlement'
import { lossStreak } from './autoplay'

/**
 * Gợi ý cải thiện cho một chi nhánh, rút ra từ số liệu tháng trước và lịch mùa vụ.
 * Mỗi gợi ý nêu điều thấy được và việc có thể làm; người chơi tự quyết định.
 */
export function branchAdvice(s: GameState, cfg: GameConfig, b: Branch): string[] {
  const out: string[] = []
  const ind = cfg.industries[s.industry]
  const month = currentDate(s).month
  const items = s.history.at(-1)?.byItem[b.id] ?? []
  const totalUnits = items.reduce((a, x) => a + x.units, 0)
  const streak = lossStreak(s, b.id)
  if (streak >= 2) out.push(`Lỗ ${streak} tháng liền: xem lại giá bán, danh mục món; nếu không cải thiện được thì cân nhắc đóng chi nhánh.`)
  for (const m of b.menu) {
    const p = productOf(cfg, s.industry, m.productId)
    const unit = itemUnitCost(cfg, s, b, p)
    const st = items.find(x => x.productId === m.productId)
    if (m.price <= unit) out.push(`${p.name} đang bán dưới giá vốn (${unit.toLocaleString('vi-VN')} ₫/đơn vị).`)
    else {
      const gm = (m.price - unit) / m.price
      const low = ind.perishable ? 0.5 : 0.1
      if (gm < low) out.push(`Lãi gộp của ${p.name} chỉ ${Math.round(gm * 100)}%: cân nhắc tăng giá hoặc đổi nhà cung cấp rẻ hơn.`)
    }
    if (st && st.lostUnits > 0 && st.lostUnits * 10 >= st.units + st.lostUnits)
      out.push(ind.perishable
        ? `${p.name}: mất ${st.lostUnits.toLocaleString('vi-VN')} suất vì nhà cung cấp giao thiếu. Nhà cung cấp ổn định hơn sẽ giảm rủi ro này.`
        : `${p.name}: hết hàng, mất ${st.lostUnits.toLocaleString('vi-VN')} đơn tháng trước. Tăng mức tồn kho của món này.`)
    if (ind.perishable && b.menu.length > 4 && st && totalUnits > 0 && st.units / totalUnits < 0.06)
      out.push(`${p.name} bán ít (${Math.round((st.units / totalUnits) * 100)}% số suất) mà vẫn làm tăng hao hụt nguyên liệu: cân nhắc bỏ khỏi thực đơn.`)
  }
  const fit = menuFit(s, cfg, b, month)
  if (fit < 0.8) {
    const have = new Set(b.menu.map(m => m.productId))
    const best = cfg.products[s.industry].filter(p => !have.has(p.id))
      .sort((x, y) => baseWeight(s, cfg, y, b.regionId, month) - baseWeight(s, cfg, x, b.regionId, month))[0]
    if (best) out.push(`Danh mục mới hợp ${Math.round(fit * 100)}% thị hiếu ở khu vực này tháng này. Món đang được chuộng mà bạn chưa bán: ${best.name}.`)
  }
  const pi = priceIndex(s, cfg, b, month)
  const ratio = pi.price / pi.ref
  if (ratio > 1.3) out.push(`Giá bình quân cao hơn giá tham chiếu ${Math.round((ratio - 1) * 100)}%: khách nhạy giá sẽ sang đối thủ.`)
  else if (ratio < 0.85) out.push(`Giá bình quân thấp hơn giá tham chiếu ${Math.round((1 - ratio) * 100)}%: còn dư địa tăng giá nếu quán đông.`)
  const online = cfg.online[s.industry]
  const nextMonth = addMonths(currentDate(s), 1).month
  if (ind.perishable && !b.delivery && online.rainMonths.includes(nextMonth))
    out.push(`Sắp vào mùa mưa: bật ${online.name} có thể thêm đơn (hoa hồng ${online.commissionBp / 100}%).`)
  if (!ind.perishable && b.delivery) {
    const avgGm = b.menu.reduce((a, m) => {
      const unit = itemUnitCost(cfg, s, b, productOf(cfg, s.industry, m.productId))
      return a + (m.price - unit) / Math.max(1, m.price)
    }, 0) / Math.max(1, b.menu.length)
    if (avgGm * 10000 < online.commissionBp + online.packagingBp)
      out.push(`Hoa hồng ${online.name} (${(online.commissionBp + online.packagingBp) / 100}% kể cả đóng gói) cao hơn lãi gộp bình quân (${Math.round(avgGm * 100)}%): bán online đang lỗ.`)
  }
  if (spanPenalty(s, cfg) > 0)
    out.push(`Có ${s.branches.length} chi nhánh, vượt sức quản lý (${spanLimit(s, cfg)}): sức hút mọi chi nhánh giảm ${Math.round(spanPenalty(s, cfg) * 100)}%. Mở phòng Nhân sự, Kho vận hoặc thuê Quản lý vận hành để nâng sức quản lý.`)
  return out
}

/** Giá tham chiếu hiện tại của món (để hiển thị). */
export function refPriceOf(s: GameState, cfg: GameConfig, productId: string): number {
  return itemRefPrice(cfg, s, productOf(cfg, s.industry, productId))
}
