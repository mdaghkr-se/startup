import type { GameConfig } from './config'
import { qualityCostMult } from './config/industries'
import { emptyFlows } from './types'
import type { Branch, Competitor, CompetitorStrategy, DeptId, GameDate, GameState, IndustryId, Vnd } from './types'
import { createRng, type Rng } from './rng'
import { getRuleSet } from './rules/rules'
import { mulPct, mulReal } from './money'

export interface NewGameOptions {
  industry: IndustryId
  lengthYears: 10 | 20
  seed: number
  startDate: GameDate
}

export function maxTurns(s: GameState): number {
  return s.lengthYears * 12
}

export function unlockedDepts(s: GameState): DeptId[] {
  return [...s.depts]
}

export const qualityScore = (level: number) => level * 20

/** Giá vốn một đơn vị ở mức chất lượng cho trước (chưa tính các điều chỉnh tạm thời). */
export function unitCostAt(cfg: GameConfig, industry: IndustryId, quality: number): Vnd {
  const ind = cfg.industries[industry]
  return mulReal(mulPct(ind.refPrice, ind.cogsBp), qualityCostMult[quality - 1])
}

export function newId(s: { nextId: number }, prefix: string): [string, number] {
  return [`${prefix}${s.nextId}`, s.nextId + 1]
}

export function makeBranch(id: string, name: string, industry: IndustryId, regionId: string, turn: number, cfg: GameConfig): Branch {
  const ind = cfg.industries[industry]
  const region = cfg.regions.find(r => r.id === regionId)
  if (!region) throw new Error(`Khu vực không tồn tại: ${regionId}`)
  const unit = unitCostAt(cfg, industry, 3)
  const stockUnits = ind.perishable ? 0 : Math.floor(ind.initialStockValue / unit)
  return {
    id, name, regionId, openedTurn: turn,
    price: ind.refPrice,
    quality: 3,
    qualityStreak: 0,
    location: region.location,
    service: 50,
    staff: ind.staff,
    wage: ind.wage,
    rent: mulReal(ind.rent, region.rentMult),
    utilities: ind.utilities,
    stockUnits,
    stockValue: ind.perishable ? 0 : ind.initialStockValue,
    restockTarget: stockUnits,
    suspendedFrom: null,
    suspendedUntil: null,
    permits: industry === 'restaurant' ? { food_safety: turn + 36 } : {},
  }
}

function makeCompetitors(industry: IndustryId, cfg: GameConfig, rng: Rng): Competitor[] {
  const ind = cfg.industries[industry]
  const all = Object.keys(cfg.strategies) as CompetitorStrategy[]
  const out: Competitor[] = []
  let n = 0
  for (const region of cfg.regions) {
    const pool = [...all]
    for (let i = 0; i < cfg.competitorsPerRegion; i++) {
      const strategy = pool.splice(rng.int(0, pool.length - 1), 1)[0]
      const st = cfg.strategies[strategy]
      const fixed = mulReal(ind.rent, region.rentMult) + ind.staff * ind.wage + ind.utilities
      out.push({
        id: `c${n}`,
        name: cfg.competitorNames[n % cfg.competitorNames.length],
        regionId: region.id,
        strategy,
        factors: {
          price: Math.round((ind.refPrice * st.priceMult) / 1000) * 1000,
          refPrice: ind.refPrice,
          quality: qualityScore(st.quality),
          location: Math.min(100, region.location + st.locationBonus),
          awareness: st.awareness,
          service: st.service,
          perk: 0,
        },
        unitCost: mulReal(unitCostAt(cfg, industry, st.quality), st.unitCostMult),
        fixedCost: mulReal(fixed, st.fixedMult),
        cash: cfg.competitorStartCash,
        scale: 1,
        active: true,
        history: [],
        lastCustomers: 0,
      })
      n++
    }
  }
  return out
}

export function createGame(o: NewGameOptions, cfg: GameConfig): GameState {
  const rng = createRng(o.seed)
  const ind = cfg.industries[o.industry]
  const ruleSet = getRuleSet(o.startDate)
  const competitors = makeCompetitors(o.industry, cfg, rng)
  const branch = makeBranch('b1', 'Cửa hàng 1', o.industry, cfg.startRegion, 0, cfg)
  return {
    version: 2,
    seed: o.seed,
    rngState: rng.state(),
    nextId: 2,
    industry: o.industry,
    lengthYears: o.lengthYears,
    turn: 0,
    startDate: o.startDate,
    ruleSetId: ruleSet.id,
    rules: ruleSet.records,
    legalForm: 'household',
    pendingLegalForm: null,
    cash: ind.startingCash - ind.setupCost - branch.stockValue,
    cashMonthStart: ind.startingCash - ind.setupCost - branch.stockValue,
    monthFlows: emptyFlows(),
    awareness: cfg.awareness.start,
    depts: cfg.departments.filter(d => d.unlockedAtStart).map(d => d.id),
    capacityLeft: 0,
    branches: [branch],
    loans: [],
    receivables: [],
    payables: [],
    supplierCreditUntil: -1,
    receivableDelay: 0,
    taxes: [],
    einvoice: false,
    revenueNotifiedYear: null,
    ytdRevenue: 0,
    violations: [],
    pendingFines: [],
    tasks: [],
    lastTaskTurn: {},
    modifiers: [],
    monthEvents: [],
    competitors,
    decisions: [],
    history: [],
    status: { kind: 'playing' },
  }
}
