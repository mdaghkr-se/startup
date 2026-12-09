import type { IndustryId, Vnd } from '../types'

/**
 * Thắng sớm khi giá trị doanh nghiệp đạt mốc và biên lợi nhuận 12 tháng gần nhất đạt ngưỡng.
 * Không còn điều kiện số chi nhánh: quán đơn lẻ làm rất tốt cũng có thể thắng, mở tràn lan thì khó.
 * Mốc của bán lẻ thấp hơn vì biên lợi nhuận ngành mỏng hơn nhiều (thử bằng mô phỏng người chơi tự động).
 */
export interface WinGoal { value: Vnd; marginBp: number }

export const winGoals: Record<IndustryId, Record<10 | 20, WinGoal>> = {
  restaurant: {
    10: { value: 16_000_000_000, marginBp: 1000 },
    20: { value: 50_000_000_000, marginBp: 1000 },
  },
  retail: {
    10: { value: 8_000_000_000, marginBp: 500 },
    20: { value: 25_000_000_000, marginBp: 500 },
  },
}
