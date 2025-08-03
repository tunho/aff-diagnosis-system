<template>
  <div id="app-wrapper">
    <AppHeader v-if="!$route.meta.hideHeader" />

    <main :class="{ 'content-with-header': !$route.meta.hideHeader }">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import {useAuthStore} from "./stores/auth.ts";
import AppHeader from "./components/header/AppHeader.vue";

const authStore = useAuthStore();

// 앱 로드 시 인증 상태 초기화
onMounted(async () => {
  if (authStore.isLoading) {
    await authStore.initializeAuth();
  }
});
</script>

<style>
/* 전역 스타일 */
body {
  margin: 0;
  padding: 0;
  background-color: #0d0d0d; /* 전체 배경색 설정 */
  overflow-x: hidden; /* 가로 스크롤 방지 */
}

#app-wrapper {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-width: 100svw;
}

main {
  flex-grow: 1; /* 메인 콘텐츠가 남은 공간을 채우도록 */
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  box-sizing: border-box;
}


/* 헤더가 있을 때 메인 콘텐츠의 상단 패딩 조정 */
.content-with-header {
  padding-top: 90px; /* 헤더 높이(70px) + 여백(20px) */
}
</style>
