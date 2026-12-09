import type { GameConfig } from './config'
import type { ActionError, ActionResult, Branch, GameState, MenuItem, PlayerAction, Vnd } from './types'
import { applyEffects } from './effects'
import { conversionCheck, convertLegalForm } from './legal'
import { canCloseBranch, canOpenBranch, canUnlockDept, closeBranch, openBranch, unlockDept } from './expansion'
import { itemRefPrice, itemUnitCost, makeMenuItem, productOf } from './catalog'
import { mulPct } from './money'
import { assetName, buyCost, buyInvestment, buyPremises, buyPremisesPreview, depositSavings, marketRent, marketValue, premisesOf, saleProceeds, sellNow } from './assets'
import { formatVnd as fmtVnd } from './money'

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
    case 'setItemPrice': {
      const it = findItem(s, a.branchId, a.productId)
      if (!it) return fail('unknown_target', 'Không tìm thấy món trong danh mục')
      const ref = itemRefPrice(cfg, s, productOf(cfg, s.industry, a.productId))
      if (!Number.isSafeInteger(a.price) || a.price < MIN_PRICE || a.price > ref * MAX_PRICE_MULT)
        return fail('not_allowed', `Giá bán phải là số nguyên đồng, từ ${fmtVnd(MIN_PRICE)} đến ${fmtVnd(ref * MAX_PRICE_MULT)}`)
      return OK
    }
    case 'setItemTarget': {
      if (!findItem(s, a.branchId, a.productId)) return fail('unknown_target', 'Không tìm thấy món trong danh mục')
      if (cfg.industries[s.industry].perishable) return fail('not_allowed', 'Quán ăn nhập nguyên liệu theo lượng bán, không đặt mức tồn kho')
      if (!Number.isSafeInteger(a.units) || a.units < 0 || a.units > 1_000_000) return fail('not_allowed', 'Mức tồn kho phải là số nguyên từ 0 đến 1.000.000')
      return OK
    }
    case 'addMenuItem': {
      const b = s.branches.find(x => x.id === a.branchId)
      if (!b) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      if (!cfg.products[s.industry].some(p => p.id === a.productId)) return fail('unknown_target', 'Không có món này')
      if (b.menu.some(m => m.productId === a.productId)) return fail('not_allowed', 'Món đã có trong danh mục')
      if (b.menu.length >= cfg.maxMenuItems[s.industry]) return fail('not_allowed', `Tối đa ${cfg.maxMenuItems[s.industry]} món mỗi chi nhánh`)
      if (newItem(s, b, a.productId, cfg).stockValue > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'removeMenuItem': {
      const b = s.branches.find(x => x.id === a.branchId)
      if (!b || !b.menu.some(m => m.productId === a.productId)) return fail('unknown_target', 'Không tìm thấy món trong danh mục')
      if (b.menu.length <= 1) return fail('not_allowed', 'Danh mục phải còn ít nhất một món')
      return OK
    }
    case 'setQuality': {
      if (!s.branches.some(b => b.id === a.branchId)) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      if (!Number.isInteger(a.quality) || a.quality < 1 || a.quality > 5) return fail('not_allowed', 'Chất lượng từ mức 1 đến mức 5')
      return OK
    }
    case 'setSupplier':
      if (!s.branches.some(b => b.id === a.branchId)) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      if (!cfg.suppliers[a.supplier]) return fail('unknown_target', 'Không có nhà cung cấp này')
      return OK
    case 'setDelivery':
      if (!s.branches.some(b => b.id === a.branchId)) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      return OK
    case 'closeBranch': {
      const r = canCloseBranch(s, a.branchId, cfg)
      return r.ok ? OK : fail('not_allowed', r.message)
    }
    case 'setAdsBudget':
      if (!Number.isSafeInteger(a.amount) || a.amount < 0 || a.amount > cfg.ads.maxBudget)
        return fail('not_allowed', `Ngân sách quảng cáo từ 0 đến ${fmtVnd(cfg.ads.maxBudget)} mỗi tháng`)
      return OK
    case 'setLoyalty':
      return OK
    case 'setDelegate':
      if (!cfg.delegates[a.delegate]) return fail('unknown_target', 'Không có vị trí này')
      return OK
    case 'scalePrices':
      if (!Number.isFinite(a.pct) || a.pct < -50 || a.pct > 100) return fail('not_allowed', 'Mức điều chỉnh từ −50% đến +100%')
      return OK
    case 'changeSegment': {
      if (!cfg.segments[a.segment]) return fail('unknown_target', 'Không có phân khúc này')
      if (a.segment === s.segment) return fail('not_allowed', 'Đang ở phân khúc này')
      if (segmentChangeCost(s, cfg) > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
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
    case 'buyPremises': {
      const b = s.branches.find(x => x.id === a.branchId)
      if (!b) return fail('unknown_target', 'Không tìm thấy chi nhánh')
      if (premisesOf(s, b.id)) return fail('not_allowed', 'Mặt bằng này đã thuộc sở hữu')
      if (buyPremisesPreview(s, cfg, b).cashNeeded > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'buyAsset': {
      if (a.asset !== 'land' && a.asset !== 'gold') return fail('unknown_target', 'Loại tài sản không hợp lệ')
      if (!Number.isSafeInteger(a.qty) || a.qty < 1 || a.qty > 1000) return fail('not_allowed', 'Số lượng phải là số nguyên từ 1 đến 1000')
      if (buyCost(s, cfg, a.asset, a.qty) > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'depositSavings': {
      if (!Number.isSafeInteger(a.amount) || a.amount < cfg.assets.savings.minAmount) return fail('not_allowed', `Gửi tối thiểu ${fmtVnd(cfg.assets.savings.minAmount)}`)
      if (a.amount > s.cash) return fail('not_enough_cash', MESSAGES.not_enough_cash)
      return OK
    }
    case 'sellAsset': {
      const x = s.assets.find(y => y.id === a.assetId)
      if (!x) return fail('unknown_target', 'Không tìm thấy tài sản')
      if (a.mode === 'list') {
        if (x.kind !== 'land' && x.kind !== 'premises') return fail('not_allowed', 'Chỉ nhà đất mới cần rao bán')
        if (x.listedTurn !== null) return fail('not_allowed', 'Tài sản đang được rao bán')
        return OK
      }
      if (a.mode === 'unlist') return x.listedTurn === null ? fail('not_allowed', 'Tài sản chưa được rao bán') : OK
      if (a.mode !== 'quick') return fail('not_allowed', 'Cách bán không hợp lệ')
      if (x.kind === 'premises' && x.branchId) {
        const b = s.branches.find(y => y.id === x.branchId)!
        const deposit = marketRent(cfg, marketValue(s, x)) * cfg.expansion.depositMonths
        if (s.cash + saleProceeds(s, cfg, x, 'quick') < deposit) return fail('not_enough_cash', `Không đủ tiền đặt cọc thuê lại ${b.name}`)
      }
      return OK
    }
  }
}

/** Giá bán thấp nhất và bội số tối đa so với giá tham chiếu (giá gần như tự do). */
export const MIN_PRICE = 1000
export const MAX_PRICE_MULT = 100

function findItem(s: GameState, branchId: string, productId: string): MenuItem | undefined {
  return s.branches.find(b => b.id === branchId)?.menu.find(m => m.productId === productId)
}

/** Món mới: giá tham chiếu; bán lẻ nhập sẵn lô đầu bằng phần hàng ban đầu chia đều cho danh mục mặc định. */
export function newItem(s: GameState, b: Branch, productId: string, cfg: GameConfig): MenuItem {
  const p = productOf(cfg, s.industry, productId)
  const m = makeMenuItem(cfg, s, p)
  const ind = cfg.industries[s.industry]
  if (ind.perishable) return m
  const unit = itemUnitCost(cfg, s, b, p)
  const units = Math.floor(ind.initialStockValue / cfg.defaultMenu[s.industry].length / unit)
  return { ...m, stockUnits: units, stockValue: units * unit, restockTarget: units }
}

export function segmentChangeCost(s: GameState, cfg: GameConfig): Vnd {
  return cfg.segmentChange.costPerBranch * s.branches.length
}

function mapBranch(s: GameState, id: string, f: (b: Branch) => Branch): GameState {
  return { ...s, branches: s.branches.map(b => (b.id === id ? f(b) : b)) }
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
    case 'setItemPrice': {
      const b = s.branches.find(x => x.id === a.branchId)!
      const n = mapBranch(s, a.branchId, x => ({ ...x, menu: x.menu.map(m => (m.productId === a.productId ? { ...m, price: a.price } : m)) }))
      return { ok: true, state: log(n, `Đổi giá ${productOf(cfg, s.industry, a.productId).name} ở ${b.name} thành ${fmtVnd(a.price)}`, 0) }
    }
    case 'setItemTarget': {
      const n = mapBranch(s, a.branchId, x => ({ ...x, menu: x.menu.map(m => (m.productId === a.productId ? { ...m, restockTarget: a.units } : m)) }))
      return { ok: true, state: log(n, `Đặt mức tồn kho ${productOf(cfg, s.industry, a.productId).name}: ${a.units} đơn vị`, 0) }
    }
    case 'addMenuItem': {
      const b = s.branches.find(x => x.id === a.branchId)!
      const item = newItem(s, b, a.productId, cfg)
      let n = mapBranch(s, a.branchId, x => ({ ...x, menu: [...x.menu, item] }))
      n = { ...n, cash: n.cash - item.stockValue, monthFlows: { ...n.monthFlows, capex: n.monthFlows.capex + item.stockValue } }
      return { ok: true, state: log(n, `Thêm ${productOf(cfg, s.industry, a.productId).name} vào ${b.name}`, -item.stockValue) }
    }
    case 'removeMenuItem': {
      const b = s.branches.find(x => x.id === a.branchId)!
      const item = b.menu.find(m => m.productId === a.productId)!
      const back = mulPct(item.stockValue, cfg.expansion.liquidationBp)
      let n = mapBranch(s, a.branchId, x => ({ ...x, menu: x.menu.filter(m => m.productId !== a.productId) }))
      n = { ...n, cash: n.cash + back, monthFlows: { ...n.monthFlows, assetIn: n.monthFlows.assetIn + back, writeOff: n.monthFlows.writeOff + item.stockValue - back } }
      return { ok: true, state: log(n, `Bỏ ${productOf(cfg, s.industry, a.productId).name} khỏi ${b.name}`, back) }
    }
    case 'setQuality': {
      const b = s.branches.find(x => x.id === a.branchId)!
      const n = mapBranch(s, a.branchId, x => ({ ...x, quality: a.quality, qualityStreak: a.quality < x.quality ? 0 : x.qualityStreak }))
      return { ok: true, state: log(n, `Đặt chất lượng ${b.name} ở mức ${a.quality}`, 0) }
    }
    case 'setSupplier': {
      const b = s.branches.find(x => x.id === a.branchId)!
      const n = mapBranch(s, a.branchId, x => ({ ...x, supplier: a.supplier }))
      return { ok: true, state: log(n, `${b.name} nhập hàng từ ${cfg.suppliers[a.supplier].name}`, 0) }
    }
    case 'setDelivery': {
      const b = s.branches.find(x => x.id === a.branchId)!
      const n = mapBranch(s, a.branchId, x => ({ ...x, delivery: a.on }))
      return { ok: true, state: log(n, `${a.on ? 'Bật' : 'Tắt'} ${cfg.online[s.industry].name} ở ${b.name}`, 0) }
    }
    case 'closeBranch':
      return { ok: true, state: closeBranch(s, a.branchId, cfg) }
    case 'setAdsBudget':
      return { ok: true, state: log({ ...s, adsBudget: a.amount }, `Ngân sách quảng cáo ${fmtVnd(a.amount)} mỗi tháng`, 0) }
    case 'setLoyalty':
      return { ok: true, state: log({ ...s, loyalty: a.on }, `${a.on ? 'Bật' : 'Tắt'} chương trình khách quen`, 0) }
    case 'setDelegate': {
      const d = cfg.delegates[a.delegate]
      return { ok: true, state: log({ ...s, delegation: { ...s.delegation, [a.delegate]: a.on } }, `${a.on ? 'Thuê' : 'Thôi thuê'} ${d.name}`, 0) }
    }
    case 'scalePrices': {
      const f = 1 + a.pct / 100
      const n = { ...s, branches: s.branches.map(b => ({ ...b, menu: b.menu.map(m => ({ ...m, price: Math.max(MIN_PRICE, Math.round((m.price * f) / 1000) * 1000) })) })) }
      return { ok: true, state: log(n, `Điều chỉnh giá toàn bộ danh mục ${a.pct > 0 ? '+' : ''}${a.pct}%`, 0) }
    }
    case 'changeSegment': {
      const cost = segmentChangeCost(s, cfg)
      const ratio = cfg.segments[a.segment].priceMult / cfg.segments[s.segment].priceMult
      const q = cfg.segments[a.segment].startQuality
      const round = (x: number) => Math.max(1000, Math.round((x * ratio) / 1000) * 1000)
      const n: GameState = {
        ...s,
        segment: a.segment,
        cash: s.cash - cost,
        awareness: Math.max(0, s.awareness - cfg.segmentChange.awarenessLoss),
        monthFlows: { ...s.monthFlows, spend: s.monthFlows.spend + cost },
        branches: s.branches.map(b => ({ ...b, quality: q, qualityStreak: 0, menu: b.menu.map(m => ({ ...m, price: round(m.price) })) })),
        competitors: s.competitors.map(c => ({
          ...c, unitCost: Math.round(c.unitCost * ratio),
          factors: { ...c.factors, price: round(c.factors.price), refPrice: round(c.factors.refPrice) },
        })),
      }
      return { ok: true, state: log(n, `Chuyển sang phân khúc ${cfg.segments[a.segment].name}`, -cost) }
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
    case 'buyPremises':
      return { ok: true, state: buyPremises(s, cfg, a.branchId) }
    case 'buyAsset':
      return { ok: true, state: buyInvestment(s, cfg, a.asset, a.qty) }
    case 'depositSavings':
      return { ok: true, state: depositSavings(s, cfg, a.amount) }
    case 'sellAsset': {
      const x = s.assets.find(y => y.id === a.assetId)!
      if (a.mode === 'quick') return { ok: true, state: sellNow(s, cfg, x) }
      const listedTurn = a.mode === 'list' ? s.turn : null
      const n = { ...s, assets: s.assets.map(y => (y.id === x.id ? { ...y, listedTurn } : y)) }
      return { ok: true, state: log(n, `${a.mode === 'list' ? 'Rao bán' : 'Thôi rao bán'} ${assetName(s, cfg, x)}`, 0) }
    }
  }
}
