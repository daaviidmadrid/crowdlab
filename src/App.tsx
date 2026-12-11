import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Auth } from './Auth'
import { configurationError } from './cloud'
import { exportObservations } from './export'
import { ObservationFields } from './ObservationFields'
import {
  EVENT_NAME, initialFields, localTime, neutral, newObservation, observationFields,
  type Fields, type LocalObservation, type Session, type Timer,
} from './observations'
import { listObservations, saveObservation } from './store'
import { errorMessage, useObservations } from './useObservations'

const reminderInterval = 120_000

interface Settings {
  session: Session | null
  testMode: boolean
  timer: Timer | null
  reminder: boolean
  fields: Fields
}

const defaults: Settings = {
  session: null, testMode: true, timer: null, reminder: false, fields: initialFields,
}

function loadSettings(key: string): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
  } catch {
    return defaults
  }
}

function EditObservation({
  record, onCancel, onSave, busy, error,
}: {
  record: LocalObservation
  onCancel: () => void
  onSave: (fields: Fields) => Promise<void>
  busy: boolean
  error: string
}) {
  const observation = record.observation
  const [fields, setFields] = useState<Fields>({
    ...observation, notes: observation.notes ?? '', match_label: observation.match_label ?? '',
  })
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return <dialog ref={dialog} onCancel={event => {
    event.preventDefault()
    if (!busy) onCancel()
  }}>
    <form onSubmit={event => {
      event.preventDefault()
      void onSave(fields)
    }}>
      <div className="dialog-heading">
        <h2>Edit observation</h2>
        <span className="muted">{localTime(observation.observed_at)}</span>
      </div>
      <ObservationFields fields={fields} change={setFields} prefix="edit" />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="primary" disabled={busy || !fields.reaction_type}>Save changes</button>
      </div>
    </form>
  </dialog>
}

