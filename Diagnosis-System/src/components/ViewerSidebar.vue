<script setup lang="ts">
import {ref, computed, watch, nextTick} from 'vue'; // onUnmounted 추가
import type { UploadedFile } from '../types/index.ts'; 

// 1. 부모로부터 받을 데이터(Props) 정의
const props = defineProps<{
  uploadedFiles: UploadedFile[];
  currentFileIndex: number | null;
  currentFile: UploadedFile | null;
  fileInfo: UploadedFile['info'] | null;
  dicomTags: Record<string, any>;
  isShowingResultImage: boolean;
  currentDicomFrame : number | null;
  totalDicomFrames : number | null;
}>();

// 2. 부모에게 보낼 이벤트(Emits) 정의
const emit = defineEmits<{
  (e: 'select-file', index: number): void;
  (e: 'remove-file', index: number): void;
  (e: 'reset-viewer'): void;
  (e: 'toggle-image'): void;
}>();


const formatBytes = (bytes: number, decimals = 2) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};


const fileListScrollContainer = ref<HTMLDivElement | null>(null);
watch(() => props.currentFileIndex, () => {
  nextTick(() => {
    if (fileListScrollContainer.value) {
      // 스크롤 로직 구현
    }
  });
});

const buttonLabel = computed(() => props.isShowingResultImage ? '원본 보기' : '분석 하기');


 
</script>

<template>

  <div class="viewer-sidebar">
          <div class="file-list-area">
            <h2>업로드된 파일</h2>
            <div ref="fileListScrollContainer" class="file-list-scroll-container">
              <div
                  v-for="(file, index) in uploadedFiles"
                  :key="index"
                  class="file-list-item"
                  :class="{ 'active': index === currentFileIndex }"
                  @click="emit('select-file', index)"
              >
                {{ file.info.name }}
                <button @click.stop="emit('remove-file', index)" class="remove-file-button">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="remove-icon">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                  </svg>
                </button>
              </div>
            </div>
          </div>
          <div class="file-info-area">
            <h2>파일 정보</h2>
            <div v-if="currentFile" class="info-scroll-container">
              <div v-if="props.currentFile?.type === 'image'">
                <p><strong>파일명:</strong> {{ fileInfo?.name || '' }}</p>
                <p><strong>파일 크기:</strong> {{ formatBytes(fileInfo?.size || 0) }}</p>
                <p><strong>파일 타입:</strong> {{ fileInfo?.type || 'N/A' }}</p>
              </div>
              <div v-else-if="props.currentFile?.type === 'dicom'">
                <p><strong>파일이름:</strong> {{ currentFile.info.name }}</p>
                <p><strong>환자 ID:</strong> {{ dicomTags['x00100020']?.value || 'N/A' }}</p>
                <p><strong>환자 이름:</strong> {{ dicomTags['x00100010']?.value || 'N/A' }}</p>
                <p><strong>생년월일:</strong> {{ dicomTags['x00100030']?.value || 'N/A' }}</p>
                <p><strong>성별:</strong> {{ dicomTags['x00100040']?.value || 'N/A' }}</p>
                <p><strong>연구 ID:</strong> {{ dicomTags['x0020000D']?.value || 'N/A' }}</p>
                <p><strong>시리즈 ID:</strong> {{ dicomTags['x0020000E']?.value || 'N/A' }}</p>
                <p><strong>영상 수:</strong> {{ dicomTags['x00280008']?.value || props.totalDicomFrames }}</p>
                <p><strong>모달리티:</strong> {{ dicomTags['x00080060']?.value || 'N/A' }}</p>
                <p><strong>전송 문법:</strong> {{ dicomTags['x00020010']?.value || 'N/A' }}</p>
                <p><strong>픽셀 데이터:</strong> (0x7FE00010)</p>
                <details>
                  <summary>모든 DICOM 태그 보기</summary>
                  <pre class="detailed-json">{{ JSON.stringify(dicomTags, null, 2) }}</pre>
                </details>
              </div>
            </div>
            <div v-else class="info-scroll-container">
              <p>파일을 선택하거나 업로드하세요.</p>
            </div>
          </div>
          <div class="action-buttons-area">
            <button @click= "emit('reset-viewer')" class="sidebar-button primary">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M12 5V2L7 7l5 5V9c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
              </svg>
              화면 초기화
            </button>
            <button class="sidebar-button" @click="emit('toggle-image')">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z"/>
              </svg>
              {{ buttonLabel }}
            </button>
            <button class="sidebar-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
              </svg>
              Placeholder II
            </button>
              <!-- 결과 출력 위치  -->
              <div>
<p class="image-type">Image type: {{ currentFile?.result?.imgType || 'N/A' }}</p>
<p class="detected-aff">Detected AFFs: {{ currentFile?.result?.affCount ?? 'N/A' }}</p>

              <!-- 부위 확인 버튼 -->
              <div>
        </div>
              </div>
          
          </div>
        </div>
  </template>

