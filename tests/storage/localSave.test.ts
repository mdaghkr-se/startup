import { describe, it, expect, vi, afterEach } from 'vitest'
import { saveLocal, loadLocal, clearLocal, SAVE_KEY } from '../../src/storage/localSave'
import { newGame } from '../../src/sim/turn'
import { defaultConfig as cfg } from '../../src/sim/config'

const s = newGame({ industry: 'retail', lengthYears: 10, seed: 3, startDate: { year: 2026, month: 12 } }, cfg)

function memoryStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
}

afterEach(() => vi.unstubAllGlobals())

describe('localSave', () => {
  it('uses the fixed key and round-trips a game', () => {
    const mem = memoryStorage()
    vi.stubGlobal('localStorage', mem)
    expect(SAVE_KEY).toBe('start-up.save.v1')
    expect(saveLocal(s)).toEqual({ ok: true })
    expect(mem.m.has('start-up.save.v1')).toBe(true)
    const r = loadLocal()
    expect(r.ok).toBe(true)
    if (r.ok === true) expect(r.state).toEqual(s)
  })
  it('reports empty when nothing is saved', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    expect(loadLocal()).toEqual({ ok: 'empty' })
  })
  it('never throws when localStorage throws', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } })
    expect(saveLocal(s)).toMatchObject({ ok: false })
    expect(loadLocal()).toMatchObject({ ok: false })
    expect(() => clearLocal()).not.toThrow()
  })
  it('never throws when localStorage itself is missing', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(saveLocal(s)).toMatchObject({ ok: false })
    expect(loadLocal()).toMatchObject({ ok: false })
  })
  it('rejects a corrupted save with a reason', () => {
    const mem = memoryStorage()
    mem.setItem('start-up.save.v1', '{oops')
    vi.stubGlobal('localStorage', mem)
    const r = loadLocal()
    expect(r.ok).toBe(false)
    if (r.ok === false) expect(r.message).toMatch(/không đọc được/)
  })
})
