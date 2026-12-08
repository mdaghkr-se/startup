import type { GameState } from './types'
import { getRuleSetById } from './rules/rules'

export const SAVE_APP = 'start-up'
export const SAVE_VERSION = 1

/** Chuyển đổi file lưu cũ: khóa là phiên bản nguồn, trả về dữ liệu của phiên bản kế tiếp. */
export const migrations: Record<number, (old: unknown) => unknown> = {}

export function serialize(s: GameState): string {
  return JSON.stringify({ app: SAVE_APP, version: SAVE_VERSION, savedAt: new Date().toISOString(), state: s })
}

type R = { ok: true; state: GameState } | { ok: false; message: string }
const bad = (message: string): R => ({ ok: false, message })

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const isInt = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x)

const MONEY_FIELDS = ['cash', 'cashMonthStart', 'ytdRevenue', 'turn', 'nextId', 'capacityLeft', 'rngState', 'awareness'] as const
const ARRAY_FIELDS = ['branches', 'loans', 'receivables', 'payables', 'taxes', 'tasks', 'modifiers', 'competitors', 'decisions', 'history', 'depts', 'violations', 'pendingFines', 'monthEvents'] as const
const BRANCH_INTS = ['price', 'rent', 'wage', 'utilities', 'stockUnits', 'stockValue', 'restockTarget', 'staff', 'quality'] as const

function validate(st: unknown): string | null {
  if (!isObj(st)) return 'Thiếu dữ liệu ván chơi'
  if (st.version !== 1) return 'Phiên bản dữ liệu ván chơi không hợp lệ'
  for (const k of MONEY_FIELDS) if (!isInt(st[k])) return `Trường "${k}" không phải số nguyên`
  for (const k of ARRAY_FIELDS) if (!Array.isArray(st[k])) return `Trường "${k}" bị thiếu hoặc sai kiểu`
  if (st.industry !== 'restaurant' && st.industry !== 'retail') return 'Ngành không hợp lệ'
  if (st.lengthYears !== 10 && st.lengthYears !== 20) return 'Độ dài ván không hợp lệ'
  if (!isObj(st.startDate) || !isInt(st.startDate.year) || !isInt(st.startDate.month)) return 'Ngày bắt đầu không hợp lệ'
  if (!isObj(st.status) || !['playing', 'won', 'lost'].includes(st.status.kind as string)) return 'Trạng thái ván không hợp lệ'
  if (!isObj(st.monthFlows) || !Object.values(st.monthFlows).every(isInt)) return 'Dòng tiền trong tháng không hợp lệ'
  if (typeof st.ruleSetId !== 'string') return 'Thiếu bộ quy định'
  try { getRuleSetById(st.ruleSetId) } catch { return 'Bộ quy định trong file lưu không tồn tại' }
  const branches = st.branches as unknown[]
  if (branches.length === 0) return 'Ván chơi không có chi nhánh nào'
  for (const b of branches) {
    if (!isObj(b) || typeof b.id !== 'string') return 'Chi nhánh không hợp lệ'
    for (const k of BRANCH_INTS) if (!isInt(b[k]) || (b[k] as number) < 0) return `Chi nhánh ${String(b.id)}: "${k}" không hợp lệ`
  }
  for (const k of ['loans', 'receivables', 'payables', 'taxes'] as const)
    for (const x of st[k] as unknown[]) if (!isObj(x) || !Object.entries(x).every(([f, v]) => typeof v !== 'number' || isInt(v) || f === 'ratePctYear')) return `Dữ liệu "${k}" không hợp lệ`
  return null
}

export function deserialize(text: string): R {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return bad('File lưu không đọc được (không phải JSON)') }
  if (!isObj(raw) || raw.app !== SAVE_APP) return bad('Đây không phải file lưu của Start-up')
  if (!isInt(raw.version) || (raw.version as number) < 1) return bad('File lưu không có số phiên bản hợp lệ')
  let version = raw.version as number
  if (version > SAVE_VERSION) return bad('File lưu được tạo bởi phiên bản game mới hơn')
  let state: unknown = raw.state
  while (version < SAVE_VERSION) {
    const m = migrations[version]
    if (!m) return bad(`Không chuyển đổi được file lưu phiên bản ${version}`)
    state = m(state)
    version++
  }
  const why = validate(state)
  return why ? bad(`File lưu bị hỏng: ${why}`) : { ok: true, state: state as GameState }
}
