import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { localBackend, NO_STORAGE } from '../storage/localSave'
import './styles.css'

// Mở lại ván tự lưu nếu có. Không đọc được (trình duyệt chặn hoặc dữ liệu hỏng) thì bắt đầu từ màn ván mới và báo lý do.
const saved = localBackend.load()
const initialState = saved.ok === true ? saved.state : null
// Trình duyệt chặn bộ nhớ thì báo "chưa được lưu"; dữ liệu hỏng thì báo lý do.
const blocked = saved.ok === false && saved.message === NO_STORAGE
const notice = saved.ok === false && !blocked ? saved.message : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App storage={localBackend} initialState={initialState} startupNotice={notice} storageBlocked={blocked} />
  </StrictMode>,
)
