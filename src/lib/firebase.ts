import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider, linkWithCredential, signInAnonymously, signInWithCredential } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'
import { connectStorageEmulator, getStorage } from 'firebase/storage'

// Configuration publique du projet Firebase (ces valeurs ne sont pas des secrets :
// la sécurité repose sur les règles Firestore / Storage, voir firestore.rules).
const firebaseConfig = {
  apiKey: 'AIzaSyDlKQmpxYxfehBegx5uz_89jzZZHGEiawg',
  authDomain: 'pokemon-tracker-f4f67.firebaseapp.com',
  projectId: 'pokemon-tracker-f4f67',
  storageBucket: 'pokemon-tracker-f4f67.firebasestorage.app',
  messagingSenderId: '538871749202',
  appId: '1:538871749202:web:74faa714a1dcd29e065d8b',
}

export const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
auth.languageCode = 'fr'

export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

// Cache local persistant : l'app reste utilisable hors ligne et
// renvoie les modifications au serveur dès le retour du réseau.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

export const storage = getStorage(app)

// Développement uniquement : émulateurs locaux pour les tests automatisés.
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
  // Connexion de test (la fenêtre Google n'est pas disponible dans les tests automatisés).
  ;(window as unknown as Record<string, unknown>).__testSignIn = (email: string) =>
    signInWithCredential(
      auth,
      GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name: 'Clément Test' })),
    )
  ;(window as unknown as Record<string, unknown>).__testSignInAnon = () => signInAnonymously(auth).then((c) => c.user.uid)
  ;(window as unknown as Record<string, unknown>).__testLink = (email: string) =>
    linkWithCredential(
      auth.currentUser!,
      GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name: 'Clément Test' })),
    ).then((c) => c.user.uid)
}
