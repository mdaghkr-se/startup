import { useState } from 'react'
import type { ActionResult, Asset, GameState, PlayerAction } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { canApply } from '../../sim/actions'
import { PRICE_INDICES, assetName, buyCost, buyPremisesPreview, marketValue, premisesOf, saleProceeds, seizureValue, unitPriceNow } from '../../sim/assets'
import { addMonths } from '../../sim/types'
import { formatVnd } from '../format'

type Act = (a: PlayerAction) => ActionResult
type Run = (a: PlayerAction, okMsg: string) => void

const pct = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1).replace('.', ',')}%`
const dateLabel = (d: { year: number; month: number }) => `Tháng ${d.month}/${d.year}`

/**
 * Tài sản: giá thị trường, tài sản đang giữ (bán ngay, rao bán, rút tiết kiệm), mua đất, vàng, gửi tiết kiệm
 * và mua đứt mặt bằng của từng chi nhánh. Mọi kiểm tra đi qua canApply của phần mô phỏng.
 */
export function Assets({ state, cfg, act }: { state: GameState; cfg: GameConfig; act: Act }) {
  const [msg, setMsg] = useState<string | null>(null)
  const run: Run = (a, okMsg) => { const r = act(a); setMsg(r.ok ? okMsg : r.message) }
  return (
    <div className="ops">
      {msg && <p className="notice" role="status">{msg}</p>}
      <Prices state={state} cfg={cfg} />
      <Holdings state={state} cfg={cfg} run={run} />
      <Premises state={state} cfg={cfg} run={run} />
      <Investments state={state} cfg={cfg} run={run} />
    </div>
  )
}

function Prices({ state, cfg }: { state: GameState; cfg: GameConfig }) {
  const h = state.assetPriceHistory
  const prev = h.length >= 2 ? h[h.length - 2].prices : h[0].prices
  const first = h[0].prices
  return (
    <section className="panel">
      <h2>Giá thị trường</h2>
      <p className="muted small">Giá thay đổi mỗi tháng. Chỉ số 100% là mức giá lúc bắt đầu ván.</p>
      <table>
        <caption className="sr-only">Giá thị trường các loại tài sản</caption>
        <thead><tr><th scope="col">Loại</th><th scope="col" className="num">Chỉ số</th><th scope="col" className="num">So với tháng trước</th><th scope="col" className="num">So với {dateLabel(addMonths(state.startDate, h[0].turn))}</th><th scope="col">Đặc điểm</th></tr></thead>
        <tbody>{PRICE_INDICES.map(k => {
          const now = state.assetPrices[k]
          const d1 = now / prev[k] - 1
          const dn = now / first[k] - 1
          return (
            <tr key={k}>
              <th scope="row">{cfg.priceIndices[k].name}</th>
              <td className="num">{Math.round(now * 100)}%</td>
              <td className={`num ${d1 > 0 ? 'good' : d1 < 0 ? 'bad' : ''}`}>{pct(d1)}</td>
              <td className={`num ${dn > 0 ? 'good' : dn < 0 ? 'bad' : ''}`}>{pct(dn)}</td>
              <td className="small">{cfg.priceIndices[k].note}</td>
            </tr>
          )
        })}</tbody>
      </table>
    </section>
  )
}

function Holdings({ state, cfg, run }: { state: GameState; cfg: GameConfig; run: Run }) {
  const A = cfg.assets
  const missed = state.loans.reduce((m, l) => Math.max(m, l.missedInRow), 0)
  return (
    <section className="panel">
      <h2>Tài sản đang giữ</h2>
      <p className="muted small">
        Nhà đất rao bán bình thường thì bán được sau {A.listingMonths} tháng theo giá thị trường lúc đó; bán gấp nhận ngay {A.quickSalePct}% giá thị trường.
        Phí bán nhà đất {A.land.sellFeePct}%. Vàng bán ngay theo giá mua vào (thấp hơn giá bán ra {A.gold.spreadPct}%). Tiết kiệm rút trước hạn chỉ hưởng lãi {String(A.savings.earlyRatePctYear).replace('.', ',')}%/năm.
      </p>
      <p className="muted small">
        Lỡ trả nợ {cfg.loans.missedLimit} kỳ liền hoặc tiền mặt âm cuối tháng thì tài sản bị bán để trả nợ, theo thứ tự tiền gửi, vàng, đất, mặt bằng; nhà đất chỉ được {A.seizurePct}% giá thị trường.
        Hết tài sản mà vẫn thiếu thì phá sản. Nếu bị xử lý toàn bộ lúc này, tài sản thu về khoảng {formatVnd(seizureValue(state, cfg))}.
        {missed > 0 && <strong> Đang lỡ trả nợ {missed}/{cfg.loans.missedLimit} kỳ.</strong>}
      </p>
      {state.assets.length === 0 ? <p className="muted">Chưa có tài sản nào.</p> : (
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Tài sản đang giữ</caption>
            <thead><tr><th scope="col">Tài sản</th><th scope="col" className="num">Giá vốn</th><th scope="col" className="num">Giá thị trường</th><th scope="col" className="num">Bán ngay được</th><th scope="col">Bán</th></tr></thead>
            <tbody>{state.assets.map(a => <HoldingRow key={a.id} a={a} state={state} cfg={cfg} run={run} />)}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function HoldingRow({ a, state, cfg, run }: { a: Asset; state: GameState; cfg: GameConfig; run: Run }) {
  const name = assetName(state, cfg, a)
  const now = saleProceeds(state, cfg, a, 'quick')
  const property = a.kind === 'land' || a.kind === 'premises'
  const quick: PlayerAction = { kind: 'sellAsset', assetId: a.id, mode: 'quick' }
  const check = canApply(state, quick, cfg)
  const quickLabel = a.kind === 'savings' ? 'Rút trước hạn' : a.kind === 'gold' ? 'Bán' : 'Bán gấp'
  const detail = a.kind === 'savings'
    ? `đáo hạn ${dateLabel(addMonths(state.startDate, a.maturityTurn ?? 0))}, nhận ${formatVnd(saleProceeds({ ...state, turn: a.maturityTurn ?? state.turn }, cfg, a, 'normal'))}`
    : a.listedTurn !== null ? `đang rao bán, dự kiến xong ${dateLabel(addMonths(state.startDate, a.listedTurn + cfg.assets.listingMonths))}`
    : a.kind === 'premises' && a.branchId ? 'bán xong thì chi nhánh thuê lại theo giá thị trường, đặt cọc 2 tháng' : ''
  return (
    <tr>
      <th scope="row">{name}{detail && <span className="small muted"> · {detail}</span>}</th>
      <td className="num">{formatVnd(a.cost)}</td>
      <td className="num">{formatVnd(marketValue(state, a))}</td>
      <td className="num">{formatVnd(now)}</td>
      <td>
        <div className="form-row">
          <button className="btn" disabled={!check.ok} onClick={() => run(quick, `${quickLabel} ${name}: ${formatVnd(now)}`)}>{quickLabel}</button>
          {property && (a.listedTurn === null
            ? <button className="btn" onClick={() => run({ kind: 'sellAsset', assetId: a.id, mode: 'list' }, `Đã rao bán ${name}`)}>Rao bán</button>
            : <button className="btn" onClick={() => run({ kind: 'sellAsset', assetId: a.id, mode: 'unlist' }, `Đã thôi rao bán ${name}`)}>Thôi rao</button>)}
        </div>
        {!check.ok && <span className="reason">{check.message}</span>}
      </td>
    </tr>
  )
}

function Premises({ state, cfg, run }: { state: GameState; cfg: GameConfig; run: Run }) {
  const P = cfg.assets.premises
  return (
    <section className="panel">
      <h2>Mua đứt mặt bằng</h2>
      <p className="muted small">
        Giá mặt bằng bằng tiền thuê một năm chia cho tỷ suất cho thuê {P.yieldPctYear}%/năm, phí mua {P.buyFeePct}%. Mua xong không trả tiền thuê, được hoàn cọc và không phải gia hạn hợp đồng;
        đổi lại tiền mặt giảm mạnh và giá nhà đất có thể lên xuống.
      </p>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">Mua đứt mặt bằng từng chi nhánh</caption>
          <thead><tr><th scope="col">Chi nhánh</th><th scope="col" className="num">Giá mua</th><th scope="col" className="num">Tiền cần ngay</th><th scope="col" className="num">Tiết kiệm/tháng</th><th scope="col" className="num">Hoàn vốn</th><th scope="col">Mua</th></tr></thead>
          <tbody>{state.branches.map(b => {
            if (premisesOf(state, b.id)) return (
              <tr key={b.id}><th scope="row">{b.name}</th><td colSpan={5} className="muted">Đã sở hữu mặt bằng</td></tr>
            )
            const p = buyPremisesPreview(state, cfg, b)
            const action: PlayerAction = { kind: 'buyPremises', branchId: b.id }
            const check = canApply(state, action, cfg)
            return (
              <tr key={b.id}>
                <th scope="row">{b.name}</th>
                <td className="num">{formatVnd(p.price)}</td>
                <td className="num">{formatVnd(p.cashNeeded)}</td>
                <td className="num">{formatVnd(p.rentSaved)}</td>
                <td className="num">{Number.isFinite(p.paybackYears) ? `${p.paybackYears.toFixed(1).replace('.', ',')} năm` : '—'}</td>
                <td>
                  <button className="btn" disabled={!check.ok} onClick={() => run(action, `Đã mua mặt bằng ${b.name}`)}>Mua mặt bằng {b.name}</button>
                  {!check.ok && <span className="reason">{check.message}</span>}
                </td>
              </tr>
            )
          })}</tbody>
        </table>
      </div>
    </section>
  )
}

function Investments({ state, cfg, run }: { state: GameState; cfg: GameConfig; run: Run }) {
  const A = cfg.assets
  const [land, setLand] = useState('1')
  const [gold, setGold] = useState('1')
  const [saving, setSaving] = useState('')
  const n = (x: string) => Number(x || 0)
  const row = (kind: 'land' | 'gold', v: string, set: (x: string) => void) => {
    const qty = n(v)
    const action: PlayerAction = { kind: 'buyAsset', asset: kind, qty }
    const check = canApply(state, action, cfg)
    const c = A[kind]
    return (
      <div className="form-row">
        <label>{`${c.name} (${c.unitName}), giá ${formatVnd(unitPriceNow(state, cfg, kind))}/${c.unitName}${kind === 'land' ? `, phí ${A.land.buyFeePct}%` : ''}`}
          <input aria-label={`Số ${c.unitName} ${c.name.toLowerCase()}`} inputMode="numeric" value={v} onChange={e => set(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="btn" disabled={!check.ok} onClick={() => run(action, `Đã mua ${qty} ${c.unitName} ${c.name.toLowerCase()}`)}>
          Mua {c.name.toLowerCase()}{qty > 0 && check.ok ? ` · ${formatVnd(buyCost(state, cfg, kind, qty))}` : ''}
        </button>
        {!check.ok && <span className="reason">{check.message}</span>}
      </div>
    )
  }
  const deposit: PlayerAction = { kind: 'depositSavings', amount: n(saving) }
  const depCheck = canApply(state, deposit, cfg)
  return (
    <section className="panel">
      <h2>Đầu tư</h2>
      <p className="muted small">Tiền để trong tài sản không sinh doanh thu cho cửa hàng nhưng có thể giữ giá hoặc sinh lời, và bán ra được khi cần tiền.</p>
      {row('land', land, setLand)}
      {row('gold', gold, setGold)}
      <div className="form-row">
        <label>{`${A.savings.name}: lãi ${A.savings.ratePctYear}%/năm, tối thiểu ${formatVnd(A.savings.minAmount)} (đồng)`}
          <input aria-label="Số tiền gửi tiết kiệm" inputMode="numeric" value={saving} onChange={e => setSaving(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="btn" disabled={!depCheck.ok} onClick={() => run(deposit, `Đã gửi tiết kiệm ${formatVnd(n(saving))}`)}>Gửi tiết kiệm</button>
        {!depCheck.ok && n(saving) > 0 && <span className="reason">{depCheck.message}</span>}
      </div>
    </section>
  )
}
