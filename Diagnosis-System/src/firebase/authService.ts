// src/firebase/authService.ts
import { auth, googleProvider } from './index'
import { signInWithPopup, type UserCredential } from 'firebase/auth'
import router from "../router";

export async function signInWithGoogle(): Promise<UserCredential> {
    return await signInWithPopup(auth, googleProvider)
}

export async function signOutWithGoogle(): Promise<void> {
    await auth.signOut();
    await router.push('/signin');
}
