import type { Branch, ChannelStats, GameState, IndustryId } from './types'
import { itemUnitCost, makeMenuItem, productOf } from './catalog'
import { getRuleSetById, ALL_RULE_KEYS, type RuleRecord } from './rules/rules'
import { defaultConfig, type GameConfig } from './config'
import { endTurn } from './turn'

export const SAVE_APP = 'start-up'
export const SAVE_VERSION = 4

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isInt = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x)
const isNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const isStr = (x: unknown) => typeof x === 'string'

/** Chuyển đổi file lưu cũ: khóa là phiên bản nguồn, trả về dữ liệu ván của phiên bản kế tiếp. */
export const migrations: Record<number, (old: unknown) => unknown> = {
  // v1 → v2: chép bộ luật áp dụng lúc tạo ván vào state; thêm khoản tiền chậm nộp trong tháng.
  1: old => {
    if (!isObj(old) || !isStr(old.ruleSetId)) throw new Error('missing ruleSetId')
    const flows = isObj(old.monthFlows) ? old.monthFlows : {}
    return { ...old, version: 2, rules: getRuleSetById(old.ruleSetId as string).records, monthFlows: { ...flows, lateInterest: 0 } }
  },
  // v2 → v3: mỗi chi nhánh có danh mục mặc định (phân khúc trung cấp, giữ tỷ lệ giá cũ so với giá tham chiếu),
  // hàng tồn cũ chia theo mức phổ biến; nhà phân phối; chưa có cọc; hợp đồng thuê 24 tháng tính từ lượt hiện tại.
  2: old => migrateV2(old, defaultConfig),
  // v3 → v4: thêm tài sản (chưa có), chỉ số giá bắt đầu từ 1, dòng thu nhập khác bằng 0 trong mọi báo cáo cũ.
  3: old => {
    if (!isObj(old) || !Array.isArray(old.history) || !Array.isArray(old.competitors) || !isInt(old.turn)) throw new Error('bad v3')
    const st = (x: unknown) => (isObj(x) ? { ...x, otherIncome: 0 } : x)
    const history = old.history.map(h => (isObj(h) ? { ...h, total: st(h.total), byBranch: isObj(h.byBranch) ? Object.fromEntries(Object.entries(h.byBranch).map(([k, v]) => [k, st(v)])) : h.byBranch } : h))
    const competitors = old.competitors.map(c => (isObj(c) && Array.isArray(c.history) ? { ...c, history: c.history.map(st) } : c))
    const flows = isObj(old.monthFlows) ? old.monthFlows : {}
    const prices = { property: 1, land: 1, gold: 1 }
    return { ...old, version: 4, history, competitors, monthFlows: { ...flows, assetGain: 0 }, assets: [], assetPrices: prices, assetPriceHistory: [{ turn: old.turn, prices }] }
  },
}

function migrateV2(old: unknown, cfg: GameConfig): unknown {
  if (!isObj(old) || !Array.isArray(old.branches) || !isInt(old.turn)) throw new Error('bad v2')
  const industry = old.industry as IndustryId
  if (!cfg.products[industry]) throw new Error('bad industry')
  const ind = cfg.industries[industry]
  const prods = cfg.defaultMenu[industry].map(id => productOf(cfg, industry, id))
  const totalPop = prods.reduce((a, p) => a + p.popularity, 0)
  const branches = old.branches.map((b0, i) => {
    if (!isObj(b0) || !isInt(b0.price) || !isInt(b0.stockValue)) throw new Error('bad branch')
    const { price, stockUnits: _u, stockValue, restockTarget: _t, ...rest } = b0
    void _u; void _t
    const ratio = (price as number) / ind.refPrice
    const b = { ...rest, supplier: 'distributor', delivery: false, deposit: 0, leaseEndTurn: (old.turn as number) + cfg.expansion.leaseMonths, managerWage: i === 0 ? 0 : cfg.expansion.managerWage } as unknown as Branch
    let left = stockValue as number
    b.menu = prods.map((p, j) => {
      const m = makeMenuItem(cfg, { segment: 'mid', priceLevel: 1 }, p)
      m.price = Math.max(1000, Math.round((m.price * ratio) / 1000) * 1000)
      if (ind.perishable) return m
      const share = j === prods.length - 1 ? left : Math.floor(((stockValue as number) * p.popularity) / totalPop)
      left -= share
      const units = Math.floor(share / itemUnitCost(cfg, { segment: 'mid', priceLevel: 1 }, b, p))
      return { ...m, stockUnits: units, stockValue: share, restockTarget: units }
    })
    return b
  })
  const flows = isObj(old.monthFlows) ? old.monthFlows : {}
  const history = Array.isArray(old.history) ? old.history.map(h => ({ ...(h as object), notices: [], byItem: {}, channels: emptyChannels() })) : old.history
  return {
    ...old, version: 3, branches, history, segment: 'mid', priceLevel: 1, trends: [], delegation: { accounting: false, operations: false },
    adsBudget: 0, loyalty: false, monthNotices: [], monthFlows: { ...flows, assetIn: 0, writeOff: 0 },
  }
}

