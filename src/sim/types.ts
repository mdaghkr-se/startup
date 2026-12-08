import type { RuleRecord } from './rules/rules'
import type { Vnd } from './money'
export type { Vnd } from './money'

export type IndustryId = 'restaurant' | 'retail'
export type DeptId = 'purchasing' | 'premises' | 'legal' | 'finance' | 'hr' | 'marketing' | 'logistics'
export type LegalForm = 'household' | 'sole_proprietorship' | 'llc_single' | 'llc_multi' | 'joint_stock' | 'partnership'
export type EndingId =
  | 'cash_out'
  | 'debt_default'
  | 'cashflow_chaos'
  | 'penalty_suspension'
  | 'profitable_but_broke'
  | 'lost_customers'

export type GameStatus =
  | { kind: 'playing' }
  | { kind: 'won'; reason: 'goal' | 'survived' }
  | { kind: 'lost'; ending: EndingId }

export interface GameDate { year: number; month: number }

export function addMonths(d: GameDate, n: number): GameDate {
  const idx = d.year * 12 + (d.month - 1) + n
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 }
}

export function dateLabel(d: GameDate): string {
  return `Tháng ${d.month}/${d.year}`
}

/** Hiệu ứng của một lựa chọn, một sự kiện hoặc một việc bị bỏ quá hạn. */
export type Effect =
  | { kind: 'quality'; delta: number }
  | { kind: 'service'; delta: number }
  | { kind: 'awareness'; delta: number }
  | { kind: 'location'; delta: number }
  | { kind: 'staff'; delta: number }
  | { kind: 'wagePct'; pct: number }
  | { kind: 'rentPct'; pct: number }
  | { kind: 'cogsPct'; pct: number; months: number }
  | { kind: 'demandPct'; pct: number; months: number }
  | { kind: 'competitorBoost'; pct: number; months: number }
  | { kind: 'receivableDelay'; months: number }
  | { kind: 'collectReceivables'; pct: number; discountBp: number }
  | { kind: 'supplierCredit'; months: number }
  | { kind: 'restock'; value: Vnd }
  | { kind: 'permit'; permit: PermitId; months: number }
  | { kind: 'einvoice' }
  | { kind: 'taxFiled' }
  | { kind: 'revenueNotified' }
  | { kind: 'inspection'; check: PermitId | 'einvoice'; fine: Vnd }
  | { kind: 'fine'; amount: Vnd; reason: string }
  | { kind: 'violation'; reason: string }

export type PermitId = 'food_safety'

export interface TaskChoice {
  id: string
  label: string
  cashCost: Vnd
  effects: Effect[]
}

export interface Task {
  id: string
  templateId: string
  dept: DeptId
  title: string
  icon: string
  branchId: string | null
  createdTurn: number
  dueTurn: number
  cost: number
  choices: TaskChoice[]
  expire: Effect[]
  carriedOver: boolean
  /** Khóa luật liên quan, để giao diện hiện nguồn và ngày hiệu lực. */
  ruleKey?: string
}

export interface Modifier {
  kind: 'cogsPct' | 'demandPct' | 'competitorBoost'
  pct: number
  untilTurn: number
  branchId: string | null
  label: string
}

export interface Branch {
  id: string
  name: string
  regionId: string
  openedTurn: number
  price: Vnd
  quality: number // 1..5
  qualityStreak: number
  location: number // 0..100
  service: number // 0..100
  staff: number
  wage: Vnd
  rent: Vnd
  utilities: Vnd
  /** Bán lẻ: số đơn vị hàng tồn và tổng giá vốn của chúng. */
  stockUnits: number
  stockValue: Vnd
  restockTarget: number
  /** Đình chỉ trong các lượt [suspendedFrom, suspendedUntil). */
  suspendedFrom: number | null
  suspendedUntil: number | null
  permits: Partial<Record<PermitId, number>> // hết hạn ở lượt này (không tính)
}

export interface Loan {
  id: string
  principal: Vnd
  balance: Vnd
  ratePctYear: number
  termMonths: number
  startTurn: number
  missedInRow: number
}

export interface Receivable { id: string; amount: Vnd; dueTurn: number }
export interface Payable { id: string; amount: Vnd; dueTurn: number }

export interface TaxDue {
  id: string
  label: string
  amount: Vnd
  periodLabel: string
  fileByTurn: number
  filed: boolean
  paid: Vnd
  /** Tiền chậm nộp đã cộng dồn. */
  lateInterest: Vnd
  lateFined: boolean
}

