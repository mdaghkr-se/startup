// Kiểm thử khói trên bản dựng một tệp: tạo ván quán ăn 10 năm, xử lý 1 việc, kết thúc 3 tháng.
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dist = path.join(root, 'dist')
const files = fs.readdirSync(dist)
if (files.length !== 1 || files[0] !== 'index.html') throw new Error(`dist phải có đúng một tệp index.html, đang có: ${files.join(', ')}`)

const browser = await chromium.launch()
const page = await browser.newPage()
const errors = []
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', e => errors.push(String(e)))
// Không phụ thuộc mạng: phông chữ Google trả về rỗng.
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }))
await page.goto(pathToFileURL(path.join(dist, 'index.html')).href)

const label = (d) => `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`
const now = new Date()
const start = new Date(now.getFullYear(), now.getMonth(), 1)
const end = new Date(now.getFullYear(), now.getMonth() + 3, 1)

await page.getByRole('radio', { name: /Quán ăn/ }).check()
await page.getByRole('radio', { name: /10 năm/ }).check()
await page.getByRole('button', { name: 'Bắt đầu' }).click()
await page.getByRole('banner').getByText(label(start)).waitFor()

// Xử lý một việc: mở phòng đầu tiên có việc, chọn lựa chọn đầu tiên không bị khóa.
const rooms = page.getByRole('button', { name: /^Phòng .*: [1-9]\d* việc$/ })
const nRooms = await rooms.count()
let resolved = false
for (let i = 0; i < nRooms && !resolved; i++) {
  await rooms.nth(i).click()
  const panel = page.getByRole('region', { name: /Việc của phòng/ })
  const choice = panel.locator('button.choice:not([disabled])').first()
  if (await choice.count()) {
    const capBefore = Number(await page.getByRole('banner').locator('dt:text("Sức xử lý còn") + dd').innerText())
    await choice.click()
    const capAfter = Number(await page.getByRole('banner').locator('dt:text("Sức xử lý còn") + dd').innerText())
    if (!(capAfter < capBefore)) throw new Error(`Sức xử lý không giảm: ${capBefore} → ${capAfter}`)
    resolved = true
  }
}
if (!resolved) throw new Error('Không tìm thấy việc nào để xử lý')

for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Kết thúc tháng' }).click()
await page.getByRole('banner').getByText(label(end)).waitFor({ timeout: 5000 })

// Ghé qua các màn khác để chắc chúng dựng được trên bản thật.
for (const t of ['Điều hành', 'Báo cáo tài chính', 'Xếp hạng', 'Lưu ván', 'Trụ sở']) await page.getByRole('button', { name: t, exact: true }).click()

await browser.close()
if (errors.length) throw new Error(`Lỗi console:\n${errors.join('\n')}`)
console.log(`PASS: ${label(start)} → ${label(end)}, đã xử lý 1 việc, không có lỗi console`)
