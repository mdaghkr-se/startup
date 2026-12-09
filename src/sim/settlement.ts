import type { GameConfig } from './config'
import type { Branch, ChannelStats, Competitor, GameState, ItemStat, MonthRecord, Payable, Receivable, Statement, TaxDue, Vnd } from './types'
import { branchStockValue, currentDate } from './types'
import type { ProductConfig } from './config/products'
import { itemUnitCost, itemWeights, priceIndex, menuFit, productOf } from './catalog'
import type { RuleSet } from './rules/rules'
import { companyTax, householdQuarterTax } from './rules/rules'
import { mulPct } from './money'
import { qualityScore } from './newGame'
import { attraction, regionDemand, splitCustomers } from './market'

export const emptyStatement = (): Statement => ({ revenue: 0, cogs: 0, opex: 0, interest: 0, taxExpense: 0, otherIncome: 0, profit: 0, cashIn: 0, cashOut: 0, netCash: 0 })

export function finalize(st: Statement): Statement {
  const profit = st.revenue + st.otherIncome - st.cogs - st.opex - st.interest - st.taxExpense
  return { ...st, profit, netCash: st.cashIn - st.cashOut }
}

export function sumStatements(xs: Statement[]): Statement {
  const out = emptyStatement()
  for (const x of xs) for (const k of Object.keys(out) as (keyof Statement)[]) out[k] += x[k]
  return out
}

export function isSuspended(b: Branch, turn: number): boolean {
  return b.suspendedUntil !== null && turn < b.suspendedUntil && turn >= (b.suspendedFrom ?? 0)
}

function modMult(s: GameState, kind: 'cogsPct' | 'competitorBoost'): number {
  return s.modifiers.filter(m => m.kind === kind && m.untilTurn >= s.turn).reduce((a, m) => a * (1 + m.pct / 100), 1)
}

export function branchPerk(s: GameState, b: Branch, cfg: GameConfig): number {
  const p = cfg.industries[s.industry].perk
  return p.kind === 'loyalty' && b.quality >= p.minQuality && b.qualityStreak >= p.streak ? p.bonus : 0
}

/** Số chi nhánh quản lý tốt được: nền + phòng Nhân sự + Quản lý vận hành + phòng Kho vận. */
export function spanLimit(s: GameState, cfg: GameConfig): number {
  const sp = cfg.expansion.span
  return sp.base + (s.depts.includes('hr') ? sp.hrDept : 0) + (s.delegation.operations ? sp.operationsDelegate : 0) + (s.depts.includes('logistics') ? sp.logisticsDept : 0)
}

/** Phần sức hút mất đi khi có nhiều chi nhánh hơn sức quản lý. */
export function spanPenalty(s: GameState, cfg: GameConfig): number {
  const over = Math.max(0, s.branches.length - spanLimit(s, cfg))
  return Math.min(cfg.expansion.maxSpanPenalty, over * cfg.expansion.spanPenaltyPerBranch)
}

/** Độ nhận biết cộng thêm trong tháng nhờ quảng cáo: tỷ lệ với căn bậc hai ngân sách (triệu đồng). */
export function adsAwarenessGain(s: GameState, cfg: GameConfig): number {
  if (s.adsBudget <= 0) return 0
  const mult = s.depts.includes('marketing') ? cfg.ads.marketingDeptMult : 1
  return cfg.ads.awarenessPerSqrtMillion * Math.sqrt(s.adsBudget / 1_000_000) * mult
}

/** Chi phí trụ sở tăng nhanh hơn số chi nhánh: hệ số × (số chi nhánh − 1)^1,5. */
export function hqOverhead(s: GameState, cfg: GameConfig): Vnd {
  const n = Math.max(0, s.branches.length - 1)
  return Math.round(cfg.expansion.overheadPerBranch * Math.pow(n, cfg.expansion.overheadExponent))
}

/** Phí người làm thay mỗi tháng. Công ty đã trả phí kế toán nên dịch vụ kế toán không tính thêm. */
export function delegationCost(s: GameState, cfg: GameConfig): Vnd {
  let c = 0
  if (s.delegation.accounting && s.legalForm === 'household') c += cfg.delegates.accounting.monthly
  if (s.delegation.operations) c += cfg.delegates.operations.monthly
  return c
}

