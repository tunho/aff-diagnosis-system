<template>
  <header class="app-header glassmorphism-header">
    <div class="header-section header-left">
      <img
          src='../../assets/logos/jbuh.png'
          alt="JBUH Logo"
          class="header-logo"
          @click="router.push('/')"
      />
    </div>

    <div v-if="uiStore.isHeaderButtonTrayVisible" class="header-button-tray">
      <button
        v-for="button in uiStore.headerButtons"
        :key="button.id"
        class="tool-button"
        :class="{ active: button.type === 'tool' && uiStore.activeTool === button.id }"
        :title="button.label"
        @click="onHeaderButtonClick(button.id, button.type)"
      >
        {{ button.icon }}
      </button>
    </div>
    <div class="header-section header-right">
      <div v-if="authStore.isAuthenticated" class="user-info">
        <span class="user-name">{{ authStore.user?.displayName || '사용자' }}</span>
        <span v-if="authStore.isAdmin" class="user-role admin">관리자</span>
        <span v-else class="user-role">일반 사용자</span>
      </div>

      <div class="header-actions">
        <button class="action-btn" @click="goToSettings" title="설정">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="icon">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93h2c0 3.31 2.69 6 6 6v2.07zm-7.43-5.57c.48-2.61 2.62-4.75 5.23-5.23V4.07c-3.95.49-7 3.85-7 7.93h2zm5.57 7.43v-2c3.31 0 6-2.69 6-6h2c0 3.95-.49 7-7.93 7zM12 4.07V6c-3.31 0-6 2.69-6 6H4.07c.49-3.95 3.85-7 7.93-7zm-1-1.93c.48-2.61 2.62-4.75 5.23-5.23V4.07c-3.95.49-7 3.85-7 7.93h2zm5.57 7.43v-2c3.31 0 6-2.69 6-6h2c0 3.95-.49 7-7.93 7z"/>
          </svg>
        </button>
        <button class="action-btn" @click="goToHelp" title="도움말">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="icon">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92c-.8.79-1.37 1.48-1.37 2.47h-2c0-1.4.63-2.32 1.5-3.23l1.1-.98c.3-.27.47-.64.47-1.05 0-.82-.67-1.5-1.5-1.5s-1.5.68-1.5 1.5H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 1.02-.45 1.93-1.18 2.58z"/>
          </svg>
        </button>
        <button class="action-btn logout-btn" @click="logout" title="로그아웃">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="icon">
            <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z"/>
          </svg>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { signOut } from 'firebase/auth';
import {useAuthStore} from "../../stores/auth.ts";
import {auth} from "../../firebase";
import { useUiStore } from '../../stores/ui'
import type {HeaderButton, MouseTool} from '../../stores/ui';

const emit = defineEmits<{
  (e: 'tool-click', id: MouseTool): void
  (e: 'reset'): void
}>()

const uiStore = useUiStore()
const authStore = useAuthStore();
const router = useRouter();
const route = useRoute();

// 현재 라우트의 이름을 기반으로 모듈 이름 표시
const currentModuleName = computed(() => {
  if (route.meta.moduleName) {
    return route.meta.moduleName;
  }
  // 라우트 이름이 영문일 경우 한글로 매핑하거나, 기본값 설정
  switch (route.name) {
    case 'Home': return '홈';
    case 'Login': return '로그인';
    case 'Admin': return '관리자 대시보드';
    case 'Dashboard': return '내 대시보드';
    default: return '알 수 없는 모듈';
  }
});

const logout = async () => {
  try {
    await signOut(auth);
    authStore.clearAuth();
    await router.push('/signin');
  } catch (error) {
    console.error('로그아웃 오류:', error);
  }
};

const goToSettings = () => {
  console.log('설정 페이지로 이동');
  // router.push({ name: 'Settings' }); // 실제 설정 페이지 라우트
};

const goToHelp = () => {
  console.log('도움말 페이지로 이동');
  // router.push({ name: 'Help' }); // 실제 도움말 페이지 라우트
};

const onHeaderButtonClick = (id: string, type: 'tool' | 'action') => {
  if (type === 'action' && id === 'reset') {
    emit('reset')                     // ✅ reset은 이벤트로만 올림
  } else {
    emit('tool-click', id as MouseTool) // ✅ tool은 선택 이벤트로 올림
  }
}
</script>

<style scoped>
.app-header {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  z-index: 1000; /* 다른 콘텐츠 위로 오도록 */
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 30px; /* 좌우 패딩 늘림 */
  box-sizing: border-box; /* 패딩이 너비에 포함되도록 */
  color: #e0e0e0;
  font-family: 'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  height: 70px; /* 헤더 높이 고정 */
}

/* 글래스모피즘 헤더 스타일 */
.glassmorphism-header {
  background: rgba(255, 255, 255, 0.08); /* 투명한 흰색 배경 */
  border-bottom: 1px solid rgba(255, 255, 255, 0.18); /* 아래쪽 테두리 강조 */
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4); /* 깊이감 있는 그림자 */
  backdrop-filter: blur(15px); /* 핵심 Glassmorphism 효과, 더 강하게 */
  -webkit-backdrop-filter: blur(15px);
}

.header-section {
  display: flex;
  align-items: center;
  gap: 20px; /* 섹션 내 아이템 간 간격 */
}

/* 왼쪽 섹션: 로고와 시스템명 */
.header-left {
  flex: 1; /* 왼쪽 공간 확보 */
  justify-content: flex-start;
}

.header-logo {
  height: 45px; /* 로고 크기 조정 */
  filter: drop-shadow(0 0 5px rgba(255, 255, 255, 0.15)); /* 로고 그림자 */
}

