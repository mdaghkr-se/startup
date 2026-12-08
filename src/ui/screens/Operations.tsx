import { useState } from 'react'
import type { ActionResult, GameState, PlayerAction } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { canApply, loanLimit, loanPolicy } from '../../sim/actions'
import { formatVnd } from '../format'
import { legalFormNote, ruleNote } from '../../sim/legal'
import { rulesOf } from '../../sim/rules/rules'
import { RuleNote } from '../components/RuleNote'

type Act = (a: PlayerAction) => ActionResult

/** Nút gửi một hành động: bị khóa khi canApply từ chối, lý do hiện ngay bên dưới. */
function ActionButton({ state, cfg, action, label, act, onDone }: { state: GameState; cfg: GameConfig; action: PlayerAction; label: string; act: Act; onDone(msg: string): void }) {
  const check = canApply(state, action, cfg)
  return (
    <div className="action">
      <button className="btn" disabled={!check.ok} onClick={() => { const r = act(action); onDone(r.ok ? `Đã thực hiện: ${label}` : r.message) }}>{label}</button>
      {!check.ok && <span className="reason">{check.message}</span>}
    </div>
  )
}

/**
 * Điều hành: các quyết định không thuộc một việc cụ thể — giá bán, mức tồn kho, vay/trả nợ,
 * mở chi nhánh, mở phòng ban, chuyển hình thức pháp lý. Mọi kiểm tra đi qua canApply của phần mô phỏng.
 */
