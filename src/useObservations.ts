import { useCallback, useEffect, useRef, useState } from 'react'
import { syncObservations } from './cloud'
import { listObservations } from './store'
import type { LocalObservation } from './observations'

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function useObservations(scope: string, userId: string | null) {
  const [records, setRecords] = useState<LocalObservation[]>([])
  const [ready, setReady] = useState(false)
  const [storageError, setStorageError] = useState('')
  const [syncError, setSyncError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const activeSync = useRef(false)
  const active = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const next = await listObservations(scope)
      if (!active.current) return
      setRecords(next)
      setReady(true)
      setStorageError('')
    } catch (error) {
      if (active.current) setStorageError(errorMessage(error))
    }
  }, [scope])

  const synchronize = useCallback(async () => {
    if (!userId || !navigator.onLine || activeSync.current) return
    activeSync.current = true
    setSyncing(true)
    try {
      await syncObservations(userId, scope)
      setSyncError('')
    } catch (error) {
      setSyncError(errorMessage(error))
    } finally {
      activeSync.current = false
      setSyncing(false)
      await refresh()
    }
  }, [userId, scope, refresh])

  useEffect(() => {
    active.current = true
    function wake() {
      setOnline(navigator.onLine)
      void refresh()
      void synchronize()
    }
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') wake()
    }
    wake()
    window.addEventListener('online', wake)
    window.addEventListener('offline', wake)
    window.addEventListener('pageshow', wake)
    document.addEventListener('visibilitychange', onVisibilityChange)
    const interval = window.setInterval(onVisibilityChange, 20_000)
    return () => {
      active.current = false
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', wake)
      window.removeEventListener('pageshow', wake)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearInterval(interval)
    }
  }, [refresh, synchronize])

  return { records, ready, storageError, syncError, syncing, online, refresh, synchronize }
}
