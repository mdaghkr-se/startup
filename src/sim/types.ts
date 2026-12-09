import type { RuleRecord } from './rules/rules'
import type { Vnd } from './money'
import type { AssetKind, PriceIndexId } from './config/assets'
export type { Vnd } from './money'

export type IndustryId = 'restaurant' | 'retail'
export type SegmentId = 'budget' | 'mid' | 'premium'
export type SupplierId = 'market' | 'distributor' | 'premium'
export type DelegateId = 'accounting' | 'operations'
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
  | { kind: 'leaseRenew'; months: number }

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
  kind: 'cogsPct' | 'demandPct' | 'competitorBoost' | 'supplyPct'
  pct: number
  untilTurn: number
  branchId: string | null
  label: string
}

/** Một món (quán ăn) hoặc một nhóm hàng (bán lẻ) trong danh mục của chi nhánh. */
export interface MenuItem {
  productId: string
  price: Vnd
  /** Bán lẻ: số đơn vị tồn, tổng giá vốn của chúng, và mức tồn kho tự nhập lại mỗi tháng. Quán ăn để 0. */
  stockUnits: number
  stockValue: Vnd
  restockTarget: number
}

export interface Branch {
  id: string
  name: string
  regionId: string
  openedTurn: number
  menu: MenuItem[]
  supplier: SupplierId
  /** Bán qua app giao đồ ăn hoặc sàn thương mại điện tử. */
  delivery: boolean
  /** Tiền cọc mặt bằng (tài sản, không phải chi phí). */
  deposit: Vnd
  /** Lượt hợp đồng thuê hết hạn. */
  leaseEndTurn: number
  /** Lương quản lý chi nhánh (0 với chi nhánh đầu tiên do chủ tự quản lý). */
  managerWage: Vnd
  quality: number // 1..5
  qualityStreak: number
  location: number // 0..100
  service: number // 0..100
  staff: number
  wage: Vnd
  rent: Vnd
  utilities: Vnd
  /** Đình chỉ trong các lượt [suspendedFrom, suspendedUntil). */
  suspendedFrom: number | null
  suspendedUntil: number | null
  permits: Partial<Record<PermitId, number>> // hết hạn ở lượt này (không tính)
}

/** Tài sản mua được: mặt bằng của một chi nhánh, đất, vàng, tiền gửi tiết kiệm. */
export interface Asset {
  id: string
  kind: AssetKind
  /** Số lô đất, số lượng vàng; 1 với mặt bằng và tiết kiệm. */
  qty: number
  /** Giá một đơn vị khi chỉ số giá bằng 1 (mặt bằng, đất, vàng); với tiết kiệm là tiền gốc. */
  unitBase: Vnd
  /** Giá vốn ghi sổ: số tiền đã bỏ ra, gồm phí. */
  cost: Vnd
  boughtTurn: number
  /** Lượt bắt đầu rao bán; null khi không rao. */
  listedTurn: number | null
  /** Chi nhánh đang dùng mặt bằng này; null khi bỏ trống. */
  branchId: string | null
  regionId: string | null
  /** Lượt đáo hạn của khoản tiết kiệm. */
  maturityTurn: number | null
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
  /** Thu nhập khác: lãi tiết kiệm, lãi hoặc lỗ khi bán tài sản (có thể âm). */
  otherIncome: Vnd
  profit: Vnd
  cashIn: Vnd
  cashOut: Vnd
  netCash: Vnd
}

export interface ItemStat {
  productId: string
  /** Số suất hoặc đơn bán được. */
  units: number
  revenue: Vnd
  cogs: Vnd
  /** Khách muốn mua nhưng hết hàng hoặc nhà cung cấp giao thiếu. */
  lostUnits: number
}

export interface ChannelStats {
  adsSpend: Vnd
  /** Khách có thêm nhờ quảng cáo tháng này (so với không quảng cáo). */
  adsCustomers: number
  onlineOrders: number
  onlineCommission: Vnd
  loyaltyCost: Vnd
  delegationCost: Vnd
  overhead: Vnd
  managerWages: Vnd
  /** Phần sức hút bị trừ do vượt sức quản lý, 0..1. */
  spanPenalty: number
}

