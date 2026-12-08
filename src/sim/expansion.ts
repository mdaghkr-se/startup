import type { GameConfig } from './config'
import type { DeptId, GameState } from './types'
import { makeBranch } from './newGame'

type Check = { ok: true } | { ok: false; message: string }

export function canUnlockDept(s: GameState, d: DeptId, cfg: GameConfig): Check {
  const dc = cfg.departments.find(x => x.id === d)
  if (!dc || !dc.unlock) return { ok: false, message: 'Phòng ban này không cần mở' }
  if (s.depts.includes(d)) return { ok: false, message: 'Phòng ban đã mở' }
  const u = dc.unlock
  const lastRevenue = s.history.at(-1)?.total.revenue ?? 0
  const stock = s.branches.reduce((a, b) => a + b.stockValue, 0)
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

export function canOpenBranch(s: GameState, regionId: string, cfg: GameConfig): Check {
  if (!cfg.regions.some(r => r.id === regionId)) return { ok: false, message: 'Khu vực không tồn tại' }
  if (s.legalForm === 'household' && s.branches.length >= cfg.legalForms.householdMaxBranches)
    return { ok: false, message: `Hộ kinh doanh mở tối đa ${cfg.legalForms.householdMaxBranches} điểm bán; chuyển sang công ty để mở thêm` }
  if (cfg.industries[s.industry].branchCost > s.cash) return { ok: false, message: 'Không đủ tiền mặt' }
  return { ok: true }
}

/** Chi phí mở chi nhánh gồm cả hàng nhập ban đầu (bán lẻ); tính là tiền chi đầu tư, không phải chi phí. */
export function openBranch(s: GameState, regionId: string, cfg: GameConfig): GameState {
  const cost = cfg.industries[s.industry].branchCost
  const id = `b${s.nextId}`
  const name = `Cửa hàng ${s.branches.length + 1}`
  const b = makeBranch(id, name, s.industry, regionId, s.turn, cfg)
  const region = cfg.regions.find(r => r.id === regionId)!
  return {
    ...s,
    nextId: s.nextId + 1,
    branches: [...s.branches, b],
    cash: s.cash - cost,
    monthFlows: { ...s.monthFlows, capex: s.monthFlows.capex + cost },
    decisions: [...s.decisions, { turn: s.turn, label: `Mở ${name} ở ${region.name}`, cashImpact: -cost }],
  }
}
