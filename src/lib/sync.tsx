import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * Indicateur de synchro.
 * Chaque écriture Firestore passe par `trackWrite` : la promesse d'une écriture
 * ne se résout qu'une fois confirmée par le serveur. Tant qu'il en reste en
 * attente, on affiche « Enregistrement… » (ou « Hors ligne » sans réseau).
 */
export type SyncState = 'saved' | 'saving' | 'offline' | 'error'

let pending = 0
let lastError = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function trackWrite<T>(p: Promise<T>): Promise<T> {
  pending++
  lastError = false
  notify()
  return p
    .catch((e) => {
      lastError = true
      throw e
    })
    .finally(() => {
      pending--
      notify()
    })
}

const SyncContext = createContext<{ state: SyncState; pending: number }>({ state: 'saved', pending: 0 })

export function SyncProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [, force] = useState(0)

  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
      listeners.delete(l)
    }
  }, [])

  const state: SyncState = !online ? 'offline' : lastError ? 'error' : pending > 0 ? 'saving' : 'saved'
  return <SyncContext.Provider value={{ state, pending }}>{children}</SyncContext.Provider>
}

export const useSync = () => useContext(SyncContext)
