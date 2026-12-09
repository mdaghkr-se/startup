import type { GameConfig } from './config'
import type { GameState } from './types'
import { monthlyFixedCost } from './settlement'

/**
 * Lý do dừng Chạy tiếp sau khi chuyển từ tháng prev sang tháng next.
 * Dừng khi: ván kết thúc; có biến động thị trường hoặc sự kiện; có việc bắt buộc hoặc việc bỏ lỡ sẽ bị phạt
 * đến hạn trong tháng này; tiền mặt vừa xuống dưới mức an toàn; một chi nhánh vừa lỗ 3 tháng liền; lỡ một kỳ trả nợ.
 * Việc tùy chọn không có hậu quả khi bỏ qua thì không dừng (coi như bỏ qua).
 */
export function pauseReasons(prev: GameState, next: GameState, cfg: GameConfig): string[] {
  const out: string[] = []
  if (next.status.kind !== 'playing') return ['Ván đã kết thúc']
  for (const e of next.monthEvents) out.push(e)
  const urgent = next.tasks.filter(t => t.dueTurn <= next.turn && (t.expire.length > 0 || isSystem(t.templateId, cfg)))
  for (const t of urgent) out.push(`Việc cần xử lý trong tháng: ${t.title}`)
  const safe = cfg.safeCashMonths * monthlyFixedCost(next, cfg)
  const prevSafe = cfg.safeCashMonths * monthlyFixedCost(prev, cfg)
  if (next.cash < safe && !(prev.cash < prevSafe)) out.push(`Tiền mặt xuống dưới ${cfg.safeCashMonths} tháng chi phí cố định`)
  const last = next.history.at(-1)
  if (last?.loanMissed) out.push('Lỡ một kỳ trả nợ vay')
  for (const b of next.branches) if (lossStreak(next, b.id) === 3) out.push(`${b.name} lỗ 3 tháng liền`)
  return out
}

function isSystem(templateId: string, cfg: GameConfig): boolean {
  return cfg.taskTemplates.some(t => t.id === templateId && t.system)
}

/** Số tháng lỗ liên tiếp gần nhất của một chi nhánh. */
export function lossStreak(s: GameState, branchId: string): number {
  let n = 0
  for (let i = s.history.length - 1; i >= 0; i--) {
    const st = s.history[i].byBranch[branchId]
    if (!st || st.profit >= 0) break
    n++
  }
  return n
}
