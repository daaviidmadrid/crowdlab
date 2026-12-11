import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { cloud } from './cloud'

const identityKey = 'crowdlab:offline-identity'

function cachedIdentity() {
  try {
    return localStorage.getItem(identityKey)
  } catch {
    return null
  }
}

function cacheIdentity(id: string | null) {
  try {
    if (id) localStorage.setItem(identityKey, id)
    else localStorage.removeItem(identityKey)
  } catch {
    // The active Supabase session is still usable in this tab.
  }
}

export function Auth({ children }: {
  children: (userId: string | null, signOut?: () => Promise<void>) => ReactNode
}) {
  const [userId, setUserId] = useState<string | null>(() => navigator.onLine ? null : cachedIdentity())
  const [checking, setChecking] = useState(Boolean(cloud && navigator.onLine))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!cloud) return
    const { data: { subscription } } = cloud.auth.onAuthStateChange((event, session) => {
      if (session) {
        cacheIdentity(session.user.id)
        setUserId(session.user.id)
      } else if (event === 'SIGNED_OUT') {
        cacheIdentity(null)
        setUserId(null)
      } else if (event === 'INITIAL_SESSION') {
        setUserId(navigator.onLine ? null : cachedIdentity())
      }
      setChecking(false)
    })
    return () => subscription.unsubscribe()
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cloud || busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const { error } = await cloud.auth.signInWithPassword({
        email: String(form.get('email')).trim(),
        password: String(form.get('password')),
      })
      if (error) setError(error.message)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  const client = cloud
  if (!client) return children(null)
  if (checking) return <main className="shell"><p role="status">Checking session…</p></main>
  if (userId) return children(userId, async () => {
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) throw error
    cacheIdentity(null)
    setUserId(null)
  })

  return <main className="shell auth-shell">
    <h1>CrowdLab</h1>
    <p className="muted">Field data collection</p>
    <form className="card inputs auth-form" onSubmit={signIn}>
      <h2>Sign in</h2>
      <label>Email <input name="email" type="email" autoComplete="email" required /></label>
      <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="muted sign-in-tip">Sign in online before entering the arena.</p>
    </form>
  </main>
}
