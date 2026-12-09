import { useState } from 'react'
import type { ActionResult, GameState, PlayerAction } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import type { DelegateId, SegmentId } from '../../sim/types'
import { canApply, loanLimit, loanPolicy, segmentChangeCost } from '../../sim/actions'
import { openBranchPreview } from '../../sim/expansion'
import { spanLimit } from '../../sim/settlement'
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
 * Điều hành: các quyết định của cả doanh nghiệp — marketing, người làm thay, phân khúc, vay/trả nợ,
 * mở chi nhánh, mở phòng ban, chuyển hình thức pháp lý. Mọi kiểm tra đi qua canApply của phần mô phỏng.
 * Giá bán, danh mục và đóng chi nhánh nằm ở tab Chi nhánh.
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
      <Marketing state={state} cfg={cfg} run={run} />
      <Delegation state={state} cfg={cfg} run={run} />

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
        <p className="muted small">
          Mỗi chi nhánh mới cần tiền mở, cọc mặt bằng {cfg.expansion.depositMonths} tháng tiền thuê{ind.perishable ? '' : ' và lô hàng đầu'}; từ chi nhánh thứ hai phải trả phụ cấp quản lý,
          và chi phí trụ sở tăng nhanh hơn số chi nhánh. Hai chi nhánh cùng khu vực sẽ chia nhau khách.
          Sức quản lý hiện tại: {spanLimit(state, cfg)} chi nhánh{state.legalForm === 'household' ? `; hộ kinh doanh mở tối đa ${cfg.legalForms.householdMaxBranches} điểm bán (quy ước của game, không phải quy định pháp luật)` : ''}.
        </p>
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Chi phí mở chi nhánh theo khu vực</caption>
            <thead><tr><th scope="col">Khu vực</th><th scope="col" className="num">Tiền cần ngay</th><th scope="col" className="num">Tiền thuê/tháng</th><th scope="col" className="num">Quản lý/tháng</th><th scope="col" className="num">Trụ sở tăng/tháng</th><th scope="col">Mở</th></tr></thead>
            <tbody>{cfg.regions.map(r => {
              const p = openBranchPreview(state, r.id, cfg)
              const check = canApply(state, { kind: 'openBranch', regionId: r.id }, cfg)
              const mine = state.branches.filter(b => b.regionId === r.id).length
              return (
                <tr key={r.id}>
                  <th scope="row">{r.name}{mine ? <span className="small muted"> · đã có {mine}</span> : null}</th>
                  <td className="num">{formatVnd(p.total)}</td>
                  <td className="num">{formatVnd(p.rent)}</td>
                  <td className="num">{formatVnd(p.managerWage)}</td>
                  <td className="num">{formatVnd(p.overheadIncrease)}</td>
                  <td>
                    <button className="btn small" disabled={!check.ok} onClick={() => run({ kind: 'openBranch', regionId: r.id }, `Đã mở chi nhánh ở ${r.name}`)}>{`Mở ở ${r.name}`}</button>
                    {!check.ok && <span className="reason">{check.message}</span>}
                  </td>
                </tr>
              )
            })}</tbody>
          </table>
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

