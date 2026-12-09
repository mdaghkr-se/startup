import { useCallback, useState } from 'react'
import type { ActionResult, GameState, PlayerAction } from '../sim/types'
import type { GameConfig } from '../sim/config'
import { applyAction } from '../sim/actions'
import { endTurn as simEndTurn, newGame as simNewGame } from '../sim/turn'
import type { NewGameOptions } from '../sim/newGame'
import type { SaveBackend, SaveResult } from '../storage/types'

export interface GameApi {
  state: GameState | null
  saveStatus: SaveResult | null
  /** Lỗi khi kết thúc tháng (dữ liệu ván hỏng); ván giữ nguyên. */
  turnError: string | null
  dispatch(a: PlayerAction): ActionResult
  /** Kết thúc tháng; trả về state mới, hoặc null nếu không kết thúc được. */
  endTurn(): GameState | null
  newGame(o: NewGameOptions): void
  load(s: GameState): void
  quit(): void
}

/** Bọc phần mô phỏng: giữ state hiện tại, tự lưu sau mỗi tháng nếu có nơi lưu. */
export function useGame(cfg: GameConfig, initial: GameState | null, storage: SaveBackend | null): GameApi {
  const [state, setState] = useState<GameState | null>(initial)
  const [saveStatus, setSaveStatus] = useState<SaveResult | null>(null)
  const [turnError, setTurnError] = useState<string | null>(null)
  const persist = useCallback((s: GameState) => { if (storage) setSaveStatus(storage.save(s)) }, [storage])
  const dispatch = useCallback((a: PlayerAction): ActionResult => {
    if (!state) return { ok: false, reason: 'unknown_target', message: 'Chưa có ván chơi' }
    const r = applyAction(state, a, cfg)
    if (r.ok) setState(r.state)
    return r
  }, [state, cfg])
  const endTurn = useCallback((): GameState | null => {
    if (!state) return null
    let n: GameState
    try { n = simEndTurn(state, cfg) } catch {
      setTurnError('Không kết thúc được tháng: dữ liệu ván chơi bị hỏng. Hãy bắt đầu ván mới hoặc nhập một file lưu khác.')
      return null
    }
    setTurnError(null)
    setState(n)
    persist(n)
    return n
  }, [state, cfg, persist])
  const newGame = useCallback((o: NewGameOptions) => {
    const n = simNewGame(o, cfg)
    setState(n)
    persist(n)
  }, [cfg, persist])
  const load = useCallback((s: GameState) => { setState(s); persist(s) }, [persist])
  const quit = useCallback(() => { setState(null); storage?.clear() }, [storage])
  return { state, saveStatus, turnError, dispatch, endTurn, newGame, load, quit }
}
