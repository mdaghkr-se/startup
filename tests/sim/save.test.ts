import { describe, it, expect } from 'vitest'
import { serialize, deserialize } from '../../src/sim/save'
import { endTurn, newGame } from '../../src/sim/turn'
import { cfg, baseOpts, toV2 } from './helpers'

const played = () => { let s = newGame(baseOpts, cfg); for (let i = 0; i < 5; i++) s = endTurn(s, cfg); return s }

describe('save format', () => {
  it('round-trips', () => {
    const s = played()
    const r = deserialize(serialize(s))
    expect(r.ok && r.state).toEqual(s)
  })
  it('rejects garbage, other apps, future versions and tampered values with a Vietnamese reason', () => {
    for (const bad of ['not json', JSON.stringify({ app: 'other' }), JSON.stringify({ app: 'start-up', version: 99, state: {} }), '']) {
      const r = deserialize(bad)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.message.length).toBeGreaterThan(5)
    }
    const tampered = JSON.parse(serialize(played())); tampered.state.cash = 'abc'
    expect(deserialize(JSON.stringify(tampered))).toMatchObject({ ok: false })
    const t2 = JSON.parse(serialize(played())); t2.state.cash = 1.5
    expect(deserialize(JSON.stringify(t2))).toMatchObject({ ok: false })
    const t3 = JSON.parse(serialize(played())); t3.state.branches = []
    expect(deserialize(JSON.stringify(t3))).toMatchObject({ ok: false })
    const t4 = JSON.parse(serialize(played())); t4.state.ruleSetId = 'vn@1990-01'
    expect(deserialize(JSON.stringify(t4))).toMatchObject({ ok: false })
    const t5 = JSON.parse(serialize(played())); t5.state.branches[0].menu[0].price = -5
    expect(deserialize(JSON.stringify(t5))).toMatchObject({ ok: false })
    const tampers: ((st: any) => void)[] = [
      st => { st.branches[0].menu = [] },
      st => { st.branches[0].menu[0].productId = 'pizza' },
      st => { st.branches[0].menu.push({ ...st.branches[0].menu[0] }) },
      st => { st.branches[0].supplier = 'ghost' },
      st => { st.branches[0].delivery = 'yes' },
      st => { st.branches[0].deposit = -1 },
      st => { st.segment = 'luxury' },
      st => { st.priceLevel = 0 },
      st => { st.adsBudget = 1.5 },
      st => { st.delegation = { accounting: true } },
      st => { st.trends = [{ productId: 'pizza', pct: 10, untilTurn: 3, label: 'x' }] },
      st => { st.history[0].channels = {} },
      st => { st.history[0].byItem = { b1: [{ productId: 'pho' }] } },
      st => { st.monthFlows.writeOff = 0.5 },
    ]
    for (const f of tampers) {
      const t = JSON.parse(serialize(played())); f(t.state)
      expect(deserialize(JSON.stringify(t))).toMatchObject({ ok: false })
    }
  })
  it('migrates a version-2 save: default menu at the old price ratio, old stock spread over the menu, no deposit', () => {
    const s = played()
    const v2 = { ...toV2(s), branches: toV2(s).branches.map((b: any) => ({ ...b, price: 54_000 })) }
    const r = deserialize(JSON.stringify({ app: 'start-up', version: 2, state: v2 }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const b = r.state.branches[0]
    expect(r.state.version).toBe(3)
    expect(r.state.segment).toBe('mid')
    expect(b.menu.map(m => m.productId)).toEqual(cfg.defaultMenu.restaurant)
    // 54.000 / 45.000 = 1,2 lần giá tham chiếu cũ.
    expect(b.menu.find(m => m.productId === 'pho')!.price).toBe(60_000)
    expect(b).toMatchObject({ deposit: 0, supplier: 'distributor', delivery: false, managerWage: 0 })
    expect(r.state.history.every(h => h.notices.length === 0 && h.channels.adsSpend === 0)).toBe(true)
  })
})
