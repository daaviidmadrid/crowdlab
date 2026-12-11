import type { LocalObservation, Observation } from './observations'

interface PendingWrite {
  sequence: number
  scope: string
  observation: Observation
  revision: number
  deleted: boolean
}

let connection: Promise<IDBDatabase> | undefined

function database() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const open = indexedDB.open('crowdlab', 1)
      open.onupgradeneeded = () => {
        open.result.createObjectStore('observations', { keyPath: 'observation.id' })
          .createIndex('scope', 'scope')
        open.result.createObjectStore('outbox', { keyPath: 'sequence', autoIncrement: true })
          .createIndex('scope', 'scope')
      }
      open.onsuccess = () => {
        const db = open.result
        db.onversionchange = () => {
          db.close()
          connection = undefined
        }
        resolve(db)
      }
      open.onerror = () => reject(open.error)
    })
    connection.catch(() => { connection = undefined })
  }
  return connection
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Storage transaction aborted.'))
  })
}

export async function listObservations(scope: string): Promise<LocalObservation[]> {
  const db = await database()
  const records = await result(
    db.transaction('observations').objectStore('observations').index('scope').getAll(scope),
  ) as LocalObservation[]
  return records.sort((a, b) => b.observation.observed_at.localeCompare(a.observation.observed_at))
}

export async function saveObservation(
  scope: string,
  observation: Observation,
  previous?: LocalObservation,
  deleted = false,
) {
  const db = await database()
  const tx = db.transaction(['observations', 'outbox'], 'readwrite', { durability: 'strict' })
  const done = finished(tx)
  const records = tx.objectStore('observations')
  let conflict = false
  let operationError: unknown
  const get = records.get(observation.id)
  get.onsuccess = () => {
    try {
      const current = get.result as LocalObservation | undefined
      if (current?.revision !== previous?.revision || current?.deleted ||
          (current && current.scope !== scope)) {
        conflict = true
        tx.abort()
        return
      }
      const payload = { ...observation, created_at: current?.observation.created_at ?? null }
      const revision = (current?.revision ?? 0) + 1
      if (deleted && !payload.user_id) {
        records.delete(payload.id)
        return
      }

      records.put({
        observation: payload,
        scope,
        revision,
        status: payload.user_id ? 'pending' : 'local_only',
        deleted,
      } satisfies LocalObservation)
      if (payload.user_id) {
        tx.objectStore('outbox').add({ scope, observation: payload, revision, deleted })
      }
    } catch (error) {
      operationError = error
      tx.abort()
    }
  }
  try {
    await done
  } catch (error) {
    if (conflict) throw new Error('This observation changed. Reopen it and try again.')
    throw operationError ?? error
  }
}

export async function nextWrite(scope: string): Promise<PendingWrite | undefined> {
  const db = await database()
  return result(db.transaction('outbox').objectStore('outbox').index('scope').get(scope))
}

export async function confirmWrite(write: PendingWrite, createdAt: string | null) {
  const db = await database()
  const tx = db.transaction(['observations', 'outbox'], 'readwrite', { durability: 'strict' })
  const done = finished(tx)
  const records = tx.objectStore('observations')
  const get = records.get(write.observation.id)
  get.onsuccess = () => {
    const current = get.result as LocalObservation | undefined
    if (current?.revision === write.revision && write.deleted) {
      records.delete(write.observation.id)
    } else if (current) {
      current.observation.created_at = createdAt ?? current.observation.created_at
      if (current.revision === write.revision) current.status = 'synced'
      records.put(current)
    }
    tx.objectStore('outbox').delete(write.sequence)
  }
  await done
}