/** Chi phí cố định mỗi tháng (ước tính, dùng cho cảnh báo tiền mặt). */
export function monthlyFixedCost(s: GameState, cfg: GameConfig): Vnd {
  const branches = s.branches.reduce((a, b) => a + b.rent + b.staff * b.wage + b.utilities + b.managerWage, 0)
  const loans = s.loans.reduce((a, l) => a + Math.round((l.balance * l.ratePctYear) / 100 / 12) + Math.min(l.balance, Math.ceil(l.principal / l.termMonths)), 0)
  const accounting = s.legalForm === 'household' ? 0 : cfg.legalForms.companyAccountingMonthly
  return branches + loans + accounting + hqOverhead(s, cfg) + delegationCost(s, cfg) + s.adsBudget + (s.loyalty ? cfg.loyalty.costPerBranch * s.branches.length : 0)
}

function attractionWeights(s: GameState, cfg: GameConfig): GameConfig['attractionWeights'] {
  const seg = cfg.segments[s.segment]
  return { ...cfg.attractionWeights, price: seg.priceWeight, quality: seg.qualityWeight }
}

/** Sức hút của một chi nhánh: điểm giá theo giá bình quân của danh mục, chất lượng (cả nhà cung cấp), và mức hợp thị hiếu của danh mục. */
export function branchAttraction(s: GameState, b: Branch, cfg: GameConfig, awareness = s.awareness): number {
  if (b.menu.length === 0) return 0
  const month = currentDate(s).month
  const pi = priceIndex(s, cfg, b, month)
  const quality = Math.max(1, Math.min(100, qualityScore(b.quality) + cfg.suppliers[b.supplier].qualityBonus))
  const perk = branchPerk(s, b, cfg) + (s.loyalty ? cfg.loyalty.bonus : 0)
  const a = attraction({ price: pi.price, refPrice: pi.ref, quality, location: b.location, awareness, service: b.service, perk }, attractionWeights(s, cfg))
  return a * (0.5 + 0.5 * menuFit(s, cfg, b, month)) * (1 - spanPenalty(s, cfg))
}

/** Chia khách cho chi nhánh của người chơi và đối thủ ở từng khu vực. */
export function allocateCustomers(s: GameState, cfg: GameConfig, awareness = s.awareness): { branch: Record<string, number>; competitor: Record<string, number>; demandWherePresent: number } {
  const w = attractionWeights(s, cfg)
  const boost = modMult(s, 'competitorBoost')
  const branch: Record<string, number> = {}
  const competitor: Record<string, number> = {}
  let demandWherePresent = 0
  for (const region of cfg.regions) {
    const bs = s.branches.filter(b => b.regionId === region.id)
    const cs = s.competitors.filter(c => c.active && c.regionId === region.id)
    for (const b of bs) branch[b.id] = 0
    const active = bs.filter(b => !isSuspended(b, s.turn))
    if (active.length + cs.length === 0) continue
    const demand = regionDemand(s, region.id, cfg)
    if (bs.length) demandWherePresent += demand
    const att = [
      ...active.map(b => branchAttraction(s, b, cfg, awareness)),
      ...cs.map(c => attraction(c.factors, w) * c.scale * boost),
    ]
    const split = splitCustomers(demand, att)
    active.forEach((b, i) => { branch[b.id] = split[i] })
    cs.forEach((c, i) => { competitor[c.id] = split[active.length + i] })
  }
  return { branch, competitor, demandWherePresent }
}

/** Phần hàng nhà cung cấp giao được trong tháng (1 = đủ). */
export function supplyMult(s: GameState, branchId: string): number {
  return s.modifiers.filter(m => m.kind === 'supplyPct' && m.untilTurn >= s.turn && (m.branchId === null || m.branchId === branchId))
    .reduce((a, m) => a * (1 + m.pct / 100), 1)
}

/** Tỷ lệ hao hụt nguyên liệu của quán ăn: nền 3%, cộng 1,5% cho mỗi món quá 4 món, cộng hao hụt riêng của món và nhà cung cấp. */
export function wasteRate(b: Branch, p: ProductConfig, cfg: GameConfig): number {
  return Math.max(0, 0.03 + 0.015 * Math.max(0, b.menu.length - 4) + ((p.wasteBp ?? 0) + cfg.suppliers[b.supplier].wasteBp) / 10000)
}

