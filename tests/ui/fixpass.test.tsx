import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { App } from '../../src/ui/App'
import { localBackend } from '../../src/storage/localSave'
import { newGame, endTurn } from '../../src/sim/turn'
import { defaultConfig as cfg } from '../../src/sim/config'
import type { GameState } from '../../src/sim/types'

const fresh = (): GameState => newGame({ industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }, cfg)
const played = (n: number) => { let s = fresh(); for (let i = 0; i < n; i++) s = endTurn(s, cfg); return s }
afterEach(() => vi.unstubAllGlobals())

describe('Final review fixes (UI)', () => {
  it('1: a state that crashes rendering shows a recovery screen instead of a blank page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const s = fresh()
    render(<App initialState={{ ...s, branches: [{ ...s.branches[0], regionId: 'mars' }] }} storage={null} />)
    expect(screen.getByText(/gặp lỗi/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ván mới' }))
    expect(screen.getByRole('heading', { name: 'Ván mới' })).toBeInTheDocument()
  })
  it('3: the not-real-legal-advice and game-fines disclaimers are on screen', () => {
    render(<App initialState={null} storage={null} />)
    expect(screen.getByText(/không thay thế tư vấn pháp lý hoặc thuế/)).toBeInTheDocument()
    expect(screen.getByText(/Tiền phạt trong game là số của game/)).toBeInTheDocument()
  })
  it('3: reports explain that fines are game numbers next to "Tiền phạt"', () => {
    render(<App initialState={played(1)} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Báo cáo tài chính' }))
    const dt = screen.getByText('Tiền phạt', { selector: 'dt' })
    expect(dt.nextElementSibling).toHaveTextContent(/số của game/)
  })
  it('4: legal-form panel shows its effective date and the unverified flag', () => {
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Điều hành' }))
    const panel = screen.getByRole('heading', { name: 'Hình thức pháp lý' }).closest('section')!
    expect(within(panel).getAllByText(/Áp dụng từ/).length).toBeGreaterThan(0)
    expect(within(panel).getAllByText(/Chưa đối chiếu văn bản gốc/).length).toBeGreaterThan(0)
    expect(screen.getByText(/quy ước của game/)).toBeInTheDocument()
  })
  it('4: the tax figure on the HQ panel cites its rule', () => {
    render(<App initialState={fresh()} storage={null} />)
    const panel = screen.getByRole('heading', { name: 'Tháng này' }).closest('section')!
    expect(within(panel).getByText(/Áp dụng từ/)).toBeInTheDocument()
    expect(within(panel).getByRole('link')).toBeInTheDocument()
  })
  it('7: reports follow the latest month when months are ended from that tab', () => {
    render(<App initialState={played(2)} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Báo cáo tài chính' }))
    expect(screen.getByRole('heading', { name: 'Báo cáo Tháng 1/2027' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc tháng' }))
    expect(screen.getByRole('heading', { name: 'Báo cáo Tháng 2/2027' })).toBeInTheDocument()
  })
  it('11: the unsaved warning names "Xuất file lưu"', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('x') }, setItem() { throw new Error('x') }, removeItem() { throw new Error('x') } })
    render(<App initialState={fresh()} storage={localBackend} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc tháng' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Xuất file lưu/)
  })
  it('11: blocked storage at start is reported as unsaved progress, not as a broken save', () => {
    render(<App initialState={null} storage={localBackend} storageBlocked />)
    expect(screen.getByText(/Tiến trình chưa được lưu trên trình duyệt này/)).toBeInTheDocument()
    expect(screen.queryByText(/Không mở được ván đã lưu/)).not.toBeInTheDocument()
  })
})