function FieldApp({
  userId, signOut,
}: {
  userId: string | null
  signOut?: () => Promise<void>
}) {
  const scope = userId ?? 'device-local'
  const settingsKey = `crowdlab:settings:${scope}`
  const [settings, setSettings] = useState(() => loadSettings(settingsKey))
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<LocalObservation | null>(null)
  const [sampleDue, setSampleDue] = useState(false)
  const [scheduled, setScheduled] = useState(false)
  const recording = useRef(false)
  const reminderDeadline = useRef(0)
  const { records, ready, storageError, syncError, syncing, online, refresh, synchronize } =
    useObservations(scope, userId)
  const { session, testMode, timer, reminder, fields } = settings

  const active = records.filter(record => !record.deleted)
  const synced = active.filter(record => record.status === 'synced').length
  const pending = active.filter(record => record.status === 'pending').length
  const pendingDeletes = records.length - active.length

  function updateSettings(next: Settings) {
    setSettings(next)
    try {
      localStorage.setItem(settingsKey, JSON.stringify({
        ...next, fields: { ...next.fields, notes: '' },
      }))
    } catch {
      setError('Device settings could not be saved. Session and timer changes may be lost on reload.')
    }
  }

  useEffect(() => {
    if (!session || !reminder) return
    reminderDeadline.current = Date.now() + reminderInterval
    function checkReminder() {
      if (document.visibilityState === 'visible' && Date.now() >= reminderDeadline.current) {
        setSampleDue(true)
        reminderDeadline.current = Date.now() + reminderInterval
      }
    }
    const interval = window.setInterval(checkReminder, 1000)
    document.addEventListener('visibilitychange', checkReminder)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', checkReminder)
    }
  }, [session, reminder])

  function toggleSession() {
    setSampleDue(false)
    setScheduled(false)
    updateSettings({
      ...settings,
      timer: null,
      session: session ? null : {
        id: crypto.randomUUID(), started_at: new Date().toISOString(), is_test: testMode,
      },
    })
  }

  function toggleTimer() {
    const now = new Date().toISOString()
    if (timer && !timer.ended && Date.parse(now) < Date.parse(timer.started)) {
      setError('The device clock moved backward. Clear the timer to record without a duration.')
      return
    }
    setError('')
    updateSettings({
      ...settings,
      timer: timer && !timer.ended ? { ...timer, ended: now } : { started: now, ended: null },
    })
  }

  async function mutate(
    action: () => Promise<void>,
    message: string,
    afterSave?: () => void,
  ) {
    if (!ready || recording.current) return
    recording.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      setNotice(message)
      afterSave?.()
      await refresh()
      void synchronize()
    } catch (error) {
      setNotice('')
      setError(errorMessage(error))
      await refresh()
    } finally {
      recording.current = false
      setBusy(false)
    }
  }

  function capture(quickNeutral = false) {
    const reaction = quickNeutral ? neutral : fields.reaction_type
    if (!session || !reaction) return
    const observation = newObservation(
      quickNeutral ? { ...fields, notes: '' } : fields,
      reaction, session, userId, quickNeutral ? null : timer, scheduled,
    )
    void mutate(
      () => saveObservation(scope, observation),
      `${reaction} saved on this device.`,
      () => {
        if (!quickNeutral) {
          updateSettings({ ...settings, fields: { ...fields, notes: '' }, timer: null })
        }
        if (scheduled) {
          setScheduled(false)
          setSampleDue(false)
          reminderDeadline.current = Date.now() + reminderInterval
        }
      },
    )
  }

  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    capture()
  }

  async function saveEdit(fields: Fields) {
    if (!editing || !fields.reaction_type) return
    const observation = { ...editing.observation, ...observationFields(fields, fields.reaction_type) }
    await mutate(
      () => saveObservation(scope, observation, editing),
      'Changes saved on this device.',
      () => setEditing(null),
    )
  }

  function remove(record: LocalObservation, undo = false) {
    if (!undo && !window.confirm('Delete this observation?')) return
    void mutate(
      () => saveObservation(scope, record.observation, record, true),
      undo ? 'Last observation undone.' : 'Observation deleted on this device.',
    )
  }

  async function download(format: 'csv' | 'json') {
    try {
      // Read the latest committed queue state. Use the displayed snapshot on iOS
      // so opening the native share sheet stays within the user gesture.
      const snapshot = /iPhone|iPad|iPod/.test(navigator.userAgent) && typeof navigator.share === 'function'
        ? records : await listObservations(scope)
      await exportObservations(snapshot, format)
    } catch (error) {
      setError(errorMessage(error))
    }
  }

  return <main className="shell">
    <header className="page-header">
      <div className="title-row">
        <h1>CrowdLab</h1>
        {signOut && <button className="quiet" disabled={busy}
          onClick={() => void signOut().catch(error => setError(errorMessage(error)))}>Sign out</button>}
      </div>
      <p className="event-name">{EVENT_NAME}</p>
    </header>

    <section className="card status-card" aria-label="Synchronization">
      <div className="status-row">
        <span className={online ? 'connection online' : 'connection'}>{online ? 'Online' : 'Offline'}</span>
        {userId
          ? <button className="quiet" disabled={!online || syncing}
              onClick={() => void synchronize()}>{syncing ? 'Syncing…' : 'Sync now'}</button>
          : <span className="muted">Local only</span>}
      </div>
      <dl className="counts">
        <div><dt>Total</dt><dd>{active.length}</dd></div>
        <div><dt>Synced</dt><dd className={synced > 0 ? 'synced' : ''}>{synced}</dd></div>
        <div><dt>Pending</dt><dd>{pending}</dd></div>
      </dl>
      {pendingDeletes > 0 && <p className="muted">{pendingDeletes} pending deletion(s)</p>}
      {configurationError && <p className="error">Supabase configuration is incomplete. Capture and export are local.</p>}
      {syncError && <p className="error" role="alert">Sync error · {syncError}</p>}
      {storageError && <p className="error" role="alert">Device storage error · {storageError}</p>}
    </section>

    <section className="card session-card" aria-label="Session">
      <div className="section-heading">
        <h2>Session</h2>
        <button type="button" className={session ? '' : 'accent-button'}
          disabled={!ready || busy} onClick={toggleSession}>{session ? 'End session' : 'Start session'}</button>
      </div>
      <div className="session-controls">
        <fieldset>
          <legend>Session mode</legend>
          <div className="session-options">
            <button type="button" className="choice" aria-pressed={testMode}
              disabled={Boolean(session) || busy} onClick={() => updateSettings({ ...settings, testMode: true })}>Test</button>
            <button type="button" className="choice" aria-pressed={!testMode}
              disabled={Boolean(session) || busy} onClick={() => updateSettings({ ...settings, testMode: false })}>Real</button>
          </div>
        </fieldset>
        <label className="check"><input type="checkbox" checked={reminder}
          onChange={event => {
            setSampleDue(false)
            setScheduled(false)
            updateSettings({ ...settings, reminder: event.currentTarget.checked })
          }} /> 2-minute reminder</label>
      </div>
      {session && <details className="session-details">
        <summary>{session.is_test ? 'Test' : 'Real'} session · Started {localTime(session.started_at)}</summary>
        <dl><dt>Session ID</dt><dd>{session.id}</dd><dt>Started (UTC)</dt><dd>{session.started_at}</dd></dl>
      </details>}
    </section>

    {sampleDue && <aside className="card reminder" aria-label="Sampling reminder">
      <p role="status">{scheduled ? 'Next observation will be marked scheduled.' :
        'Sampling reminder. Record the current crowd state, including neutral periods.'}</p>
      <div className="inline-actions">
        {!scheduled && <button type="button" onClick={() => setScheduled(true)}>Mark next as scheduled</button>}
        <button type="button" className="quiet" onClick={() => {
          setSampleDue(false)
          setScheduled(false)
        }}>Dismiss</button>
      </div>
    </aside>}

    <section className="card form-card" aria-labelledby="observation-title">
      <form id="observation-form" onSubmit={record}>
        <h2 id="observation-title">Observation</h2>
        <ObservationFields fields={fields} prefix="capture"
          change={fields => updateSettings({ ...settings, fields })} />
        <fieldset className="timer">
          <legend>Reaction timer <small>Optional</small></legend>
          <div className="inline-actions">
            <button type="button" disabled={!session || busy} onClick={toggleTimer}>
              {timer && !timer.ended ? 'End reaction' : 'Start reaction'}
            </button>
            {timer && <button type="button" className="quiet" disabled={busy}
              onClick={() => updateSettings({ ...settings, timer: null })}>Clear timer</button>}
          </div>
          {timer && <small className="choice-hint">
            {timer.ended
              ? `${(Date.parse(timer.ended) - Date.parse(timer.started)) / 1000} seconds measured`
              : `Running since ${localTime(timer.started)}`}
          </small>}
        </fieldset>
      </form>
    </section>

    <section className="card recent-card" aria-labelledby="recent-title">
      <div className="section-heading">
        <h2 id="recent-title">Recent observations</h2>
        <button className="quiet" disabled={busy || !active.length}
          onClick={() => remove(active[0], true)}>Undo last</button>
      </div>
      {active.length === 0 && <p className="muted">{ready ? 'No observations yet.' : 'Loading local observations…'}</p>}
      {active.length > 0 && <ol className="history">
        {active.slice(0, 10).map(item => {
          const obs = item.observation
          return <li key={obs.id}>
            <div className="history-data">
              <strong>{obs.reaction_type}</strong>
              <span className="muted">{localTime(obs.observed_at)} · {obs.sector} · Intensity {obs.intensity ?? '—'}</span>
              <small className={item.status === 'synced' ? 'synced' : 'muted'}>
                {item.status === 'synced' ? 'Synced' : item.status === 'pending' ? 'Pending' : 'Local only'}
                {' · '}{obs.is_test ? 'Test' : 'Real'}
                {obs.observation_type === 'scheduled' && ' · Scheduled'}
              </small>
            </div>
            <div className="history-actions">
              <button className="quiet" disabled={busy} onClick={() => {
                setError('')
                setEditing(item)
              }} aria-label={`Edit ${obs.reaction_type}`}>Edit</button>
              <button className="quiet" disabled={busy} aria-label={`Delete ${obs.reaction_type}`}
                onClick={() => remove(item)}>Delete</button>
            </div>
          </li>
        })}
      </ol>}
      <div className="exports">
        <button type="button" disabled={!ready || busy} onClick={() => void download('csv')}>Export CSV</button>
        <button type="button" disabled={!ready || busy} onClick={() => void download('json')}>Export JSON</button>
      </div>
    </section>

    <div className="capture-bar">
      <div className="capture-inner">
        <div className="capture-status">
          <p role="status">{notice || (session ? 'Ready to record' : 'Start a session to record.')}</p>
          {error && !editing && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="capture-actions">
          <button type="submit" form="observation-form" className="primary"
            disabled={!session || !fields.reaction_type || !ready || busy}>Record observation</button>
          <button type="button" disabled={!session || !ready || busy}
            onClick={() => capture(true)}>Record neutral</button>
        </div>
      </div>
    </div>

    {editing && <EditObservation record={editing} onCancel={() => {
        setEditing(null)
        setError('')
      }} onSave={saveEdit} busy={busy} error={error} />}
  </main>
}

export default function App() {
  return <Auth>
    {(userId, signOut) => <FieldApp key={userId ?? 'device-local'} userId={userId} signOut={signOut} />}
  </Auth>
}
