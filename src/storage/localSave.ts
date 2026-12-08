import type { GameState } from '../sim/types'
import { serialize, deserialize } from '../sim/save'
import type { LoadResult, SaveBackend, SaveResult } from './types'

export const SAVE_KEY = 'start-up.save.v1'
export const NO_STORAGE = 'Trình duyệt không cho lưu dữ liệu trên trang này'

/** localStorage có thể không tồn tại hoặc ném lỗi (chế độ riêng tư, iframe bị chặn, hết dung lượng). Mọi lỗi đều được bắt. */
function store(): Storage | null {
  try { return typeof localStorage === 'undefined' || !localStorage ? null : localStorage } catch { return null }
}

export function saveLocal(s: GameState): SaveResult {
  const ls = store()
  if (!ls) return { ok: false, message: NO_STORAGE }
  try { ls.setItem(SAVE_KEY, serialize(s)); return { ok: true } } catch { return { ok: false, message: NO_STORAGE } }
}

export function loadLocal(): LoadResult {
  const ls = store()
  if (!ls) return { ok: false, message: NO_STORAGE }
  let text: string | null
  try { text = ls.getItem(SAVE_KEY) } catch { return { ok: false, message: NO_STORAGE } }
  if (text === null) return { ok: 'empty' }
  return deserialize(text)
}

export function clearLocal(): void {
  try { store()?.removeItem(SAVE_KEY) } catch { /* không lưu được thì cũng không cần xóa */ }
}

export const localBackend: SaveBackend = { save: saveLocal, load: loadLocal, clear: clearLocal }
