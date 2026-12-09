import { useState } from 'react'
import type { IndustryId, SegmentId } from '../../sim/types'
import type { GameConfig } from '../../sim/config'
import { createGame, type NewGameOptions } from '../../sim/newGame'
import { monthlyFixedCost } from '../../sim/settlement'
import { industryArt } from '../illustrations'
import { formatVnd } from '../format'

/**
 * Tạo ván: ngành, phân khúc, khu vực của cửa hàng đầu tiên và độ dài.
 * Ngày bắt đầu là tháng hiện tại; hạt giống ngẫu nhiên. Có xem trước tiền mặt còn lại sau khi mở quán.
 */
export function NewGame({ cfg, onStart }: { cfg: GameConfig; onStart(o: NewGameOptions): void }) {
  const [industry, setIndustry] = useState<IndustryId>('restaurant')
  const [segment, setSegment] = useState<SegmentId>('mid')
  const [region, setRegion] = useState(cfg.startRegion)
  const [years, setYears] = useState<10 | 20>(10)
  const now = new Date()
  const opts: NewGameOptions = { industry, segment, startRegion: region, lengthYears: years, seed: 1, startDate: { year: now.getFullYear(), month: now.getMonth() + 1 } }
  const preview = createGame(opts, cfg)
  const fixed = monthlyFixedCost(preview, cfg)
  const start = () => onStart({ ...opts, seed: Math.floor(Math.random() * 2 ** 31) })
  return (
    <main className="newgame">
      <h1>Ván mới</h1>
      <p className="muted">Bạn có một số vốn ban đầu và mở cửa hàng đầu tiên. Mỗi lượt là một tháng.</p>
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
        <legend>Phân khúc khách hàng</legend>
        {(Object.keys(cfg.segments) as SegmentId[]).map(id => {
          const sg = cfg.segments[id]
          return (
            <label key={id} className={segment === id ? 'card-choice active' : 'card-choice'}>
              <input type="radio" name="segment" value={id} checked={segment === id} onChange={() => setSegment(id)} />
              <strong>{sg.name}</strong>
              <span>{sg.description}</span>
              <span className="muted">Giá tham chiếu ×{sg.priceMult.toLocaleString('vi-VN')} · lượng khách ×{sg.demandMult.toLocaleString('vi-VN')}</span>
            </label>
          )
        })}
      </fieldset>
      <fieldset className="choice-row">
        <legend>Khu vực cửa hàng đầu tiên</legend>
        {cfg.regions.map(r => {
          const fit = cfg.segments[segment].regionFit[r.id] ?? 1
          return (
            <label key={r.id} className={region === r.id ? 'card-choice active' : 'card-choice'}>
              <input type="radio" name="region" value={r.id} checked={region === r.id} onChange={() => setRegion(r.id)} />
              <strong>{r.name}</strong>
              <span className="muted">Lượng khách ×{(r.demandMult * fit).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} với phân khúc này · tiền thuê {formatVnd(Math.round(cfg.industries[industry].rent * r.rentMult))}/tháng</span>
            </label>
          )
        })}
      </fieldset>
      <p className={preview.cash < 2 * fixed ? 'notice warn' : 'notice'}>
        Sau khi mở cửa hàng còn {formatVnd(preview.cash)} tiền mặt; chi phí cố định khoảng {formatVnd(fixed)}/tháng.
        {preview.cash < 2 * fixed ? ' Tiền mặt mỏng: chỉ đủ vài tháng nếu bán chậm.' : ''}
      </p>
      <fieldset className="choice-row">
        <legend>Độ dài ván</legend>
        {([10, 20] as const).map(y => {
          const g = cfg.win[industry][y]
          return (
            <label key={y} className={years === y ? 'card-choice active' : 'card-choice'}>
              <input type="radio" name="years" value={y} checked={years === y} onChange={() => setYears(y)} />
              <strong>{y} năm</strong>
              <span className="muted">Thắng sớm khi giá trị doanh nghiệp đạt {formatVnd(g.value)} và biên lợi nhuận 12 tháng từ {g.marginBp / 100}%. Trụ vững hết ván cũng là thắng.</span>
            </label>
          )
        })}
      </fieldset>
      <button className="btn primary big" onClick={start}>Bắt đầu</button>
    </main>
  )
}
