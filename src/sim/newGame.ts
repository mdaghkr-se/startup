import type { GameConfig } from './config'
import { emptyFlows } from './types'
import type { Branch, Competitor, CompetitorStrategy, DeptId, GameDate, GameState, IndustryId, SegmentId, Vnd } from './types'
import { itemUnitCost, makeMenuItem, productOf, qualityCostFactor, segmentRefPrice } from './catalog'
import { createRng, type Rng } from './rng'
import { getRuleSet } from './rules/rules'
import { mulPct, mulReal } from './money'

export interface NewGameOptions {
  industry: IndustryId
  lengthYears: 10 | 20
  seed: number
  startDate: GameDate
  /** Mặc định trung cấp. */
  segment?: SegmentId
  /** Khu vực của cửa hàng đầu tiên; mặc định khu dân cư. */
  startRegion?: string
}

export function maxTurns(s: GameState): number {
  return s.lengthYears * 12
}

export function unlockedDepts(s: GameState): DeptId[] {
  return [...s.depts]
}

export const qualityScore = (level: number) => level * 20

/** Giá vốn bình quân một đơn vị của đối thủ ở mức chất lượng cho trước, theo giá tham chiếu của phân khúc. */
export function unitCostAt(cfg: GameConfig, industry: IndustryId, quality: number, segment: SegmentId = 'mid'): Vnd {
  const ind = cfg.industries[industry]
  return mulReal(mulPct(segmentRefPrice(cfg, industry, segment), ind.cogsBp), qualityCostFactor(cfg, segment, quality))
}

export function newId(s: { nextId: number }, prefix: string): [string, number] {
  return [`${prefix}${s.nextId}`, s.nextId + 1]
}

/**
 * Chi nhánh mới: danh mục mặc định ở giá tham chiếu của phân khúc, nhà phân phối, cọc mặt bằng,
 * hợp đồng thuê 24 tháng. Bán lẻ được nhập sẵn hàng ban đầu, chia theo mức phổ biến của từng nhóm hàng.
 * Chi nhánh đầu tiên do chủ tự quản lý; từ chi nhánh thứ hai phải trả lương quản lý.
 */
export function makeBranch(id: string, name: string, s: { industry: IndustryId; segment: SegmentId; priceLevel: number }, regionId: string, turn: number, cfg: GameConfig, first: boolean): Branch {
  const ind = cfg.industries[s.industry]
  const region = cfg.regions.find(r => r.id === regionId)
  if (!region) throw new Error(`Khu vực không tồn tại: ${regionId}`)
  const seg = cfg.segments[s.segment]
  const rent = mulReal(ind.rent, region.rentMult)
  const base: Branch = {
    id, name, regionId, openedTurn: turn,
    menu: [],
    supplier: 'distributor',
    delivery: false,
    deposit: rent * cfg.expansion.depositMonths,
    leaseEndTurn: turn + cfg.expansion.leaseMonths,
    managerWage: first ? 0 : cfg.expansion.managerWage,
    quality: seg.startQuality,
    qualityStreak: 0,
    location: region.location,
    service: 50,
    staff: ind.staff,
    wage: ind.wage,
    rent,
    utilities: ind.utilities,
    suspendedFrom: null,
    suspendedUntil: null,
    permits: s.industry === 'restaurant' ? { food_safety: turn + 36 } : {},
  }
  const prods = cfg.defaultMenu[s.industry].map(pid => productOf(cfg, s.industry, pid))
  const totalPop = prods.reduce((a, p) => a + p.popularity, 0)
  base.menu = prods.map(p => {
    const m = makeMenuItem(cfg, s, p)
    if (ind.perishable) return m
    const unit = itemUnitCost(cfg, s, base, p)
    const units = Math.floor((ind.initialStockValue * p.popularity) / totalPop / unit)
    return { ...m, stockUnits: units, stockValue: units * unit, restockTarget: units }
  })
  return base
}

/** Tiền mặt cần để mở chi nhánh: chi phí mở, cọc mặt bằng và hàng nhập ban đầu (bán lẻ). */
export function branchOpeningCash(b: Branch, cfg: GameConfig, industry: IndustryId): Vnd {
  return cfg.industries[industry].branchCost + b.deposit + b.menu.reduce((a, m) => a + m.stockValue, 0)
}

function makeCompetitors(industry: IndustryId, segment: SegmentId, cfg: GameConfig, rng: Rng): Competitor[] {
  const ind = cfg.industries[industry]
  const ref = segmentRefPrice(cfg, industry, segment)
  const qShift = cfg.segments[segment].startQuality - 3
  const all = Object.keys(cfg.strategies) as CompetitorStrategy[]
  const out: Competitor[] = []
  let n = 0
  for (const region of cfg.regions) {
    const pool = [...all]
    for (let i = 0; i < cfg.competitorsPerRegion; i++) {
      const strategy = pool.splice(rng.int(0, pool.length - 1), 1)[0]
      const st = cfg.strategies[strategy]
      const quality = Math.max(1, Math.min(5, st.quality + qShift))
      const fixed = mulReal(ind.rent, region.rentMult) + ind.staff * ind.wage + ind.utilities
      out.push({
        id: `c${n}`,
        name: cfg.competitorNames[n % cfg.competitorNames.length],
        regionId: region.id,
        strategy,
        factors: {
          price: Math.round((ref * st.priceMult) / 1000) * 1000,
          refPrice: ref,
          quality: qualityScore(quality),
          location: Math.min(100, region.location + st.locationBonus),
          awareness: st.awareness,
          service: st.service,
          perk: 0,
        },
        unitCost: mulReal(unitCostAt(cfg, industry, quality, segment), st.unitCostMult),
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
  const segment = o.segment ?? 'mid'
  const competitors = makeCompetitors(o.industry, segment, cfg, rng)
  const branch = makeBranch('b1', 'Cửa hàng 1', { industry: o.industry, segment, priceLevel: 1 }, o.startRegion ?? cfg.startRegion, 0, cfg, true)
  const cash = ind.startingCash - ind.setupCost - branch.deposit - branch.menu.reduce((a, m) => a + m.stockValue, 0)
  return {
    version: 4,
    seed: o.seed,
    rngState: rng.state(),
    nextId: 2,
    industry: o.industry,
    lengthYears: o.lengthYears,
    turn: 0,
    startDate: o.startDate,
    ruleSetId: ruleSet.id,
    rules: ruleSet.records,
    segment,
    priceLevel: 1,
    legalForm: 'household',
    pendingLegalForm: null,
    cash,
    cashMonthStart: cash,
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
    monthNotices: [],
    trends: [],
    delegation: { accounting: false, operations: false },
    adsBudget: 0,
    loyalty: false,
    assets: [],
    assetPrices: { property: 1, land: 1, gold: 1 },
    assetPriceHistory: [{ turn: 0, prices: { property: 1, land: 1, gold: 1 } }],
    competitors,
    decisions: [],
    history: [],
    status: { kind: 'playing' },
  }
}
