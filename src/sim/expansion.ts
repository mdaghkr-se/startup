import { releasePremises } from './assets'
import type { GameConfig } from './config'
import type { Branch, DeptId, GameState, Vnd } from './types'
import { branchStockValue } from './types'
import { branchOpeningCash, makeBranch } from './newGame'
import { hqOverhead } from './settlement'
import { mulPct } from './money'

type Check = { ok: true } | { ok: false; message: string }

export function canUnlockDept(s: GameState, d: DeptId, cfg: GameConfig): Check {
  const dc = cfg.departments.find(x => x.id === d)
  if (!dc || !dc.unlock) return { ok: false, message: 'Phòng ban này không cần mở' }
  if (s.depts.includes(d)) return { ok: false, message: 'Phòng ban đã mở' }
  const u = dc.unlock
  const lastRevenue = s.history.at(-1)?.total.revenue ?? 0
  const stock = s.branches.reduce((a, b) => a + branchStockValue(b), 0)
  const met = (u.minBranches !== undefined && s.branches.length >= u.minBranches)
    || (u.minMonthlyRevenue !== undefined && lastRevenue >= u.minMonthlyRevenue)
    || (u.minStockValue !== undefined && stock >= u.minStockValue)
  if (!met) return { ok: false, message: `Chưa đủ điều kiện: ${u.text}` }
  if (u.cost > s.cash) return { ok: false, message: 'Không đủ tiền mặt' }
  return { ok: true }
}

export function unlockDept(s: GameState, d: DeptId, cfg: GameConfig): GameState {
  const dc = cfg.departments.find(x => x.id === d)!
  const cost = dc.unlock!.cost
  return {
    ...s,
    depts: [...s.depts, d],
    cash: s.cash - cost,
    capacityLeft: s.capacityLeft + cfg.capacity.perExtraDept,
    monthFlows: { ...s.monthFlows, spend: s.monthFlows.spend + cost },
    decisions: [...s.decisions, { turn: s.turn, label: `Mở phòng ${dc.name}`, cashImpact: -cost }],
  }
}

function newBranch(s: GameState, regionId: string, cfg: GameConfig): Branch {
  const n = Math.max(0, ...s.branches.map(b => Number(/(\d+)$/.exec(b.name)?.[1] ?? 0))) + 1
  return makeBranch(`b${s.nextId}`, `Cửa hàng ${n}`, s, regionId, s.turn, cfg, s.branches.length === 0)
}

export interface OpenPreview {
  setup: Vnd
  deposit: Vnd
  stock: Vnd
  total: Vnd
  managerWage: Vnd
  rent: Vnd
  /** Chi phí trụ sở tăng thêm mỗi tháng sau khi mở. */
  overheadIncrease: Vnd
}

/** Các khoản tiền khi mở chi nhánh ở khu vực cho trước. */
export function openBranchPreview(s: GameState, regionId: string, cfg: GameConfig): OpenPreview {
  const b = newBranch(s, regionId, cfg)
  const stock = branchStockValue(b)
  const after = { ...s, branches: [...s.branches, b] }
  return {
    setup: cfg.industries[s.industry].branchCost, deposit: b.deposit, stock, total: branchOpeningCash(b, cfg, s.industry),
    managerWage: b.managerWage, rent: b.rent, overheadIncrease: hqOverhead(after, cfg) - hqOverhead(s, cfg),
  }
}

export function canOpenBranch(s: GameState, regionId: string, cfg: GameConfig): Check {
  if (!cfg.regions.some(r => r.id === regionId)) return { ok: false, message: 'Khu vực không tồn tại' }
  if (s.legalForm === 'household' && s.branches.length >= cfg.legalForms.householdMaxBranches)
    return { ok: false, message: `Hộ kinh doanh mở tối đa ${cfg.legalForms.householdMaxBranches} điểm bán (quy ước của game); chuyển sang công ty để mở thêm` }
  if (openBranchPreview(s, regionId, cfg).total > s.cash) return { ok: false, message: 'Không đủ tiền mặt' }
  return { ok: true }
}

