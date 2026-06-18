import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import firebaseConfig from './firebaseConfig'

// Firebase 초기화
const app = initializeApp(firebaseConfig)

// Auth
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()

// Firestore
export const db = getFirestore(app)

// ✅ 여기 추가: 로그인 세션을 localStorage에 강제로 저장
setPersistence(auth, browserLocalPersistence).catch((err) => {
  alert(err)
})