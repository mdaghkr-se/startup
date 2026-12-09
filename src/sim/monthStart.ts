import { assetMonth, premisesOf } from './assets'
import type { GameConfig } from './config'
import type { TaskTemplate } from './config/tasks'
import type { DelegateId, GameState, Task } from './types'
import { currentDate, emptyFlows } from './types'
import { rngFromState, type Rng } from './rng'
import { applyEffects, einvoiceRequired } from './effects'
import { rulesOf } from './rules/rules'
import { mulReal } from './money'

export function capacityFor(s: GameState, cfg: GameConfig): number {
  const start = cfg.departments.filter(d => d.unlockedAtStart).length
  return cfg.capacity.base + cfg.capacity.perExtraDept * Math.max(0, s.depts.length - start)
}

function eligible(t: TaskTemplate, s: GameState): boolean {
  return !t.system && (!t.industries || t.industries.includes(s.industry))
}

function weightedPick<T extends { weight: number }>(xs: T[], rng: Rng): T | null {
  const total = xs.reduce((a, x) => a + x.weight, 0)
  if (total <= 0) return null
  let r = rng.next() * total
  for (const x of xs) { r -= x.weight; if (r < 0) return x }
  return xs[xs.length - 1]
}

function makeTask(s: GameState, tpl: TaskTemplate, branchId: string | null, dueTurn?: number): [Task, GameState] {
  const id = `t${s.nextId}`
  const branch = branchId ? s.branches.find(b => b.id === branchId) : null
  const task: Task = {
    id, templateId: tpl.id, dept: tpl.dept,
    title: branch && s.branches.length > 1 ? `${tpl.title} (${branch.name})` : tpl.title,
    icon: tpl.icon, branchId, createdTurn: s.turn, dueTurn: dueTurn ?? s.turn + tpl.dueIn,
    cost: tpl.cost, choices: tpl.choices, expire: tpl.expire, carriedOver: false,
    // Kê khai thuế của công ty dẫn nguồn luật thuế doanh nghiệp, không dẫn quy định của hộ kinh doanh.
    ruleKey: tpl.id === 'tax_filing' && s.legalForm !== 'household' ? 'company.cit_rate' : tpl.ruleKey,
  }
  return [task, { ...s, nextId: s.nextId + 1, lastTaskTurn: { ...s.lastTaskTurn, [`${tpl.id}:${branchId ?? ''}`]: s.turn } }]
}

function addTask(s: GameState, tpl: TaskTemplate | undefined, branchId: string | null, dueTurn?: number): GameState {
  if (!tpl) return s
  const [task, s2] = makeTask(s, tpl, branchId, dueTurn)
  return { ...s2, tasks: [...s2.tasks, task] }
}

/** Việc do luật hoặc tình trạng doanh nghiệp sinh ra. */
function systemTasks(s: GameState, cfg: GameConfig): GameState {
  const tpl = (id: string) => cfg.taskTemplates.find(t => t.id === id)
  const open = (id: string, branchId: string | null = null) => s.tasks.some(t => t.templateId === id && (branchId === null || t.branchId === branchId))
  let out = s
  const unfiled = s.taxes.filter(x => !x.filed).length
  const filingTasks = s.tasks.filter(t => t.templateId === 'tax_filing').length
  for (let i = filingTasks; i < unfiled; i++) {
    const tax = s.taxes.filter(x => !x.filed)[i]
    out = addTask(out, tpl('tax_filing'), null, Math.max(s.turn, tax.fileByTurn))
  }
  const rules = rulesOf(s)
  const date = currentDate(s)
  if (s.legalForm === 'household' && s.turn > 0 && date.month === (rules.get('household.revenue_notice_month').value as number)
      && (s.revenueNotifiedYear ?? 0) < date.year - 1 && !open('revenue_notice')) {
    out = addTask(out, tpl('revenue_notice'), null)
  }
  if (s.industry === 'restaurant') {
    for (const b of s.branches) {
      const exp = b.permits.food_safety ?? s.turn
      if (exp - s.turn <= 2 && !open('food_permit', b.id)) out = addTask(out, tpl('food_permit'), b.id, Math.max(s.turn, exp - 1))
    }
  }
  if (!s.einvoice && einvoiceRequired(s) && !open('einvoice_register')) out = addTask(out, tpl('einvoice_register'), null)
  for (const b of s.branches) {
    if (!premisesOf(s, b.id) && b.leaseEndTurn - s.turn <= 2 && !open('lease_renewal', b.id)) out = addTask(out, tpl('lease_renewal'), b.id, Math.max(s.turn, b.leaseEndTurn - 1))
  }
  return out
}

