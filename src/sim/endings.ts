import type { GameConfig } from './config'
import type { DecisionLog, EndingId, GameDate, GameState, GameStatus, MonthRecord, Vnd } from './types'
import { addMonths } from './types'
import { maxTurns } from './newGame'
import { margin12, valuation } from './ranking'
import { isSuspended } from './settlement'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const costs = (h: MonthRecord) => h.total.cogs + h.total.opex + h.total.interest + h.total.taxExpense

/** Thua được kiểm tra trước thắng: không bao giờ thắng khi dòng tiền sai. */
export function checkStatus(s: GameState, cfg: GameConfig): GameStatus {
  const missed = s.loans.some(l => l.missedInRow >= cfg.loans.missedLimit)
  if (s.cash < 0 || missed) return { kind: 'lost', ending: missed ? 'debt_default' : classifyEnding(s, cfg) }
  const goal = cfg.win[s.industry][s.lengthYears]
  if (valuation(s, cfg) >= goal.value && margin12(s) * 10000 >= goal.marginBp) return { kind: 'won', reason: 'goal' }
  if (s.turn + 1 >= maxTurns(s)) return { kind: 'won', reason: 'survived' }
  return { kind: 'playing' }
}

/** Lấy kết thúc đầu tiên khớp theo thứ tự cố định; ngưỡng trong cấu hình. */
export function classifyEnding(s: GameState, cfg: GameConfig): EndingId {
  const th = cfg.endingThresholds
  const h = s.history
  const last = h.at(-1)
  if (last?.loanMissed || s.loans.some(l => l.missedInRow > 0)) return 'debt_default'
  const six = h.slice(-6)
  const sixCosts = sum(six.map(costs))
  if ((sixCosts > 0 && sum(six.map(x => x.penalties)) * 10000 >= th.penaltyShareBp * sixCosts) || s.branches.some(b => isSuspended(b, s.turn)))
    return 'penalty_suspension'
  if (sum(h.slice(-3).map(x => x.total.profit)) > 0) return 'profitable_but_broke'
  if (h.length >= 2) {
    const before = h[Math.max(0, h.length - 7)].customerShare
    const now = h[h.length - 1].customerShare
    if (before > 0 && (before - now) * 10000 >= th.shareDropBp * before) return 'lost_customers'
  }
  if (six.length >= 2) {
    const half = Math.floor(six.length / 2)
    const a = six.slice(0, half), b = six.slice(six.length - half)
    const growth = (x: number, y: number) => (x > 0 ? (y - x) / x : 0)
    const gap = growth(sum(a.map(costs)), sum(b.map(costs))) - growth(sum(a.map(x => x.total.revenue)), sum(b.map(x => x.total.revenue)))
    if (gap * 10000 >= th.costGrowthGapBp) return 'cash_out'
  }
  return 'cashflow_chaos'
}

export interface DecisiveTurn { turn: number; date: GameDate; decisions: DecisionLog[]; cashImpact: Vnd }
export interface EndingReport { status: GameStatus; title: string; cause: string; decisiveTurns: DecisiveTurn[] }

/** Ba tháng có tổng ảnh hưởng tiền mặt âm lớn nhất từ quyết định của người chơi, xếp theo thời gian. */
export function buildEndingReport(s: GameState, cfg: GameConfig): EndingReport {
  const byTurn = new Map<number, DecisionLog[]>()
  for (const d of s.decisions) byTurn.set(d.turn, [...(byTurn.get(d.turn) ?? []), d])
  const turns = [...byTurn.entries()]
    .map(([turn, decisions]) => ({ turn, date: addMonths(s.startDate, turn), decisions, cashImpact: sum(decisions.map(d => d.cashImpact)) }))
    .filter(x => x.cashImpact < 0)
    .sort((a, b) => a.cashImpact - b.cashImpact || a.turn - b.turn)
    .slice(0, 3)
    .sort((a, b) => a.turn - b.turn)
  const st = s.status
  const text = st.kind === 'lost'
    ? { title: cfg.endings[st.ending].title, cause: cfg.endings[st.ending].cause }
    : st.kind === 'won' && st.reason === 'goal'
      ? { title: 'Đạt mục tiêu kinh doanh', cause: 'Doanh nghiệp đạt mốc giá trị và giữ được biên lợi nhuận 12 tháng đủ cao.' }
      : st.kind === 'won'
        ? { title: `Trụ vững ${s.lengthYears} năm`, cause: 'Doanh nghiệp đi hết ván mà dòng tiền chưa lần nào âm.' }
        : { title: 'Đang chơi', cause: '' }
  return { status: st, ...text, decisiveTurns: turns }
}
