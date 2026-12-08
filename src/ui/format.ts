import { formatVnd } from '../sim/money'
export { formatVnd }

/** Dạng gọn cho nhãn hẹp: 1,2 tỷ · 350 tr · 45.000 ₫. */
export function shortVnd(x: number): string {
  const a = Math.abs(x), sign = x < 0 ? '-' : ''
  const f = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
  if (a >= 1e9) return `${sign}${f(a / 1e9)} tỷ`
  if (a >= 1e6) return `${sign}${f(a / 1e6)} tr`
  return formatVnd(x)
}

export const pct = (x: number) => `${(x * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
