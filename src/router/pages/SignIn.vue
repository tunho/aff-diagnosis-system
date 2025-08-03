<template>
  <div class="login-container">
    <div class="background-effect"></div>

    <div class="login-card">
      <div class="card-header">
        <h1>JBUH 진단 시스템</h1>
      </div>

      <div class="card-body">
        <p v-if="authStore.isLoading" class="loading-message">인증 상태 로딩 중...</p>
        <div v-else-if="authStore.user" class="logged-in-info">
          <p>환영합니다, <strong>{{ authStore.user.displayName }}</strong>님!</p>
          <p>로그인 완료: {{ authStore.user.email }}</p>
          <p><strong>인증되지 않은 계정</strong>입니다. 다른 계정으로 이용해주세요.</p>
          <button @click="signInWithGoogle" class="btn-dashboard">다른 계정으로 이용</button>
        </div>
        <div v-else class="login-prompt">
          <p>서비스 이용을 위해 로그인해주세요.</p>
          <button @click="signInWithGoogle" class="btn-google-login">
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google icon" />
            Google 계정으로 로그인
          </button>
        </div>
      </div>
    </div>

    <footer class="glassmorphism-footer">
      <div class="footer-grid-item"></div>
      <div class="footer-grid-item footer-center-container">
        <div class="footer-logo">
          <img src='../../assets/logos/jbuh.png' alt="JBUH logo" class="footer-img" />
          <img src='../../assets/logos/jbnu.png' alt="JBNU logo" class="footer-img" />
          <img src='../../assets/logos/macs.png' alt="MACS logo" class="footer-img" />
        </div>
        <div class="footer-text">
          <p>Jeonbuk National Univ. Hospital & MacsLAB in JBNU</p>
        </div>
      </div>
      <div class="footer-grid-item footer-dev-text">
        <p>Developed by MacsLAB in JBNU</p>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { useRouter } from 'vue-router';
import { useAuthStore } from "../../stores/auth";
import { auth } from "../../firebase";

const authStore = useAuthStore();
const router = useRouter();

const signInWithGoogle = async () => {
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
    router.push('/'); // 로그인 성공 후 홈 또는 대시보드 페이지로 이동
  } catch (error: any) {
    console.error('Google 로그인 오류:', error.message);
    // 사용자에게 에러 메시지 표시 로직 추가
  }
};
</script>

<style scoped>
/* 전체 페이지 스타일 */
.login-container {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  width: 100%;
  min-height: 100vh;
  background: linear-gradient(135deg, #1a1a1a, #0d0d0d); /* 다크 그라디언트 배경 */
  color: #e0e0e0;
  font-family: 'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  position: relative;
  overflow: hidden;
}

/* 배경 효과 (은은한 빛) */
.background-effect {
  position: absolute;
  width: 100%;
  height: 100%;
  background:
      radial-gradient(circle at 10% 20%, rgba(29, 114, 255, 0.15) 0%, transparent 50%),
      radial-gradient(circle at 90% 80%, rgba(255, 69, 0, 0.15) 0%, transparent 50%);
  animation: background-pulse 15s infinite alternate ease-in-out;
}

@keyframes background-pulse {
  0% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.05); opacity: 1; }
  100% { transform: scale(1); opacity: 0.8; }
}

/* 글래스모피즘 카드 스타일 */
.login-card {
  position: relative;
  z-index: 10; /* 배경 효과 위로 */
  background: rgba(255, 255, 255, 0.08); /* 투명한 흰색 배경 */
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(10px); /* 핵심 Glassmorphism 효과 */
  -webkit-backdrop-filter: blur(10px);
  padding: 40px;
  text-align: center;
  max-width: 40%;
  width: 90%;
  animation: fadeIn 1s ease-out;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(-20px); }
  to { opacity: 1; transform: translateY(0); }
}

.card-header {
  margin-bottom: 30px;
}

.main-logo {
  max-height: 80px;
  margin-bottom: 20px;
  filter: drop-shadow(0 0 8px rgba(255, 255, 255, 0.1)); /* 로고에 은은한 그림자 */
}