function Marketing({ state, cfg, run }: { state: GameState; cfg: GameConfig; run(a: PlayerAction, ok: string): void }) {
  const [budget, setBudget] = useState(String(state.adsBudget))
  const ch = state.history.at(-1)?.channels
  const perCustomer = ch && ch.adsCustomers > 0 ? Math.round(ch.adsSpend / ch.adsCustomers) : null
  const online = cfg.online[state.industry]
  const loyaltyCost = cfg.loyalty.costPerBranch * state.branches.length
  return (
    <section className="panel">
      <h2>Marketing</h2>
      <p className="muted small">
        Quảng cáo mạng xã hội nâng độ nhận biết thương hiệu (hiện {state.awareness}/100) cho mọi chi nhánh; chi càng nhiều thì hiệu quả mỗi đồng càng giảm,
        và độ nhận biết tự giảm dần khi ngừng quảng cáo{state.depts.includes('marketing') ? '. Phòng Marketing đã mở: hiệu quả quảng cáo cao hơn.' : '.'}
      </p>
      <div className="form-row">
        <label>Ngân sách quảng cáo mỗi tháng (đồng)
          <input inputMode="numeric" value={budget} onChange={e => setBudget(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="btn" onClick={() => run({ kind: 'setAdsBudget', amount: Number(budget || 0) }, `Ngân sách quảng cáo ${formatVnd(Number(budget || 0))}/tháng`)}>Áp dụng ngân sách</button>
      </div>
      {ch && ch.adsSpend > 0 && (
        <p className="small">Tháng trước: chi {formatVnd(ch.adsSpend)}, thêm khoảng {ch.adsCustomers.toLocaleString('vi-VN')} khách nhờ độ nhận biết cao hơn mức nền{perCustomer !== null ? ` · khoảng ${formatVnd(perCustomer)} cho mỗi khách` : ''}.</p>
      )}
      <label className="check">
        <input type="checkbox" checked={state.loyalty} onChange={e => run({ kind: 'setLoyalty', on: e.target.checked }, e.target.checked ? 'Đã bật chương trình khách quen' : 'Đã tắt chương trình khách quen')} />
        Chương trình khách quen (tích điểm): sức hút +{Math.round(cfg.loyalty.bonus * 100)}%, tốn {formatVnd(loyaltyCost)}/tháng cho {state.branches.length} chi nhánh
      </label>
      <p className="muted small">{online.name} bật riêng cho từng chi nhánh ở tab Chi nhánh. Tháng trước: {ch ? `${ch.onlineOrders.toLocaleString('vi-VN')} đơn online, hoa hồng ${formatVnd(ch.onlineCommission)}` : 'chưa có số liệu'}.</p>
    </section>
  )
}

function Delegation({ state, cfg, run }: { state: GameState; cfg: GameConfig; run(a: PlayerAction, ok: string): void }) {
  return (
    <section className="panel">
      <h2>Người làm thay</h2>
      <p className="muted small">Giao các việc định kỳ cho người làm thay: việc được giao tự xử lý đầu tháng nếu đủ tiền, không tốn sức xử lý của trụ sở.</p>
      {(Object.keys(cfg.delegates) as DelegateId[]).map(id => {
        const d = cfg.delegates[id]
        const fee = id === 'accounting' && state.legalForm !== 'household' ? 0 : d.monthly
        return (
          <label key={id} className="check">
            <input type="checkbox" checked={state.delegation[id]} onChange={e => run({ kind: 'setDelegate', delegate: id, on: e.target.checked }, e.target.checked ? `Đã thuê ${d.name}` : `Đã thôi thuê ${d.name}`)} />
            <span><strong>{d.name}</strong> · {fee > 0 ? `${formatVnd(fee)}/tháng` : 'không tính thêm phí'} — {d.description}</span>
          </label>
        )
      })}
      <SegmentChange state={state} cfg={cfg} run={run} />
    </section>
  )
}

function SegmentChange({ state, cfg, run }: { state: GameState; cfg: GameConfig; run(a: PlayerAction, ok: string): void }) {
  const others = (Object.keys(cfg.segments) as SegmentId[]).filter(x => x !== state.segment)
  const [to, setTo] = useState<SegmentId>(others[0])
  const check = canApply(state, { kind: 'changeSegment', segment: to }, cfg)
  return (
    <>
      <h3>Phân khúc: {cfg.segments[state.segment].name}</h3>
      <div className="form-row">
        <label>Chuyển sang
          <select value={to} onChange={e => setTo(e.target.value as SegmentId)}>
            {others.map(x => <option key={x} value={x}>{cfg.segments[x].name}</option>)}
          </select>
        </label>
        <button className="btn" disabled={!check.ok} onClick={() => run({ kind: 'changeSegment', segment: to }, `Đã chuyển sang phân khúc ${cfg.segments[to].name}`)}>Chuyển phân khúc · {formatVnd(segmentChangeCost(state, cfg))}</button>
        {!check.ok && <span className="reason">{check.message}</span>}
      </div>
      <p className="muted small">Sửa sang {formatVnd(cfg.segmentChange.costPerBranch)} mỗi chi nhánh; giá bán đổi theo tỷ lệ giá của phân khúc mới, chất lượng về mức chuẩn của phân khúc, độ nhận biết giảm {cfg.segmentChange.awarenessLoss} điểm vì mất một phần khách quen.</p>
    </>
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
