import type { GameConfig } from './config'
import type { AssetKind, PriceIndexId } from './config/assets'
import type { Asset, Branch, GameState, Loan, Vnd } from './types'
import { emptyFlows } from './types'
import { formatVnd } from './money'
import { rngFromState } from './rng'

const r1000 = (x: number): Vnd => Math.round(x / 1000) * 1000
const r1m = (x: number): Vnd => Math.round(x / 1_000_000) * 1_000_000
export const PRICE_INDICES: PriceIndexId[] = ['property', 'land', 'gold']

export function indexOf(kind: AssetKind): PriceIndexId | null {
  return kind === 'premises' ? 'property' : kind === 'land' ? 'land' : kind === 'gold' ? 'gold' : null
}

/** Giá thị trường hiện tại (vàng: giá bán ra; tiết kiệm: tiền gốc). */
export function marketValue(s: GameState, a: Asset): Vnd {
  const idx = indexOf(a.kind)
  return idx ? r1000(a.qty * a.unitBase * s.assetPrices[idx]) : a.unitBase
}

/** Giá mua đứt mặt bằng đang thuê: tiền thuê năm / tỷ suất cho thuê. */
export function premisesPrice(cfg: GameConfig, b: Branch): Vnd {
  return r1m((b.rent * 12 * 100) / cfg.assets.premises.yieldPctYear)
}

/** Tiền thuê thị trường của một mặt bằng có giá trị này. */
export function marketRent(cfg: GameConfig, value: Vnd): Vnd {
  return r1000((value * cfg.assets.premises.yieldPctYear) / 100 / 12)
}

export const premisesOf = (s: GameState, branchId: string): Asset | undefined => s.assets.find(a => a.kind === 'premises' && a.branchId === branchId)

/** Giá đơn vị hôm nay của đất hoặc vàng (vàng: giá bán ra, tức giá người chơi phải trả). */
export function unitPriceNow(s: GameState, cfg: GameConfig, kind: 'land' | 'gold'): Vnd {
  return r1000(cfg.assets[kind].unitPrice * s.assetPrices[kind])
}

export type SaleMode = 'normal' | 'quick' | 'seized'

/** Số tiền thực nhận khi bán theo từng cách, đã trừ phí. */
export function saleProceeds(s: GameState, cfg: GameConfig, a: Asset, mode: SaleMode): Vnd {
  const A = cfg.assets
  const mv = marketValue(s, a)
  if (a.kind === 'gold') return r1000(mv * (1 - A.gold.spreadPct / 100))
  if (a.kind === 'savings') {
    if (a.maturityTurn !== null && s.turn >= a.maturityTurn) return r1000(a.unitBase * (1 + (A.savings.ratePctYear * A.savings.termMonths) / 1200))
    const months = Math.max(0, s.turn - a.boughtTurn)
    return r1000(a.unitBase * (1 + (A.savings.earlyRatePctYear * months) / 1200))
  }
  const pct = mode === 'normal' ? 100 : mode === 'quick' ? A.quickSalePct : A.seizurePct
  const fee = a.kind === 'land' ? A.land.sellFeePct : A.premises.sellFeePct
  return r1000((mv * pct) / 100 * (1 - fee / 100))
}

export function assetName(s: GameState, cfg: GameConfig, a: Asset): string {
  const A = cfg.assets
  switch (a.kind) {
    case 'premises': {
      const b = s.branches.find(x => x.id === a.branchId)
      const region = cfg.regions.find(r => r.id === a.regionId)?.name ?? ''
      return b ? `Mặt bằng ${b.name}` : `Mặt bằng bỏ trống (${region})`
    }
    case 'land': return `${a.qty} ${A.land.unitName} ${A.land.name.toLowerCase()}`
    case 'gold': return `${a.qty} ${A.gold.unitName} ${A.gold.name.toLowerCase()}`
    case 'savings': return `${A.savings.name} ${formatVnd(a.unitBase)}`
  }
}

/** Tổng giá trị tài sản nếu bán bình thường (dùng để định giá doanh nghiệp). */
export function assetsValue(s: GameState, cfg: GameConfig): Vnd {
  return s.assets.reduce((t, a) => t + saleProceeds(s, cfg, a, 'normal'), 0)
}