export const emptyChannels = (): ChannelStats => ({ adsSpend: 0, adsCustomers: 0, onlineOrders: 0, onlineCommission: 0, loyaltyCost: 0, delegationCost: 0, overhead: 0, managerWages: 0, spanPenalty: 0 })

export function serialize(s: GameState): string {
  return JSON.stringify({ app: SAVE_APP, version: SAVE_VERSION, savedAt: new Date().toISOString(), state: s })
}

type R = { ok: true; state: GameState } | { ok: false; message: string }
const bad = (message: string): R => ({ ok: false, message })

const MONEY_FIELDS = ['cash', 'cashMonthStart', 'ytdRevenue', 'turn', 'nextId', 'capacityLeft', 'rngState', 'awareness', 'seed', 'supplierCreditUntil', 'receivableDelay', 'adsBudget'] as const
const ARRAY_FIELDS = ['branches', 'loans', 'receivables', 'payables', 'taxes', 'tasks', 'modifiers', 'competitors', 'decisions', 'history', 'depts', 'violations', 'pendingFines', 'monthEvents', 'monthNotices', 'trends', 'rules', 'assets', 'assetPriceHistory'] as const
const BRANCH_INTS = ['rent', 'wage', 'utilities', 'staff', 'quality', 'qualityStreak', 'openedTurn', 'deposit', 'leaseEndTurn', 'managerWage'] as const
const ITEM_INTS = ['price', 'stockUnits', 'stockValue', 'restockTarget'] as const
const CHANNEL_KEYS = ['adsSpend', 'adsCustomers', 'onlineOrders', 'onlineCommission', 'loyaltyCost', 'delegationCost', 'overhead', 'managerWages'] as const
const STATEMENT_KEYS = ['revenue', 'cogs', 'opex', 'interest', 'taxExpense', 'otherIncome', 'profit', 'cashIn', 'cashOut', 'netCash'] as const
const FLOW_KEYS = ['spend', 'capex', 'collected', 'discounts', 'loanIn', 'repaid', 'lateInterest', 'assetIn', 'writeOff', 'assetGain'] as const
const LEGAL_FORMS = ['household', 'sole_proprietorship', 'llc_single', 'llc_multi', 'joint_stock', 'partnership']
const MODIFIER_KINDS = ['cogsPct', 'demandPct', 'competitorBoost', 'supplyPct']

const isStatement = (x: unknown) => isObj(x) && STATEMENT_KEYS.every(k => isInt(x[k]))
const isDate = (x: unknown) => isObj(x) && isInt(x.year) && isInt(x.month) && (x.month as number) >= 1 && (x.month as number) <= 12
const all = (xs: unknown, ok: (x: unknown) => boolean) => Array.isArray(xs) && xs.every(ok)

