import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { localBackend } from '../storage/localSave'
import './styles.css'

// Mở lại ván tự lưu nếu có. Không đọc được (trình duyệt chặn hoặc dữ liệu hỏng) thì bắt đầu từ màn ván mới và báo lý do.
const saved = localBackend.load()
const initialState = saved.ok === true ? saved.state : null
const notice = saved.ok === false ? saved.message : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={localBackend} initialState={initialState} startupNotice={notice} />
  </StrictMode>,
)
