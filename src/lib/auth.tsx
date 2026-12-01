import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db, googleProvider } from './firebase'
import { trackWrite } from './sync'

/**
 * États possibles :
 * - loading  : on ne sait pas encore si quelqu'un est connecté
 * - signedOut: personne n'est connecté → écran de connexion
 * - denied   : connecté, mais les règles Firebase refusent ce compte
 * - ready    : connecté et autorisé
 */
type Status = 'loading' | 'signedOut' | 'denied' | 'ready'

type AuthValue = {
  status: Status
  user: User | null
  signIn: () => Promise<void>
  logOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      setUser(u)
      if (!u) {
        setStatus('signedOut')
        return
      }
      // Vérifie l'accès en lisant la fiche du compte. Si les règles refusent,
      // Firestore renvoie « permission-denied ».
      const ref = doc(db, 'users', u.uid)
      try {
        await getDoc(ref)
        setStatus('ready')
        trackWrite(
          setDoc(ref, { displayName: u.displayName ?? '', lastSeenAt: serverTimestamp() }, { merge: true }),
        ).catch(() => {})
      } catch (e) {
        const code = (e as { code?: string }).code
        // Hors ligne sans cache : on laisse entrer, les règles s'appliqueront à la reconnexion.
        setStatus(code === 'permission-denied' ? 'denied' : 'ready')
      }
    })
  }, [])

  const value: AuthValue = {
    status,
    user,
    signIn: async () => {
      await signInWithPopup(auth, googleProvider)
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