/** Kiểm tra sâu: mọi trường mà mô phỏng và giao diện đọc tới đều đúng kiểu và nằm trong miền giá trị hợp lệ. */
function validate(st: unknown, cfg: GameConfig): string | null {
  if (!isObj(st)) return 'Thiếu dữ liệu ván chơi'
  if (st.version !== 4) return 'Phiên bản dữ liệu ván chơi không hợp lệ'
  for (const k of MONEY_FIELDS) if (!isInt(st[k])) return `Trường "${k}" không phải số nguyên`
  for (const k of ARRAY_FIELDS) if (!Array.isArray(st[k])) return `Trường "${k}" bị thiếu hoặc sai kiểu`
  if (st.industry !== 'restaurant' && st.industry !== 'retail') return 'Ngành không hợp lệ'
  if (st.lengthYears !== 10 && st.lengthYears !== 20) return 'Độ dài ván không hợp lệ'
  if (!isDate(st.startDate)) return 'Ngày bắt đầu không hợp lệ'
  const turn = st.turn as number
  if (turn < 0 || turn >= (st.lengthYears as number) * 12) return 'Lượt chơi nằm ngoài độ dài ván'
  if ((st.capacityLeft as number) < 0) return 'Sức xử lý không hợp lệ'
  const status = st.status
  if (!isObj(status)) return 'Trạng thái ván không hợp lệ'
  if (!(status.kind === 'playing'
    || (status.kind === 'won' && (status.reason === 'goal' || status.reason === 'survived'))
    || (status.kind === 'lost' && isStr(status.ending) && (status.ending as string) in cfg.endings))) return 'Trạng thái ván không hợp lệ'
  if (!isObj(st.monthFlows) || !FLOW_KEYS.every(k => isInt((st.monthFlows as Record<string, unknown>)[k]))) return 'Dòng tiền trong tháng không hợp lệ'
  if (!LEGAL_FORMS.includes(st.legalForm as string)) return 'Hình thức pháp lý không hợp lệ'
  if (st.pendingLegalForm !== null && !(isObj(st.pendingLegalForm) && LEGAL_FORMS.includes(st.pendingLegalForm.to as string) && isInt(st.pendingLegalForm.effectiveTurn))) return 'Việc chuyển hình thức pháp lý không hợp lệ'
  if (typeof st.einvoice !== 'boolean') return 'Trường "einvoice" không hợp lệ'
  if (st.revenueNotifiedYear !== null && !isInt(st.revenueNotifiedYear)) return 'Năm thông báo doanh thu không hợp lệ'
  if (!isObj(st.lastTaskTurn) || !Object.values(st.lastTaskTurn).every(isInt)) return 'Lịch sử việc không hợp lệ'
  if (!((st.segment as string) in cfg.segments)) return 'Phân khúc không hợp lệ'
  if (!isNum(st.priceLevel) || (st.priceLevel as number) <= 0 || (st.priceLevel as number) > 100) return 'Mặt bằng giá không hợp lệ'
  if ((st.adsBudget as number) < 0 || (st.adsBudget as number) > cfg.ads.maxBudget) return 'Ngân sách quảng cáo không hợp lệ'
  if (typeof st.loyalty !== 'boolean') return 'Trường "loyalty" không hợp lệ'
  if (!isObj(st.delegation) || !Object.keys(cfg.delegates).every(k => typeof (st.delegation as Record<string, unknown>)[k] === 'boolean')) return 'Người làm thay không hợp lệ'
  const productIds = new Set(cfg.products[st.industry as IndustryId].map(p => p.id))
  if (!all(st.trends, t => isObj(t) && productIds.has(t.productId as string) && isNum(t.pct) && isInt(t.untilTurn) && isStr(t.label))) return 'Xu hướng thị trường không hợp lệ'
  if (!all(st.monthNotices, isStr)) return 'Tin trong tháng không hợp lệ'

  // Bộ luật đã chốt: đủ mọi khóa, đúng hình dạng, không có bản ghi hiệu lực sau ngày của bộ luật.
  if (!isStr(st.ruleSetId) || !/^vn@\d{4}-\d{2}$/.test(st.ruleSetId as string)) return 'Thiếu bộ quy định'
  const asOf = `${(st.ruleSetId as string).slice(3)}-01`
  const rules = st.rules as unknown[]
  if (!rules.every(r => isObj(r) && isStr(r.id) && isStr(r.key) && (isNum(r.value) || typeof r.value === 'boolean') && isStr(r.effectiveFrom)
    && typeof r.verified === 'boolean' && isObj(r.source) && isStr(r.source.title) && isStr(r.source.article) && isStr(r.source.url))) return 'Bộ quy định trong file lưu bị hỏng'
  const keys = new Set((rules as RuleRecord[]).map(r => r.key))
  if (!ALL_RULE_KEYS.every(k => keys.has(k)) || keys.size !== rules.length) return 'Bộ quy định trong file lưu thiếu hoặc thừa điều khoản'
  if ((rules as RuleRecord[]).some(r => r.effectiveFrom > asOf)) return 'Bộ quy định trong file lưu không khớp ngày áp dụng'

  const regionIds = new Set(cfg.regions.map(r => r.id))
  const deptIds = new Set(cfg.departments.map(d => d.id))
  const depts = st.depts as unknown[]
  if (!depts.every(d => deptIds.has(d as never)) || new Set(depts).size !== depts.length) return 'Danh sách phòng ban không hợp lệ'
  if (!cfg.departments.filter(d => d.unlockedAtStart).every(d => depts.includes(d.id))) return 'Thiếu phòng ban có sẵn từ đầu'

  const branches = st.branches as unknown[]
  if (branches.length === 0) return 'Ván chơi không có chi nhánh nào'
  for (const b of branches) {
    if (!isObj(b) || !isStr(b.id) || !isStr(b.name)) return 'Chi nhánh không hợp lệ'
    for (const k of BRANCH_INTS) if (!isInt(b[k]) || (b[k] as number) < 0) return `Chi nhánh ${String(b.id)}: "${k}" không hợp lệ`
    if ((b.quality as number) < 1 || (b.quality as number) > 5) return `Chi nhánh ${String(b.id)}: chất lượng phải từ 1 đến 5`
    if (!regionIds.has(b.regionId as string)) return `Chi nhánh ${String(b.id)}: khu vực không tồn tại`
    if (!isNum(b.location) || !isNum(b.service)) return `Chi nhánh ${String(b.id)}: chỉ số không hợp lệ`
    if (!isObj(b.permits) || !Object.values(b.permits).every(isInt)) return `Chi nhánh ${String(b.id)}: giấy phép không hợp lệ`
    for (const k of ['suspendedFrom', 'suspendedUntil']) if (b[k] !== null && !isInt(b[k])) return `Chi nhánh ${String(b.id)}: thời hạn đình chỉ không hợp lệ`
    if (!((b.supplier as string) in cfg.suppliers) || typeof b.delivery !== 'boolean') return `Chi nhánh ${String(b.id)}: nhà cung cấp hoặc kênh bán không hợp lệ`
    const menu = b.menu
    if (!Array.isArray(menu) || menu.length === 0 || menu.length > cfg.maxMenuItems[st.industry as IndustryId]) return `Chi nhánh ${String(b.id)}: danh mục không hợp lệ`
    if (!menu.every(m => isObj(m) && productIds.has(m.productId as string) && ITEM_INTS.every(k => isInt(m[k]) && (m[k] as number) >= 0) && (m.price as number) >= 1)) return `Chi nhánh ${String(b.id)}: món trong danh mục không hợp lệ`
    if (new Set(menu.map(m => (m as { productId: string }).productId)).size !== menu.length) return `Chi nhánh ${String(b.id)}: trùng món trong danh mục`
  }
  const branchIds = new Set(branches.map(b => (b as { id: string }).id))
  if (branchIds.size !== branches.length) return 'Trùng mã chi nhánh'

  // Tài sản: chỉ số giá dương, mỗi tài sản đúng loại, mặt bằng gắn với chi nhánh đang có hoặc bỏ trống, mỗi chi nhánh tối đa một mặt bằng.
  const isPrices = (p: unknown) => isObj(p) && ['property', 'land', 'gold'].every(k => isNum(p[k]) && (p[k] as number) > 0 && (p[k] as number) < 1000)
  if (!isPrices(st.assetPrices)) return 'Chỉ số giá tài sản không hợp lệ'
  if ((st.assetPriceHistory as unknown[]).length === 0 || !all(st.assetPriceHistory, h => isObj(h) && isInt(h.turn) && isPrices(h.prices))) return 'Lịch sử giá tài sản không hợp lệ'
  const assetIds = new Set<string>()
  const owned = new Set<string>()
  for (const a of st.assets as unknown[]) {
    if (!isObj(a) || !isStr(a.id) || assetIds.has(a.id as string)) return 'Tài sản không hợp lệ'
    assetIds.add(a.id as string)
    if (!['premises', 'land', 'gold', 'savings'].includes(a.kind as string)) return `Tài sản ${String(a.id)}: loại không hợp lệ`
    if (!isInt(a.qty) || (a.qty as number) < 1 || !isNum(a.unitBase) || (a.unitBase as number) <= 0 || !isInt(a.cost) || (a.cost as number) < 0 || !isInt(a.boughtTurn)) return `Tài sản ${String(a.id)}: số liệu không hợp lệ`
    if (a.listedTurn !== null && !isInt(a.listedTurn)) return `Tài sản ${String(a.id)}: ngày rao bán không hợp lệ`
    if (a.kind === 'savings' ? !isInt(a.maturityTurn) : a.maturityTurn !== null) return `Tài sản ${String(a.id)}: kỳ hạn không hợp lệ`
    if (a.kind === 'premises') {
      if (!regionIds.has(a.regionId as string)) return `Tài sản ${String(a.id)}: khu vực không tồn tại`
      if (a.branchId !== null) {
        if (!branchIds.has(a.branchId as string) || owned.has(a.branchId as string)) return `Tài sản ${String(a.id)}: chi nhánh không hợp lệ`
        owned.add(a.branchId as string)
      }
    } else if (a.branchId !== null || a.regionId !== null) return `Tài sản ${String(a.id)}: không gắn với chi nhánh được`
  }

  for (const k of ['loans', 'receivables', 'payables', 'taxes'] as const)
    for (const x of st[k] as unknown[]) if (!isObj(x) || !isStr(x.id) || !Object.entries(x).every(([f, v]) => typeof v !== 'number' || isInt(v) || f === 'ratePctYear')) return `Dữ liệu "${k}" không hợp lệ`
  for (const l of st.loans as Record<string, unknown>[])
    if (!['principal', 'balance', 'termMonths', 'startTurn', 'missedInRow'].every(k => isInt(l[k])) || !isNum(l.ratePctYear) || (l.termMonths as number) <= 0) return 'Khoản vay không hợp lệ'
  for (const x of [...(st.receivables as Record<string, unknown>[]), ...(st.payables as Record<string, unknown>[])])
    if (!isInt(x.amount) || !isInt(x.dueTurn)) return 'Công nợ không hợp lệ'
  for (const x of st.taxes as Record<string, unknown>[])
    if (!['amount', 'fileByTurn', 'paid', 'lateInterest'].every(k => isInt(x[k])) || !isStr(x.label) || !isStr(x.periodLabel) || typeof x.filed !== 'boolean' || typeof x.lateFined !== 'boolean') return 'Khoản thuế không hợp lệ'

  for (const t of st.tasks as unknown[]) {
    if (!isObj(t) || !isStr(t.id) || !isStr(t.templateId) || !isStr(t.title) || !isStr(t.icon) || !deptIds.has(t.dept as never)) return 'Việc trong tháng không hợp lệ'
    if (!['createdTurn', 'dueTurn', 'cost'].every(k => isInt(t[k])) || (t.cost as number) < 0 || typeof t.carriedOver !== 'boolean') return 'Việc trong tháng không hợp lệ'
    if (t.branchId !== null && !branchIds.has(t.branchId as string)) return 'Việc gắn với chi nhánh không tồn tại'
    if (t.ruleKey !== undefined && !keys.has(t.ruleKey as never)) return 'Việc dẫn điều khoản không có trong bộ quy định'
    if (!Array.isArray(t.expire) || !t.expire.every(isObj)) return 'Việc trong tháng không hợp lệ'
    if (!Array.isArray(t.choices) || t.choices.length === 0 || !t.choices.every(c => isObj(c) && isStr(c.id) && isStr(c.label) && isInt(c.cashCost) && (c.cashCost as number) >= 0 && Array.isArray(c.effects) && c.effects.every(isObj)))
      return 'Lựa chọn của việc không hợp lệ'
  }
  if (!all(st.modifiers, m => isObj(m) && MODIFIER_KINDS.includes(m.kind as string) && isNum(m.pct) && isInt(m.untilTurn) && isStr(m.label) && (m.branchId === null || branchIds.has(m.branchId as string)))) return 'Hiệu ứng đang áp dụng không hợp lệ'
  if (!all(st.monthEvents, isStr)) return 'Sự kiện tháng không hợp lệ'
  if (!all(st.decisions, d => isObj(d) && isInt(d.turn) && isStr(d.label) && isInt(d.cashImpact))) return 'Nhật ký quyết định không hợp lệ'
  if (!all(st.violations, v => isObj(v) && isInt(v.turn) && isStr(v.reason))) return 'Danh sách vi phạm không hợp lệ'
  if (!all(st.pendingFines, v => isObj(v) && isInt(v.amount) && isStr(v.reason))) return 'Danh sách tiền phạt không hợp lệ'

  for (const c of st.competitors as unknown[]) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.name) || !regionIds.has(c.regionId as string) || !((c.strategy as string) in cfg.strategies)) return 'Đối thủ không hợp lệ'
    const f = c.factors
    if (!isObj(f) || !['price', 'refPrice', 'quality', 'location', 'awareness', 'service', 'perk'].every(k => isNum(f[k]))) return `Đối thủ ${String(c.id)}: chỉ số không hợp lệ`
    if (!['unitCost', 'fixedCost', 'cash', 'lastCustomers'].every(k => isInt(c[k])) || !isNum(c.scale) || typeof c.active !== 'boolean' || !all(c.history, isStatement)) return `Đối thủ ${String(c.id)}: dữ liệu không hợp lệ`
  }

  const history = st.history as unknown[]
  // Đang chơi: đã quyết toán các tháng trước lượt hiện tại. Đã kết thúc: thêm cả tháng cuối.
  if (history.length !== turn + (status.kind === 'playing' ? 0 : 1)) return 'Lịch sử các tháng không khớp với lượt hiện tại'
  for (const h of history) {
    if (!isObj(h) || !isInt(h.turn) || !isDate(h.date) || !isStr(h.ruleSetId) || !isStatement(h.total)) return 'Lịch sử các tháng không hợp lệ'
    if (!isObj(h.byBranch) || !Object.values(h.byBranch).every(isStatement)) return 'Lịch sử các tháng không hợp lệ'
    if (!['cashEnd', 'inventory', 'receivables', 'debt', 'customers', 'penalties'].every(k => isInt(h[k])) || !isNum(h.customerShare) || typeof h.loanMissed !== 'boolean' || !all(h.events, isStr)) return 'Lịch sử các tháng không hợp lệ'
    if (!all(h.notices, isStr) || !isObj(h.byItem) || !Object.values(h.byItem).every(xs => all(xs, x => isObj(x) && isStr(x.productId) && ['units', 'revenue', 'cogs', 'lostUnits'].every(k => isInt(x[k])))))
      return 'Lịch sử các tháng không hợp lệ'
    if (!isObj(h.channels) || !CHANNEL_KEYS.every(k => isInt((h.channels as Record<string, unknown>)[k])) || !isNum(h.channels.spanPenalty)) return 'Lịch sử các tháng không hợp lệ'
  }
  return null
}

