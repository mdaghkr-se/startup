import { industries, type IndustryConfig } from './industries'
import { departments, type DeptConfig } from './departments'
import { taskTemplates, type TaskTemplate } from './tasks'
import { events, seasons, monthlyEventChanceBp, type EventConfig, type SeasonConfig } from './events'
import { strategies, competitorsPerRegion, competitorStartCash, competitorGrowthPerYear, competitorNames, type StrategyConfig } from './competitors'
import { regions, startRegion, type RegionConfig } from './regions'
import { loanPolicies } from './loans'
import { legalForms, legalFormNames, fines } from './legalForms'
import { endingTexts, endingThresholds } from './endings'
import { winGoals } from './win'
import type { CompetitorStrategy, DeptId, Effect, IndustryId } from '../types'

export interface GameConfig {
  industries: Record<IndustryId, IndustryConfig>
  departments: DeptConfig[]
  taskTemplates: TaskTemplate[]
  events: EventConfig[]
  seasons: SeasonConfig[]
  monthlyEventChanceBp: number
  strategies: Record<CompetitorStrategy, StrategyConfig>
  competitorsPerRegion: number
  competitorStartCash: number
  competitorGrowthPerYear: number
  competitorNames: string[]
  regions: RegionConfig[]
  startRegion: string
  loans: typeof loanPolicies
  legalForms: typeof legalForms
  legalFormNames: typeof legalFormNames
  fines: typeof fines
  endings: typeof endingTexts
  endingThresholds: typeof endingThresholds
  win: typeof winGoals
  capacity: { base: number; perExtraDept: number }
  attractionWeights: { price: number; quality: number; location: number; awareness: number; service: number }
  /** Độ nhận biết trôi dần về mức nền start theo hệ số decay mỗi tháng. */
  awareness: { start: number; decay: number }
  valuationMultiple: number
}

export const defaultConfig: GameConfig = {
  industries, departments, taskTemplates, events, seasons, monthlyEventChanceBp,
  strategies, competitorsPerRegion, competitorStartCash, competitorGrowthPerYear, competitorNames,
  regions, startRegion, loans: loanPolicies, legalForms, legalFormNames, fines,
  endings: endingTexts, endingThresholds, win: winGoals,
  capacity: { base: 6, perExtraDept: 2 },
  attractionWeights: { price: 1.5, quality: 1, location: 1, awareness: 0.6, service: 0.6 },
  awareness: { start: 45, decay: 0.9 },
  valuationMultiple: 3,
}

const isInt = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x)

function moneyEffectsOk(e: Effect): boolean {
  if (e.kind === 'fine') return isInt(e.amount)
  if (e.kind === 'inspection') return isInt(e.fine)
  if (e.kind === 'restock') return isInt(e.value)
  return true
}

/** Trả về danh sách lỗi; rỗng nghĩa là cấu hình hợp lệ. */
export function validateConfig(c: GameConfig): string[] {
  const errs: string[] = []
  const deptIds = new Set<DeptId>(c.departments.map(d => d.id))
  for (const ind of Object.values(c.industries)) {
    for (const k of ['startingCash', 'setupCost', 'initialStockValue', 'refPrice', 'branchCost', 'wage', 'rent', 'utilities'] as const)
      if (!isInt(ind[k])) errs.push(`industries.${ind.id}.${k} không phải số nguyên`)
    for (const k of ['cogsBp', 'creditShareBp'] as const)
      if (ind[k] < 0 || ind[k] > 10000) errs.push(`industries.${ind.id}.${k} ngoài 0–10000`)
    if (!ind.icon) errs.push(`industries.${ind.id} thiếu icon`)
  }
  for (const d of c.departments) {
    if (!d.icon) errs.push(`departments.${d.id} thiếu icon`)
    if (!d.unlockedAtStart && !d.unlock) errs.push(`departments.${d.id} thiếu điều kiện mở`)
    if (!c.taskTemplates.some(t => t.dept === d.id && !t.system)) errs.push(`departments.${d.id} không có mẫu việc`)
  }
  if (c.taskTemplates.length === 0) errs.push('taskTemplates rỗng')
  for (const t of c.taskTemplates) {
    if (!deptIds.has(t.dept)) errs.push(`taskTemplates.${t.id}: phòng ${t.dept} không tồn tại`)
    if (!t.icon) errs.push(`taskTemplates.${t.id} thiếu icon`)
    if (t.choices.length === 0) errs.push(`taskTemplates.${t.id} không có lựa chọn`)
    for (const ch of t.choices) {
      if (!isInt(ch.cashCost) || ch.cashCost < 0) errs.push(`taskTemplates.${t.id}.${ch.id}: cashCost không hợp lệ`)
      if (!ch.effects.every(moneyEffectsOk)) errs.push(`taskTemplates.${t.id}.${ch.id}: tiền trong hiệu ứng không hợp lệ`)
    }
  }
  for (const e of c.events) {
    if (!e.icon) errs.push(`events.${e.id} thiếu icon`)
    if (!e.effects.every(moneyEffectsOk)) errs.push(`events.${e.id}: tiền trong hiệu ứng không hợp lệ`)
  }
  if (!c.regions.some(r => r.id === c.startRegion)) errs.push('startRegion không tồn tại')
  if (c.competitorNames.length < c.regions.length * c.competitorsPerRegion) errs.push('Thiếu tên đối thủ')
  return errs
}