.header-logo:hover {
  filter: drop-shadow(0 0 10px rgba(255, 255, 255, 0.3)); /* 호버 시 그림자 강조 */
  cursor: pointer; /* 호버 시 포인터 커서 */
}

.system-title {
  font-size: 1.8rem;
  font-weight: 700;
  color: #ffffff;
  margin: 0;
  text-shadow: 0 0 5px rgba(255, 255, 255, 0.2);
  white-space: nowrap; /* 줄바꿈 방지 */
}

/* 중앙 섹션: 현재 모듈 이름 */
.header-center {
  flex: 2; /* 중앙 공간 더 많이 할당 */
  justify-content: center;
}

.current-module {
  font-size: 1.6rem;
  font-weight: 600;
  color: #ff4500; /* JBUH 강조 색상 */
  letter-spacing: 1px;
  text-shadow: 0 0 8px rgba(255, 69, 0, 0.5); /* 주황색 발광 효과 */
}

/* 오른쪽 섹션: 사용자 정보 및 액션 버튼 */
.header-right {
  flex: 1; /* 오른쪽 공간 확보 */
  justify-content: flex-end;
  gap: 25px; /* 사용자 정보와 버튼 그룹 간 간격 */
}

.user-info {
  display: flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.05); /* 사용자 정보 배경 */
  border-radius: 20px;
  padding: 8px 15px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(5px);
}

.user-name {
  font-size: 1rem;
  font-weight: 500;
  color: #c0c0c0;
  margin-right: 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 120px; /* 이름이 길 경우 ... 처리 */
}

.user-role {
  font-size: 0.85rem;
  font-weight: 600;
  background-color: #555;
  color: #eee;
  padding: 4px 8px;
  border-radius: 12px;
  white-space: nowrap;
}

.user-role.admin {
  background-color: #ff4500; /* 관리자 역할 강조 */
  color: #ffffff;
}

.header-actions {
  display: flex;
  gap: 15px; /* 버튼 간 간격 */
}

.action-btn {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  padding: 10px;
  cursor: pointer;
  transition: background-color 0.3s ease, transform 0.2s ease, box-shadow 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #e0e0e0;
}

.action-btn:hover {
  background-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
}

.action-btn:active {
  transform: translateY(0);
  box-shadow: none;
}

.action-btn .icon {
  width: 24px;
  height: 24px;
  fill: currentColor;
}

.logout-btn {
  background-color: rgba(255, 69, 0, 0.2); /* 로그아웃 버튼 색상 다르게 */
  border-color: rgba(255, 69, 0, 0.4);
}

.logout-btn:hover {
  background-color: rgba(255, 69, 0, 0.4);
}

/* 반응형 디자인 */
@media (max-width: 1024px) {
  .app-header {
    padding: 10px 20px;
    height: 60px;
  }

  .system-title {
    font-size: 1.6rem;
  }

  .current-module {
    font-size: 1.4rem;
  }

  .user-name {
    max-width: 100px;
  }

  .action-btn {
    padding: 8px;
  }

  .action-btn .icon {
    width: 20px;
    height: 20px;
  }
}

@media (max-width: 768px) {
  .app-header {
    flex-wrap: wrap; /* 헤더 아이템들이 줄바꿈되도록 */
    height: auto; /* 높이 자동 조정 */
    padding: 10px 15px;
  }

  .header-left, .header-center, .header-right {
    flex: none; /* 유연성 제거 */
    width: 100%; /* 너비 100%로 설정 */
    justify-content: center; /* 중앙 정렬 */
    margin-bottom: 5px; /* 각 섹션 하단 여백 */
  }

  .header-left {
    justify-content: flex-start; /* 로고와 타이틀은 좌측 정렬 유지 */
    width: auto;
  }

  .system-title {
    font-size: 1.4rem;
    white-space: normal; /* 모바일에서 줄바꿈 허용 */
  }

  .current-module {
    font-size: 1.2rem;
    margin-top: 5px;
    margin-bottom: 10px;
  }

  .user-info {
    padding: 6px 12px;
    margin-right: 0; /* 우측 정렬 시 마진 제거 */
    margin-bottom: 10px;
    justify-content: center;
  }

  .user-name {
    max-width: none; /* 최대 너비 제한 해제 */
  }

  .header-actions {
    width: 100%;
    justify-content: center;
    gap: 10px;
  }

  .action-btn {
    padding: 6px;
    font-size: 0.9rem;
  }
}

@media (max-width: 480px) {
  .header-logo {
    height: 35px;
  }

  .system-title {
    font-size: 1.2rem;
  }

  .current-module {
    font-size: 1.1rem;
  }

  .user-name {
    font-size: 0.9rem;
  }

  .user-role {
    font-size: 0.75rem;
    padding: 3px 6px;
  }
}
.app-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  height: 60px;
  background-color: #333;
  color: white;
}

.header-button-tray {
  /* position: absolute 속성 제거 -> flexbox의 일반 아이템으로 만듦 */
  display: flex; /* grid 대신 flex 사용 -> 한 줄로 나열 */
  justify-content: center; /* 중앙 정렬 */
  align-items: center;
  gap: 10px; /* 버튼 사이 간격 */

  /* flex 아이템으로서 공간을 차지하도록 설정 */
  flex-grow: 1;
}

/* 개별 버튼 스타일 수정 (오른쪽 액션 버튼과 유사하게) */
.tool-button.active {
  background-color: rgba(255, 69, 0, 0.6); /* JBUH 강조 색상 */
  border-color: rgba(255, 69, 0, 0.8);
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(255, 69, 0, 0.3);
}

.tool-button:hover {
  background-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px); /* 살짝 떠오르는 효과 */
}

</style>
