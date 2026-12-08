import { useState } from 'react'
import type { DeptId, GameState } from '../sim/types'
import { defaultConfig, type GameConfig } from '../sim/config'
import type { SaveBackend } from '../storage/types'
import { useGame } from './store'
import { TopBar } from './components/TopBar'
import { Headquarters } from './screens/Headquarters'
import { DeptTasks } from './screens/DeptTasks'
import { MonthPanel } from './screens/MonthPanel'
import { NewGame } from './screens/NewGame'
import { Reports } from './screens/Reports'
import { Ranking } from './screens/Ranking'
import { Ending } from './screens/Ending'
import { Operations } from './screens/Operations'

type Tab = 'hq' | 'ops' | 'reports' | 'ranking'

export function App({ initialState = null, storage, cfg = defaultConfig }: { initialState?: GameState | null; storage: SaveBackend | null; cfg?: GameConfig }) {
  const game = useGame(cfg, initialState, storage)
  const [tab, setTab] = useState<Tab>('hq')
  const [dept, setDept] = useState<DeptId | null>(null)
  const s = game.state
  if (!s) return <div className="app"><NewGame cfg={cfg} onStart={o => { game.newGame(o); setTab('hq'); setDept(null) }} /></div>
  if (s.status.kind !== 'playing') return <div className="app"><Ending state={s} cfg={cfg} onNewGame={game.quit} /></div>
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
      {tab === 'ops' && <main><Operations state={s} cfg={cfg} act={game.dispatch} /></main>}
      {tab === 'reports' && <main><Reports state={s} cfg={cfg} /></main>}
      {tab === 'ranking' && <main><Ranking state={s} cfg={cfg} /></main>}
    </div>
  )
}
