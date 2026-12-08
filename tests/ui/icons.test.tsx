import { describe, it, expect } from 'vitest'
import { hasIcon } from '../../src/ui/icons'
import { defaultConfig as cfg } from '../../src/sim/config'

describe('icons', () => {
  it('every department, task, event and ending icon exists in the bundle', () => {
    const names = [
      ...cfg.departments.map(d => d.icon), ...cfg.taskTemplates.map(t => t.icon), ...cfg.events.map(e => e.icon),
      ...cfg.seasons.map(s => s.icon), ...Object.values(cfg.endings).map(e => e.icon), ...Object.values(cfg.industries).map(i => i.icon),
    ]
    for (const n of names) expect(hasIcon(n), n).toBe(true)
  })
})
