import { useEffect, useRef, useState } from 'react'
import { pauseReasons } from '../sim/autoplay'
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
import { Branches } from './screens/Branches'
import { Market } from './screens/Market'
import { Assets } from './screens/Assets'
import { SaveMenu } from './components/SaveMenu'
import { ErrorBoundary } from './components/ErrorBoundary'

type Tab = 'hq' | 'branches' | 'market' | 'ops' | 'assets' | 'reports' | 'ranking' | 'save'

/** Thời gian giữa hai tháng khi Chạy tiếp, mili giây. */
export const AUTO_RUN_MS = 600

const UNSAVED = 'Tiến trình chưa được lưu trên trình duyệt này'
const DISCLAIMER = 'Game chỉ mô phỏng để học, không thay thế tư vấn pháp lý hoặc thuế thật. Tiền phạt trong game là số của game, không phải mức phạt theo quy định pháp luật.'

/**
 * startupNotice: lý do không mở được ván tự lưu lúc tải trang (dữ liệu hỏng).
 * storageBlocked: trình duyệt không cho lưu ngay từ đầu.
 */
export function App({ initialState = null, storage, cfg = defaultConfig, startupNotice = null, storageBlocked = false }: { initialState?: GameState | null; storage: SaveBackend | null; cfg?: GameConfig; startupNotice?: string | null; storageBlocked?: boolean }) {
  const game = useGame(cfg, initialState, storage)
  const [tab, setTab] = useState<Tab>('hq')
  const [dept, setDept] = useState<DeptId | null>(null)
  const [running, setRunning] = useState(false)
  const [paused, setPaused] = useState<string[]>([])
  const s = game.state
  // Chạy tiếp: mỗi lần state đổi thì hẹn kết thúc tháng kế tiếp; có lý do dừng thì dừng và hiện lý do.
  const gameRef = useRef(game)
  gameRef.current = game
  useEffect(() => {
    if (!running || !s || s.status.kind !== 'playing') return
    const id = setTimeout(() => {
      const prev = gameRef.current.state
      const next = gameRef.current.endTurn()
      if (!prev || !next) { setRunning(false); return }
      const why = pauseReasons(prev, next, cfg)
      if (why.length) { setRunning(false); setPaused(why) }
    }, AUTO_RUN_MS)
    return () => clearTimeout(id)
  }, [running, s, cfg])
  const load = (n: GameState) => { game.load(n); setTab('hq'); setDept(null); setRunning(false); setPaused([]) }
  const unsaved = storageBlocked || (game.saveStatus !== null && !game.saveStatus.ok)
  const warning = unsaved
    ? <p className="notice error" role="alert">{UNSAVED}. Hãy vào "Lưu ván" và bấm "Xuất file lưu" (hoặc "Sao chép mã lưu") để giữ tiến trình.</p>
    : null
  const startup = startupNotice ? <p className="notice error" role="alert">Không mở được ván đã lưu: {startupNotice}</p> : null
  const turnError = game.turnError ? <p className="notice error" role="alert">{game.turnError}</p> : null
  const footer = <footer className="disclaimer">{DISCLAIMER}</footer>
  if (!s) return (
    <div className="app">
      {startup}{warning}
      <NewGame cfg={cfg} onStart={o => { game.newGame(o); setTab('hq'); setDept(null); setRunning(false); setPaused([]) }} />
      <div className="newgame"><SaveMenu state={null} onLoad={load} /></div>
      {footer}
    </div>
  )
  // Dữ liệu ván lỗi làm hỏng việc dựng giao diện: hiện màn khôi phục thay vì trang trắng.
  const recover = (reset: () => void) => (
    <main className="newgame">
      <section className="panel">
        <h1>Ván chơi gặp lỗi và không hiển thị được</h1>
        <p>Dữ liệu của ván này có thể đã bị hỏng. Bạn có thể bắt đầu ván mới hoặc nhập một file lưu khác.</p>
        <button className="btn primary" onClick={() => { setRunning(false); game.quit(); setTab('hq'); setDept(null); reset() }}>Ván mới</button>
      </section>
      <SaveMenu state={null} onLoad={n => { load(n); reset() }} />
    </main>
  )
  return (
    <div className="app">
      <ErrorBoundary key={s.seed} fallback={recover}>
        {s.status.kind !== 'playing'
          ? <>{warning}<Ending state={s} cfg={cfg} onNewGame={() => { setRunning(false); setPaused([]); game.quit() }} /></>
          : <>
            <TopBar state={s} running={running}
              onEndTurn={() => { game.endTurn(); setDept(null); setPaused([]) }}
              onRun={() => { setPaused([]); setDept(null); setRunning(true) }}
              onStop={() => setRunning(false)} />
            {warning}{turnError}
            {running && <p className="notice" role="status">Đang chạy tiếp: các tháng tự trôi và sẽ dừng khi có việc cần bạn quyết định.</p>}
            {paused.length > 0 && !running && (
              <div className="notice warn" role="alert">
                <strong>Đã dừng vì:</strong>
                <ul>{paused.map(p => <li key={p}>{p}</li>)}</ul>
              </div>
            )}
            <nav className="tabs" aria-label="Màn hình">
              {([['hq', 'Trụ sở'], ['branches', 'Chi nhánh'], ['market', 'Thị trường'], ['ops', 'Điều hành'], ['assets', 'Tài sản'], ['reports', 'Báo cáo tài chính'], ['ranking', 'Xếp hạng'], ['save', 'Lưu ván']] as const).map(([id, label]) => (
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
            {tab === 'branches' && <main><Branches state={s} cfg={cfg} act={game.dispatch} /></main>}
            {tab === 'market' && <main><Market state={s} cfg={cfg} /></main>}
            {tab === 'ops' && <main><Operations state={s} cfg={cfg} act={game.dispatch} /></main>}
            {tab === 'assets' && <main><Assets state={s} cfg={cfg} act={game.dispatch} /></main>}
            {tab === 'reports' && <main><Reports state={s} cfg={cfg} /></main>}
            {tab === 'ranking' && <main><Ranking state={s} cfg={cfg} /></main>}
            {tab === 'save' && <main><SaveMenu state={s} onLoad={load} /></main>}
          </>}
      </ErrorBoundary>
      {footer}
    </div>
  )
}