function randomTasks(s: GameState, cfg: GameConfig, rng: Rng): GameState {
  let out = s
  for (const dept of s.depts) {
    const pool = cfg.taskTemplates.filter(t => t.dept === dept && eligible(t, s) && !out.tasks.some(x => x.templateId === t.id))
    const tpl = weightedPick(pool, rng)
    if (!tpl) continue
    const branchId = tpl.needsBranch ? rng.pick(out.branches).id : null
    const last = out.lastTaskTurn[`${tpl.id}:${branchId ?? ''}`]
    if (tpl.cooldown && last !== undefined && s.turn - last < tpl.cooldown) continue
    out = addTask(out, tpl, branchId)
  }
  return out
}

function monthEvents(s: GameState, cfg: GameConfig, rng: Rng): GameState {
  let out: GameState = { ...s, monthEvents: [], monthNotices: [] }
  const month = currentDate(s).month
  const note = cfg.marketSeasons[s.industry].notes[month]
  if (note) out = { ...out, monthNotices: [...out.monthNotices, `Mùa vụ: ${note}`] }
  // Lương tăng đầu năm theo mặt bằng lương tối thiểu.
  if (s.turn > 0 && month === 1) {
    const f = 1 + cfg.priceRisePct / 100
    out = {
      ...out,
      priceLevel: out.priceLevel * f,
      branches: out.branches.map(b => ({ ...b, wage: mulReal(b.wage, 1 + cfg.wageRisePct / 100) })),
      competitors: out.competitors.map(c => ({
        ...c, unitCost: mulReal(c.unitCost, f), fixedCost: mulReal(c.fixedCost, f),
        factors: { ...c.factors, price: Math.round((c.factors.price * f) / 1000) * 1000, refPrice: Math.round((c.factors.refPrice * f) / 1000) * 1000 },
      })),
    }
    out = { ...out, monthEvents: [...out.monthEvents, `Năm mới: giá thị trường và giá nhập tăng ${cfg.priceRisePct}%, lương nhân viên tăng ${cfg.wageRisePct}%. Cân nhắc điều chỉnh giá bán.`] }
  }
  // Nhà cung cấp giao thiếu hàng.
  for (const b of out.branches) {
    const sup = cfg.suppliers[b.supplier]
    if (rng.next() * 10000 < sup.shortageBp) {
      const label = `${sup.name} giao thiếu hàng cho ${b.name}: mất khoảng ${sup.shortageLossPct}% doanh số tháng này`
      out = { ...out, modifiers: [...out.modifiers, { kind: 'supplyPct', pct: -sup.shortageLossPct, untilTurn: s.turn, branchId: b.id, label }] }
      out = { ...out, monthNotices: [...out.monthNotices, label] }
    }
  }
  // Xu hướng thị trường: một món nổi lên hoặc chững lại trong vài tháng.
  if (s.turn > 0 && rng.next() * 10000 < cfg.trends.chanceBp) {
    const list = cfg.products[s.industry].filter(p => !out.trends.some(t => t.productId === p.id))
    if (list.length) {
      const p = rng.pick(list)
      const up = rng.next() < 0.6
      const [lo, hi] = up ? cfg.trends.upPct : cfg.trends.downPct
      const pct = rng.int(lo, hi)
      const months = rng.int(cfg.trends.months[0], cfg.trends.months[1])
      const label = up ? `Xu hướng: ${p.name} đang được ưa chuộng (+${pct}% khách chọn) trong ${months} tháng` : `Xu hướng: ${p.name} đang chững lại (${pct}% khách chọn) trong ${months} tháng`
      out = { ...out, trends: [...out.trends, { productId: p.id, pct, untilTurn: s.turn + months - 1, label }], monthEvents: [...out.monthEvents, label] }
    }
  }
  if (s.turn > 0 && rng.next() * 10000 < cfg.monthlyEventChanceBp) {
    const ev = weightedPick(cfg.events.filter(e => !e.industries || e.industries.includes(s.industry)), rng)
    if (ev) {
      const branchId = ev.branchScoped ? rng.pick(out.branches).id : null
      out = applyEffects(out, ev.effects, branchId, cfg, ev.title)
      const where = branchId && out.branches.length > 1 ? ` (${out.branches.find(b => b.id === branchId)?.name})` : ''
      out = { ...out, monthEvents: [...out.monthEvents, ev.title + where] }
    }
  }
  return out
}

