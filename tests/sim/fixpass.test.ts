import { describe, it, expect } from 'vitest'
import { serialize, deserialize, SAVE_VERSION } from '../../src/sim/save'
import { endTurn, newGame } from '../../src/sim/turn'
import { rulesOf, getRuleSet } from '../../src/sim/rules/rules'
import { mulPct } from '../../src/sim/money'
import { cfg, baseOpts, toV2 } from './helpers'
import type { GameState } from '../../src/sim/types'

const played = (n = 3): GameState => { let s = newGame(baseOpts, cfg); for (let i = 0; i < n; i++) s = endTurn(s, cfg); return s }
const edit = (f: (st: any) => void) => { const raw = JSON.parse(serialize(played())); f(raw.state); return JSON.stringify(raw) }

describe('Final review 1: hand-edited saves that pass shallow checks are refused', () => {
  const cases: [string, (st: any) => void][] = [
    ['empty history record', st => st.history.push({})],
    ['lost without ending', st => { st.status = { kind: 'lost' } }],
    ['unknown ending', st => { st.status = { kind: 'lost', ending: 'zzz' } }],
    ['unknown branch region', st => { st.branches[0].regionId = 'mars' }],
    ['competitor region', st => { st.competitors[0].regionId = 'mars' }],
    ['competitor strategy', st => { st.competitors[0].strategy = 'evil' }],
    ['missing permits', st => { delete st.branches[0].permits }],
    ['quality out of range', st => { st.branches[0].quality = 9 }],
    ['broken task', st => { st.tasks = [{ dept: 'legal' }] }],
    ['fractional choice cost', st => { st.tasks[0].choices[0].cashCost = 1.5 }],
    ['unknown department', st => { st.depts.push('spa') }],
    ['bad decision log', st => { st.decisions.push({ turn: 1 }) }],
  ]
  for (const [name, f] of cases) it(name, () => {
    const r = deserialize(edit(f))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/[ăâđêôơưáàảãạ]/i)
  })
  it('a valid played game still loads', () => {
    expect(deserialize(serialize(played())).ok).toBe(true)
  })
})

describe('Final review 2: rule set frozen at game creation', () => {
  it('the game carries its own rule records and uses them, not the shipped data', () => {
    const s = newGame(baseOpts, cfg)
    expect(s.rules.length).toBeGreaterThan(0)
    const changed = { ...s, rules: s.rules.map(r => (r.key === 'household.vat_pit_threshold' ? { ...r, value: 123 } : r)) }
    expect(rulesOf(changed).get('household.vat_pit_threshold').value).toBe(123)
    expect(endTurn(changed, cfg).rules).toEqual(changed.rules)
  })
  it('a version-1 save is migrated through v2 to the current version, keeping its rules', () => {
    expect(SAVE_VERSION).toBe(4)
    const { rules: _drop, ...v1state } = toV2(played())
    void _drop
    const v1 = JSON.stringify({ app: 'start-up', version: 1, state: { ...v1state, version: 1, monthFlows: { spend: 0, capex: 0, collected: 0, discounts: 0, loanIn: 0, repaid: 0 } } })
    const r = deserialize(v1)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.state.version).toBe(4)
      expect(rulesOf(r.state).get('household.vat_pit_threshold').value).toBe(getRuleSet(baseOpts.startDate).get('household.vat_pit_threshold').value)
    }
  })
})

describe('Final review 5: late-payment interest on taxes is an expense when it accrues', () => {
  it('profit falls by exactly the accrued interest', () => {
    const base = newGame(baseOpts, cfg)
    const owed = 10_000_000_000
    const s: GameState = { ...base, cash: 50_000_000, taxes: [{ id: 'tx', label: 'Thuế', amount: owed, periodLabel: 'Q', fileByTurn: base.turn - 1, filed: true, paid: 0, lateInterest: 0, lateFined: true }] }
    const noInterest = { ...cfg, fines: { ...cfg.fines, lateInterestBpPerMonth: 0 } }
    const a = endTurn(s, cfg).history.at(-1)!.total
    const b = endTurn(s, noInterest).history.at(-1)!.total
    expect(b.profit - a.profit).toBe(mulPct(owed, cfg.fines.lateInterestBpPerMonth))
    expect(a.netCash).toBe(b.netCash)
  })
})

describe('Final review 4: company tax filing cites company rules', () => {
  it('tax filing task created for a company does not cite the household filing rule', () => {
    let s = newGame(baseOpts, cfg)
    s = { ...s, legalForm: 'llc_single', taxes: [{ id: 'tx', label: 'Thuế', amount: 1_000_000, periodLabel: 'Q', fileByTurn: s.turn + 1, filed: false, paid: 0, lateInterest: 0, lateFined: false }], tasks: [] }
    const n = endTurn(s, cfg)
    const t = n.tasks.find(x => x.templateId === 'tax_filing')!
    expect(t.ruleKey).toMatch(/^company\./)
  })
  it('the accounting-service choice does not claim to save capacity', () => {
    const tpl = cfg.taskTemplates.find(t => t.id === 'tax_filing')!
    expect(tpl.choices.map(c => c.label).join(' ')).not.toMatch(/ít sức xử lý/)
  })
})

describe('Final review 1: finished games still load', () => {
  it('a lost game round-trips', () => {
    let s = newGame(baseOpts, cfg)
    s = { ...s, cash: -1_000_000_000 }
    s = endTurn(s, cfg)
    expect(s.status.kind).toBe('lost')
    const r = deserialize(serialize(s))
    expect(r.ok).toBe(true)
  })
})
