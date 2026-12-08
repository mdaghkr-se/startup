import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { App } from '../../src/ui/App'
import { localBackend } from '../../src/storage/localSave'
import { newGame, endTurn } from '../../src/sim/turn'
import { serialize } from '../../src/sim/save'
import { defaultConfig as cfg } from '../../src/sim/config'
import type { GameState } from '../../src/sim/types'

const fresh = (): GameState => newGame({ industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }, cfg)

afterEach(() => { vi.unstubAllGlobals(); delete (window as { claude?: unknown }).claude })

describe('Save menu', () => {
  it('keeps playing and warns when the browser refuses to save', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } })
    render(<App initialState={fresh()} storage={localBackend} />)
    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc tháng' }))
    expect(screen.getByText('Tháng 1/2027')).toBeInTheDocument()
    expect(screen.getByText(/Tiến trình chưa được lưu trên trình duyệt này/)).toBeInTheDocument()
  })
  it('a broken import file shows the reason and leaves the current game unchanged', async () => {
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ván' }))
    const file = new File(['{không phải json'], 'hong.json', { type: 'application/json' })
    await act(async () => { fireEvent.change(screen.getByLabelText('Nhập file lưu'), { target: { files: [file] } }) })
    expect(await screen.findByText(/File lưu không đọc được/)).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByText('Tháng 12/2026')).toBeInTheDocument()
  })
  it('without the downloads capability: no export button, copy-code button shown', async () => {
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ván' }))
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'Xuất file lưu' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sao chép mã lưu' })).toBeInTheDocument()
  })
  it('with the downloads capability: exports start-up-<năm>-<tháng>.json', async () => {
    const save = vi.fn(async () => ({ status: 'saved' as const }))
    ;(window as { claude?: unknown }).claude = { use: async (n: string) => (n === 'downloads' ? { save } : null) }
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ván' }))
    const btn = await screen.findByRole('button', { name: 'Xuất file lưu' })
    await act(async () => { fireEvent.click(btn) })
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ filename: 'start-up-2026-12.json' }))
    expect(await screen.findByText(/Đã xuất file lưu/)).toBeInTheDocument()
  })
  it('a declined export says so and does not retry', async () => {
    const save = vi.fn(async () => { throw { code: 'declined', message: 'no' } })
    ;(window as { claude?: unknown }).claude = { use: async () => ({ save }) }
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ván' }))
    const btn = await screen.findByRole('button', { name: 'Xuất file lưu' })
    await act(async () => { fireEvent.click(btn) })
    expect(save).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/Bạn đã không lưu file/)).toBeInTheDocument()
  })
  it('pasting a save code loads that game', () => {
    const later = endTurn(endTurn(fresh(), cfg), cfg)
    render(<App initialState={fresh()} storage={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ván' }))
    fireEvent.change(screen.getByLabelText('Dán mã lưu'), { target: { value: serialize(later) } })
    fireEvent.click(screen.getByRole('button', { name: 'Nhập mã lưu' }))
    expect(within(screen.getByRole('banner')).getByText('Tháng 2/2027')).toBeInTheDocument()
  })
})
