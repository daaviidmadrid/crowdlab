import type { reactions, triggers } from '../observations'

export type Reaction = typeof reactions[number]
export type Context = typeof triggers[number]
export type Intensity = 1 | 2 | 3 | 4 | 5
export type Observation = [
  session: number,
  recordedAt: number,
  reaction: Reaction,
  context: Context,
  intensity: Intensity | null,
]

export interface Dataset {
  sessions: { match: string; coverage: string | null }[]
  observations: Observation[]
}

export const scores = [1, 2, 3, 4, 5] as const
export const neutral = 'Silence / Neutral'
export const pointFinished = 'Point finished'
export const timeZone = 'Europe/Madrid'
export const edition = '2026-12-11'

export const reactionLabels: Record<Reaction, string> = {
  Applause: 'Aplausos',
  Cheering: 'Vítores',
  'Standing ovation': 'Ovación de pie',
  Chanting: 'Cánticos',
  Booing: 'Abucheos',
  Whistling: 'Silbidos',
  Laughter: 'Risas',
  [neutral]: 'Neutral',
  'Crowd movement': 'Movimiento del público',
  Other: 'Otra reacción',
}

export const contextLabels: Record<Context, string> = {
  [pointFinished]: 'Fin de punto',
  'Game finished': 'Fin de juego',
  'Set finished': 'Fin de set',
  'Match finished': 'Fin de partido',
  'Referee decision': 'Decisión arbitral',
  'Player entrance': 'Entrada de jugadores',
  Music: 'Música',
  Announcer: 'Locución',
  'Sponsor activation': 'Activación de patrocinio',
  Break: 'Pausa',
  Unknown: 'Desconocido',
}

export const contextGroups = {
  play: 'Juego',
  offCourt: 'Fuera de juego',
  unknown: 'Desconocido',
} as const

export type ContextGroup = keyof typeof contextGroups

const contextGroupByValue: Record<Context, ContextGroup> = {
  [pointFinished]: 'play',
  'Game finished': 'play',
  'Set finished': 'play',
  'Match finished': 'play',
  'Referee decision': 'play',
  'Player entrance': 'offCourt',
  Music: 'offCourt',
  Announcer: 'offCourt',
  'Sponsor activation': 'offCourt',
  Break: 'offCourt',
  Unknown: 'unknown',
}

export function contextGroup(context: Context): ContextGroup {
  return contextGroupByValue[context]
}

export function comparePoints(observations: Observation[], sessionCount: number) {
  const matches = Array.from({ length: sessionCount }, () => ({
    distribution: [0, 0, 0, 0, 0],
    scored: 0,
    strong: 0,
    neutral: 0,
    unscored: 0,
  }))
  for (const [session, , reaction, context, intensity] of observations) {
    if (context !== pointFinished) continue
    const match = matches[session - 1]
    if (reaction === neutral) match.neutral += 1
    else if (intensity === null) match.unscored += 1
    else {
      match.distribution[intensity - 1] += 1
      match.scored += 1
      if (intensity >= 4) match.strong += 1
    }
  }
  return matches
}

export function formatTime(timestamp: number, precision: 'minutes' | 'seconds' = 'minutes') {
  return (precision === 'seconds' ? clockSeconds : clockMinutes).format(timestamp)
}

const clockMinutes = new Intl.DateTimeFormat('es-ES', { timeZone, hour: '2-digit', minute: '2-digit' })
const clockSeconds = new Intl.DateTimeFormat('es-ES', {
  timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit',
})

export const reactionColors: Record<Reaction, string> = {
  Applause: '#48cbe8',
  Cheering: '#ffac72',
  'Standing ovation': '#f489b1',
  Chanting: '#aed66f',
  Booing: '#f48bbf',
  Whistling: '#ae9bff',
  Laughter: '#f2d472',
  [neutral]: '#a7b5cf',
  'Crowd movement': '#7ca8ff',
  Other: '#d8a993',
}

export const groupColors: Record<ContextGroup, string> = {
  play: '#48cbe8',
  offCourt: '#a495fc',
  unknown: '#f3bb79',
}

export const scoreColors = ['#687ea9', '#6398e2', '#55bfdc', '#9d8bf4', '#d2bbff'] as const

export interface Filters {
  session: string
  context: string
  reaction: string
}

export const allFilters: Filters = { session: '', context: '', reaction: '' }

export function filterObservations(observations: Observation[], filters: Filters) {
  return observations.map((observation, index) => ({ observation, index })).filter(
    ({ observation: [session, , reaction, context] }) =>
      (!filters.session || session === Number(filters.session)) &&
      (!filters.context || context === filters.context || contextGroup(context) === filters.context) &&
      (!filters.reaction || reaction === filters.reaction),
  )
}

export type TimelinePoint = ReturnType<typeof filterObservations>[number]

export function summarize(observations: Observation[]) {
  const reactionCounts: Partial<Record<Reaction, number>> = {}
  const contextCounts: Record<ContextGroup, number> = { play: 0, offCourt: 0, unknown: 0 }
  const distribution = [0, 0, 0, 0, 0]
  let scored = 0
  let strong = 0

  for (const [, , reaction, context, intensity] of observations) {
    reactionCounts[reaction] = (reactionCounts[reaction] ?? 0) + 1
    contextCounts[contextGroup(context)] += 1
    if (reaction === neutral || intensity === null) continue
    distribution[intensity - 1] += 1
    scored += 1
    if (intensity >= 4) strong += 1
  }

  return { reactionCounts, contextCounts, distribution, scored, strong, neutral: reactionCounts[neutral] ?? 0 }
}

const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })

export function formatShare(count: number, total: number) {
  return total ? `${decimal.format(100 * count / total)} %` : '—'
}
