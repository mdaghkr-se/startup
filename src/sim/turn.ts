import { forcedSales } from './assets'
import type { GameConfig } from './config'
import type { GameState } from './types'
import { createGame, type NewGameOptions } from './newGame'
import { startMonth } from './monthStart'
import { applyLegalDeadlines } from './legal'
import { settleMonth } from './settlement'
import { stepCompetitors } from './competitors'
import { checkStatus } from './endings'
import { rulesOf } from './rules/rules'

export function newGame(o: NewGameOptions, cfg: GameConfig): GameState {
  return startMonth(createGame(o, cfg), cfg)
}

/**
 * Kết thúc tháng: hạn pháp lý → quyết toán → đối thủ → kiểm tra thắng/thua → tháng mới.
 * Bộ luật luôn lấy theo ruleSetId chốt lúc tạo ván. Ván đã kết thúc thì trả lại nguyên state.
 */
export function endTurn(s: GameState, cfg: GameConfig): GameState {
  if (s.status.kind !== 'playing') return s
  const rules = rulesOf(s)
  let n = applyLegalDeadlines(s, cfg, rules)
  n = settleMonth(n, cfg, rules)
  n = stepCompetitors(n, cfg)
  const sold = forcedSales(n, cfg)
  n = sold.state
  const status = checkStatus(n, cfg)
  if (status.kind !== 'playing') return { ...n, status, tasks: [], capacityLeft: 0 }
  const next = startMonth({ ...n, turn: n.turn + 1 }, cfg)
  return sold.events.length ? { ...next, monthEvents: [...sold.events, ...next.monthEvents] } : next
}
