import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { EVENT_NAME, reactions, triggers } from '../src/observations.ts'
import { edition, neutral, timeZone } from '../src/dashboard/model.ts'

const matchLabels = [
  { count: 200, match: 'Lebrón / Augsburger vs. Arce Simo / Tello', coverage: null },
  { count: 122, match: 'Osoro / Virseda vs. Calvo / Fernández', coverage: null },
  {
    count: 79,
    match: 'Alfonso / Libaak vs. Galán / Chingotto',
    coverage: 'Cobertura parcial · la recogida terminó con 2–1 en el segundo set.',
  },
]

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const timestamp = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/
const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' })

function observationTime(value) {
  const parts = typeof value === 'string' && timestamp.exec(value)
  if (!parts) return NaN
  const [, year, month, day] = parts
  const time = Date.parse(value)
  const calendar = new Date(Date.UTC(+year, +month - 1, +day))
  return calendar.getUTCMonth() === +month - 1 && calendar.getUTCDate() === +day ? time : NaN
}

export function cleanExport(input) {
  if (!Array.isArray(input)) throw new Error('El export debe contener un array de observaciones.')
  const byId = new Map()
  for (const [index, raw] of input.entries()) {
    function requireField(condition, field) {
      if (!condition) throw new Error(`Fila ${index + 1}: ${field} inválido.`)
    }

    requireField(raw && typeof raw === 'object' && !Array.isArray(raw), 'registro')
    requireField(typeof raw.id === 'string' && uuid.test(raw.id), 'id')
    requireField(typeof raw.is_test === 'boolean', 'is_test')
    requireField(typeof raw.is_deleted === 'boolean', 'is_deleted')

    const id = raw.id.toLowerCase()
    const previous = byId.get(id)
    if (raw.is_test || raw.is_deleted) {
      byId.set(id, null)
      continue
    }

    const time = observationTime(raw.observed_at)
    requireField(Number.isFinite(time), 'observed_at')
    requireField(localDate.format(time) === edition, 'fecha de Barcelona')
    requireField(raw.event_name === EVENT_NAME, 'event_name')
    requireField(typeof raw.session_id === 'string' && uuid.test(raw.session_id), 'session_id')
    requireField(reactions.includes(raw.reaction_type), 'reaction_type')
    requireField(triggers.includes(raw.context), 'context')
    requireField(['event', 'scheduled'].includes(raw.observation_type), 'observation_type')
    requireField(raw.intensity === null || (
      raw.reaction_type !== neutral && Number.isInteger(raw.intensity) && raw.intensity >= 1 && raw.intensity <= 5
    ), 'intensity')

    if (previous === null) continue
    const record = {
      session: raw.session_id.toLowerCase(), time, reaction: raw.reaction_type,
      context: raw.context, intensity: raw.intensity, type: raw.observation_type,
    }
    const candidate = JSON.stringify(record)
    byId.set(id, previous && previous.candidate !== candidate
      ? { conflict: true }
      : { candidate, record })
  }

  return Array.from(byId.values()).flatMap(entry => {
    if (entry === null) return []
    if (entry.conflict) throw new Error('El mismo ID contiene observaciones activas incompatibles.')
    return [entry.record]
  })
}

export function prepareDashboard(input) {
  const records = cleanExport(input)
  const neutralCount = records.filter(record => record.reaction === neutral).length
  const scheduled = records.filter(record => record.type === 'scheduled').length
  if (records.length !== 401 || neutralCount !== 48 || scheduled !== 0) {
    throw new Error(`Tras limpiar: ${records.length} registros, ${neutralCount} neutrales y ${scheduled} programados. Se esperaban 401, 48 y 0.`)
  }

  const sessions = new Map()
  for (const { session, time } of records) {
    const group = sessions.get(session) ?? { session, first: time, count: 0 }
    group.first = Math.min(group.first, time)
    group.count += 1
    sessions.set(session, group)
  }

  const ordered = [...sessions.values()].sort((a, b) => a.first - b.first)
  if (ordered.length !== matchLabels.length || ordered.some((group, index) =>
    group.count !== matchLabels[index].count || group.first === ordered[index - 1]?.first
  )) {
    throw new Error(`Sesiones por primer registro: ${ordered.map(group => group.count).join(', ')}. Se esperaban 200, 122 y 79 con horas iniciales distintas.`)
  }

  const numbers = new Map(ordered.map((group, index) => [group.session, index + 1]))
  return {
    sessions: matchLabels.map(({ match, coverage }) => ({ match, coverage })),
    observations: records.sort((a, b) =>
      a.time - b.time || numbers.get(a.session) - numbers.get(b.session) ||
      a.reaction.localeCompare(b.reaction, 'en') || a.context.localeCompare(b.context, 'en') ||
      (a.intensity ?? 0) - (b.intensity ?? 0)
    ).map(({ session, time, reaction, context, intensity }) => [
      numbers.get(session), time, reaction, context, intensity,
    ]),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [input, ...extra] = process.argv.slice(2)
    if (!input || extra.length) throw new Error('Uso: npm run data:dashboard -- /ruta/al/export.json')
    const data = prepareDashboard(JSON.parse(await readFile(input, 'utf8')))
    await writeFile(new URL('../src/dashboard/data.json', import.meta.url), JSON.stringify(data) + '\n')
    console.log(`Dashboard preparado: ${data.observations.length} registros en ${data.sessions.length} sesiones.`)
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message)
    process.exitCode = 1
  }
}