export function Operations({ state, cfg, act }: { state: GameState; cfg: GameConfig; act: Act }) {
  const ind = cfg.industries[state.industry]
  const [msg, setMsg] = useState<string | null>(null)
  const policy = loanPolicy(state, cfg)
  const limit = loanLimit(state, cfg)
  const [loanAmount, setLoanAmount] = useState('')
  const [term, setTerm] = useState(policy.terms[0])
  const run = (a: PlayerAction, okMsg: string) => { const r = act(a); setMsg(r.ok ? okMsg : r.message) }
  return (
    <div className="ops">
      {msg && <p className="notice" role="status">{msg}</p>}
      <section className="panel">
        <h2>Chi nhánh</h2>
        <p className="muted small">Giá tham chiếu {formatVnd(ind.refPrice)}/{ind.unitName}; được đặt từ 50% đến 200% giá này.</p>
        {state.branches.map(b => (
          <BranchControls key={b.id} b={b} state={state} cfg={cfg} perishable={ind.perishable} unitName={ind.unitName} run={run} />
        ))}
      </section>

      <section className="panel">
        <h2>Vay vốn</h2>
        <p className="muted small">Hạn mức còn lại {formatVnd(limit)} · lãi {policy.rateBpYear / 100}%/năm · {state.legalForm === 'household' ? 'hộ kinh doanh' : 'công ty'}. Hạn mức tính theo doanh thu bình quân 3 tháng gần nhất.</p>
        <div className="form-row">
          <label>Số tiền vay (đồng)
            <input inputMode="numeric" value={loanAmount} onChange={e => setLoanAmount(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label>Kỳ hạn
            <select value={term} onChange={e => setTerm(Number(e.target.value))}>
              {policy.terms.map(t => <option key={t} value={t}>{t} tháng</option>)}
            </select>
          </label>
          <button className="btn" onClick={() => run({ kind: 'takeLoan', amount: Number(loanAmount || 0), termMonths: term }, `Đã vay ${formatVnd(Number(loanAmount || 0))} trong ${term} tháng`)}>Vay</button>
        </div>
        {state.loans.length > 0 && (
          <table>
            <caption className="sr-only">Các khoản vay</caption>
            <thead><tr><th scope="col">Khoản vay</th><th scope="col" className="num">Dư nợ</th><th scope="col">Trả bớt</th></tr></thead>
            <tbody>{state.loans.map(l => <LoanRow key={l.id} loan={l} run={run} />)}</tbody>
          </table>
        )}
      </section>

      <section className="panel">
        <h2>Mở rộng</h2>
        <p className="muted small">Mở chi nhánh tốn {formatVnd(ind.branchCost)}{state.legalForm === 'household' ? `; hộ kinh doanh mở tối đa ${cfg.legalForms.householdMaxBranches} điểm bán (quy ước của game, không phải quy định pháp luật)` : ''}.</p>
        <div className="action-grid">
          {cfg.regions.map(r => (
            <ActionButton key={r.id} state={state} cfg={cfg} act={act} onDone={setMsg} action={{ kind: 'openBranch', regionId: r.id }} label={`Mở chi nhánh ở ${r.name}`} />
          ))}
        </div>
        <h3>Phòng ban</h3>
        <div className="action-grid">
          {cfg.departments.filter(d => d.unlock && !state.depts.includes(d.id)).map(d => (
            <ActionButton key={d.id} state={state} cfg={cfg} act={act} onDone={setMsg} action={{ kind: 'unlockDept', dept: d.id }} label={`Mở phòng ${d.name} · ${formatVnd(d.unlock!.cost)}`} />
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Hình thức pháp lý</h2>
        <p>Hiện tại: <strong>{cfg.legalFormNames[state.legalForm]}</strong>
          {state.pendingLegalForm && <> · đang chuyển sang {cfg.legalFormNames[state.pendingLegalForm.to]}</>}</p>
        {state.legalForm === 'household' && !state.pendingLegalForm && cfg.legalForms.allowedConversions.map(to => (
          <ActionButton key={to} state={state} cfg={cfg} act={act} onDone={setMsg} action={{ kind: 'convertLegalForm', to }} label={`Chuyển sang ${cfg.legalFormNames[to]} · ${formatVnd(cfg.legalForms.conversionCost)}`} />
        ))}
        <p className="small">Công ty vay được nhiều hơn và mở không giới hạn chi nhánh, nhưng tốn {formatVnd(cfg.legalForms.companyAccountingMonthly)}/tháng kế toán và nộp thuế thu nhập doanh nghiệp.</p>
        <RuleNote note={legalFormNote(cfg)} />
        <RuleNote note={ruleNote('company.cit_rate', rulesOf(state))} />
      </section>
    </div>
  )
}

function BranchControls({ b, state, cfg, perishable, unitName, run }: { b: GameState['branches'][number]; state: GameState; cfg: GameConfig; perishable: boolean; unitName: string; run(a: PlayerAction, ok: string): void }) {
  const [price, setPrice] = useState(String(b.price))
  const [stock, setStock] = useState(String(b.restockTarget))
  const region = cfg.regions.find(r => r.id === b.regionId)!.name
  return (
    <div className="branch-ctl">
      <h3>{b.name} · {region}{b.suspendedUntil !== null && b.suspendedFrom !== null && state.turn >= b.suspendedFrom && state.turn < b.suspendedUntil ? ' · đang bị đình chỉ' : ''}</h3>
      <div className="form-row">
        <label>Giá bán mỗi {unitName} ({b.name})
          <input inputMode="numeric" value={price} onChange={e => setPrice(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="btn" onClick={() => run({ kind: 'setPrice', branchId: b.id, price: Number(price || 0) }, `Đã đặt giá ${formatVnd(Number(price || 0))} cho ${b.name}`)}>Áp dụng giá</button>
      </div>
      {!perishable && (
        <div className="form-row">
          <label>Mức tồn kho mục tiêu, đơn vị ({b.name})
            <input inputMode="numeric" value={stock} onChange={e => setStock(e.target.value.replace(/\D/g, ''))} />
          </label>
          <button className="btn" onClick={() => run({ kind: 'setRestockTarget', branchId: b.id, units: Number(stock || 0) }, `Đã đặt mức tồn kho ${Number(stock || 0)} đơn vị cho ${b.name}`)}>Áp dụng mức tồn kho</button>
          <span className="muted small">Đang có {b.stockUnits} đơn vị ({formatVnd(b.stockValue)})</span>
        </div>
      )}
    </div>
  )
}

function LoanRow({ loan, run }: { loan: GameState['loans'][number]; run(a: PlayerAction, ok: string): void }) {
  const [amt, setAmt] = useState('')
  return (
    <tr>
      <th scope="row">{formatVnd(loan.principal)} · {loan.termMonths} tháng · {loan.ratePctYear}%/năm</th>
      <td className="num">{formatVnd(loan.balance)}</td>
      <td>
        <div className="form-row">
          <input aria-label={`Số tiền trả khoản vay ${formatVnd(loan.principal)}`} inputMode="numeric" value={amt} onChange={e => setAmt(e.target.value.replace(/\D/g, ''))} />
          <button className="btn small" onClick={() => run({ kind: 'repayLoan', loanId: loan.id, amount: Number(amt || 0) }, `Đã trả ${formatVnd(Number(amt || 0))}`)}>Trả nợ</button>
        </div>
      </td>
    </tr>
  )
}
