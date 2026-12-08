import { useEffect, useState } from 'react'
import type { GameState } from '../../sim/types'
import { serialize, deserialize } from '../../sim/save'
import { exportSave, getDownloads, importSave } from '../../storage/exportImport'

/**
 * Lưu ván: xuất file (nếu trang có quyền tải file), hoặc sao chép mã lưu; nhập lại từ file hoặc từ mã dán vào.
 * Nhập lỗi thì hiện lý do và giữ nguyên ván hiện tại.
 */
export function SaveMenu({ state, onLoad }: { state: GameState | null; onLoad(s: GameState): void }) {
  const [canExport, setCanExport] = useState(false)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [code, setCode] = useState('')
  const [shownCode, setShownCode] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    getDownloads().then(d => { if (alive) setCanExport(d !== null) })
    return () => { alive = false }
  }, [])
  const doExport = async () => {
    if (!state) return
    const r = await exportSave(state)
    if (r === 'saved') setMsg({ text: 'Đã xuất file lưu.', error: false })
    else if (r === 'declined') setMsg({ text: 'Bạn đã không lưu file. Có thể bấm lại khi cần.', error: false })
    else { setCanExport(false); setMsg({ text: 'Trang này không xuất file được; hãy dùng "Sao chép mã lưu".', error: true }) }
  }
  const doCopy = async () => {
    if (!state) return
    const text = serialize(state)
    try {
      await navigator.clipboard.writeText(text)
      setShownCode(null)
      setMsg({ text: 'Đã sao chép mã lưu. Hãy dán vào nơi an toàn.', error: false })
    } catch {
      setShownCode(text)
      setMsg({ text: 'Không sao chép tự động được; hãy chọn và sao chép mã bên dưới.', error: true })
    }
  }
  const load = (r: { ok: true; state: GameState } | { ok: false; message: string }) => {
    if (r.ok) { onLoad(r.state); setMsg({ text: 'Đã nhập ván đã lưu.', error: false }); setCode('') }
    else setMsg({ text: r.message, error: true })
  }
  return (
    <section className="panel save-menu">
      <h2>Lưu ván</h2>
      <p className="muted small">Ván được tự lưu trên trình duyệt này sau mỗi tháng. Để chơi tiếp ở máy khác, hãy xuất file hoặc sao chép mã lưu.</p>
      {msg && <p className={msg.error ? 'notice error' : 'notice'} role="status">{msg.text}</p>}
      {state && (
        <div className="form-row">
          {canExport
            ? <button className="btn" onClick={doExport}>Xuất file lưu</button>
            : <button className="btn" onClick={doCopy}>Sao chép mã lưu</button>}
        </div>
      )}
      {shownCode && <textarea className="code" readOnly value={shownCode} aria-label="Mã lưu" rows={4} onFocus={e => e.currentTarget.select()} />}
      <h3>Nhập ván đã lưu</h3>
      <div className="form-row">
        <label>Nhập file lưu
          <input type="file" accept=".json,application/json" onChange={async e => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) load(await importSave(f))
          }} />
        </label>
      </div>
      <div className="form-row">
        <label className="grow">Dán mã lưu
          <textarea rows={3} value={code} onChange={e => setCode(e.target.value)} />
        </label>
        <button className="btn" disabled={!code.trim()} onClick={() => load(deserialize(code.trim()))}>Nhập mã lưu</button>
      </div>
    </section>
  )
}