.login-card h1 {
  font-size: 2.5rem;
  font-weight: 700;
  color: #ffffff;
  margin-bottom: 10px;
  text-shadow: 0 0 5px rgba(255, 255, 255, 0.2);
}

.card-body p {
  font-size: 1.1rem;
  line-height: 1.6;
  color: #c0c0c0;
}

.loading-message {
  font-style: italic;
  color: #888;
}

.logged-in-info strong {
  color: #ff4500; /* JBUH 브랜드 컬러 강조 */
  font-weight: 600;
}

.btn-google-login, .btn-dashboard {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: #4285F4; /* Google 브랜드 색상 */
  color: white;
  border: none;
  border-radius: 8px;
  padding: 15px 25px;
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.3s ease, transform 0.2s ease, box-shadow 0.3s ease;
  margin-top: 25px;
  box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
}

.btn-google-login:hover, .btn-dashboard:hover {
  background-color: #357ae8;
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
}

.btn-google-login img {
  width: 24px;
  height: 24px;
  margin-right: 12px;
}

.btn-dashboard {
  background-color: #ff4500; /* JBUH 주황색 */
}

.btn-dashboard:hover {
  background-color: #cc3700;
}

/* 푸터 스타일 (글래스모피즘 적용) */
.glassmorphism-footer {
  width: 100%;
  text-align: center;
  background: rgba(255, 255, 255, 0.05); /* 더 투명하게 */
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.3);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  font-size: 0.95rem;
  color: #a0a0a0;
  position: fixed;
  bottom: 0;
  left: 0;
  display: grid;
  grid-template-columns: 1fr 3fr 1fr;
  align-items: center;
  padding: 20px;
}

.footer-grid-item {
  display: flex; /* 그리드 아이템 내 정렬을 위해 flex 사용 */
  justify-content: center;
  align-items: center;
  height: 100%;
}

.footer-center-container {
  flex-direction: column;
}

.footer-logo {
  display: flex;
  justify-content: center;
  align-items: center;
  margin-bottom: 10px; /* 중앙 로고와 텍스트 사이 간격 */
}

.footer-img {
  max-height: 45px; /* 로고 크기 살짝 키움 */
  margin: 0 15px;
  filter: brightness(0.9) grayscale(0.2); /* 다크모드에 어울리게 살짝 조정 */
  transition: transform 0.2s ease;
}

.footer-img:hover {
  transform: scale(1.05);
  filter: brightness(1) grayscale(0);
}

.footer-text p {
  margin: 0;
  font-weight: 500;
  color: #b0b0b0;
}

.footer-dev-text {
  justify-content: flex-end; /* 오른쪽 정렬 */
  align-items: flex-end; /* 아래쪽 정렬 */
  flex-direction: column;
  text-align: right;
  margin-right: 2rem;
}

.footer-dev-text p {
  margin: 0;
  font-weight: 400;
  color: #707070;
  font-size: 0.85rem;
}

/* 반응형 디자인 */
@media (max-width: 768px) {
  .login-card {
    padding: 30px;
    max-width: 90%;
  }

  .login-card h1 {
    font-size: 2rem;
  }

  .btn-google-login, .btn-dashboard {
    padding: 12px 20px;
    font-size: 1rem;
  }

  .glassmorphism-footer {
    grid-template-columns: 1fr; /* 모바일에서는 세로로 정렬 */
    padding: 15px;
  }

  .footer-center-container {
    order: 2; /* 중앙 내용이 아래로 오도록 순서 변경 */
    margin-top: 15px;
  }

  .footer-dev-text {
    order: 3; /* 개발자 정보가 가장 아래로 */
    margin-top: 10px;
    text-align: center;
    justify-content: center;
    align-items: center;
  }

  .footer-logo {
    margin-bottom: 5px;
  }

  .footer-img {
    max-height: 35px;
    margin: 0 10px;
  }
}

@media (max-width: 480px) {
  .login-card {
    padding: 25px;
  }

  .login-card h1 {
    font-size: 1.8rem;
  }

  .main-logo {
    max-height: 60px;
  }

  .btn-google-login, .btn-dashboard {
    font-size: 0.95rem;
    padding: 10px 15px;
  }
}
</style>
