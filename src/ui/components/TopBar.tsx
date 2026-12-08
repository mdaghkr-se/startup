import type { GameState } from '../../sim/types'
import { currentDate, dateLabel } from '../../sim/types'
import { maxTurns } from '../../sim/newGame'
import { formatVnd } from '../format'

export function TopBar({ state, onEndTurn }: { state: GameState; onEndTurn(): void }) {
  const last = state.history.at(-1)
  const profit = last?.total.profit ?? null
  const playing = state.status.kind === 'playing'
  return (
    <header className="topbar" role="banner">
      <div className="brand">Start-up</div>
      <div className="when">
        <strong>{dateLabel(currentDate(state))}</strong>
        <span className="muted">Lượt {state.turn + 1}/{maxTurns(state)}</span>
      </div>
      <dl className="figures">
        <div className={state.cash < 0 ? 'fig-item neg' : 'fig-item'}>
          <dt>Tiền mặt</dt>
          <dd>{formatVnd(state.cash)}</dd>
        </div>
        <div className={profit !== null && profit < 0 ? 'fig-item neg' : 'fig-item'}>
          <dt>Lợi nhuận tháng trước</dt>
          <dd>{profit === null ? 'Chưa có' : formatVnd(profit)}</dd>
        </div>
        <div className="fig-item">
          <dt>Sức xử lý còn</dt>
          <dd>{state.capacityLeft}</dd>
        </div>
      </dl>
      <button className="btn primary" onClick={onEndTurn} disabled={!playing}>Kết thúc tháng</button>
    </header>
  )
}
