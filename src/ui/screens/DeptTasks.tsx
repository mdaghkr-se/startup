import { useState } from 'react'
import type { ActionResult, DeptId, GameState, PlayerAction, Task } from '../../sim/types'
import { addMonths, dateLabel } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { canApply, MESSAGES } from '../../sim/actions'
import { ruleNote } from '../../sim/legal'
import { getRuleSetById, type RuleKey } from '../../sim/rules/rules'
import { RuleNote } from '../components/RuleNote'
import { Icon } from '../icons'
import { formatVnd } from '../format'

/**
 * Danh sách việc của một phòng ban. Mỗi lựa chọn là một nút; nút bị khóa khi canApply từ chối,
 * và lý do (hết sức xử lý / không đủ tiền mặt) hiện ngay dưới việc đó.
 */
export function DeptTasks({ state, cfg, dept, act, onClose }: { state: GameState; cfg: GameConfig; dept: DeptId; act(a: PlayerAction): ActionResult; onClose(): void }) {
  const d = cfg.departments.find(x => x.id === dept)!
  const tasks = state.tasks.filter(t => t.dept === dept)
  const [error, setError] = useState<string | null>(null)
  return (
    <section className="panel" aria-labelledby="dept-title">
      <div className="panel-head">
        <h2 id="dept-title">Việc của phòng {d.name}</h2>
        <button className="btn small" onClick={onClose}>Đóng</button>
      </div>
      <p className="muted small">Sức xử lý còn {state.capacityLeft}. Việc chưa xử lý đến hạn sẽ tự nhận hậu quả mặc định.</p>
      {error && <p className="notice error" role="alert">{error}</p>}
      {tasks.length === 0 && <p className="muted">Phòng này không có việc nào tháng này.</p>}
      <ul className="task-list">
        {tasks.map(t => <TaskItem key={t.id} t={t} state={state} cfg={cfg} onResolve={(choiceId) => {
          const r = act({ kind: 'resolveTask', taskId: t.id, choiceId })
          setError(r.ok ? null : r.message)
        }} />)}
      </ul>
    </section>
  )
}

function TaskItem({ t, state, cfg, onResolve }: { t: Task; state: GameState; cfg: GameConfig; onResolve(choiceId: string): void }) {
  const noCapacity = t.cost > state.capacityLeft
  const branch = t.branchId ? state.branches.find(b => b.id === t.branchId) : null
  const note = t.ruleKey ? ruleNote(t.ruleKey as RuleKey, getRuleSetById(state.ruleSetId)) : null
  const checks = t.choices.map(c => canApply(state, { kind: 'resolveTask', taskId: t.id, choiceId: c.id }, cfg))
  const cashBlocked = checks.some(c => !c.ok && c.reason === 'not_enough_cash')
  return (
    <li className="task">
      <div className="task-head">
        <Icon name={t.icon} size={18} />
        <strong>{t.title}</strong>
        {t.carriedOver && <span className="tag warn">Dồn từ tháng trước</span>}
      </div>
      <p className="muted small">
        Hạn: cuối {dateLabel(addMonths(state.startDate, t.dueTurn))} · Tốn {t.cost} sức xử lý{branch ? ` · ${branch.name}` : ''}
      </p>
      {note && <RuleNote note={note} />}
      <div className="choices">
        {t.choices.map((c, i) => {
          const ok = checks[i].ok
          return (
            <button key={c.id} className="btn choice" disabled={!ok} onClick={() => onResolve(c.id)}>
              <span>{c.label}</span>
              <span className="num">{c.cashCost > 0 ? formatVnd(c.cashCost) : 'Không tốn tiền'}</span>
            </button>
          )
        })}
      </div>
      {noCapacity && <p className="reason">{MESSAGES.no_capacity}</p>}
      {!noCapacity && cashBlocked && <p className="reason">{MESSAGES.not_enough_cash}</p>}
    </li>
  )
}
