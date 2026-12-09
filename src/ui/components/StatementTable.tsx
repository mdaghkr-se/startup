import type { Statement } from '../../sim/types'
import { formatVnd } from '../format'

/** Một báo cáo tháng: phần lãi lỗ và phần dòng tiền đặt tách riêng. */
export function StatementTable({ st, caption }: { st: Statement; caption: string }) {
  const pl: [string, number][] = [['Doanh thu', st.revenue], ['Giá vốn', -st.cogs], ['Chi phí vận hành', -st.opex], ['Lãi vay', -st.interest], ['Thu nhập khác (tiết kiệm, bán tài sản)', st.otherIncome], ['Thuế', -st.taxExpense]]
  const cf: [string, number][] = [['Tiền vào', st.cashIn], ['Tiền ra', -st.cashOut]]
  return (
    <table className="statement">
      <caption>{caption}</caption>
      <tbody>
        <tr className="group"><th scope="rowgroup" colSpan={2}>Lãi lỗ</th></tr>
        {pl.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td className="num">{formatVnd(v)}</td></tr>)}
        <tr className="total"><th scope="row">Lợi nhuận</th><td className={st.profit < 0 ? 'num neg' : 'num'}>{formatVnd(st.profit)}</td></tr>
        <tr className="group"><th scope="rowgroup" colSpan={2}>Dòng tiền</th></tr>
        {cf.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td className="num">{formatVnd(v)}</td></tr>)}
        <tr className="total"><th scope="row">Dòng tiền thuần</th><td className={st.netCash < 0 ? 'num neg' : 'num'}>{formatVnd(st.netCash)}</td></tr>
      </tbody>
    </table>
  )
}
