import { createGame, type NewGameOptions } from '../../src/sim/newGame'
import { defaultConfig } from '../../src/sim/config'
import type { GameState } from '../../src/sim/types'

export const cfg = defaultConfig
export const baseOpts: NewGameOptions = { industry: 'restaurant', lengthYears: 10, seed: 1, startDate: { year: 2026, month: 12 } }
export function game(o: Partial<NewGameOptions> = {}, patch: Partial<GameState> = {}): GameState {
  return { ...createGame({ ...baseOpts, ...o }, cfg), ...patch }
}
