import type { GameConfig } from './config'
import type { Branch, Competitor, GameState, MonthRecord, Payable, Receivable, Statement, TaxDue } from './types'
import { currentDate } from './types'
import type { RuleSet } from './rules/rules'
import { companyTax, householdQuarterTax } from './rules/rules'
import { mulPct, mulReal } from './money'
import { qualityScore, unitCostAt } from './newGame'
import { attraction, regionDemand, splitCustomers } from './market'

export const emptyStatement = (): Statement => ({ revenue: 0, cogs: 0, opex: 0, interest: 0, taxExpense: 0, profit: 0, cashIn: 0, cashOut: 0, netCash: 0 })

export function finalize(st: Statement): Statement {
  const profit = st.revenue - st.cogs - st.opex - st.interest - st.taxExpense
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

/** Chia khách cho chi nhánh của người chơi và đối thủ ở từng khu vực. */
export function allocateCustomers(s: GameState, cfg: GameConfig): { branch: Record<string, number>; competitor: Record<string, number>; demandWherePresent: number } {
  const w = cfg.attractionWeights
  const ref = cfg.industries[s.industry].refPrice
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
      ...active.map(b => attraction({ price: b.price, refPrice: ref, quality: qualityScore(b.quality), location: b.location, awareness: s.awareness, service: b.service, perk: branchPerk(s, b, cfg) }, w)),
      ...cs.map(c => attraction(c.factors, w) * c.scale * boost),
    ]
    const split = splitCustomers(demand, att)
    active.forEach((b, i) => { branch[b.id] = split[i] })
    cs.forEach((c, i) => { competitor[c.id] = split[active.length + i] })
  }
  return { branch, competitor, demandWherePresent }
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
  const alloc = allocateCustomers(s0, cfg)
  const byBranch: Record<string, Statement> = {}
  const receivables: Receivable[] = [...s0.receivables]
  const payables: Payable[] = []
  let customers = 0

  const branches: Branch[] = s0.branches.map(b0 => {
    const st = emptyStatement()
    const b = { ...b0 }
    const c = alloc.branch[b.id] ?? 0
    customers += c
    const unit = mulReal(unitCostAt(cfg, s0.industry, b.quality), cogsMult)
    let sold = c
    let purchase = 0
    if (ind.perishable) {
      st.cogs = sold * unit
      purchase = st.cogs
    } else {
      sold = Math.min(c, b.stockUnits)
      st.cogs = sold === b.stockUnits ? b.stockValue : Math.round((b.stockValue * sold) / Math.max(1, b.stockUnits))
      b.stockUnits -= sold
      b.stockValue -= st.cogs
      if (b.restockTarget > b.stockUnits && !isSuspended(b, t)) {
        const units = b.restockTarget - b.stockUnits
        purchase = units * unit
        b.stockUnits += units
        b.stockValue += purchase
      }
    }
    st.revenue = sold * b.price
    const onCredit = mulPct(st.revenue, ind.creditShareBp)
    if (onCredit > 0) receivables.push({ id: id('r'), amount: onCredit, dueTurn: t + ind.creditMonths })
    st.cashIn = st.revenue - onCredit
    if (credit && purchase > 0) payables.push({ id: id('p'), amount: purchase, dueTurn: t + 1 })
    else st.cashOut += purchase
    st.opex = b.rent + b.staff * b.wage + b.utilities
    st.cashOut += st.opex
    const p = ind.perk
    b.qualityStreak = p.kind === 'loyalty' && b.quality >= p.minQuality ? b.qualityStreak + 1 : 0
    cash += st.cashIn - st.cashOut
    byBranch[b.id] = st
    return b
  })

  // Trụ sở: các khoản không gắn với một chi nhánh.
  const hq = emptyStatement()
  const f = s0.monthFlows
  // Các khoản đã chi, thu trong tháng (tiền mặt đã thay đổi lúc thực hiện).
  hq.opex += f.spend + f.discounts + f.lateInterest
  hq.cashOut += f.spend + f.capex + f.repaid + f.discounts
  hq.cashIn += f.collected + f.loanIn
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
      const profitBeforeTax = qPast.revenue - qPast.cogs - qPast.opex - qPast.interest + opsProfit.revenue - opsProfit.cogs - opsProfit.opex - opsProfit.interest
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
    inventory: branches.reduce((a, b) => a + b.stockValue, 0),
    receivables: keptReceivables.reduce((a, r) => a + r.amount, 0),
    debt: loans.reduce((a, l) => a + l.balance, 0),
    customers,
    customerShare: alloc.demandWherePresent > 0 ? customers / alloc.demandWherePresent : 0,
    penalties,
    loanMissed,
    events: s0.monthEvents,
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
    awareness: Math.round(cfg.awareness.start + (s0.awareness - cfg.awareness.start) * cfg.awareness.decay),
    history: [...s0.history, record],
  }
}

