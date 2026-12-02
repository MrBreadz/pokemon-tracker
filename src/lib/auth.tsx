import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { linkWithPopup, onIdTokenChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db, googleProvider } from './firebase'
import { trackWrite } from './sync'

/**
 * États possibles :
 * - loading  : on ne sait pas encore si quelqu'un est connecté
 * - signedOut: personne n'est connecté (ou session anonyme sans accès) → écran de connexion
 * - denied   : connecté avec Google, mais les règles Firebase refusent ce compte
 * - ready    : connecté et autorisé
 *
 * Historique : l'ancienne app (v2.8) se connectait en ANONYME sur la même adresse.
 * La nouvelle app a repris cette session anonyme, et la collection a été migrée sous
 * son identifiant. `linkGoogle()` associe un compte Google à ce compte anonyme : même
 * identifiant, donc mêmes données et mêmes règles, mais connexion possible partout.
 */
type Status = 'loading' | 'signedOut' | 'denied' | 'ready'

type AuthValue = {
  status: Status
  user: User | null
  /** true tant que le compte n'est pas associé à Google */
  isAnonymous: boolean
  signIn: () => Promise<void>
  linkGoogle: () => Promise<void>
  logOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [isAnonymous, setIsAnonymous] = useState(false)

  useEffect(() => {
    // onIdTokenChanged : se déclenche aussi quand un compte Google est associé.
    return onIdTokenChanged(auth, async (u) => {
      setUser(u)
      setIsAnonymous(!!u?.isAnonymous)
      if (!u) {
        setStatus('signedOut')
        return
      }
      const ref = doc(db, 'users', u.uid)
      try {
        await getDoc(ref)
        setStatus('ready')
        trackWrite(
          setDoc(ref, { displayName: u.displayName ?? '', email: u.email ?? null, anonymous: u.isAnonymous, lastSeenAt: serverTimestamp() }, { merge: true }),
        ).catch(() => {})
      } catch (e) {
        const code = (e as { code?: string }).code
        if (code !== 'permission-denied') setStatus('ready') // hors ligne sans cache
        // Une session anonyme sans accès (ex. héritée de l'ancienne app) : on propose simplement la connexion Google.
        else setStatus(u.isAnonymous ? 'signedOut' : 'denied')
      }
    })
  }, [])

  const value: AuthValue = {
    status,
    user,
    isAnonymous,
    signIn: async () => {
      await signInWithPopup(auth, googleProvider)
    },
    linkGoogle: async () => {
      if (!auth.currentUser) return
      await linkWithPopup(auth.currentUser, googleProvider)
    },
    logOut: () => signOut(auth),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>')
  return ctx
}