<style scoped>
.viewer-sidebar {
  flex: 1; /* 10% */
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.05); /* 사이드바 배경 */
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  padding: 15px;
  gap: 15px; /* 정보 영역과 버튼 영역 사이 간격 */
  text-align: left;
  min-width: 300px;
}

.file-list-area {
  flex: 4; /* 사이드바의 50% 정도를 파일 목록에 할당 */
  display: flex;
  flex-direction: column;
  color: #e0e0e0;
  overflow: hidden;
  margin-bottom: 15px; /* 파일 정보 영역과의 간격 */
}
.file-list-area h2 {
  font-size: 1.4rem;
  color: #ff4500;
  margin-top: 0;
  margin-bottom: 15px;
  text-align: center;
  border-bottom: 1px solid rgba(255, 69, 0, 0.3);
  padding-bottom: 10px;
}
.file-list-scroll-container {
  flex-grow: 1;
  overflow-y: auto;
  padding-right: 10px;
}


.file-list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  margin-bottom: 5px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.1s ease;
  font-size: 0.95rem;
  color: #c0c0c0;
  border: 1px solid transparent;
}

.file-list-item:hover {
  background-color: rgba(255, 255, 255, 0.15);
  transform: translateY(-1px);
}

.file-list-item.active {
  background-color: #ff4500; /* 활성화된 파일 배경색 */
  border-color: #ff4500;
  color: #ffffff;
  font-weight: bold;
}


.file-list-item.active:hover {
  background-color: #cc3700; /* 활성화된 파일 호버 시 */
}

.file-list-item.active:hover {
  background-color: #cc3700; /* 활성화된 파일 호버 시 */
}

.remove-file-button {
  background: none;
  border: none;
  color: #a0a0a0;
  cursor: pointer;
  padding: 5px;
  border-radius: 4px;
  transition: color 0.2s ease, background-color 0.2s ease;
}

.remove-file-button:hover {
  color: #ff4500;
  background-color: rgba(255, 255, 255, 0.1);
}

.remove-icon {
  width: 18px;
  height: 18px;
  vertical-align: middle;
}

.file-list-item.active .remove-file-button {
  color: #fff;
}

.remove-file-button:hover {
  color: #ff4500;
  background-color: rgba(255, 255, 255, 0.1);
}

.file-info-area {
  flex: 8; /* 사이드바의 80% */
  display: flex;
  flex-direction: column;
  color: #e0e0e0;
  overflow: hidden; /* 스크롤 컨테이너를 위해 */
}

.file-info-area h2 {
  font-size: 1.4rem;
  color: #ff4500; /* JBUH 오렌지 */
  margin-top: 0;
  margin-bottom: 10px;
  text-align: center;
  border-bottom: 1px solid rgba(255, 69, 0, 0.3);
  padding-bottom: 10px;
}


.info-scroll-container {
  flex-grow: 1; /* 남은 공간을 채우고 스크롤 가능하게 */
  overflow-y: auto; /* 내용이 넘치면 스크롤 */
  padding-right: 10px; /* 스크롤바 공간 확보 */
}

.info-scroll-container p {
  font-size: 0.95rem;
  margin-bottom: 8px;
  line-height: 1.4;
  word-break: break-all; /* 긴 텍스트 줄바꿈 */
}

.info-scroll-container p strong {
  color: #fff;
}

.info-scroll-container pre {
  background: rgba(0, 0, 0, 0.3);
  border-radius: 8px;
  padding: 10px;
  font-size: 0.8rem;
  overflow-x: auto; /* 긴 코드 스크롤 */
  color: #90ee90; /* 연한 초록색 */
}

.info-scroll-container summary {
  cursor: pointer;
  font-weight: bold;
  color: #ffb74d; /* 노란색 계열 */
  margin-top: 10px;
  margin-bottom: 5px;
}

.detailed-json {
  font-size: 0.8rem !important;
  text-align: left !important;
  white-space: pre-wrap;   /* 줄바꿈 보장 */
  word-break: break-word;  /* 길면 줄바꿈 */
  min-width: 300px;
}

.action-buttons-area {
  flex: 2; /* 사이드바의 20% */
  display: flex;
  flex-direction: column;
  justify-content: flex-end; /* 버튼들을 아래로 정렬 */
  gap: 10px; /* 버튼 간 간격 */
  padding-top: 15px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.sidebar-button {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  padding: 10px 15px;
  color: #e0e0e0;
  font-size: 0.95rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.3s ease, transform 0.2s ease, box-shadow 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%; /* 너비 꽉 채우기 */
  box-sizing: border-box; /* 패딩이 너비에 포함되도록 */
}

.sidebar-button:hover {
  background-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
}

.sidebar-button.primary {
  background-color: #ff4500; /* 강조 색상 */
  border-color: #ff4500;
}

.sidebar-button.primary:hover {
  background-color: #cc3700;
  border-color: #cc3700;
}

.button-icon {
  width: 20px;
  height: 20px;
  fill: currentColor;
}


.image-type {
  color: orange;
  font-weight: bold; /* 강조하고 싶다면 */
}

.detected-aff {
  color: orange;
  font-weight: bold; /* 강조하고 싶다면 */
}


</style>