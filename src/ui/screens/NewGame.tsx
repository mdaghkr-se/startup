import { useState } from 'react'
import type { IndustryId } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import type { NewGameOptions } from '../../sim/newGame'
import { industryArt } from '../illustrations'
import { formatVnd } from '../format'

/** Tạo ván: chọn 1 trong 2 ngành và 1 trong 2 độ dài. Ngày bắt đầu là tháng hiện tại; hạt giống ngẫu nhiên. */
export function NewGame({ cfg, onStart }: { cfg: GameConfig; onStart(o: NewGameOptions): void }) {
  const [industry, setIndustry] = useState<IndustryId>('restaurant')
  const [years, setYears] = useState<10 | 20>(10)
  const start = () => {
    const now = new Date()
    onStart({ industry, lengthYears: years, seed: Math.floor(Math.random() * 2 ** 31), startDate: { year: now.getFullYear(), month: now.getMonth() + 1 } })
  }
  return (
    <main className="newgame">
      <h1>Ván mới</h1>
      <p className="muted">Bạn có một số vốn ban đầu và một cửa hàng ở khu dân cư. Mỗi lượt là một tháng.</p>
      <fieldset className="choice-grid">
        <legend>Ngành kinh doanh</legend>
        {(Object.keys(cfg.industries) as IndustryId[]).map(id => {
          const ind = cfg.industries[id]
          return (
            <label key={id} className={industry === id ? 'card-choice active' : 'card-choice'}>
              <input type="radio" name="industry" value={id} checked={industry === id} onChange={() => setIndustry(id)} />
              <img src={industryArt[id]} alt="" width={160} height={120} />
              <strong>{ind.name}</strong>
              <span>{ind.description}</span>
              <span><b>Đặc quyền {ind.perkName}:</b> {ind.perkDescription}</span>
              <span className="muted">Vốn ban đầu {formatVnd(ind.startingCash)} · Bài học: {ind.lesson}</span>
            </label>
          )
        })}
      </fieldset>
      <fieldset className="choice-row">
        <legend>Độ dài ván</legend>
        {([10, 20] as const).map(y => {
          const g = cfg.win[y]
          return (
            <label key={y} className={years === y ? 'card-choice active' : 'card-choice'}>
              <input type="radio" name="years" value={y} checked={years === y} onChange={() => setYears(y)} />
              <strong>{y} năm</strong>
              <span className="muted">Mục tiêu: giá trị {formatVnd(g.value)}, {g.branches} chi nhánh, tiền mặt {formatVnd(g.cash)}</span>
            </label>
          )
        })}
      </fieldset>
      <button className="btn primary big" onClick={start}>Bắt đầu</button>
    </main>
  )
}
