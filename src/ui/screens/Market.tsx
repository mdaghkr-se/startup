import type { GameState } from '../../sim/types'
import { addMonths, currentDate, dateLabel } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { qualityNames } from '../../sim/config/industries'
import { trendMult } from '../../sim/catalog'
import { marketSeason, regionDemand } from '../../sim/market'
import { formatVnd } from '../format'

/**
 * Thị trường: lịch mùa vụ 3 tháng tới, nhu cầu từng món theo mùa và xu hướng, biến động giá,
 * và đối thủ ở từng khu vực. Mọi số lấy từ cùng công thức mà mô phỏng dùng để chia khách.
 */
export function Market({ state, cfg }: { state: GameState; cfg: GameConfig }) {
  const now = currentDate(state)
  const months = [0, 1, 2].map(i => addMonths(now, i))
  const ms = cfg.marketSeasons[state.industry]
  const last = state.history.at(-1)
  const mods = state.modifiers.filter(m => m.untilTurn >= state.turn && m.kind !== 'supplyPct')
  const modName = { cogsPct: 'Giá nhập', demandPct: 'Lượng khách', competitorBoost: 'Sức hút đối thủ', supplyPct: 'Giao hàng' } as const
  return (
    <div className="ops">
      <section className="panel">
        <h2>Mùa vụ 3 tháng tới</h2>
        <table>
          <caption className="sr-only">Hệ số lượng khách của cả thị trường theo tháng</caption>
          <thead><tr><th scope="col">Tháng</th><th scope="col" className="num">Lượng khách so với bình thường</th><th scope="col">Ghi chú</th></tr></thead>
          <tbody>{months.map(d => (
            <tr key={`${d.year}-${d.month}`}><th scope="row">{dateLabel(d)}</th>
              <td className="num">{Math.round(marketSeason(state, cfg, d.month) * 100)}%</td>
              <td>{ms.notes[d.month] ?? '—'}</td></tr>
          ))}</tbody>
        </table>
        <p className="muted small">Mặt bằng giá thị trường hiện gấp {state.priceLevel.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} lần lúc bắt đầu; tăng {cfg.priceRisePct}% vào tháng 1 hằng năm, lương tăng {cfg.wageRisePct}%.</p>
      </section>

      <section className="panel">
        <h2>Nhu cầu từng {state.industry === 'restaurant' ? 'món' : 'nhóm hàng'}</h2>
        <p className="muted small">Hệ số khách chọn món so với mức nền, gồm mùa vụ và xu hướng hiện tại. Trên 100% là đang được chuộng.</p>
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Nhu cầu theo tháng</caption>
            <thead><tr><th scope="col">Món</th><th scope="col">Mùa vụ</th>{months.map(d => <th key={d.month} scope="col" className="num">Th{d.month}</th>)}<th scope="col">Xu hướng</th></tr></thead>
            <tbody>{cfg.products[state.industry].map(p => {
              const trend = state.trends.find(t => t.productId === p.id && t.untilTurn >= state.turn)
              return (
                <tr key={p.id}>
                  <th scope="row">{p.name}</th>
                  <td className="small">{cfg.seasonProfiles[p.season].name}</td>
                  {months.map((d, i) => {
                    const turn = state.turn + i
                    const v = cfg.seasonProfiles[p.season].months[d.month - 1] * trendMult({ trends: state.trends, turn }, p.id)
                    return <td key={d.month} className={v >= 1.15 ? 'num good' : v <= 0.85 ? 'num neg' : 'num'}>{Math.round(v * 100)}%</td>
                  })}
                  <td className="small">{trend ? `${trend.pct > 0 ? '+' : ''}${trend.pct}% đến ${dateLabel(addMonths(state.startDate, trend.untilTurn))}` : '—'}</td>
                </tr>
              )
            })}</tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Biến động đang diễn ra</h2>
        {mods.length === 0 && state.trends.length === 0
          ? <p className="muted">Không có biến động đặc biệt.</p>
          : <ul className="events">
            {mods.map((m, i) => <li key={i}>{modName[m.kind]} {m.pct > 0 ? '+' : ''}{m.pct}% đến hết {dateLabel(addMonths(state.startDate, m.untilTurn))}{m.label ? ` · ${m.label}` : ''}</li>)}
            {state.trends.map(t => <li key={t.productId}>{t.label}</li>)}
          </ul>}
      </section>

      <section className="panel">
        <h2>Khu vực và đối thủ</h2>
        <p className="muted small">Lượng khách tháng này của khu vực tính cho phân khúc {cfg.segments[state.segment].name} của bạn; khách chia cho các cửa hàng theo sức hút (giá, chất lượng, vị trí, độ nhận biết, phục vụ).</p>
        {cfg.regions.map(r => {
          const mine = state.branches.filter(b => b.regionId === r.id)
          const myCust = mine.reduce((a, b) => a + (last?.byItem[b.id]?.reduce((x, i) => x + i.units, 0) ?? 0), 0)
          const comps = state.competitors.filter(c => c.regionId === r.id)
          return (
            <div key={r.id} className="region">
              <h3>{r.name} · khoảng {regionDemand(state, r.id, cfg).toLocaleString('vi-VN')} khách tháng này</h3>
              <p className="small">{mine.length ? `Bạn có ${mine.map(b => b.name).join(', ')} · ${myCust.toLocaleString('vi-VN')} khách tháng trước` : 'Bạn chưa có chi nhánh ở đây'}</p>
              <table>
                <caption className="sr-only">Đối thủ ở {r.name}</caption>
                <thead><tr><th scope="col">Đối thủ</th><th scope="col">Chiến lược</th><th scope="col" className="num">Giá bình quân</th><th scope="col">Chất lượng</th><th scope="col" className="num">Khách tháng trước</th></tr></thead>
                <tbody>{comps.map(c => (
                  <tr key={c.id}>
                    <th scope="row">{c.name}{c.active ? '' : ' · đã đóng cửa'}</th>
                    <td>{cfg.strategies[c.strategy].name}</td>
                    <td className="num">{formatVnd(c.factors.price)}</td>
                    <td>{qualityNames[Math.max(0, Math.min(4, Math.round(c.factors.quality / 20) - 1))]}</td>
                    <td className="num">{c.active ? c.lastCustomers.toLocaleString('vi-VN') : '—'}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        })}
      </section>
    </div>
  )
}
