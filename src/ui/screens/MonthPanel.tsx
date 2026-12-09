import type { GameState } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { formatVnd, shortVnd } from '../format'
import { ruleNote } from '../../sim/legal'
import { rulesOf } from '../../sim/rules/rules'
import { RuleNote } from '../components/RuleNote'

/** Bảng bên phải khi chưa chọn phòng: sự kiện của tháng, việc đang chờ, khoản sắp đến hạn. */
export function MonthPanel({ state, cfg }: { state: GameState; cfg: GameConfig }) {
  const open = state.tasks.length
  const dueNow = state.tasks.filter(t => t.dueTurn === state.turn).length
  const taxOwed = state.taxes.reduce((a, x) => a + x.amount + x.lateInterest - x.paid, 0)
  const receivables = state.receivables.reduce((a, r) => a + r.amount, 0)
  const debt = state.loans.reduce((a, l) => a + l.balance, 0)
  return (
    <section className="panel" aria-labelledby="month-title">
      <h2 id="month-title">Tháng này</h2>
      {state.monthEvents.length > 0
        ? <ul className="events">{state.monthEvents.map(e => <li key={e}>{e}</li>)}</ul>
        : <p className="muted">Không có biến động đặc biệt.</p>}
      {state.monthNotices.length > 0 && <ul className="events muted small">{state.monthNotices.map(e => <li key={e}>{e}</li>)}</ul>}
      <dl className="kv">
        <dt>Việc đang chờ</dt><dd>{open} việc, {dueNow} việc hết hạn cuối tháng này</dd>
        <dt>Công nợ phải thu</dt><dd>{formatVnd(receivables)}</dd>
        <dt>Thuế còn phải nộp</dt><dd>{formatVnd(taxOwed)}</dd>
        <dt>Dư nợ vay</dt><dd>{formatVnd(debt)}</dd>
        <dt>Độ nhận biết thương hiệu</dt><dd>{state.awareness}/100</dd>
      </dl>
      <RuleNote note={ruleNote(state.legalForm === 'household' ? 'household.vat_pit_threshold' : 'company.cit_rate', rulesOf(state))} />
      <h3>Chi nhánh</h3>
      <ul className="branches">
        {state.branches.map(b => {
          const region = cfg.regions.find(r => r.id === b.regionId)!
          const st = state.history.at(-1)?.byBranch[b.id]
          return <li key={b.id}><strong>{b.name}</strong> · {region.name}{st ? ` · doanh thu ${shortVnd(st.revenue)} · lợi nhuận ${shortVnd(st.profit)}` : ''}</li>
        })}
      </ul>
      <p className="muted small">Bấm vào một phòng trên sơ đồ để xử lý việc của phòng đó. Xem chi tiết từng chi nhánh ở tab Chi nhánh.</p>
    </section>
  )
}