/** Mở chi nhánh: chi phí mở, cọc và hàng ban đầu đều là tiền chi đầu tư (tài sản), không tính vào chi phí. */
export function openBranch(s: GameState, regionId: string, cfg: GameConfig): GameState {
  const b = newBranch(s, regionId, cfg)
  const cost = branchOpeningCash(b, cfg, s.industry)
  const region = cfg.regions.find(r => r.id === regionId)!
  return {
    ...s,
    nextId: s.nextId + 1,
    branches: [...s.branches, b],
    cash: s.cash - cost,
    monthFlows: { ...s.monthFlows, capex: s.monthFlows.capex + cost },
    decisions: [...s.decisions, { turn: s.turn, label: `Mở ${b.name} ở ${region.name}`, cashImpact: -cost }],
  }
}

export interface ClosePreview {
  depositBack: Vnd
  depositLost: Vnd
  severance: Vnd
  stockBack: Vnd
  stockLost: Vnd
  /** Tiền mặt thay đổi ngay khi đóng (dương là thu về). */
  cashNow: Vnd
  /** Khoản lỗ ghi nhận vào tháng này. */
  loss: Vnd
  monthsLeft: number
}

/**
 * Đóng chi nhánh: còn từ 2 tháng trở xuống đến hết hợp đồng thuê thì được hoàn đủ cọc, sớm hơn thì mất 50% cọc.
 * Trợ cấp nghỉ việc 1 tháng lương mỗi người. Hàng tồn (bán lẻ) thanh lý thu về 60% giá vốn.
 */
export function closeBranchPreview(s: GameState, branchId: string, cfg: GameConfig): ClosePreview | null {
  const b = s.branches.find(x => x.id === branchId)
  if (!b) return null
  const e = cfg.expansion
  const monthsLeft = Math.max(0, b.leaseEndTurn - s.turn)
  const depositLost = monthsLeft <= e.fullRefundMonthsLeft ? 0 : mulPct(b.deposit, e.earlyCloseDepositLossBp)
  const depositBack = b.deposit - depositLost
  const severance = (b.staff * b.wage + b.managerWage) * e.severanceMonths
  const stock = branchStockValue(b)
  const stockBack = mulPct(stock, e.liquidationBp)
  const stockLost = stock - stockBack
  return { depositBack, depositLost, severance, stockBack, stockLost, cashNow: depositBack + stockBack - severance, loss: depositLost + stockLost + severance, monthsLeft }
}

export function canCloseBranch(s: GameState, branchId: string, cfg: GameConfig): Check {
  const p = closeBranchPreview(s, branchId, cfg)
  if (!p) return { ok: false, message: 'Không tìm thấy chi nhánh' }
  if (s.branches.length < 2) return { ok: false, message: 'Phải còn ít nhất một chi nhánh' }
  if (s.cash + p.cashNow < 0) return { ok: false, message: 'Không đủ tiền mặt trả trợ cấp nghỉ việc' }
  return { ok: true }
}

export function closeBranch(s: GameState, branchId: string, cfg: GameConfig): GameState {
  const p = closeBranchPreview(s, branchId, cfg)!
  const b = s.branches.find(x => x.id === branchId)!
  const f = s.monthFlows
  // Mặt bằng sở hữu không mất: chuyển thành mặt bằng bỏ trống, bán sau ở tab Tài sản.
  return {
    ...releasePremises(s, branchId),
    branches: s.branches.filter(x => x.id !== branchId),
    tasks: s.tasks.filter(t => t.branchId !== branchId),
    modifiers: s.modifiers.filter(m => m.branchId !== branchId),
    cash: s.cash + p.cashNow,
    monthFlows: { ...f, spend: f.spend + p.severance, assetIn: f.assetIn + p.depositBack + p.stockBack, writeOff: f.writeOff + p.depositLost + p.stockLost },
    decisions: [...s.decisions, { turn: s.turn, label: `Đóng ${b.name}`, cashImpact: p.cashNow }],
  }
}