function newAsset(s: GameState, a: Omit<Asset, 'id' | 'boughtTurn' | 'listedTurn' | 'branchId' | 'regionId' | 'maturityTurn'> & Partial<Asset>): [GameState, Asset] {
  const asset: Asset = { id: `a${s.nextId}`, boughtTurn: s.turn, listedTurn: null, branchId: null, regionId: null, maturityTurn: null, ...a }
  return [{ ...s, nextId: s.nextId + 1, assets: [...s.assets, asset] }, asset]
}

export interface PremisesPreview { price: Vnd; fee: Vnd; depositBack: Vnd; cashNeeded: Vnd; rentSaved: Vnd; paybackYears: number }

export function buyPremisesPreview(_s: GameState, cfg: GameConfig, b: Branch): PremisesPreview {
  const price = premisesPrice(cfg, b)
  const fee = r1000((price * cfg.assets.premises.buyFeePct) / 100)
  const cashNeeded = price + fee - b.deposit
  return { price, fee, depositBack: b.deposit, cashNeeded, rentSaved: b.rent, paybackYears: b.rent > 0 ? (price + fee) / (b.rent * 12) : Infinity }
}

/** Mua đứt mặt bằng: hết tiền thuê, được hoàn cọc, không còn hợp đồng thuê phải gia hạn. */
export function buyPremises(s: GameState, cfg: GameConfig, branchId: string): GameState {
  const b = s.branches.find(x => x.id === branchId)!
  const p = buyPremisesPreview(s, cfg, b)
  let [out] = newAsset(s, { kind: 'premises', qty: 1, unitBase: p.price / s.assetPrices.property, cost: p.price + p.fee, branchId, regionId: b.regionId })
  out = {
    ...out,
    cash: out.cash - p.cashNeeded,
    branches: out.branches.map(x => (x.id === branchId ? { ...x, rent: 0, deposit: 0 } : x)),
    monthFlows: { ...out.monthFlows, capex: out.monthFlows.capex + p.price + p.fee, assetIn: out.monthFlows.assetIn + p.depositBack },
    decisions: [...out.decisions, { turn: s.turn, label: `Mua mặt bằng ${b.name} ${formatVnd(p.price)}`, cashImpact: -p.cashNeeded }],
  }
  return out
}

export function buyCost(s: GameState, cfg: GameConfig, kind: 'land' | 'gold', qty: number): Vnd {
  const base = unitPriceNow(s, cfg, kind) * qty
  return kind === 'land' ? base + r1000((base * cfg.assets.land.buyFeePct) / 100) : base
}

/** Mua đất hoặc vàng: mỗi lần mua là một khoản riêng, giữ giá vốn riêng. */
export function buyInvestment(s: GameState, cfg: GameConfig, kind: 'land' | 'gold', qty: number): GameState {
  const cost = buyCost(s, cfg, kind, qty)
  const [out] = newAsset(s, { kind, qty, unitBase: cfg.assets[kind].unitPrice, cost })
  return {
    ...out,
    cash: out.cash - cost,
    monthFlows: { ...out.monthFlows, capex: out.monthFlows.capex + cost },
    decisions: [...out.decisions, { turn: s.turn, label: `Mua ${qty} ${cfg.assets[kind].unitName} ${cfg.assets[kind].name.toLowerCase()}`, cashImpact: -cost }],
  }
}

export function depositSavings(s: GameState, cfg: GameConfig, amount: Vnd): GameState {
  const [out] = newAsset(s, { kind: 'savings', qty: 1, unitBase: amount, cost: amount, maturityTurn: s.turn + cfg.assets.savings.termMonths })
  return {
    ...out,
    cash: out.cash - amount,
    monthFlows: { ...out.monthFlows, capex: out.monthFlows.capex + amount },
    decisions: [...out.decisions, { turn: s.turn, label: `Gửi ${cfg.assets.savings.name.toLowerCase()} ${formatVnd(amount)}`, cashImpact: -amount }],
  }
}

/**
 * Bán xong một tài sản: tiền về, ghi lãi hoặc lỗ so với giá vốn vào thu nhập khác.
 * Mặt bằng đang dùng thì chi nhánh chuyển sang thuê lại theo giá thuê thị trường, hợp đồng mới
 * (đặt cọc từ tiền bán, trừ khi bị ngân hàng siết nợ).
 */
