import type { Vnd } from '../types'

export interface WinGoal { value: Vnd; branches: number; cash: Vnd }

export const winGoals: Record<10 | 20, WinGoal> = {
  10: { value: 20_000_000_000, branches: 5, cash: 1_000_000_000 },
  20: { value: 60_000_000_000, branches: 12, cash: 3_000_000_000 },
}
