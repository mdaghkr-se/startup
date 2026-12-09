import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { App } from '../../src/ui/App'
import { newGame, endTurn } from '../../src/sim/turn'
import { defaultConfig as cfg } from '../../src/sim/config'
import { formatVnd } from '../../src/sim/money'
import type { GameState } from '../../src/sim/types'

const fresh = (): GameState => newGame({ industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }, cfg)

describe('Headquarters', () => {
  it('top bar shows cash and monthly profit as two separate numbers', () => {
    const s = fresh()
    const rec = { ...endTurn(s, cfg).history[0], total: { revenue: 100_000_000, cogs: 60_000_000, opex: 0, interest: 0, taxExpense: 0, otherIncome: 0, profit: 40_000_000, cashIn: 0, cashOut: 60_000_000, netCash: -60_000_000 } }
    render(<App initialState={{ ...s, cash: -20_000_000, history: [rec] }} storage={null} />)
    const bar = screen.getByRole('banner')
    expect(within(bar).getByText('Tiền mặt')).toBeInTheDocument()
    expect(within(bar).getByText('Lợi nhuận tháng trước')).toBeInTheDocument()
    expect(within(bar).getByText(formatVnd(-20_000_000))).toBeInTheDocument()
    expect(within(bar).getByText(formatVnd(40_000_000))).toBeInTheDocument()
  })
  it('shows four open rooms and three locked rooms', () => {
    render(<App initialState={fresh()} storage={null} />)
    expect(screen.getAllByRole('button', { name: /phòng .*việc/i })).toHaveLength(4)
    expect(screen.getAllByText('Chưa mở')).toHaveLength(3)
  })
  it('each open room shows its task count', () => {
    const s = fresh()
    render(<App initialState={s} storage={null} />)
    for (const d of ['purchasing', 'premises', 'legal', 'finance'] as const) {
      const n = s.tasks.filter(t => t.dept === d).length
      const name = cfg.departments.find(x => x.id === d)!.name
      expect(screen.getByRole('button', { name: `Phòng ${name}: ${n} việc` })).toBeInTheDocument()
    }
  })
  it('clicking a room opens its task list', () => {
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: /Phòng Mua hàng/ }))
    expect(screen.getByRole('heading', { name: /Việc của phòng Mua hàng/ })).toBeInTheDocument()
  })
  it('ending the month advances the date', () => {
    render(<App initialState={fresh()} storage={null} />)
    expect(screen.getByText('Tháng 12/2026')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc tháng' }))
    expect(screen.getByText('Tháng 1/2027')).toBeInTheDocument()
  })
})
