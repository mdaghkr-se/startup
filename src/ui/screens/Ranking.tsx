import type { GameState } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { rankings } from '../../sim/ranking'
import { formatVnd } from '../format'

/** Xếp hạng theo giá trị doanh nghiệp: tiền + tồn kho + phải thu − nợ + 3 × lợi nhuận dương 12 tháng. */
export function Ranking({ state, cfg }: { state: GameState; cfg: GameConfig }) {
  const rows = rankings(state, cfg)
  return (
    <section className="panel">
      <h2>Xếp hạng</h2>
      <p className="muted small">Giá trị doanh nghiệp = tiền mặt + hàng tồn + công nợ phải thu − nợ vay + {cfg.valuationMultiple} × lợi nhuận 12 tháng gần nhất (nếu dương).</p>
      <table>
        <caption className="sr-only">Bảng xếp hạng doanh nghiệp</caption>
        <thead><tr><th scope="col">Hạng</th><th scope="col">Doanh nghiệp</th><th scope="col">Chiến lược · Khu vực</th><th scope="col" className="num">Chi nhánh</th><th scope="col" className="num">Doanh thu 12 tháng</th><th scope="col" className="num">Giá trị</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className={r.isPlayer ? 'highlight' : undefined} aria-current={r.isPlayer ? 'true' : undefined}>
              <td>{i + 1}</td>
              <td>{r.name}</td>
              <td>{r.isPlayer ? '—' : `${r.strategy} · ${cfg.regions.find(x => x.id === r.regionId)?.name ?? ''}`}</td>
              <td className="num">{r.branches}</td>
              <td className="num">{formatVnd(r.revenue12m)}</td>
              <td className={r.value < 0 ? 'num neg' : 'num'}>{formatVnd(r.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
