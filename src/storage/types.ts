import type { GameState } from '../sim/types'

export type SaveResult = { ok: true } | { ok: false; message: string }
export type LoadResult = { ok: true; state: GameState } | { ok: false; message: string } | { ok: 'empty' }

/** Nơi tự lưu ván chơi. null nghĩa là không lưu (dùng trong test). */
export interface SaveBackend {
  save(s: GameState): SaveResult
  load(): LoadResult
  clear(): void
}
