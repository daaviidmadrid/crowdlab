import type { LocalObservation } from './observations'

const columns = [
  'id', 'user_id', 'event_name', 'session_id', 'observed_at', 'created_at',
  'reaction_type', 'intensity', 'sector', 'participation', 'context', 'confidence',
  'observation_type', 'duration_seconds', 'reaction_started_at', 'reaction_ended_at',
  'match_label', 'notes', 'is_test', 'sync_status', 'is_deleted',
] as const

function csvCell(value: string | number | boolean | null) {
  if (value === null) return ''
  // Protect spreadsheet users from formulas in free-text input.
  const text = typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(value)
    ? "'" + value : String(value)
  return '"' + text.replaceAll('"', '""') + '"'
}

export async function exportObservations(records: LocalObservation[], format: 'csv' | 'json') {
  const rows = records.map(({ observation, status, deleted }) => ({
    ...observation, sync_status: status, is_deleted: deleted,
  }))
  const content = format === 'json'
    ? JSON.stringify(rows, null, 2)
    : [columns.join(','), ...rows.map(row => columns.map(key => csvCell(row[key])).join(','))].join('\r\n')
  const date = new Date().toISOString().slice(0, 10)
  const file = new File([content], `crowdlab-${date}.${format}`, {
    type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
  })

  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try {
      // The share sheet allows saving directly to Files on iOS.
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