export interface Trend { productId: string; pct: number; untilTurn: number; label: string }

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
  /** Tin thường (không cần dừng Chạy tiếp). */
  notices: string[]
  byItem: Record<string, ItemStat[]>
  channels: ChannelStats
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
  | { kind: 'setItemPrice'; branchId: string; productId: string; price: Vnd }
  | { kind: 'setItemTarget'; branchId: string; productId: string; units: number }
  | { kind: 'addMenuItem'; branchId: string; productId: string }
  | { kind: 'removeMenuItem'; branchId: string; productId: string }
  | { kind: 'setQuality'; branchId: string; quality: number }
  | { kind: 'setSupplier'; branchId: string; supplier: SupplierId }
  | { kind: 'setDelivery'; branchId: string; on: boolean }
  | { kind: 'closeBranch'; branchId: string }
  | { kind: 'setAdsBudget'; amount: Vnd }
  | { kind: 'setLoyalty'; on: boolean }
  | { kind: 'setDelegate'; delegate: DelegateId; on: boolean }
  | { kind: 'changeSegment'; segment: SegmentId }
  | { kind: 'scalePrices'; pct: number }
  | { kind: 'takeLoan'; amount: Vnd; termMonths: number }
  | { kind: 'repayLoan'; loanId: string; amount: Vnd }
  | { kind: 'unlockDept'; dept: DeptId }
  | { kind: 'openBranch'; regionId: string }
  | { kind: 'convertLegalForm'; to: LegalForm }
  | { kind: 'buyPremises'; branchId: string }
  | { kind: 'buyAsset'; asset: 'land' | 'gold'; qty: number }
  | { kind: 'depositSavings'; amount: Vnd }
  /** quick: bán ngay (nhà đất nhận giá bán gấp; vàng theo giá mua vào; tiết kiệm rút trước hạn). list: rao bán; unlist: thôi rao. */
  | { kind: 'sellAsset'; assetId: string; mode: 'quick' | 'list' | 'unlist' }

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
  /** Tiền thu về không phải doanh thu: hoàn cọc, thanh lý hàng tồn. */
  assetIn: Vnd
  /** Tài sản mất đi (cọc bị giữ, lỗ thanh lý): chi phí, không chi tiền. */
  writeOff: Vnd
  /** Lãi (dương) hoặc lỗ (âm) khi bán tài sản, lãi tiết kiệm: thu nhập khác. */
  assetGain: Vnd
}

export const emptyFlows = (): MonthFlows => ({ spend: 0, capex: 0, collected: 0, discounts: 0, loanIn: 0, repaid: 0, lateInterest: 0, assetIn: 0, writeOff: 0, assetGain: 0 })

export interface GameState {
  version: 4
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
  segment: SegmentId
  /** Mặt bằng giá chung so với lúc bắt đầu (tăng mỗi tháng 1); giá tham chiếu và giá nhập nhân theo hệ số này. */
  priceLevel: number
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
  /** Biến động cần người chơi chú ý (dừng Chạy tiếp). */
  monthEvents: string[]
  /** Tin thường trong tháng. */
  monthNotices: string[]
  trends: Trend[]
  delegation: Record<DelegateId, boolean>
  /** Ngân sách quảng cáo mạng xã hội mỗi tháng. */
  adsBudget: Vnd
  loyalty: boolean
  /** Tài sản đang nắm giữ. */
  assets: Asset[]
  /** Chỉ số giá tài sản so với lúc bắt đầu ván. */
  assetPrices: Record<PriceIndexId, number>
  /** Chỉ số giá các tháng gần nhất (cũ trước, mới sau). */
  assetPriceHistory: { turn: number; prices: Record<PriceIndexId, number> }[]
  competitors: Competitor[]
  decisions: DecisionLog[]
  history: MonthRecord[]
  status: GameStatus
}

export function currentDate(s: GameState): GameDate {
  return addMonths(s.startDate, s.turn)
}

export const branchStockValue = (b: Branch): Vnd => b.menu.reduce((a, m) => a + m.stockValue, 0)
