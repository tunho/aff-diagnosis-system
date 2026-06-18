import { defineStore } from 'pinia';
import { type User, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {auth, db} from "../firebase";

interface AuthState {
    user: User | null;
    email: string;
    isAuthenticated: boolean;
    isAdmin: boolean; // 추가: 관리자 여부
    isLoading: boolean;
}

export const useAuthStore = defineStore('auth', {
    state: (): AuthState => ({
        user: null,
        email: '',
        isAuthenticated: false,
        isAdmin: false,
        isLoading: true, // 초기 로딩 상태
    }),
    actions: {
        async initializeAuth() {
            return new Promise<void>((resolve) => {
                onAuthStateChanged(auth, async (user) => {
                    this.user = user;
                    this.email = user?.email || '';
                    this.isAuthenticated = !!this.email;
                    if (user) {
                        await this.checkUserPermissions(user.email || '');
                    } else {
                        this.isAdmin = false;
                    }
                    this.isLoading = false;
                    resolve();
                });
            });
        },
        async checkUserPermissions(uid: string) {
            try {
                const docRef = doc(db, 'allowedUsers', uid);
                const docSnap = await getDoc(docRef);

                if (docSnap.exists()) {
                    // 예를 들어, 'role' 필드가 'admin'인 경우만 허용
                    this.isAdmin = docSnap.data().role === 'admin';
                } else {
                    this.isAdmin = false;
                }
            } catch (error) {
                this.isAdmin = false;
            }
        },
        clearAuth() {
            this.user = null;
            this.isAuthenticated = false;
            this.isAdmin = false;
        },
    },
});