export interface Statement {
  revenue: Vnd
  cogs: Vnd
  opex: Vnd
  interest: Vnd
  taxExpense: Vnd
  profit: Vnd
  cashIn: Vnd
  cashOut: Vnd
  netCash: Vnd
}

export interface MonthRecord {
  turn: number
  date: GameDate
  ruleSetId: string
  byBranch: Record<string, Statement>
  total: Statement
  cashEnd: Vnd
  inventory: Vnd
  receivables: Vnd
  debt: Vnd
  customers: number
  customerShare: number // 0..1 trên các khu vực người chơi có mặt
  penalties: Vnd
  loanMissed: boolean
  events: string[]
}

export interface DecisionLog {
  turn: number
  label: string
  cashImpact: Vnd
}

export interface AttractionFactors {
  price: Vnd
  refPrice: Vnd
  quality: number
  location: number
  awareness: number
  service: number
  perk: number
}

export interface Competitor {
  id: string
  name: string
  regionId: string
  strategy: CompetitorStrategy
  factors: AttractionFactors
  unitCost: Vnd
  fixedCost: Vnd
  cash: Vnd
  scale: number
  active: boolean
  history: Statement[]
  lastCustomers: number
}

export type CompetitorStrategy = 'cheap' | 'quality' | 'location' | 'marketing'

export type PlayerAction =
  | { kind: 'resolveTask'; taskId: string; choiceId: string }
  | { kind: 'setPrice'; branchId: string; price: Vnd }
  | { kind: 'setRestockTarget'; branchId: string; units: number }
  | { kind: 'takeLoan'; amount: Vnd; termMonths: number }
  | { kind: 'repayLoan'; loanId: string; amount: Vnd }
  | { kind: 'unlockDept'; dept: DeptId }
  | { kind: 'openBranch'; regionId: string }
  | { kind: 'convertLegalForm'; to: LegalForm }

export type ActionError = 'no_capacity' | 'not_enough_cash' | 'dept_locked' | 'not_allowed' | 'unknown_target' | 'game_over'

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: ActionError; message: string }

export interface MonthFlows {
  /** Chi phí đã trả tiền ngay trong tháng (lựa chọn của việc, mở phòng ban...). */
  spend: Vnd
  /** Tiền chi không tính vào chi phí: nhập hàng, mở chi nhánh. */
  capex: Vnd
  collected: Vnd
  discounts: Vnd
  loanIn: Vnd
  repaid: Vnd
  /** Tiền chậm nộp thuế phát sinh trong tháng: chi phí, chưa chi tiền. */
  lateInterest: Vnd
}

export const emptyFlows = (): MonthFlows => ({ spend: 0, capex: 0, collected: 0, discounts: 0, loanIn: 0, repaid: 0, lateInterest: 0 })

export interface GameState {
  version: 2
  seed: number
  rngState: number
  nextId: number
  industry: IndustryId
  lengthYears: 10 | 20
  turn: number
  startDate: GameDate
  ruleSetId: string
  /** Bộ quy định chốt lúc tạo ván (bản chép, không đổi khi dữ liệu luật được cập nhật). */
  rules: RuleRecord[]
  legalForm: LegalForm
  pendingLegalForm: { to: LegalForm; effectiveTurn: number } | null
  cash: Vnd
  cashMonthStart: Vnd
  monthFlows: MonthFlows
  awareness: number
  depts: DeptId[]
  capacityLeft: number
  branches: Branch[]
  loans: Loan[]
  receivables: Receivable[]
  payables: Payable[]
  supplierCreditUntil: number
  receivableDelay: number
  taxes: TaxDue[]
  einvoice: boolean
  revenueNotifiedYear: number | null
  ytdRevenue: Vnd
  violations: { turn: number; reason: string }[]
  pendingFines: { amount: Vnd; reason: string }[]
  tasks: Task[]
  /** Lượt gần nhất mỗi mẫu việc được tạo, theo khóa "mẫu:chi nhánh". */
  lastTaskTurn: Record<string, number>
  modifiers: Modifier[]
  monthEvents: string[]
  competitors: Competitor[]
  decisions: DecisionLog[]
  history: MonthRecord[]
  status: GameStatus
}

export function currentDate(s: GameState): GameDate {
  return addMonths(s.startDate, s.turn)
}
