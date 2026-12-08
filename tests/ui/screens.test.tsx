import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { App } from '../../src/ui/App'
import { newGame, endTurn } from '../../src/sim/turn'
import { defaultConfig as cfg } from '../../src/sim/config'
import type { GameState } from '../../src/sim/types'

const fresh = (): GameState => newGame({ industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }, cfg)
const played = (n = 2): GameState => { let s = fresh(); for (let i = 0; i < n; i++) s = endTurn(s, cfg); return s }
const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('NewGame', () => {
  it('offers exactly two industries and two lengths, then starts a game', () => {
    render(<App initialState={null} storage={null} />)
    expect(screen.getByRole('heading', { name: 'Ván mới' })).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Ngành kinh doanh' })).getAllByRole('radio')).toHaveLength(2)
    expect(within(screen.getByRole('group', { name: 'Độ dài ván' })).getAllByRole('radio')).toHaveLength(2)
    expect(screen.getByText(cfg.industries.restaurant.perkDescription)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Buôn bán nhỏ lẻ/ }))
    fireEvent.click(screen.getByRole('radio', { name: /20 năm/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))
    const bar = screen.getByRole('banner')
    expect(within(bar).getByText(/Lượt 1\/240/)).toBeInTheDocument()
  })
})

describe('Reports', () => {
  it('shows profit and cash flow as separate columns, per branch and for headquarters', () => {
    render(<App initialState={played()} storage={null} />)
    tab('Báo cáo tài chính')
    const t = screen.getByRole('table', { name: /theo chi nhánh/i })
    expect(within(t).getByRole('columnheader', { name: 'Lợi nhuận' })).toBeInTheDocument()
    expect(within(t).getByRole('columnheader', { name: 'Dòng tiền' })).toBeInTheDocument()
    expect(within(t).getByRole('rowheader', { name: 'Trụ sở' })).toBeInTheDocument()
    expect(within(t).getByRole('rowheader', { name: 'Toàn doanh nghiệp' })).toBeInTheDocument()
  })
  it('opens a competitor report', () => {
    const s = played()
    const c = s.competitors[0]
    render(<App initialState={s} storage={null} />)
    tab('Báo cáo tài chính')
    fireEvent.click(screen.getByRole('button', { name: `Xem báo cáo ${c.name}` }))
    expect(screen.getByRole('table', { name: `Báo cáo của ${c.name}` })).toBeInTheDocument()
  })
})

describe('Ranking', () => {
  it('highlights the player row', () => {
    render(<App initialState={played()} storage={null} />)
    tab('Xếp hạng')
    const row = screen.getByText('Doanh nghiệp của bạn').closest('tr')!
    expect(row).toHaveClass('highlight')
    expect(row).toHaveAttribute('aria-current', 'true')
  })
})

describe('Ending', () => {
  it('profitable_but_broke shows its cause and the three decisive months', () => {
    const s: GameState = {
      ...played(5),
      status: { kind: 'lost', ending: 'profitable_but_broke' },
      decisions: [
        { turn: 1, label: 'Nhập lô hàng lớn', cashImpact: -200_000_000 },
        { turn: 2, label: 'Sửa bếp', cashImpact: -5_000_000 },
        { turn: 3, label: 'Mở chi nhánh', cashImpact: -350_000_000 },
        { turn: 4, label: 'Cho khách nợ', cashImpact: -100_000_000 },
      ],
    }
    render(<App initialState={s} storage={null} />)
    expect(screen.getByRole('heading', { name: cfg.endings.profitable_but_broke.title })).toBeInTheDocument()
    expect(screen.getByText(cfg.endings.profitable_but_broke.cause)).toBeInTheDocument()
    const months = screen.getByRole('list', { name: '3 tháng quyết định' })
    const items = within(months).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Tháng 1/2027')
    expect(items[0]).toHaveTextContent('Nhập lô hàng lớn')
    expect(items[1]).toHaveTextContent('Tháng 3/2027')
    expect(items[2]).toHaveTextContent('Tháng 4/2027')
    fireEvent.click(screen.getByRole('button', { name: 'Chơi ván mới' }))
    expect(screen.getByRole('heading', { name: 'Ván mới' })).toBeInTheDocument()
  })
})

describe('Operations', () => {
  it('changes a branch price and refuses a branch the player cannot afford', () => {
    const s = { ...fresh(), cash: 10_000_000 }
    render(<App initialState={s} storage={null} />)
    tab('Điều hành')
    const price = screen.getByLabelText(/Giá bán.*Chi nhánh 1|Giá bán/)
    fireEvent.change(price, { target: { value: '50000' } })
    fireEvent.click(screen.getByRole('button', { name: /Áp dụng giá/ }))
    expect(screen.getByText(/Đã đặt giá 50\.000 ₫/)).toBeInTheDocument()
    const open = screen.getByRole('button', { name: /Mở chi nhánh ở Trung tâm/ })
    expect(open).toBeDisabled()
    expect(screen.getAllByText('Không đủ tiền mặt').length).toBeGreaterThan(0)
  })
})
