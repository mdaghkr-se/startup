import type { DeptConfig } from '../../sim/config/departments'
import { Icon } from '../icons'

export function Room({ dept, open, count, selected, onOpen }: { dept: DeptConfig; open: boolean; count: number; selected: boolean; onOpen(): void }) {
  if (!open) {
    return (
      <div className="room locked" title={dept.unlock?.text}>
        <span className="room-icon"><Icon name="lock" /></span>
        <span className="room-name">{dept.name}</span>
        <span className="room-note">Chưa mở</span>
        {dept.unlock && <span className="room-cond">{dept.unlock.text}</span>}
      </div>
    )
  }
  return (
    <button className={`room${selected ? ' selected' : ''}${count ? ' busy' : ''}`} onClick={onOpen} aria-label={`Phòng ${dept.name}: ${count} việc`}>
      <span className="room-icon"><Icon name={dept.icon} /></span>
      <span className="room-name">{dept.name}</span>
      <span className="badge" aria-hidden="true">{count}</span>
    </button>
  )
}
