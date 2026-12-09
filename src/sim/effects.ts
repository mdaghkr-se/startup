import type { GameConfig } from './config'
import type { Branch, Effect, GameState } from './types'
import { currentDate } from './types'
import { mulPct, mulReal } from './money'
import { itemUnitCost, productOf } from './catalog'
import { rulesOf } from './rules/rules'

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

function mapBranches(s: GameState, branchId: string | null, f: (b: Branch) => Branch): GameState {
  return { ...s, branches: s.branches.map(b => (branchId === null || b.id === branchId ? f(b) : b)) }
}

/** Doanh thu mà từ đó hộ kinh doanh phải dùng hóa đơn điện tử. */
export function einvoiceRequired(s: GameState): boolean {
  if (s.legalForm !== 'household') return true
  const thr = rulesOf(s).get('household.einvoice_above').value as number
  const lastYear = s.history.filter(h => h.date.year === currentDate(s).year - 1).reduce((a, h) => a + h.total.revenue, 0)
  return s.ytdRevenue > thr || lastYear > thr
}

/** Áp một hiệu ứng. branchId = null nghĩa là áp cho mọi chi nhánh (với hiệu ứng theo chi nhánh). */
export function applyEffect(s: GameState, e: Effect, branchId: string | null, cfg: GameConfig, label = ''): GameState {
  const t = s.turn
  switch (e.kind) {
    case 'quality':
      return mapBranches(s, branchId, b => {
        const q = clamp(b.quality + e.delta, 1, 5)
        return { ...b, quality: q, qualityStreak: e.delta < 0 ? 0 : b.qualityStreak }
      })
    case 'service':
      return mapBranches(s, branchId, b => ({ ...b, service: clamp(b.service + e.delta, 0, 100) }))
    case 'location':
      return mapBranches(s, branchId, b => ({ ...b, location: clamp(b.location + e.delta, 0, 100) }))
    case 'staff':
      return mapBranches(s, branchId, b => ({ ...b, staff: Math.max(1, b.staff + e.delta) }))
    case 'wagePct':
      return mapBranches(s, branchId, b => ({ ...b, wage: mulReal(b.wage, 1 + e.pct / 100) }))
    case 'rentPct':
      return mapBranches(s, branchId, b => ({ ...b, rent: mulReal(b.rent, 1 + e.pct / 100) }))
    case 'awareness':
      return { ...s, awareness: clamp(s.awareness + e.delta, 0, 100) }
    case 'cogsPct':
    case 'demandPct':
    case 'competitorBoost':
      return { ...s, modifiers: [...s.modifiers, { kind: e.kind, pct: e.pct, untilTurn: t + e.months - 1, branchId: null, label }] }
    case 'receivableDelay':
      return { ...s, receivables: s.receivables.map(r => ({ ...r, dueTurn: r.dueTurn + e.months })) }
    case 'collectReceivables': {
      let collected = 0
      const receivables = s.receivables.map(r => {
        const part = mulPct(r.amount, e.pct * 100)
        collected += part
        return { ...r, amount: r.amount - part }
      }).filter(r => r.amount > 0)
      const discount = mulPct(collected, e.discountBp)
      return {
        ...s, receivables, cash: s.cash + collected - discount,
        monthFlows: { ...s.monthFlows, collected: s.monthFlows.collected + collected, discounts: s.monthFlows.discounts + discount },
      }
    }
    case 'supplierCredit':
      return { ...s, supplierCreditUntil: t + e.months - 1 }
    case 'restock':
      // Nhập một lô hàng, chia cho các nhóm hàng theo mức tồn kho đặt ra; lô đủ lớn được giảm giá mua sỉ.
      return mapBranches(s, branchId, b => {
        const ind = cfg.industries[s.industry]
        if (ind.perishable || b.menu.length === 0) return b
        const discount = ind.perk.kind === 'bulk' && e.value >= ind.perk.minLot ? ind.perk.discountBp : 0
        const units = b.menu.map(m => itemUnitCost(cfg, s, b, productOf(cfg, s.industry, m.productId)))
        const weights = b.menu.map((m, i) => Math.max(1, m.restockTarget) * units[i])
        const total = weights.reduce((a, x) => a + x, 0)
        let left = e.value
        const menu = b.menu.map((m, i) => {
          const share = i === b.menu.length - 1 ? left : Math.floor((e.value * weights[i]) / total)
          left -= share
          const unit = mulPct(units[i], 10000 - discount)
          return { ...m, stockUnits: m.stockUnits + Math.floor(share / Math.max(1, unit)), stockValue: m.stockValue + share }
        })
        return { ...b, menu }
      })
    case 'leaseRenew':
      return mapBranches(s, branchId, b => ({ ...b, leaseEndTurn: Math.max(b.leaseEndTurn, t) + e.months }))
    case 'permit':
      return mapBranches(s, branchId, b => ({ ...b, permits: { ...b.permits, [e.permit]: t + e.months } }))
    case 'einvoice':
      return { ...s, einvoice: true }
    case 'taxFiled': {
      const i = s.taxes.findIndex(x => !x.filed)
      if (i < 0) return s
      return { ...s, taxes: s.taxes.map((x, j) => (j === i ? { ...x, filed: true } : x)) }
    }
    case 'revenueNotified':
      return { ...s, revenueNotifiedYear: currentDate(s).year - 1 }
    case 'inspection': {
      const check = e.check
      const failed = check === 'einvoice'
        ? einvoiceRequired(s) && !s.einvoice
        : s.branches.some(b => (branchId === null || b.id === branchId) && (b.permits[check] ?? -1) <= t)
      if (!failed) return s
      const reason = e.check === 'einvoice' ? 'Không có hóa đơn điện tử khi bị kiểm tra' : 'Thiếu giấy an toàn thực phẩm khi bị thanh tra'
      return applyEffect(applyEffect(s, { kind: 'fine', amount: e.fine, reason }, branchId, cfg), { kind: 'violation', reason }, branchId, cfg)
    }
    case 'fine':
      return { ...s, pendingFines: [...s.pendingFines, { amount: e.amount, reason: e.reason }] }
    case 'violation':
      return { ...s, violations: [...s.violations, { turn: t, reason: e.reason }] }
  }
}

export function applyEffects(s: GameState, es: Effect[], branchId: string | null, cfg: GameConfig, label = ''): GameState {
  return es.reduce((acc, e) => applyEffect(acc, e, branchId, cfg, label), s)
}
