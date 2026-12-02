import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import { trackWrite } from './sync'
import { useAuth } from './auth'

/**
 * Thème clair / sombre.
 * - « system » (par défaut) suit le réglage de l'appareil ;
 * - le choix est enregistré EN LIGNE (users/{uid}.theme) pour suivre sur tous les appareils,
 *   avec une copie locale uniquement pour éviter un flash au démarrage.
 */
export type ThemePref = 'system' | 'light' | 'dark'
const KEY = 'pt_theme'

const readLocal = (): ThemePref => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}
const writeLocal = (p: ThemePref) => {
  try {
    localStorage.setItem(KEY, p)
  } catch {
    /* stockage indisponible : sans importance */
  }
}
const mq = () => window.matchMedia('(prefers-color-scheme: dark)')

type ThemeValue = { pref: ThemePref; resolved: 'light' | 'dark'; setPref: (p: ThemePref) => void; toggle: () => void }
const Ctx = createContext<ThemeValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth()
  const [pref, setPrefState] = useState<ThemePref>(readLocal)
  const [systemDark, setSystemDark] = useState(() => mq().matches)
  const resolved = pref === 'system' ? (systemDark ? 'dark' : 'light') : pref

  // Suit le réglage de l'appareil en direct
  useEffect(() => {
    const m = mq()
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])

  // Applique le thème à la page
  useEffect(() => {
    document.documentElement.dataset.theme = resolved
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0d1020' : '#f6efee')
  }, [resolved])

  // Récupère le choix enregistré en ligne (et ses changements depuis un autre appareil)
  const uid = status === 'ready' ? user?.uid : undefined
  useEffect(() => {
    if (!uid) return
    return onSnapshot(doc(db, 'users', uid), (s) => {
      const t = s.data()?.theme
      if (t === 'system' || t === 'light' || t === 'dark') {
        setPrefState(t)
        writeLocal(t)
      }
    })
  }, [uid])

  const setPref = useCallback(
    (p: ThemePref) => {
      setPrefState(p)
      writeLocal(p)
      if (uid) trackWrite(setDoc(doc(db, 'users', uid), { theme: p }, { merge: true })).catch(() => {})
    },
    [uid],
  )
  const toggle = useCallback(() => setPref(resolved === 'dark' ? 'light' : 'dark'), [resolved, setPref])

  return <Ctx.Provider value={{ pref, resolved, setPref, toggle }}>{children}</Ctx.Provider>
}

export function useTheme() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useTheme doit être utilisé dans <ThemeProvider>')
  return c
}
