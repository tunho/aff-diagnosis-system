import { createApp } from 'vue'
import { createPinia } from "pinia";
import router from "./router";
import './style.css'
import App from './App.vue'
import {useAuthStore} from "./stores/auth.ts";

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);

// 앱 마운트 전에 Firebase 인증 상태 초기화 대기
// 이렇게 해야 라우터 가드에서 정확한 인증 상태를 참조할 수 있습니다.
async function initializeApp() {
    const authStore = useAuthStore();
    // Pinia store가 이미 초기화되었다면(새로고침 등) 다시 기다릴 필요 없음
    if (authStore.isLoading) {
        await authStore.initializeAuth();
    }
    app.use(router);
    app.mount('#app');
}

initializeApp();