export function realizeAsset(s: GameState, cfg: GameConfig, a: Asset, proceeds: Vnd, mode: SaleMode, label: string): GameState {
  let out: GameState = {
    ...s,
    assets: s.assets.filter(x => x.id !== a.id),
    cash: s.cash + proceeds,
    monthFlows: { ...s.monthFlows, assetIn: s.monthFlows.assetIn + proceeds, assetGain: s.monthFlows.assetGain + proceeds - a.cost },
    decisions: [...s.decisions, { turn: s.turn, label, cashImpact: proceeds }],
  }
  if (a.kind === 'premises' && a.branchId) {
    const rent = marketRent(cfg, marketValue(s, a))
    const deposit = mode === 'seized' ? 0 : rent * cfg.expansion.depositMonths
    out = {
      ...out,
      cash: out.cash - deposit,
      monthFlows: { ...out.monthFlows, capex: out.monthFlows.capex + deposit },
      branches: out.branches.map(b => (b.id === a.branchId ? { ...b, rent, deposit, leaseEndTurn: s.turn + cfg.expansion.leaseMonths } : b)),
    }
  }
  return out
}

export function sellNow(s: GameState, cfg: GameConfig, a: Asset): GameState {
  const proceeds = saleProceeds(s, cfg, a, 'quick')
  const how = a.kind === 'savings' ? 'Rút trước hạn' : a.kind === 'gold' ? 'Bán' : 'Bán gấp'
  return realizeAsset(s, cfg, a, proceeds, 'quick', `${how} ${assetName(s, cfg, a)}: ${formatVnd(proceeds)}`)
}

/** Chi nhánh đóng cửa: mặt bằng sở hữu trở thành mặt bằng bỏ trống, vẫn giữ để bán sau. */
export function releasePremises(s: GameState, branchId: string): GameState {
  return { ...s, assets: s.assets.map(a => (a.kind === 'premises' && a.branchId === branchId ? { ...a, branchId: null } : a)) }
}

/** Giá tháng mới: mỗi chỉ số tăng theo xu hướng cộng một dao động ngẫu nhiên đều. Dùng luồng ngẫu nhiên riêng theo lượt. */
export function movePrices(s: GameState, cfg: GameConfig): GameState {
  const rng = rngFromState((s.seed ^ Math.imul(s.turn + 1, 0x9e3779b1)) >>> 0)
  const prices = { ...s.assetPrices }
  for (const k of PRICE_INDICES) {
    const c = cfg.priceIndices[k]
    const pct = c.driftPct + (rng.next() * 2 - 1) * c.swingPct
    prices[k] = Math.max(0.05, Math.round(prices[k] * (1 + pct / 100) * 10000) / 10000)
  }
  const history = [...s.assetPriceHistory, { turn: s.turn, prices }].slice(-cfg.assets.historyMonths)
  return { ...s, assetPrices: prices, assetPriceHistory: history }
}

/** Đầu tháng: cập nhật giá, hoàn tất các tài sản rao đủ thời gian, tất toán tiết kiệm đến hạn. */
export function assetMonth(s0: GameState, cfg: GameConfig): GameState {
  let s = s0.turn > 0 ? movePrices(s0, cfg) : s0
  for (const a of s.assets) {
    if (a.listedTurn !== null && s.turn - a.listedTurn >= cfg.assets.listingMonths) {
      const proceeds = saleProceeds(s, cfg, a, 'normal')
      const label = `Đã bán ${assetName(s, cfg, a)} theo giá thị trường: thu ${formatVnd(proceeds)} (lãi/lỗ ${formatVnd(proceeds - a.cost)})`
      s = realizeAsset(s, cfg, a, proceeds, 'normal', label)
      s = { ...s, monthEvents: [...s.monthEvents, label] }
    } else if (a.kind === 'savings' && a.maturityTurn !== null && s.turn >= a.maturityTurn) {
      const proceeds = saleProceeds(s, cfg, a, 'normal')
      const label = `${assetName(s, cfg, a)} đáo hạn: nhận ${formatVnd(proceeds)}, gồm lãi ${formatVnd(proceeds - a.cost)}`
      s = realizeAsset(s, cfg, a, proceeds, 'normal', label)
      s = { ...s, monthNotices: [...s.monthNotices, label] }
    }
  }
  return s
}

