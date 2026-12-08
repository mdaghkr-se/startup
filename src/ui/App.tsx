import { useState } from 'react'
import type { DeptId, GameState } from '../sim/types'
import { defaultConfig, type GameConfig } from '../sim/config'
import type { SaveBackend } from '../storage/types'
import { useGame } from './store'
import { TopBar } from './components/TopBar'
import { Headquarters } from './screens/Headquarters'
import { DeptTasks } from './screens/DeptTasks'
import { MonthPanel } from './screens/MonthPanel'

type Tab = 'hq' | 'ops' | 'reports' | 'ranking'

export function App({ initialState = null, storage, cfg = defaultConfig }: { initialState?: GameState | null; storage: SaveBackend | null; cfg?: GameConfig }) {
  const game = useGame(cfg, initialState, storage)
  const [tab, setTab] = useState<Tab>('hq')
  const [dept, setDept] = useState<DeptId | null>(null)
  const s = game.state
  if (!s) return <main className="app"><p>Chưa có ván chơi.</p></main>
  return (
    <div className="app">
      <TopBar state={s} onEndTurn={() => { game.endTurn(); setDept(null) }} />
      <nav className="tabs" aria-label="Màn hình">
        {([['hq', 'Trụ sở'], ['ops', 'Điều hành'], ['reports', 'Báo cáo tài chính'], ['ranking', 'Xếp hạng']] as const).map(([id, label]) => (
          <button key={id} className={tab === id ? 'tab active' : 'tab'} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
      {tab === 'hq' && (
        <main className="hq-layout">
          <Headquarters state={s} cfg={cfg} selected={dept} onOpenDept={setDept} />
          {dept
            ? <DeptTasks state={s} cfg={cfg} dept={dept} act={game.dispatch} onClose={() => setDept(null)} />
            : <MonthPanel state={s} cfg={cfg} />}
        </main>
      )}
    </div>
  )
}
