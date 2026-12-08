import type { DeptId, GameState } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { Room } from '../components/Room'
import { Icon } from '../icons'

/** Sơ đồ trụ sở: một nhà ống cắt dọc, mỗi phòng ban là một phòng; tầng trệt là mặt tiền cửa hàng. */
export function Headquarters({ state, cfg, selected, onOpenDept }: { state: GameState; cfg: GameConfig; selected: DeptId | null; onOpenDept(d: DeptId): void }) {
  const ind = cfg.industries[state.industry]
  const last = state.history.at(-1)
  const floors = [cfg.departments.slice(4, 7), cfg.departments.slice(2, 4), cfg.departments.slice(0, 2)]
  return (
    <section className="hq" aria-label="Sơ đồ trụ sở">
      <svg className="roof" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 60 L40 8 L360 8 L400 60 Z" className="roof-fill" />
        {Array.from({ length: 19 }, (_, i) => <line key={i} x1={40 + i * 17} y1={10} x2={20 + i * 19.5} y2={60} className="roof-line" />)}
        <rect x="170" y="0" width="60" height="10" rx="2" className="roof-ridge" />
      </svg>
      <div className="building">
        {floors.map((row, i) => (
          <div className={`floor cols-${row.length}`} key={i}>
            {row.map(d => (
              <Room key={d.id} dept={d} open={state.depts.includes(d.id)} count={state.tasks.filter(t => t.dept === d.id).length}
                selected={selected === d.id} onOpen={() => onOpenDept(d.id)} />
            ))}
          </div>
        ))}
        <div className="shopfront">
          <svg className="awning" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${i * 40} 0 h40 v16 q-10 8 -20 0 q-10 8 -20 0 Z`} className={i % 2 ? 'aw-a' : 'aw-b'} />)}
          </svg>
          <div className="shop-sign">
            <Icon name={ind.icon} size={22} />
            <span>{ind.name} · {state.branches.length} cửa hàng</span>
          </div>
          <div className="shop-stats">
            <span>{last ? `${last.customers.toLocaleString('vi-VN')} ${ind.unitName} tháng trước` : 'Tháng đầu tiên'}</span>
            <span>{state.legalForm === 'household' ? 'Hộ kinh doanh' : cfg.legalFormNames[state.legalForm]}</span>
          </div>
        </div>
      </div>
    </section>
  )
}