const quarterEnd = (month: number, every: number) => month % every === 0

/**
 * Quyết toán cuối tháng, theo thứ tự: chia khách; doanh thu (phần bán chịu thành công nợ); thu công nợ đến hạn;
 * giá vốn và nhập hàng; chi phí; trả nợ vay; ghi và nộp thuế. Lợi nhuận tính dồn tích, tiền mặt tính theo tiền thực chi thu.
 */
export function settleMonth(s0: GameState, cfg: GameConfig, rules: RuleSet): GameState {
  const ind = cfg.industries[s0.industry]
  const date = currentDate(s0)
  const t = s0.turn
  let nextId = s0.nextId
  const id = (p: string) => `${p}${nextId++}`
  let cash = s0.cash
  const cogsMult = modMult(s0, 'cogsPct')
  const credit = s0.supplierCreditUntil >= t
  const gain = adsAwarenessGain(s0, cfg)
  const awareness = Math.min(100, s0.awareness + gain)
  const alloc = allocateCustomers(s0, cfg, awareness)
  // Khách nhờ quảng cáo: so với khi độ nhận biết chỉ ở mức nền (quảng cáo là nguồn duy nhất đẩy độ nhận biết lên trên mức nền).
  let adsCustomers = 0
  if (awareness > cfg.awareness.start) {
    const without = allocateCustomers(s0, cfg, cfg.awareness.start)
    adsCustomers = Object.keys(alloc.branch).reduce((a, k) => a + Math.max(0, alloc.branch[k] - (without.branch[k] ?? 0)), 0)
  }
  const online = cfg.online[s0.industry]
  const rainy = online.rainMonths.includes(date.month)
  const byBranch: Record<string, Statement> = {}
  const byItem: Record<string, ItemStat[]> = {}
  const receivables: Receivable[] = [...s0.receivables]
  const payables: Payable[] = []
  let customers = 0
  let onlineOrders = 0
  let onlineCommission = 0
  let managerWages = 0
  const loyaltyPerBranch = s0.loyalty ? cfg.loyalty.costPerBranch : 0

  const branches: Branch[] = s0.branches.map(b0 => {
    const st = emptyStatement()
    const b: Branch = { ...b0, menu: b0.menu.map(m => ({ ...m })) }
    const suspended = isSuspended(b, t)
    const dine = alloc.branch[b.id] ?? 0
    const web = b.delivery && !suspended ? Math.round(dine * online.extraShare * (rainy ? online.rainBoost : 1)) : 0
    const wanted = dine + web
    const supply = supplyMult(s0, b.id)
    const split = splitCustomers(wanted, b.menu.length ? itemWeights(s0, cfg, b, date.month) : [])
    let purchase = 0
    let sold = 0
    const stats: ItemStat[] = b.menu.map((m, i) => {
      const p = productOf(cfg, s0.industry, m.productId)
      const unit = itemUnitCost(cfg, s0, b, p, cogsMult)
      const demand = split[i] ?? 0
      const avail = Math.round(demand * supply)
      let units = avail
      let cogs = 0
      if (ind.perishable) {
        cogs = Math.round(units * unit * (1 + wasteRate(b, p, cfg)))
        purchase += cogs
      } else {
        units = Math.min(avail, m.stockUnits)
        cogs = units === m.stockUnits ? m.stockValue : Math.round((m.stockValue * units) / Math.max(1, m.stockUnits))
        m.stockUnits -= units
        m.stockValue -= cogs
        // Hàng hỏng, hết hạn hoặc phải giảm giá trên phần còn tồn.
        const spoilBp = Math.max(0, (p.spoilBp ?? 0) + cfg.suppliers[b.supplier].wasteBp)
        const spoiled = Math.round((m.stockValue * spoilBp) / 10000)
        if (spoiled > 0 && m.stockUnits > 0) {
          const lostUnits = Math.round((m.stockUnits * spoiled) / Math.max(1, m.stockValue))
          m.stockUnits = Math.max(0, m.stockUnits - lostUnits)
          m.stockValue -= spoiled
          cogs += spoiled
        }
        if (m.restockTarget > m.stockUnits && !suspended) {
          const add = (m.restockTarget - m.stockUnits) * unit
          purchase += add
          m.stockValue += add
          m.stockUnits = m.restockTarget
        }
      }
      sold += units
      const revenue = units * m.price
      return { productId: m.productId, units, revenue, cogs, lostUnits: demand - units }
    })
    customers += sold
    st.revenue = stats.reduce((a, x) => a + x.revenue, 0)
    st.cogs = stats.reduce((a, x) => a + x.cogs, 0)
    const webShare = wanted > 0 ? web / wanted : 0
    const commission = Math.round(st.revenue * webShare * online.commissionBp / 10000)
    const packaging = Math.round(st.revenue * webShare * online.packagingBp / 10000)
    onlineOrders += Math.round(sold * webShare)
    onlineCommission += commission
    managerWages += b.managerWage
    const onCredit = mulPct(st.revenue, ind.creditShareBp)
    if (onCredit > 0) receivables.push({ id: id('r'), amount: onCredit, dueTurn: t + ind.creditMonths })
    st.cashIn = st.revenue - onCredit
    if (credit && purchase > 0) payables.push({ id: id('p'), amount: purchase, dueTurn: t + 1 })
    else st.cashOut += purchase
    st.opex = b.rent + b.staff * b.wage + b.utilities + b.managerWage + commission + packaging + loyaltyPerBranch
    st.cashOut += st.opex
    const pk = ind.perk
    b.qualityStreak = pk.kind === 'loyalty' && b.quality >= pk.minQuality ? b.qualityStreak + 1 : 0
    cash += st.cashIn - st.cashOut
    byBranch[b.id] = st
    byItem[b.id] = stats
    return b
  })

  // Trụ sở: các khoản không gắn với một chi nhánh.
  const hq = emptyStatement()
  const f = s0.monthFlows
  // Các khoản đã chi, thu trong tháng (tiền mặt đã thay đổi lúc thực hiện).
  hq.opex += f.spend + f.discounts + f.lateInterest + f.writeOff
  hq.cashOut += f.spend + f.capex + f.repaid + f.discounts
  hq.cashIn += f.collected + f.loanIn + f.assetIn
  hq.otherIncome += f.assetGain
  // Quảng cáo, người làm thay, chi phí trụ sở theo quy mô.
  const overhead = hqOverhead(s0, cfg)
  const delegation = delegationCost(s0, cfg)
  const hqRunning = s0.adsBudget + overhead + delegation
  hq.opex += hqRunning
  hq.cashOut += hqRunning
  cash -= hqRunning
  // Chi phí phòng ban mở thêm và kế toán của công ty.
  const deptCost = cfg.departments.filter(d => !d.unlockedAtStart && s0.depts.includes(d.id)).reduce((a, d) => a + (d.unlock?.monthly ?? 0), 0)
  const accounting = s0.legalForm === 'household' ? 0 : cfg.legalForms.companyAccountingMonthly
  hq.opex += deptCost + accounting
  hq.cashOut += deptCost + accounting
  cash -= deptCost + accounting
  // Tiền phạt.
  const penalties = s0.pendingFines.reduce((a, x) => a + x.amount, 0)
  hq.opex += penalties
  hq.cashOut += penalties
  cash -= penalties
  // Công nợ phải thu đến hạn.
  const keptReceivables: Receivable[] = []
  for (const r of receivables) {
    if (r.dueTurn <= t) { hq.cashIn += r.amount; cash += r.amount } else keptReceivables.push(r)
  }
  // Công nợ phải trả đến hạn.
  for (const p of s0.payables) {
    if (p.dueTurn <= t) { hq.cashOut += p.amount; cash -= p.amount } else payables.push(p)
  }
  // Nợ vay: lãi trên dư nợ, gốc trả đều; không đủ tiền thì lỡ hạn, lãi nhập vào gốc.
  let loanMissed = false
  const loans = s0.loans.map(l0 => {
    const l = { ...l0 }
    const interest = Math.round((l.balance * l.ratePctYear) / 100 / 12)
    const principal = Math.min(l.balance, Math.ceil(l.principal / l.termMonths))
    hq.interest += interest
    if (cash >= interest + principal) {
      cash -= interest + principal
      hq.cashOut += interest + principal
      l.balance -= principal
      l.missedInRow = 0
    } else {
      l.balance += interest
      l.missedInRow += 1
      loanMissed = true
    }
    return l
  }).filter(l => l.balance > 0)

  // Thuế: nộp các khoản đến hạn nếu đủ tiền.
  const taxes: TaxDue[] = s0.taxes.map(x => {
    const owed = x.amount + x.lateInterest - x.paid
    if (x.fileByTurn <= t && owed > 0 && cash >= owed) {
      cash -= owed
      hq.cashOut += owed
      return { ...x, paid: x.paid + owed }
    }
    return x
  }).filter(x => !(x.filed && x.amount + x.lateInterest - x.paid <= 0))

  // Ghi nhận thuế cuối kỳ.
  const monthRevenue = Object.values(byBranch).reduce((a, x) => a + x.revenue, 0)
  const sameYear = s0.history.filter(h => h.date.year === date.year)
  const ytd = sameYear.reduce((a, h) => a + h.total.revenue, 0) + monthRevenue
  const every = rules.get('household.filing_months').value as number
  if (quarterEnd(date.month, every)) {
    const qMonths = sameYear.filter(h => h.date.month > date.month - every)
    const qRevenue = qMonths.reduce((a, h) => a + h.total.revenue, 0) + monthRevenue
    let amount = 0
    let label = ''
    if (s0.legalForm === 'household') {
      const tx = householdQuarterTax(ytd - qRevenue, qRevenue, s0.industry, rules)
      amount = tx.vat + tx.pit
      label = 'Thuế GTGT và TNCN'
    } else {
      const opsProfit = sumStatements([...Object.values(byBranch), hq])
      const qPast = sumStatements(qMonths.map(h => h.total))
      const profitBeforeTax = qPast.revenue + qPast.otherIncome - qPast.cogs - qPast.opex - qPast.interest + opsProfit.revenue + opsProfit.otherIncome - opsProfit.cogs - opsProfit.opex - opsProfit.interest
      const trailing = s0.history.slice(-11).reduce((a, h) => a + h.total.revenue, 0) + monthRevenue
      const valueAdded = qRevenue - qPast.cogs - Object.values(byBranch).reduce((a, x) => a + x.cogs, 0)
      amount = companyTax(profitBeforeTax, trailing, rules) + Math.max(0, mulPct(valueAdded, rules.get('company.vat_rate').value as number))
      label = 'Thuế TNDN và GTGT'
    }
    if (amount > 0) {
      hq.taxExpense += amount
      const q = Math.ceil(date.month / every)
      taxes.push({ id: id('x'), label, amount, periodLabel: `Quý ${q}/${date.year}`, fileByTurn: t + 1, filed: false, paid: 0, lateInterest: 0, lateFined: false })
    }
  }

  byBranch.hq = hq
  for (const k of Object.keys(byBranch)) byBranch[k] = finalize(byBranch[k])
  const total = finalize(sumStatements(Object.values(byBranch)))
  const competitors: Competitor[] = s0.competitors.map(c => ({ ...c, lastCustomers: alloc.competitor[c.id] ?? 0 }))
  const record: MonthRecord = {
    turn: t,
    date,
    ruleSetId: s0.ruleSetId,
    byBranch,
    total,
    cashEnd: cash,
    inventory: branches.reduce((a, b) => a + branchStockValue(b), 0),
    receivables: keptReceivables.reduce((a, r) => a + r.amount, 0),
    debt: loans.reduce((a, l) => a + l.balance, 0),
    customers,
    customerShare: alloc.demandWherePresent > 0 ? customers / alloc.demandWherePresent : 0,
    penalties,
    loanMissed,
    events: s0.monthEvents,
    notices: s0.monthNotices,
    byItem,
    channels: {
      adsSpend: s0.adsBudget, adsCustomers, onlineOrders, onlineCommission,
      loyaltyCost: loyaltyPerBranch * s0.branches.length, delegationCost: delegation, overhead, managerWages,
      spanPenalty: spanPenalty(s0, cfg),
    } satisfies ChannelStats,
  }
  return {
    ...s0,
    nextId,
    cash,
    branches,
    loans,
    receivables: keptReceivables,
    payables,
    taxes,
    competitors,
    pendingFines: [],
    ytdRevenue: ytd,
    awareness: Math.round(cfg.awareness.start + (awareness - cfg.awareness.start) * cfg.awareness.decay),
    history: [...s0.history, record],
  }
}

