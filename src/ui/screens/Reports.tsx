import { useState } from 'react'
import type { GameState } from '../../sim/types'
import { addMonths, dateLabel } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { StatementTable } from '../components/StatementTable'
import { formatVnd } from '../format'

/**
 * Báo cáo tài chính. Lợi nhuận (dồn tích) và dòng tiền (tiền thật vào/ra) luôn nằm ở hai cột riêng,
 * vì một doanh nghiệp có lãi vẫn có thể hết tiền.
 */
export function Reports({ state, cfg }: { state: GameState; cfg: GameConfig }) {
  // null = luôn theo tháng mới nhất; chỉ cố định khi người chơi tự chọn một tháng.
  const [idx, setIdx] = useState<number | null>(null)
  const [openComp, setOpenComp] = useState<string | null>(null)
  if (state.history.length === 0) return <section className="panel"><h2>Báo cáo tài chính</h2><p className="muted">Chưa có báo cáo. Báo cáo đầu tiên có sau khi kết thúc tháng đầu.</p></section>
  const i = idx === null ? state.history.length - 1 : Math.min(Math.max(idx, 0), state.history.length - 1)
  const rec = state.history[i]
  const branchName = (id: string) => id === 'hq' ? 'Trụ sở' : state.branches.find(b => b.id === id)?.name ?? id
  const rows = Object.entries(rec.byBranch).sort(([a], [b]) => (a === 'hq' ? 1 : 0) - (b === 'hq' ? 1 : 0))
  const recent = state.history.slice(-12)
  return (
    <div className="reports">
      <section className="panel">
        <div className="panel-head">
          <h2>Báo cáo {dateLabel(rec.date)}</h2>
          <label>Tháng
            <select value={i} onChange={e => { const v = Number(e.target.value); setIdx(v === state.history.length - 1 ? null : v) }}>
              {state.history.map((h, k) => <option key={k} value={k}>{dateLabel(h.date)}</option>)}
            </select>
          </label>
        </div>
        <table>
          <caption>Theo chi nhánh</caption>
          <thead><tr><th scope="col">Đơn vị</th><th scope="col" className="num">Doanh thu</th><th scope="col" className="num">Lợi nhuận</th><th scope="col" className="num">Dòng tiền</th></tr></thead>
          <tbody>
            {rows.map(([id, st]) => (
              <tr key={id}><th scope="row">{branchName(id)}</th><td className="num">{formatVnd(st.revenue)}</td>
                <td className={st.profit < 0 ? 'num neg' : 'num'}>{formatVnd(st.profit)}</td><td className={st.netCash < 0 ? 'num neg' : 'num'}>{formatVnd(st.netCash)}</td></tr>
            ))}
            <tr className="total"><th scope="row">Toàn doanh nghiệp</th><td className="num">{formatVnd(rec.total.revenue)}</td>
              <td className={rec.total.profit < 0 ? 'num neg' : 'num'}>{formatVnd(rec.total.profit)}</td><td className={rec.total.netCash < 0 ? 'num neg' : 'num'}>{formatVnd(rec.total.netCash)}</td></tr>
          </tbody>
        </table>
        <div className="two-col">
          <StatementTable st={rec.total} caption="Chi tiết toàn doanh nghiệp" />
          <dl className="kv">
            <dt>Tiền mặt cuối tháng</dt><dd>{formatVnd(rec.cashEnd)}</dd>
            <dt>Hàng tồn kho</dt><dd>{formatVnd(rec.inventory)}</dd>
            <dt>Công nợ phải thu</dt><dd>{formatVnd(rec.receivables)}</dd>
            <dt>Dư nợ vay</dt><dd>{formatVnd(rec.debt)}</dd>
            <dt>Tiền phạt</dt><dd>{formatVnd(rec.penalties)} <span className="muted small">(số của game, không phải mức phạt theo pháp luật)</span></dd>
            <dt>Khách</dt><dd>{rec.customers.toLocaleString('vi-VN')} ({Math.round(rec.customerShare * 100)}% thị phần khu vực)</dd>
          </dl>
        </div>
        <h3>Kênh bán và chi phí quản lý</h3>
        <dl className="kv">
          <dt>Quảng cáo</dt><dd>{formatVnd(rec.channels.adsSpend)} · thêm khoảng {rec.channels.adsCustomers.toLocaleString('vi-VN')} khách</dd>
          <dt>Đơn online</dt><dd>{rec.channels.onlineOrders.toLocaleString('vi-VN')} đơn · hoa hồng {formatVnd(rec.channels.onlineCommission)}</dd>
          <dt>Chương trình khách quen</dt><dd>{formatVnd(rec.channels.loyaltyCost)}</dd>
          <dt>Người làm thay</dt><dd>{formatVnd(rec.channels.delegationCost)}</dd>
          <dt>Phụ cấp quản lý chi nhánh</dt><dd>{formatVnd(rec.channels.managerWages)}</dd>
          <dt>Chi phí trụ sở theo quy mô</dt><dd>{formatVnd(rec.channels.overhead)}</dd>
          {rec.channels.spanPenalty > 0 && <><dt>Vượt sức quản lý</dt><dd className="neg">sức hút giảm {Math.round(rec.channels.spanPenalty * 100)}%</dd></>}
        </dl>
        {rec.events.length > 0 && <><h3>Sự kiện</h3><ul className="events">{rec.events.map(e => <li key={e}>{e}</li>)}</ul></>}
        {rec.notices.length > 0 && <><h3>Tin trong tháng</h3><ul className="events muted">{rec.notices.map(e => <li key={e}>{e}</li>)}</ul></>}
      </section>
      <section className="panel">
        <h2>12 tháng gần nhất</h2>
        <table>
          <caption className="sr-only">Lợi nhuận và dòng tiền theo tháng</caption>
          <thead><tr><th scope="col">Tháng</th><th scope="col" className="num">Doanh thu</th><th scope="col" className="num">Lợi nhuận</th><th scope="col" className="num">Dòng tiền</th><th scope="col" className="num">Tiền mặt cuối tháng</th></tr></thead>
          <tbody>{recent.map(h => (
            <tr key={h.turn}><th scope="row">{dateLabel(h.date)}</th><td className="num">{formatVnd(h.total.revenue)}</td>
              <td className={h.total.profit < 0 ? 'num neg' : 'num'}>{formatVnd(h.total.profit)}</td><td className={h.total.netCash < 0 ? 'num neg' : 'num'}>{formatVnd(h.total.netCash)}</td>
              <td className={h.cashEnd < 0 ? 'num neg' : 'num'}>{formatVnd(h.cashEnd)}</td></tr>
          ))}</tbody>
        </table>
      </section>
      <section className="panel">
        <h2>Báo cáo của đối thủ</h2>
        <ul className="comp-list">
          {state.competitors.map(c => {
            const region = cfg.regions.find(r => r.id === c.regionId)!.name
            const st = c.history.at(-1)
            const open = openComp === c.id
            return (
              <li key={c.id}>
                <div className="comp-head">
                  <span><strong>{c.name}</strong> · {region} · {cfg.strategies[c.strategy].name}{c.active ? '' : ' · đã đóng cửa'}</span>
                  <button className="btn small" aria-expanded={open} onClick={() => setOpenComp(open ? null : c.id)}>{`Xem báo cáo ${c.name}`}</button>
                </div>
                {open && (st
                  ? <StatementTable st={st} caption={`Báo cáo của ${c.name}`} />
                  : <p className="muted">Chưa có báo cáo của đối thủ này ({dateLabel(addMonths(state.startDate, state.turn))}).</p>)}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
