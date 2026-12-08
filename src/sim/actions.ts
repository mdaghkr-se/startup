import type { GameConfig } from './config'
import type { ActionError, ActionResult, GameState, PlayerAction, Vnd } from './types'
import { applyEffects } from './effects'
import { conversionCheck, convertLegalForm } from './legal'
import { canOpenBranch, canUnlockDept, openBranch, unlockDept } from './expansion'

type Check = { ok: true } | { ok: false; reason: ActionError; message: string }

const fail = (reason: ActionError, message: string): Check => ({ ok: false, reason, message })
const OK: Check = { ok: true }

export const MESSAGES = {
  no_capacity: 'Hết sức xử lý tháng này',
  not_enough_cash: 'Không đủ tiền mặt',
  dept_locked: 'Phòng ban chưa mở',
  game_over: 'Ván đã kết thúc',
} as const

export function loanPolicy(s: GameState, cfg: GameConfig) {
  return s.legalForm === 'household' ? cfg.loans.household : cfg.loans.company
}

/** Hạn mức vay còn lại: bội số doanh thu tháng bình quân 3 tháng gần nhất, có trần, trừ dư nợ hiện tại. */
export function loanLimit(s: GameState, cfg: GameConfig): Vnd {
  const p = loanPolicy(s, cfg)
  const last = s.history.slice(-3)
  const avg = last.length ? Math.floor(last.reduce((a, h) => a + h.total.revenue, 0) / last.length) : 0
  const debt = s.loans.reduce((a, l) => a + l.balance, 0)
  return Math.max(0, Math.min(p.cap, p.revenueMultiple * avg) - debt)
}