export function deserialize(text: string, cfg: GameConfig = defaultConfig): R {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return bad('File lưu không đọc được (không phải JSON)') }
  if (!isObj(raw) || raw.app !== SAVE_APP) return bad('Đây không phải file lưu của Start-up')
  if (!isInt(raw.version) || (raw.version as number) < 1) return bad('File lưu không có số phiên bản hợp lệ')
  let version = raw.version as number
  if (version > SAVE_VERSION) return bad('File lưu được tạo bởi phiên bản game mới hơn')
  let state: unknown = raw.state
  while (version < SAVE_VERSION) {
    const m = migrations[version]
    if (!m) return bad(`Không chuyển đổi được file lưu phiên bản ${version}`)
    try { state = m(state) } catch { return bad(`Không chuyển đổi được file lưu phiên bản ${version}`) }
    version++
  }
  const why = validate(state, cfg)
  if (why) return bad(`File lưu bị hỏng: ${why}`)
  // Chạy thử một tháng trên bản sao: dữ liệu qua được kiểm tra nhưng vẫn làm mô phỏng lỗi thì cũng từ chối.
  const s = state as GameState
  try {
    const next = endTurn(s, cfg)
    const last = next.history.at(-1)
    if (!Number.isSafeInteger(next.cash) || (last !== undefined && !isStatement(last.total)))
      return bad('File lưu bị hỏng: dữ liệu làm sai phép tính tiền')
  } catch {
    return bad('File lưu bị hỏng: dữ liệu không chạy được')
  }
  return { ok: true, state: s }
}
