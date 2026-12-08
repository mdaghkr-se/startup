/** Tiền luôn là số nguyên đồng. */
export type Vnd = number

export function vnd(x: number): Vnd {
  if (!Number.isSafeInteger(x)) throw new Error(`Số tiền không hợp lệ: ${x}`)
  return x
}

/** Nhân với tỷ lệ tính bằng điểm cơ bản (10000 = 100%), làm tròn nửa ra xa 0. */
export function mulPct(amount: Vnd, basisPoints: number): Vnd {
  const raw = (amount * basisPoints) / 10000
  return Math.sign(raw) * Math.round(Math.abs(raw))
}

/** Nhân với một hệ số thực, làm tròn về số nguyên đồng. */
export function mulReal(amount: Vnd, factor: number): Vnd {
  const raw = amount * factor
  return Math.sign(raw) * Math.round(Math.abs(raw))
}

const fmt = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
export function formatVnd(x: Vnd): string {
  const s = fmt.format(Math.abs(x)).replace(/[\s  ,]/g, '.')
  return `${x < 0 ? '-' : ''}${s} ₫`
}
