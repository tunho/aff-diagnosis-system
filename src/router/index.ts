import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import HomeView from "./pages/HomeView.vue";
import SignIn from "./pages/SignIn.vue";
import {useAuthStore} from "../stores/auth.ts";

const routes: Array<RouteRecordRaw> = [
    {
        path: '/',
        name: 'Home',
        component: HomeView,
        meta: { requiresAuth: true }
    },
    {
        path: '/signin',
        name: 'SignIn',
        component: SignIn,
        meta: {
            requiresAuth: false,
            moduleName: 'Login',
            hideHeader: true,
        }
    },
]

const router = createRouter({
                                history: createWebHistory(import.meta.env.BASE_URL),
                                routes
                            })




// 전역 네비게이션 가드 (미들웨어)
router.beforeEach(async (to, from, next) => {
    const authStore = useAuthStore();

    if (authStore.isLoading) {
        await authStore.initializeAuth();
    }

    if (authStore.email) {
        await authStore.checkUserPermissions(authStore.email);
    }

    const requiresAuth = to.meta.requiresAuth;
    const isAuthenticated = authStore.isAuthenticated;
    const isAdmin = authStore.isAdmin;

    if (requiresAuth && (!isAuthenticated || !isAdmin)) {
        console.log('Redirecting to login: Not authenticated.');
        next({ name: 'SignIn' });
    } else if ((to.name === 'SignIn') && isAuthenticated && isAdmin) {
        // 이미 로그인된 상태에서 로그인 페이지로 접근하려 한다면 홈으로 리다이렉트
        next('/');
    }else {
        next();
    }
});
export default router