/** Thứ tự ngân hàng xử lý: tiền gửi, vàng, đất, mặt bằng bỏ trống, cuối cùng là mặt bằng đang kinh doanh. */
const seizeOrder = (a: Asset) => ({ savings: 0, gold: 1, land: 2, premises: 3 })[a.kind] + (a.kind === 'premises' && a.branchId ? 1 : 0)

/** Tiền thu được nếu ngân hàng xử lý toàn bộ tài sản. */
export function seizureValue(s: GameState, cfg: GameConfig): Vnd {
  return s.assets.reduce((t, a) => t + saleProceeds(s, cfg, a, 'seized'), 0)
}

/**
 * Cuối tháng, sau khi quyết toán: khoản vay lỡ hạn quá số kỳ cho phép bị ngân hàng siết nợ, tài sản bị bán
 * theo giá siết nợ cho đến khi đủ tất toán; tiền mặt âm cũng phải bán tài sản bù vào. Hết tài sản mà vẫn
 * thiếu thì ván thua như trước. Trả về các dòng báo cho tháng sau và dòng tiền phát sinh.
 */
export function forcedSales(s: GameState, cfg: GameConfig): { state: GameState; events: string[] } {
  const due = s.loans.filter(l => l.missedInRow >= cfg.loans.missedLimit)
  if ((!due.length && s.cash >= 0) || !s.assets.length) return { state: s, events: [] }
  const flowsBefore = s.monthFlows
  let out: GameState = { ...s, monthFlows: emptyFlows() }
  const queue = [...s.assets].sort((a, b) => seizeOrder(a) - seizeOrder(b) || a.id.localeCompare(b.id, 'en', { numeric: true }))
  const events: string[] = []
  const sellNext = (why: string) => {
    const a = queue.shift()!
    const proceeds = saleProceeds(out, cfg, a, 'seized')
    const label = `${why}: ${assetName(out, cfg, a)} bị bán ${formatVnd(proceeds)} (giá thị trường ${formatVnd(marketValue(out, a))})`
    out = realizeAsset(out, cfg, a, proceeds, 'seized', label)
    events.push(label)
  }
  let loans: Loan[] = out.loans
  for (const l of due) {
    while (out.cash < l.balance && queue.length) sellNext('Ngân hàng siết nợ')
    if (out.cash >= l.balance) {
      out = { ...out, cash: out.cash - l.balance, monthFlows: { ...out.monthFlows, repaid: out.monthFlows.repaid + l.balance } }
      loans = loans.filter(x => x.id !== l.id)
      events.push(`Ngân hàng đã thu ${formatVnd(l.balance)} để tất toán khoản vay lỡ hạn ${l.missedInRow} kỳ`)
    }
  }
  out = { ...out, loans }
  while (out.cash < 0 && queue.length) sellNext('Thiếu tiền mặt, bán tài sản trả nợ đến hạn')
  if (!events.length) return { state: s, events: [] }
  const f = out.monthFlows
  // Ghi bổ sung vào báo cáo tháng vừa quyết toán (dòng trụ sở và tổng), để lợi nhuận và dòng tiền vẫn khớp tiền mặt.
  const last = out.history.at(-1)
  let history = out.history
  if (last) {
    const add = <T extends { cashIn: number; cashOut: number; otherIncome: number; profit: number; netCash: number }>(st: T): T => ({
      ...st,
      cashIn: st.cashIn + f.assetIn,
      cashOut: st.cashOut + f.capex + f.repaid,
      otherIncome: st.otherIncome + f.assetGain,
      profit: st.profit + f.assetGain,
      netCash: st.netCash + f.assetIn - f.capex - f.repaid,
    })
    const rec = {
      ...last,
      byBranch: { ...last.byBranch, hq: add(last.byBranch.hq) },
      total: add(last.total),
      cashEnd: out.cash,
      debt: out.loans.reduce((a, l) => a + l.balance, 0),
      events: [...last.events, ...events],
    }
    history = [...out.history.slice(0, -1), rec]
  }
  return { state: { ...out, history, monthFlows: flowsBefore }, events }
}
