import { industries, type IndustryConfig } from './industries'
import { departments, type DeptConfig } from './departments'
import { taskTemplates, type TaskTemplate } from './tasks'
import { events, monthlyEventChanceBp, type EventConfig } from './events'
import { strategies, competitorsPerRegion, competitorStartCash, competitorGrowthPerYear, competitorNames, type StrategyConfig } from './competitors'
import { regions, startRegion, type RegionConfig } from './regions'
import { loanPolicies } from './loans'
import { legalForms, legalFormNames, fines } from './legalForms'
import { endingTexts, endingThresholds } from './endings'
import { winGoals } from './win'
import { products, seasonProfiles, defaultMenu, maxMenuItems } from './products'
import { segments, segmentChange, suppliers, marketSeasons, onlineChannel, ads, loyalty, delegates, expansionEconomics, yearlyWageRisePct, yearlyPriceRisePct, trends, safeCashMonths } from './business'
import { assetRules, priceIndices } from './assets'
import type { CompetitorStrategy, DeptId, Effect, IndustryId } from '../types'

export interface GameConfig {
  industries: Record<IndustryId, IndustryConfig>
  departments: DeptConfig[]
  taskTemplates: TaskTemplate[]
  events: EventConfig[]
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
  products: typeof products
  seasonProfiles: typeof seasonProfiles
  defaultMenu: typeof defaultMenu
  maxMenuItems: typeof maxMenuItems
  segments: typeof segments
  segmentChange: typeof segmentChange
  suppliers: typeof suppliers
  marketSeasons: typeof marketSeasons
  online: typeof onlineChannel
  ads: typeof ads
  loyalty: typeof loyalty
  delegates: typeof delegates
  expansion: typeof expansionEconomics
  wageRisePct: number
  priceRisePct: number
  trends: typeof trends
  safeCashMonths: number
  assets: typeof assetRules
  priceIndices: typeof priceIndices
}

export const defaultConfig: GameConfig = {
  industries, departments, taskTemplates, events, monthlyEventChanceBp,
  strategies, competitorsPerRegion, competitorStartCash, competitorGrowthPerYear, competitorNames,
  regions, startRegion, loans: loanPolicies, legalForms, legalFormNames, fines,
  endings: endingTexts, endingThresholds, win: winGoals,
  capacity: { base: 6, perExtraDept: 2 },
  attractionWeights: { price: 1.5, quality: 1, location: 1, awareness: 0.6, service: 0.6 },
  awareness: { start: 45, decay: 0.9 },
  valuationMultiple: 3,
  products, seasonProfiles, defaultMenu, maxMenuItems, segments, segmentChange, suppliers, marketSeasons,
  online: onlineChannel, ads, loyalty, delegates, expansion: expansionEconomics, wageRisePct: yearlyWageRisePct, priceRisePct: yearlyPriceRisePct, trends, safeCashMonths,
  assets: assetRules, priceIndices,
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
  for (const [ind, list] of Object.entries(c.products)) {
    const ids = new Set(list.map(p => p.id))
    if (ids.size !== list.length) errs.push(`products.${ind}: trùng mã món`)
    for (const p of list) {
      if (!isInt(p.refPrice) || p.refPrice <= 0) errs.push(`products.${ind}.${p.id}: giá tham chiếu không hợp lệ`)
      if (p.costBp <= 0 || p.costBp >= 10000) errs.push(`products.${ind}.${p.id}: costBp ngoài 1–9999`)
      if (!c.seasonProfiles[p.season]) errs.push(`products.${ind}.${p.id}: mùa vụ không tồn tại`)
    }
    for (const id of c.defaultMenu[ind as IndustryId]) if (!ids.has(id)) errs.push(`defaultMenu.${ind}: thiếu món ${id}`)
    if (c.defaultMenu[ind as IndustryId].length > c.maxMenuItems[ind as IndustryId]) errs.push(`defaultMenu.${ind}: vượt số món tối đa`)
  }
  for (const sp of Object.values(c.seasonProfiles)) if (sp.months.length !== 12) errs.push(`seasonProfiles ${sp.name}: cần 12 tháng`)
  for (const [ind, m] of Object.entries(c.marketSeasons)) if (m.months.length !== 12) errs.push(`marketSeasons.${ind}: cần 12 tháng`)
  for (const [id, d] of Object.entries(c.delegates))
    for (const [tplId, choiceId] of Object.entries(d.templates)) {
      const tpl = c.taskTemplates.find(t => t.id === tplId)
      if (!tpl || !tpl.choices.some(ch => ch.id === choiceId)) errs.push(`delegates.${id}: ${tplId}/${choiceId} không tồn tại`)
    }
  if (c.competitorNames.length < c.regions.length * c.competitorsPerRegion) errs.push('Thiếu tên đối thủ')
  return errs
}
