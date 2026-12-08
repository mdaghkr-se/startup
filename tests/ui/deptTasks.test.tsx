import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { App } from '../../src/ui/App'
import { newGame } from '../../src/sim/turn'
import { defaultConfig as cfg } from '../../src/sim/config'
import type { GameState, Task } from '../../src/sim/types'

const base = (): GameState => newGame({ industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }, cfg)

const task = (o: Partial<Task>): Task => ({
  id: 'tx', templateId: 'test', dept: 'purchasing', title: 'Việc thử', icon: 'package', branchId: null,
  createdTurn: 0, dueTurn: 0, cost: 2, expire: [], carriedOver: false,
  choices: [{ id: 'a', label: 'Làm ngay', cashCost: 10_000_000, effects: [] }, { id: 'b', label: 'Bỏ qua', cashCost: 0, effects: [] }],
  ...o,
})

function openDept(name: string) {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`Phòng ${name}`) }))
  return screen.getByRole('region', { name: new RegExp(`Việc của phòng ${name}`) })
}

describe('DeptTasks', () => {
  it('locks every choice when the task costs more capacity than is left', () => {
    render(<App initialState={{ ...base(), tasks: [task({ cost: 3 })], capacityLeft: 2 }} storage={null} />)
    const panel = openDept('Mua hàng')
    for (const b of within(panel).getAllByRole('button', { name: /Làm ngay|Bỏ qua/ })) expect(b).toBeDisabled()
    expect(within(panel).getAllByText('Hết sức xử lý tháng này').length).toBeGreaterThan(0)
  })
  it('locks a choice that costs more cash than is on hand', () => {
    render(<App initialState={{ ...base(), tasks: [task({})], cash: 5_000_000 }} storage={null} />)
    const panel = openDept('Mua hàng')
    expect(within(panel).getByRole('button', { name: /Làm ngay/ })).toBeDisabled()
    expect(within(panel).getByRole('button', { name: /Bỏ qua/ })).toBeEnabled()
    expect(within(panel).getByText('Không đủ tiền mặt')).toBeInTheDocument()
  })
  it('resolving a valid choice removes the task and spends capacity', () => {
    const s = { ...base(), tasks: [task({})], capacityLeft: 6 }
    render(<App initialState={s} storage={null} />)
    const panel = openDept('Mua hàng')
    fireEvent.click(within(panel).getByRole('button', { name: /Bỏ qua/ }))
    expect(within(panel).queryByText('Việc thử')).not.toBeInTheDocument()
    const bar = screen.getByRole('banner')
    expect(within(bar).getByText('Sức xử lý còn').nextElementSibling).toHaveTextContent('4')
  })
  it('shows the task deadline, capacity cost, cash cost and carried-over label', () => {
    render(<App initialState={{ ...base(), tasks: [task({ carriedOver: true })] }} storage={null} />)
    const panel = openDept('Mua hàng')
    expect(within(panel).getByText('Dồn từ tháng trước')).toBeInTheDocument()
    expect(within(panel).getByText(/Hạn: cuối Tháng 12\/2026/)).toBeInTheDocument()
    expect(within(panel).getByText(/Tốn 2 sức xử lý/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /Làm ngay.*10\.000\.000 ₫/ })).toBeInTheDocument()
  })
  it('legal tasks show their legal source link and effective date', () => {
    const t = task({ dept: 'legal', title: 'Kê khai thuế', ruleKey: 'household.filing_months' })
    render(<App initialState={{ ...base(), tasks: [t] }} storage={null} />)
    const panel = openDept('Pháp lý')
    const link = within(panel).getByRole('link')
    expect(link.getAttribute('href')).toMatch(/^https?:\/\//)
    expect(within(panel).getByText(/Áp dụng từ/)).toBeInTheDocument()
    expect(within(panel).getByText(/Chưa đối chiếu văn bản gốc/)).toBeInTheDocument()
  })
})
