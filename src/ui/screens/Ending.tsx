import type { GameState } from '../../sim/types'
import { dateLabel } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { buildEndingReport } from '../../sim/endings'
import { valuation } from '../../sim/ranking'
import { endingArt } from '../illustrations'
import { formatVnd } from '../format'

/** Màn kết thúc: thắng/thua, nguyên nhân, 3 tháng có quyết định tốn tiền nhất, nút chơi ván mới. */
export function Ending({ state, cfg, onNewGame }: { state: GameState; cfg: GameConfig; onNewGame(): void }) {
  const r = buildEndingReport(state, cfg)
  const won = r.status.kind === 'won'
  const art = r.status.kind === 'lost' ? endingArt[r.status.ending] : endingArt.won
  return (
    <main className="ending">
      <section className="panel">
        <img src={art} alt="" width={160} height={120} />
        <p className={won ? 'pos' : 'neg'}><strong>{won ? 'Bạn thắng' : 'Bạn thua'}</strong></p>
        <h1>{r.title}</h1>
        <p>{r.cause}</p>
        <dl className="kv">
          <dt>Số tháng đã chơi</dt><dd>{state.history.length}</dd>
          <dt>Tiền mặt</dt><dd>{formatVnd(state.cash)}</dd>
          <dt>Giá trị doanh nghiệp</dt><dd>{formatVnd(valuation(state, cfg))}</dd>
        </dl>
        <h2 id="decisive">3 tháng quyết định</h2>
        {r.decisiveTurns.length === 0
          ? <p className="muted">Không có tháng nào mà quyết định của bạn làm giảm tiền mặt.</p>
          : (
            <ol className="decisive" aria-labelledby="decisive">
              {r.decisiveTurns.map(t => (
                <li key={t.turn}>
                  <strong>{dateLabel(t.date)}</strong> · ảnh hưởng tiền mặt <span className="neg">{formatVnd(t.cashImpact)}</span>
                  <p className="small">{t.decisions.map(d => `${d.label}: ${formatVnd(d.cashImpact)}`).join('; ')}</p>
                </li>
              ))}
            </ol>
          )}
        <button className="btn primary big" onClick={onNewGame}>Chơi ván mới</button>
      </section>
    </main>
  )
}
