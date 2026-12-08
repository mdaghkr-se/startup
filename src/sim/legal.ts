import type { GameConfig } from './config'
import type { GameState, LegalForm } from './types'
import type { RuleKey, RuleSet } from './rules/rules'
import { mulPct } from './money'
import { isSuspended } from './settlement'

/**
 * Cuối mỗi lượt, trước quyết toán: phạt kê khai trễ (một lần), cộng tiền chậm nộp 1%/tháng,
 * đình chỉ khi vi phạm lặp lại trong cửa sổ 12 tháng, và hoàn tất chuyển hình thức pháp lý.
 */
export function applyLegalDeadlines(s: GameState, cfg: GameConfig, _rules: RuleSet): GameState {
  const t = s.turn
  const f = cfg.fines
  let pendingFines = [...s.pendingFines]
  let violations = [...s.violations]
  const taxes = s.taxes.map(x => {
    let y = x
    if (!y.filed && !y.lateFined && y.fileByTurn <= t) {
      pendingFines.push({ amount: f.lateFiling, reason: `Kê khai thuế trễ (${y.periodLabel})` })
      violations.push({ turn: t, reason: `Kê khai thuế trễ (${y.periodLabel})` })
      y = { ...y, lateFined: true }
    }
    const owed = y.amount - y.paid
    if (y.fileByTurn < t && owed > 0) y = { ...y, lateInterest: y.lateInterest + mulPct(owed, f.lateInterestBpPerMonth) }
    return y
  })
  let branches = s.branches
  const recent = violations.filter(v => v.turn > t - f.violationWindowMonths)
  if (recent.length >= f.repeatViolations) {
    const target = branches.find(b => !isSuspended(b, t + 1))
    if (target) {
      branches = branches.map(b => (b.id === target.id ? { ...b, suspendedFrom: t + 1, suspendedUntil: t + 1 + f.suspensionMonths } : b))
      violations = []
    }
  } else {
    violations = recent
  }
  let legal: Pick<GameState, 'legalForm' | 'pendingLegalForm'> = { legalForm: s.legalForm, pendingLegalForm: s.pendingLegalForm }
  if (s.pendingLegalForm && s.pendingLegalForm.effectiveTurn <= t) legal = { legalForm: s.pendingLegalForm.to, pendingLegalForm: null }
  return { ...s, ...legal, taxes, pendingFines, violations, branches }
}

export function conversionCheck(s: GameState, to: LegalForm, cfg: GameConfig): string | null {
  if (s.legalForm !== 'household' || s.pendingLegalForm) return 'Doanh nghiệp đã chuyển hoặc đang chuyển hình thức pháp lý'
  if (!cfg.legalForms.allowedConversions.includes(to)) return 'Bản này chỉ cho chuyển sang công ty TNHH một thành viên'
  return null
}

export function convertLegalForm(s: GameState, to: LegalForm, cfg: GameConfig): GameState {
  const cost = cfg.legalForms.conversionCost
  return {
    ...s,
    cash: s.cash - cost,
    monthFlows: { ...s.monthFlows, spend: s.monthFlows.spend + cost },
    pendingLegalForm: { to, effectiveTurn: s.turn + cfg.legalForms.conversionWaitMonths },
    decisions: [...s.decisions, { turn: s.turn, label: `Chuyển sang ${cfg.legalFormNames[to]}`, cashImpact: -cost }],
  }
}

export interface RuleNote { text: string; source: string; url: string; effectiveFrom: string; verified: boolean }

export function ruleNote(key: RuleKey, rules: RuleSet): RuleNote {
  const r = rules.get(key)
  const [y, m, d] = r.effectiveFrom.split('-')
  return {
    text: `${r.source.article}. Áp dụng từ ${Number(d)}/${Number(m)}/${y}.${r.verified ? '' : ' Chưa đối chiếu văn bản gốc.'}`,
    source: r.source.title,
    url: r.source.url,
    effectiveFrom: r.effectiveFrom,
    verified: r.verified,
  }
}
