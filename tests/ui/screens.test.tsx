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
  it('shows what a new branch costs per region and refuses one the player cannot afford', () => {
    const s = { ...fresh(), cash: 10_000_000 }
    render(<App initialState={s} storage={null} />)
    tab('Điều hành')
    const open = screen.getByRole('button', { name: /Mở ở Trung tâm/ })
    expect(open).toBeDisabled()
    expect(screen.getAllByText('Không đủ tiền mặt').length).toBeGreaterThan(0)
    // Trung tâm: 200tr mở + 60tr cọc.
    expect(screen.getByText('260.000.000 ₫')).toBeInTheDocument()
  })
  it('sets an ads budget and hires an accountant', () => {
    render(<App initialState={fresh()} storage={null} />)
    tab('Điều hành')
    fireEvent.change(screen.getByLabelText(/Ngân sách quảng cáo/), { target: { value: '10000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng ngân sách' }))
    expect(screen.getByText(/Ngân sách quảng cáo 10\.000\.000 ₫\/tháng/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: /Dịch vụ kế toán/ }))
    expect(screen.getByRole('checkbox', { name: /Dịch vụ kế toán/ })).toBeChecked()
  })
})

describe('Branches', () => {
  it('lists the menu with prices and lets the player change one price freely', () => {
    render(<App initialState={played()} storage={null} />)
    tab('Chi nhánh')
    expect(screen.getByRole('rowheader', { name: /Phở bò/ })).toBeInTheDocument()
    const input = screen.getByLabelText('Giá bán Phở bò (Cửa hàng 1)')
    fireEvent.change(input, { target: { value: '150000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Đặt giá Phở bò' }))
    expect(screen.getByText(/Đã đặt giá Phở bò: 150\.000 ₫/)).toBeInTheDocument()
  })
  it('adds and removes menu items', () => {
    render(<App initialState={played()} storage={null} />)
    tab('Chi nhánh')
    fireEvent.change(screen.getByLabelText('Thêm vào danh mục'), { target: { value: 'lau' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }))
    expect(screen.getByRole('rowheader', { name: /Lẩu/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ Lẩu (một suất)' }))
    expect(screen.queryByRole('rowheader', { name: /Lẩu/ })).not.toBeInTheDocument()
  })
  it('a single branch cannot be closed', () => {
    render(<App initialState={played()} storage={null} />)
    tab('Chi nhánh')
    expect(screen.getByRole('button', { name: 'Đóng Cửa hàng 1' })).toBeDisabled()
    expect(screen.getByText('Phải còn ít nhất một chi nhánh')).toBeInTheDocument()
  })
})

describe('Market', () => {
  it('shows the next three months, product demand and competitors by region', () => {
    render(<App initialState={fresh()} storage={null} />)
    tab('Thị trường')
    expect(screen.getByRole('heading', { name: 'Mùa vụ 3 tháng tới' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Tháng 12/2026' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Tháng 2/2027' })).toBeInTheDocument()
    expect(screen.getAllByRole('rowheader', { name: /Phở bò/ }).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: /Khu dân cư · khoảng/ })).toBeInTheDocument()
  })
})

describe('Assets', () => {
  it('buys gold, lists it, sells it back, and buys a branch premises', () => {
    const s = { ...played(1), cash: 10_000_000_000 }
    render(<App initialState={s} storage={null} />)
    tab('Tài sản')
    expect(screen.getByRole('heading', { name: 'Giá thị trường' })).toBeInTheDocument()
    expect(screen.getByText('Chưa có tài sản nào.')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Số lượng vàng miếng' }), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /^Mua vàng miếng/ }))
    expect(screen.getByRole('status')).toHaveTextContent('Đã mua 2 lượng vàng miếng')
    const row = screen.getByRole('row', { name: /2 lượng vàng miếng/ })
    expect(within(row).queryByRole('button', { name: 'Rao bán' })).toBeNull()
    fireEvent.click(within(row).getByRole('button', { name: 'Bán' }))
    expect(screen.getByRole('status')).toHaveTextContent(/^Bán 2 lượng vàng miếng/)
    fireEvent.click(screen.getByRole('button', { name: 'Mua mặt bằng Cửa hàng 1' }))
    expect(screen.getByRole('row', { name: /Mặt bằng Cửa hàng 1/ })).toBeInTheDocument()
    expect(screen.getByText('Đã sở hữu mặt bằng')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('row', { name: /Mặt bằng Cửa hàng 1/ })).getByRole('button', { name: 'Rao bán' }))
    expect(screen.getByText(/đang rao bán, dự kiến xong/)).toBeInTheDocument()
  })
})
