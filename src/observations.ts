export const EVENT_NAME = 'Premier Padel Finals — Barcelona 2026'

export const reactions = [
  'Applause', 'Cheering', 'Standing ovation', 'Chanting', 'Booing', 'Whistling',
  'Laughter', 'Silence / Neutral', 'Crowd movement', 'Other',
] as const
export const neutral = 'Silence / Neutral'
export const intensities = [
  'Barely noticeable', 'Mild', 'Clear collective reaction', 'Strong', 'Exceptional',
]
export const sectors = ['Left', 'Central', 'Right', 'Entire crowd', 'Unknown'] as const
export const participations = [
  'Less than 10%', '10–25%', '25–50%', '50–75%', 'More than 75%', 'Unknown',
] as const
export const triggers = [
  'Point finished', 'Game finished', 'Set finished', 'Match finished', 'Player entrance',
  'Referee decision', 'Music', 'Announcer', 'Sponsor activation', 'Break', 'Unknown',
] as const
export const confidences = ['Low', 'Medium', 'High'] as const

export interface Fields {
  reaction_type: typeof reactions[number] | null
  intensity: number | null
  sector: typeof sectors[number]
  participation: typeof participations[number]
  context: typeof triggers[number]
  confidence: typeof confidences[number]
  match_label: string
  notes: string
}

export const initialFields: Fields = {
  reaction_type: null, intensity: null, sector: 'Unknown', participation: 'Unknown',
  context: 'Unknown', confidence: 'Medium', match_label: '', notes: '',
}

export interface Session {
  id: string
  started_at: string
  is_test: boolean
}

export interface Timer {
  started: string
  ended: string | null
}

export interface Observation extends Omit<Fields, 'reaction_type' | 'match_label' | 'notes'> {
  id: string
  user_id: string | null
  event_name: string
  session_id: string
  observed_at: string
  created_at: string | null
  reaction_type: NonNullable<Fields['reaction_type']>
  observation_type: 'event' | 'scheduled'
  duration_seconds: number | null
  reaction_started_at: string | null
  reaction_ended_at: string | null
  match_label: string | null
  notes: string | null
  is_test: boolean
}

export interface LocalObservation {
  observation: Observation
  scope: string
  revision: number
  status: 'pending' | 'synced' | 'local_only'
  deleted: boolean
}

export function observationFields(fields: Fields, reaction: Observation['reaction_type']) {
  return {
    ...fields,
    reaction_type: reaction,
    intensity: reaction === neutral ? null : fields.intensity,
    participation: reaction === neutral ? 'Unknown' as const : fields.participation,
    match_label: fields.match_label.trim() || null,
    notes: fields.notes.trim() || null,
  }
}

export function newObservation(
  fields: Fields,
  reaction: Observation['reaction_type'],
  session: Session,
  userId: string | null,
  timer: Timer | null,
  scheduled: boolean,
): Observation {
  const measured = timer?.ended ? timer : null
  return {
    ...observationFields(fields, reaction),
    id: crypto.randomUUID(),
    user_id: userId,
    event_name: EVENT_NAME,
    session_id: session.id,
    observed_at: new Date().toISOString(),
    created_at: null,
    observation_type: scheduled ? 'scheduled' : 'event',
    duration_seconds: measured?.ended
      ? (Date.parse(measured.ended) - Date.parse(measured.started)) / 1000
      : null,
    reaction_started_at: timer?.started ?? null,
    reaction_ended_at: measured?.ended ?? null,
    is_test: session.is_test,
  }
}

export const localTime = (time: string) => new Date(time).toLocaleTimeString([], {
  hour: '2-digit', minute: '2-digit', second: '2-digit',
})
