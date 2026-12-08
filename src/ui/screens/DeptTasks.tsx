import type { DeptId, GameState, PlayerAction, ActionResult } from '../../sim/types'
import type { GameConfig } from '../../sim/config'

export function DeptTasks({ state, cfg, dept }: { state: GameState; cfg: GameConfig; dept: DeptId; act(a: PlayerAction): ActionResult; onClose(): void }) {
  const d = cfg.departments.find(x => x.id === dept)!
  const tasks = state.tasks.filter(t => t.dept === dept)
  return (
    <section className="panel" aria-labelledby="dept-title">
      <h2 id="dept-title">Việc của phòng {d.name}</h2>
      <ul>{tasks.map(t => <li key={t.id}>{t.title}</li>)}</ul>
    </section>
  )
}
