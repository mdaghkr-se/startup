import { marketValue, premisesOf } from '../../sim/assets'
import { useState } from 'react'
import type { ActionResult, Branch, GameState, PlayerAction, SupplierId } from '../../sim/types'
import { addMonths, currentDate, dateLabel } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { qualityNames } from '../../sim/config/industries'
import { canApply } from '../../sim/actions'
import { closeBranchPreview } from '../../sim/expansion'
import { itemUnitCost, productOf, qualityCostFactor } from '../../sim/catalog'
import { branchAdvice, refPriceOf } from '../../sim/advice'
import { lossStreak } from '../../sim/autoplay'
import { isSuspended } from '../../sim/settlement'
import { StatementTable } from '../components/StatementTable'
import { formatVnd, shortVnd } from '../format'

type Act = (a: PlayerAction) => ActionResult

/**
 * Chi nhánh: danh sách các chi nhánh và trang riêng của từng chi nhánh — kết quả tháng trước,
 * danh mục món với giá và số bán, chất lượng, nhà cung cấp, kênh bán online, hợp đồng thuê, đóng chi nhánh.
 */
export function Branches({ state, cfg, act }: { state: GameState; cfg: GameConfig; act: Act }) {
  const [sel, setSel] = useState<string>(state.branches[0].id)
  const [msg, setMsg] = useState<string | null>(null)
  const b = state.branches.find(x => x.id === sel) ?? state.branches[0]
  const last = state.history.at(-1)
  const run = (a: PlayerAction, okMsg: string) => { const r = act(a); setMsg(r.ok ? okMsg : r.message) }
  return (
    <div className="ops">
      {msg && <p className="notice" role="status">{msg}</p>}
      <section className="panel">
        <h2>Các chi nhánh</h2>
        <table>
          <caption className="sr-only">Tóm tắt các chi nhánh tháng trước</caption>
          <thead><tr><th scope="col">Chi nhánh</th><th scope="col">Khu vực</th><th scope="col" className="num">Doanh thu</th><th scope="col" className="num">Lợi nhuận</th><th scope="col" className="num">Khách</th><th scope="col">Xem</th></tr></thead>
          <tbody>
            {state.branches.map(x => {
              const st = last?.byBranch[x.id]
              const units = last?.byItem[x.id]?.reduce((a, i) => a + i.units, 0)
              const streak = lossStreak(state, x.id)
              return (
                <tr key={x.id} className={x.id === b.id ? 'selected' : undefined}>
                  <th scope="row">{x.name}{streak >= 2 ? ` · lỗ ${streak} tháng liền` : ''}</th>
                  <td>{cfg.regions.find(r => r.id === x.regionId)!.name}</td>
                  <td className="num">{st ? shortVnd(st.revenue) : '—'}</td>
                  <td className={st && st.profit < 0 ? 'num neg' : 'num'}>{st ? shortVnd(st.profit) : '—'}</td>
                  <td className="num">{units?.toLocaleString('vi-VN') ?? '—'}</td>
                  <td><button className="btn small" aria-pressed={x.id === b.id} onClick={() => { setSel(x.id); setMsg(null) }}>{`Xem ${x.name}`}</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <PriceAll state={state} run={run} />
      </section>
      <BranchDetail key={b.id} b={b} state={state} cfg={cfg} run={run} />
    </div>
  )
}

function PriceAll({ state, run }: { state: GameState; run(a: PlayerAction, ok: string): void }) {
  const [p, setP] = useState('4')
  return (
    <div className="form-row">
      <label>Điều chỉnh giá toàn bộ danh mục, mọi chi nhánh (%)
        <input inputMode="decimal" value={p} onChange={e => setP(e.target.value.replace(/[^\d.-]/g, ''))} />
      </label>
      <button className="btn" disabled={state.status.kind !== 'playing'} onClick={() => run({ kind: 'scalePrices', pct: Number(p || 0) }, `Đã điều chỉnh giá ${Number(p || 0)}%`)}>Áp dụng cho mọi món</button>
      <span className="muted small">Mặt bằng giá thị trường hiện gấp {state.priceLevel.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} lần lúc bắt đầu.</span>
    </div>
  )
}

function BranchDetail({ b, state, cfg, run }: { b: Branch; state: GameState; cfg: GameConfig; run(a: PlayerAction, ok: string): void }) {
  const ind = cfg.industries[state.industry]
  const region = cfg.regions.find(r => r.id === b.regionId)!
  const last = state.history.at(-1)
  const st = last?.byBranch[b.id]
  const items = last?.byItem[b.id] ?? []
  const advice = branchAdvice(state, cfg, b)
  const month = currentDate(state).month
  const have = new Set(b.menu.map(m => m.productId))
  const options = cfg.products[state.industry].filter(p => !have.has(p.id))
  const [add, setAdd] = useState(options[0]?.id ?? '')
  const [confirmClose, setConfirmClose] = useState(false)
  const close = closeBranchPreview(state, b.id, cfg)
  const closeCheck = canApply(state, { kind: 'closeBranch', branchId: b.id }, cfg)
  const addCheck = add ? canApply(state, { kind: 'addMenuItem', branchId: b.id, productId: add }, cfg) : null
  const online = cfg.online[state.industry]
  return (
    <section className="panel" aria-labelledby={`br-${b.id}`}>
      <h2 id={`br-${b.id}`}>{b.name} · {region.name}{isSuspended(b, state.turn) ? ' · đang bị đình chỉ' : ''}</h2>
      <p className="muted small">
        Mở từ {dateLabel(addMonths(state.startDate, b.openedTurn))} ·{' '}
        {premisesOf(state, b.id)
          ? <>mặt bằng sở hữu, không trả tiền thuê (giá thị trường {formatVnd(marketValue(state, premisesOf(state, b.id)!))})</>
          : <>hợp đồng thuê đến {dateLabel(addMonths(state.startDate, b.leaseEndTurn))} · tiền thuê {formatVnd(b.rent)}/tháng · cọc {formatVnd(b.deposit)}</>}
        {' '}· {b.staff} nhân viên × {formatVnd(b.wage)}
        {b.managerWage > 0 ? ` · phụ cấp quản lý ${formatVnd(b.managerWage)}` : ' · chủ tự quản lý'}
      </p>

      {advice.length > 0 && (
        <div className="advice">
          <h3>Gợi ý cải thiện</h3>
          <ul>{advice.map(a => <li key={a}>{a}</li>)}</ul>
        </div>
      )}

      <h3>Danh mục {ind.perishable ? 'món' : 'nhóm hàng'} ({b.menu.length}/{cfg.maxMenuItems[state.industry]})</h3>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">Danh mục và số bán tháng trước</caption>
          <thead>
            <tr>
              <th scope="col">{ind.perishable ? 'Món' : 'Nhóm hàng'}</th>
              <th scope="col">Mùa vụ</th>
              <th scope="col" className="num">Giá tham chiếu</th>
              <th scope="col">Giá bán</th>
              <th scope="col" className="num">Giá vốn</th>
              <th scope="col" className="num">Lãi gộp</th>
              <th scope="col" className="num">Bán tháng trước</th>
              <th scope="col" className="num">Doanh thu</th>
              {!ind.perishable && <th scope="col">Tồn kho / mức nhập lại</th>}
              <th scope="col">Bỏ</th>
            </tr>
          </thead>
          <tbody>
            {b.menu.map(m => {
              const p = productOf(cfg, state.industry, m.productId)
              const unit = itemUnitCost(cfg, state, b, p)
              const gm = (m.price - unit) / Math.max(1, m.price)
              const it = items.find(x => x.productId === m.productId)
              const season = cfg.seasonProfiles[p.season]
              const trend = state.trends.find(t => t.productId === p.id)
              return (
                <tr key={m.productId}>
                  <th scope="row">{p.name}{trend ? <span className={trend.pct > 0 ? 'tag good' : 'tag bad'}>{trend.pct > 0 ? '+' : ''}{trend.pct}%</span> : null}</th>
                  <td><span className="small">{season.name} · tháng này ×{season.months[month - 1].toLocaleString('vi-VN')}</span></td>
                  <td className="num">{formatVnd(refPriceOf(state, cfg, p.id))}</td>
                  <td><PriceInput key={m.price} b={b} productId={p.id} name={p.name} price={m.price} run={run} /></td>
                  <td className="num">{formatVnd(unit)}</td>
                  <td className={gm < 0 ? 'num neg' : 'num'}>{Math.round(gm * 100)}%</td>
                  <td className="num">{it ? it.units.toLocaleString('vi-VN') : '—'}{it && it.lostUnits > 0 ? <span className="small neg"> (thiếu {it.lostUnits.toLocaleString('vi-VN')})</span> : null}</td>
                  <td className="num">{it ? shortVnd(it.revenue) : '—'}</td>
                  {!ind.perishable && <td><TargetInput key={m.restockTarget} b={b} productId={p.id} name={p.name} units={m.stockUnits} target={m.restockTarget} run={run} /></td>}
                  <td><button className="btn small" disabled={b.menu.length <= 1}
                    onClick={() => run({ kind: 'removeMenuItem', branchId: b.id, productId: p.id }, `Đã bỏ ${p.name}${ind.perishable ? '' : ' (hàng tồn thanh lý thu về 60% giá vốn)'}`)} aria-label={`Bỏ ${p.name}`}>Bỏ</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {options.length > 0 && (
        <div className="form-row">
          <label>Thêm vào danh mục
            <select value={add} onChange={e => setAdd(e.target.value)}>
              {options.map(p => <option key={p.id} value={p.id}>{p.name} · {cfg.seasonProfiles[p.season].name}</option>)}
            </select>
          </label>
          <button className="btn" disabled={!addCheck?.ok} onClick={() => run({ kind: 'addMenuItem', branchId: b.id, productId: add }, `Đã thêm ${productOf(cfg, state.industry, add).name}`)}>Thêm</button>
          {addCheck && !addCheck.ok && <span className="reason">{addCheck.message}</span>}
          <span className="muted small">{ind.perishable ? 'Mỗi món quá 4 món làm hao hụt nguyên liệu tăng 1,5%.' : 'Nhóm hàng mới được nhập sẵn một lô đầu.'}</span>
        </div>
      )}

      <h3>Vận hành</h3>
      <div className="form-row">
        <label>Chất lượng
          <select value={b.quality} onChange={e => run({ kind: 'setQuality', branchId: b.id, quality: Number(e.target.value) }, `Đã đặt chất lượng mức ${e.target.value}`)}>
            {qualityNames.map((n, i) => <option key={n} value={i + 1}>Mức {i + 1}: {n} · giá vốn ×{qualityCostFactor(cfg, state.segment, i + 1).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}</option>)}
          </select>
        </label>
        <label>Nhà cung cấp
          <select value={b.supplier} onChange={e => run({ kind: 'setSupplier', branchId: b.id, supplier: e.target.value as SupplierId }, `Đã đổi nhà cung cấp`)}>
            {(Object.keys(cfg.suppliers) as SupplierId[]).map(id => <option key={id} value={id}>{cfg.suppliers[id].name}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={b.delivery} onChange={e => run({ kind: 'setDelivery', branchId: b.id, on: e.target.checked }, e.target.checked ? `Đã bật ${online.name}` : `Đã tắt ${online.name}`)} />
          Bán qua {online.name}
        </label>
      </div>
      <p className="muted small">
        {cfg.suppliers[b.supplier].description} {online.name}: thêm khoảng {Math.round(online.extraShare * 100)}% đơn (mùa mưa nhiều hơn), trả hoa hồng {online.commissionBp / 100}% và đóng gói {online.packagingBp / 100}% trên doanh thu các đơn này.
      </p>

      {st && (
        <div className="two-col">
          <StatementTable st={st} caption={`Kết quả ${b.name} ${last ? dateLabel(last.date) : ''}`} />
          <div>
            <h3>Đóng chi nhánh</h3>
            {close && (
              <dl className="kv">
                {premisesOf(state, b.id)
                  ? <><dt>Mặt bằng</dt><dd>Thuộc sở hữu: giữ lại thành mặt bằng bỏ trống, bán ở tab Tài sản</dd></>
                  : <><dt>Hoàn cọc</dt><dd>{formatVnd(close.depositBack)}{close.depositLost > 0 ? ` (mất ${formatVnd(close.depositLost)} vì còn ${close.monthsLeft} tháng hợp đồng)` : ''}</dd></>}
                <dt>Trợ cấp nghỉ việc</dt><dd>{formatVnd(close.severance)}</dd>
                {!ind.perishable && <><dt>Thanh lý hàng tồn</dt><dd>{formatVnd(close.stockBack)} (lỗ {formatVnd(close.stockLost)})</dd></>}
                <dt>Tiền mặt thay đổi ngay</dt><dd className={close.cashNow < 0 ? 'neg' : undefined}>{formatVnd(close.cashNow)}</dd>
              </dl>
            )}
            {!confirmClose
              ? <button className="btn" disabled={!closeCheck.ok} onClick={() => setConfirmClose(true)}>{`Đóng ${b.name}`}</button>
              : <div className="form-row">
                <button className="btn primary" onClick={() => run({ kind: 'closeBranch', branchId: b.id }, `Đã đóng ${b.name}`)}>{`Xác nhận đóng ${b.name}`}</button>
                <button className="btn" onClick={() => setConfirmClose(false)}>Không đóng</button>
              </div>}
            {!closeCheck.ok && <p className="reason">{closeCheck.message}</p>}
          </div>
        </div>
      )}
    </section>
  )
}

function PriceInput({ b, productId, name, price, run }: { b: Branch; productId: string; name: string; price: number; run(a: PlayerAction, ok: string): void }) {
  const [v, setV] = useState(String(price))
  return (
    <div className="inline-form">
      <input aria-label={`Giá bán ${name} (${b.name})`} inputMode="numeric" value={v} onChange={e => setV(e.target.value.replace(/\D/g, ''))} />
      <button className="btn small" onClick={() => run({ kind: 'setItemPrice', branchId: b.id, productId, price: Number(v || 0) }, `Đã đặt giá ${name}: ${formatVnd(Number(v || 0))}`)} aria-label={`Đặt giá ${name}`}>Đặt</button>
    </div>
  )
}

function TargetInput({ b, productId, name, units, target, run }: { b: Branch; productId: string; name: string; units: number; target: number; run(a: PlayerAction, ok: string): void }) {
  const [v, setV] = useState(String(target))
  return (
    <div className="inline-form">
      <span className="small">{units.toLocaleString('vi-VN')} /</span>
      <input aria-label={`Mức nhập lại ${name} (${b.name})`} inputMode="numeric" value={v} onChange={e => setV(e.target.value.replace(/\D/g, ''))} />
      <button className="btn small" onClick={() => run({ kind: 'setItemTarget', branchId: b.id, productId, units: Number(v || 0) }, `Đã đặt mức nhập lại ${name}: ${Number(v || 0)}`)} aria-label={`Đặt mức nhập lại ${name}`}>Đặt</button>
    </div>
  )
}
