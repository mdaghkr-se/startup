import type { RuleNote as Note } from '../../sim/legal'

/** Ghi chú luật dưới một việc pháp lý/thuế: điều khoản, ngày hiệu lực, link nguồn, cờ "chưa đối chiếu". */
export function RuleNote({ note }: { note: Note }) {
  return (
    <p className={note.verified ? 'rule-note' : 'rule-note unverified'}>
      {note.text}{' '}
      Nguồn: <a href={note.url} target="_blank" rel="noopener noreferrer">{note.source}</a>
    </p>
  )
}
