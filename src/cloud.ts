import { createClient } from '@supabase/supabase-js'
import { confirmWrite, nextWrite } from './store'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const configurationError = Boolean(url) !== Boolean(key) ||
  Boolean(url && !/^https:\/\/[^/]+\/?$/.test(url))
export const cloud = url && key && !configurationError ? createClient(url, key, {
  global: {
    fetch: async (input, init) => {
      const controller = new AbortController()
      const abort = () => controller.abort()
      const timer = setTimeout(abort, 12_000)
      init?.signal?.addEventListener('abort', abort, { once: true })
      if (init?.signal?.aborted) abort()
      try {
        return await fetch(input, { ...init, signal: controller.signal })
      } finally {
        clearTimeout(timer)
        init?.signal?.removeEventListener('abort', abort)
      }
    },
  },
}) : null

export async function syncObservations(userId: string, scope: string) {
  const client = cloud
  if (!client) return
  if (!navigator.locks) throw new Error('Sync requires a current browser with Web Locks support.')

  await navigator.locks.request(`crowdlab-sync:${scope}`, { ifAvailable: true }, async lock => {
    if (!lock) return
    let write = await nextWrite(scope)
    if (!write) return

    const { data: { session }, error: authError } = await client.auth.getSession()
    if (authError || session?.user.id !== userId) {
      throw new Error('Sync needs an active session. Sign in again when online.')
    }

    while (write && navigator.onLine) {
      if (write.observation.user_id !== userId) throw new Error('Queued observation belongs to another account.')
      if (write.deleted) {
        const { error } = await client.from('observations').delete()
          .eq('id', write.observation.id).eq('user_id', userId)
        if (error) throw new Error(error.message)
        await confirmWrite(write, null)
      } else {
        const { created_at, ...payload } = write.observation
        const { data, error } = await client.from('observations')
          .upsert(payload, { onConflict: 'id' }).select('id, created_at').single()
        if (error) throw new Error(error.message)
        if (data?.id !== payload.id) throw new Error('Supabase did not confirm the observation.')
        await confirmWrite(write, data.created_at)
      }
      write = await nextWrite(scope)
    }
  })
}
