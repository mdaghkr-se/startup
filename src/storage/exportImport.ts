import type { GameState } from '../sim/types'
import { currentDate } from '../sim/types'
import { serialize, deserialize } from '../sim/save'

interface DownloadsApi { save(r: { filename: string; data: string }): Promise<{ status: 'saved' | 'delivered' }> }
type ClaudeRuntime = { use?: (name: string) => Promise<unknown> }

/** Lấy quyền năng tải file của trang artifact; null nếu trang không được cấp hoặc chạy ngoài Claude. */
export async function getDownloads(): Promise<DownloadsApi | null> {
  try {
    const c = (window as unknown as { claude?: ClaudeRuntime }).claude
    const d = await c?.use?.('downloads')
    return d && typeof (d as DownloadsApi).save === 'function' ? (d as DownloadsApi) : null
  } catch { return null }
}

export function saveFilename(s: GameState): string {
  const d = currentDate(s)
  return `start-up-${d.year}-${d.month}.json`
}

/** Xuất file lưu. Người chơi có thể từ chối; không bao giờ tự thử lại. */
export async function exportSave(s: GameState): Promise<'saved' | 'declined' | 'unavailable'> {
  const d = await getDownloads()
  if (!d) return 'unavailable'
  try {
    await d.save({ filename: saveFilename(s), data: serialize(s) })
    return 'saved'
  } catch (e) {
    return (e as { code?: string } | null)?.code === 'declined' ? 'declined' : 'unavailable'
  }
}

function readText(f: File): Promise<string> {
  if (typeof f.text === 'function') return f.text()
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsText(f)
  })
}

export async function importSave(f: File): Promise<{ ok: true; state: GameState } | { ok: false; message: string }> {
  let text: string
  try { text = await readText(f) } catch { return { ok: false, message: 'Không đọc được file đã chọn' } }
  return deserialize(text)
}