export function canApply(s: GameState, a: PlayerAction, cfg: GameConfig): Check {
  if (s.status.kind !== 'playing') return fail('game_over', MESSAGES.game_over)
  switch (a.kind) {
    case 'resolveTask': {
      const t = s.tasks.find(x => x.id === a.taskId)
      const ch = t?.choices.find(c => c.id === a.choiceId)
      if (!t || !ch) return fail('unknown_target', 'Không tìm thấy việc hoặc lựa chọn')
      if (!s.depts.includes(t.dept)) return fail('dept_locked', MESSAGES.dept_locked)
      if (t.cost > s.capacityLeft) return fail('no_capacity', MESSAGES.no_capacity)
      if (ch.cashCost > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'setPrice': {
      if (!s.branches.some(b => b.id === a.branchId)) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      const ref = cfg.industries[s.industry].refPrice
      if (!Number.isSafeInteger(a.price) || a.price < ref / 2 || a.price > ref * 2)
        return fail('not_allowed', 'Giá bán phải là số nguyên đồng, từ 50% đến 200% giá tham chiếu')
      return OK
    }
    case 'setRestockTarget': {
      if (!s.branches.some(b => b.id === a.branchId)) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      if (cfg.industries[s.industry].perishable) return fail('not_allowed', 'Quán ăn nhập nguyên liệu theo lượng bán, không đặt mức tồn kho')
      if (!Number.isSafeInteger(a.units) || a.units < 0) return fail('not_allowed', 'Mức tồn kho phải là số nguyên không âm')
      return OK
    }
    case 'takeLoan': {
      const p = loanPolicy(s, cfg)
      if (!p.terms.includes(a.termMonths)) return fail('not_allowed', `Kỳ hạn phải là ${p.terms.join(', ')} tháng`)
      if (!Number.isSafeInteger(a.amount) || a.amount <= 0) return fail('not_allowed', 'Số tiền vay không hợp lệ')
      if (a.amount > loanLimit(s, cfg)) return fail('not_allowed', 'Vượt hạn mức vay')
      return OK
    }
    case 'repayLoan': {
      const l = s.loans.find(x => x.id === a.loanId)
      if (!l) return fail('unknown_target', 'Không tìm thấy khoản vay')
      if (!Number.isSafeInteger(a.amount) || a.amount <= 0 || a.amount > l.balance) return fail('not_allowed', 'Số tiền trả không hợp lệ')
      if (a.amount > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'convertLegalForm': {
      const why = conversionCheck(s, a.to, cfg)
      if (why) return fail('not_allowed', why)
      if (cfg.legalForms.conversionCost > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'unlockDept': {
      const r = canUnlockDept(s, a.dept, cfg)
      return r.ok ? OK : fail(r.message === MESSAGES.not_enough_cash ? 'not_enough_cash' : 'not_allowed', r.message)
    }
    case 'openBranch': {
      const r = canOpenBranch(s, a.regionId, cfg)
      return r.ok ? OK : fail(r.message === MESSAGES.not_enough_cash ? 'not_enough_cash' : 'not_allowed', r.message)
    }
  }
}

function log(s: GameState, label: string, cashImpact: Vnd): GameState {
  return { ...s, decisions: [...s.decisions, { turn: s.turn, label, cashImpact }] }
}

export function applyAction(s: GameState, a: PlayerAction, cfg: GameConfig): ActionResult {
  const c = canApply(s, a, cfg)
  if (!c.ok) return c
  switch (a.kind) {
    case 'resolveTask': {
      const t = s.tasks.find(x => x.id === a.taskId)!
      const ch = t.choices.find(x => x.id === a.choiceId)!
      const isCapex = ch.effects.some(e => e.kind === 'restock')
      let n: GameState = {
        ...s,
        capacityLeft: s.capacityLeft - t.cost,
        cash: s.cash - ch.cashCost,
        tasks: s.tasks.filter(x => x.id !== t.id),
        monthFlows: isCapex
          ? { ...s.monthFlows, capex: s.monthFlows.capex + ch.cashCost }
          : { ...s.monthFlows, spend: s.monthFlows.spend + ch.cashCost },
      }
      n = applyEffects(n, ch.effects, t.branchId, cfg, t.title)
      return { ok: true, state: log(n, `${t.title}: ${ch.label}`, -ch.cashCost) }
    }
    case 'setPrice': {
      const n = { ...s, branches: s.branches.map(b => (b.id === a.branchId ? { ...b, price: a.price } : b)) }
      const b = s.branches.find(x => x.id === a.branchId)!
      return { ok: true, state: log(n, `Đổi giá bán ${b.name} thành ${a.price.toLocaleString('vi-VN')} ₫`, 0) }
    }
    case 'setRestockTarget': {
      const n = { ...s, branches: s.branches.map(b => (b.id === a.branchId ? { ...b, restockTarget: a.units } : b)) }
      return { ok: true, state: log(n, `Đặt mức tồn kho ${a.units} đơn vị`, 0) }
    }
    case 'takeLoan': {
      const p = loanPolicy(s, cfg)
      const n: GameState = {
        ...s,
        nextId: s.nextId + 1,
        cash: s.cash + a.amount,
        loans: [...s.loans, { id: `l${s.nextId}`, principal: a.amount, balance: a.amount, ratePctYear: p.rateBpYear / 100, termMonths: a.termMonths, startTurn: s.turn, missedInRow: 0 }],
        monthFlows: { ...s.monthFlows, loanIn: s.monthFlows.loanIn + a.amount },
      }
      return { ok: true, state: log(n, `Vay ${a.amount.toLocaleString('vi-VN')} ₫ trong ${a.termMonths} tháng`, a.amount) }
    }
    case 'repayLoan': {
      const n: GameState = {
        ...s,
        cash: s.cash - a.amount,
        loans: s.loans.map(l => (l.id === a.loanId ? { ...l, balance: l.balance - a.amount } : l)).filter(l => l.balance > 0),
        monthFlows: { ...s.monthFlows, repaid: s.monthFlows.repaid + a.amount },
      }
      return { ok: true, state: log(n, `Trả trước nợ vay ${a.amount.toLocaleString('vi-VN')} ₫`, -a.amount) }
    }
    case 'convertLegalForm':
      return { ok: true, state: convertLegalForm(s, a.to, cfg) }
    case 'unlockDept':
      return { ok: true, state: unlockDept(s, a.dept, cfg) }
    case 'openBranch':
      return { ok: true, state: openBranch(s, a.regionId, cfg) }
  }
}