/** Người làm thay tự xử lý các việc được giao, nếu đủ tiền. Không tốn sức xử lý của trụ sở. */
export function resolveDelegated(s: GameState, cfg: GameConfig): GameState {
  let out = s
  for (const t of s.tasks) {
    const d = (Object.keys(cfg.delegates) as DelegateId[]).find(k => out.delegation[k] && cfg.delegates[k].templates[t.templateId])
    if (!d) continue
    const ch = t.choices.find(c => c.id === cfg.delegates[d].templates[t.templateId])
    if (!ch || ch.cashCost > out.cash) continue
    out = {
      ...out,
      tasks: out.tasks.filter(x => x.id !== t.id),
      cash: out.cash - ch.cashCost,
      monthFlows: { ...out.monthFlows, spend: out.monthFlows.spend + ch.cashCost },
      decisions: [...out.decisions, { turn: out.turn, label: `${t.title}: ${ch.label} (${cfg.delegates[d].name})`, cashImpact: -ch.cashCost }],
      monthNotices: [...out.monthNotices, `${cfg.delegates[d].name} đã xử lý: ${t.title}`],
    }
    out = applyEffects(out, ch.effects, t.branchId, cfg, t.title)
  }
  return out
}

/**
 * Đầu tháng: bỏ hiệu ứng hết hạn, xử lý việc quá hạn (áp hiệu ứng bỏ lỡ), đánh dấu việc dồn,
 * rút sự kiện, sinh việc mới và đặt lại sức xử lý.
 */
export function startMonth(s0: GameState, cfg: GameConfig): GameState {
  const rng = rngFromState(s0.rngState)
  let s: GameState = { ...s0, modifiers: s0.modifiers.filter(m => m.untilTurn >= s0.turn), trends: s0.trends.filter(t => t.untilTurn >= s0.turn) }
  const overdue = s.tasks.filter(t => t.dueTurn < s.turn)
  s = { ...s, tasks: s.tasks.filter(t => t.dueTurn >= s.turn).map(t => (t.createdTurn < s.turn ? { ...t, carriedOver: true } : t)) }
  for (const t of overdue) s = applyEffects(s, t.expire, t.branchId, cfg, t.title)
  s = monthEvents(s, cfg, rng)
  s = systemTasks(s, cfg)
  s = randomTasks(s, cfg, rng)
  s = {
    ...s,
    rngState: rng.state(),
    capacityLeft: capacityFor(s, cfg),
    cashMonthStart: s.cash,
    monthFlows: emptyFlows(),
  }
  s = assetMonth(s, cfg)
  return resolveDelegated(s, cfg)
}
