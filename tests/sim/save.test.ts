import { describe, it, expect } from 'vitest'
import { serialize, deserialize } from '../../src/sim/save'
import { endTurn, newGame } from '../../src/sim/turn'
import { cfg, baseOpts } from './helpers'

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
    const t5 = JSON.parse(serialize(played())); t5.state.branches[0].price = -5
    expect(deserialize(JSON.stringify(t5))).toMatchObject({ ok: false })
  })
})
