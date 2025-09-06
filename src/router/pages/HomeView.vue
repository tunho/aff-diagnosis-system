<template>
  <BaseView>
    <div
        class="dicom-viewer-container"
        @dragover.prevent="onDragOver"
        @dragleave.prevent="onDragLeave"
        @drop.prevent="onDrop"
        :class="{ 'drag-over': isDragging }"
    >
      <div v-if="uploadedFiles.length === 0 && !isLoading" class="drop-zone-message">
        <p>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="upload-icon">
            <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5-5-5 5h3v4h4v-4h3z"/>
          </svg>
          여기에 이미지 또는 DICOM 파일을 드래그하여 업로드하세요.
        </p>
        <input type="file" ref="fileInput" @change="onFileChange" accept="image/*,.dcm" multiple style="display: none;" />
        <button @click="triggerFileInput" class="select-file-button">
          파일 선택
        </button>
      </div>

      <div v-if="isLoading" class="loading-overlay">
        <div class="spinner"></div>
        <p>파일 로딩 중...</p>
      </div>

      <div v-if="uploadedFiles.length > 0" class="viewer-layout">
        <div class="viewer-main-area" :class="{
          'loaded': fileLoaded
        }">
          <canvas ref="imageCanvas" class="image-canvas"></canvas>
          <div v-if="fileLoaded" class="dicom-nav-overlay">
            <button @click="prevFile" :disabled="currentFileIndex === 0 && currentDicomFrame === 0" class="nav-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
                <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>
              </svg>
            </button>
            <span class="frame-indicator">
              <span v-if="currentFileType === 'dicom' && totalDicomFrames > 1">
                {{ currentDicomFrame + 1 }} / {{ totalDicomFrames }} ({{ currentFileDisplayIndex }} / {{ totalUploadedFiles }})
              </span>
              <span v-else>
                {{ currentFileDisplayIndex }} / {{ totalUploadedFiles }}
              </span>
            </span>
            <button @click="nextFile" :disabled="currentFileIndex === totalUploadedFiles - 1 && currentDicomFrame === totalDicomFrames - 1" class="nav-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
                <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="viewer-sidebar">
          <div class="file-list-area">
            <h2>업로드된 파일</h2>
            <div ref="fileListScrollContainer" class="file-list-scroll-container">
              <div
                  v-for="(file, index) in uploadedFiles"
                  :key="index"
                  class="file-list-item"
                  :class="{ 'active': index === currentFileIndex }"
                  @click="selectFile(index)"
              >
                {{ file.info.name }}
                <button @click.stop="removeFile(index)" class="remove-file-button">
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
              <div v-if="currentFileType === 'image'">
                <p><strong>파일명:</strong> {{ fileInfo?.name || '' }}</p>
                <p><strong>파일 크기:</strong> {{ formatBytes(fileInfo?.size || 0) }}</p>
                <p><strong>파일 타입:</strong> {{ fileInfo?.type || 'N/A' }}</p>
              </div>
              <div v-else-if="currentFileType === 'dicom'">
                <p><strong>파일이름:</strong> {{ currentFile.info.name }}</p>
                <p><strong>환자 ID:</strong> {{ dicomTags['x00100020']?.value || 'N/A' }}</p>
                <p><strong>환자 이름:</strong> {{ dicomTags['x00100010']?.value || 'N/A' }}</p>
                <p><strong>생년월일:</strong> {{ dicomTags['x00100030']?.value || 'N/A' }}</p>
                <p><strong>성별:</strong> {{ dicomTags['x00100040']?.value || 'N/A' }}</p>
                <p><strong>연구 ID:</strong> {{ dicomTags['x0020000D']?.value || 'N/A' }}</p>
                <p><strong>시리즈 ID:</strong> {{ dicomTags['x0020000E']?.value || 'N/A' }}</p>
                <p><strong>영상 수:</strong> {{ dicomTags['x00280008']?.value || totalDicomFrames }}</p>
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
            <button @click="resetViewer" class="sidebar-button primary">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M12 5V2L7 7l5 5V9c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
              </svg>
              화면 초기화
            </button>
            <button class="sidebar-button" @click="toggleImage">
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
                <p>Image type: {{ currentFile?.result?.imgType || 'N/A' }}</p>
                <p>Detected AFFs: {{ currentFile?.result?.affCount ?? 'N/A' }}</p>
              <!-- 부위 확인 버튼 -->
              <div>
        </div>
              </div>
          
          </div>
        </div>
      </div>
    
    </div>
  </BaseView>
</template>



<script setup lang="ts">
import {ref, onMounted, computed, watch, nextTick, onUnmounted} from 'vue';
import BaseView from "../BaseView.vue";
import * as dicomParser from 'dicom-parser';
import axios from 'axios'; // 추가


 
// --- 타입 정의 ---
interface UploadedFile {
  file: File;
  type: 'image' | 'dicom';
  data: ArrayBuffer;
  info: { name: string; size: number; type: string; lastModified: number };
  dicomTags?: Record<string, { value: any; vr: string; length: number; position: number }>;
  dicomPixelData?: Uint8Array;
  dicomImageFrames?: ImageData[];
  result?: {
    imgType: string;
    affCount: number;
    resultImageUrl: string;
  };
}

// --- 반응형 상태 변수들 ---
const fileListScrollContainer = ref<HTMLDivElement | null>(null); // 새로 추가할 ref



const isLoading = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const imageCanvas = ref<HTMLCanvasElement | null>(null);

const uploadedFiles = ref<UploadedFile[]>([]);
const currentFileIndex = ref<number | null>(null);

// 현재 활성화된 파일의 정보 (computed 속성으로 접근)
const currentFile = computed(() => {
  if (currentFileIndex.value !== null && uploadedFiles.value[currentFileIndex.value]) {
    return uploadedFiles.value[currentFileIndex.value];
  }
  return null;
});

const fileLoaded = computed(() => currentFile.value !== null);
const currentFileType = computed(() => currentFile.value?.type || null);
const fileInfo = computed(() => currentFile.value?.info || null);
const dicomTags = computed(() => currentFile.value?.dicomTags || {});
const dicomImageFrames = computed(() => currentFile.value?.dicomImageFrames || []);
const currentDicomFrame = ref(0); // 현재 DICOM 파일 내의 프레임 인덱스
const totalDicomFrames = computed(() => dicomImageFrames.value.length); // 현재 DICOM 파일의 총 프레임 수

// 현재 표시되는 파일의 (1부터 시작하는) 인덱스
const currentFileDisplayIndex = computed(() =>
                                             currentFileIndex.value !== null ? currentFileIndex.value + 1 : 0
);
// 업로드된 전체 파일 개수
const totalUploadedFiles = computed(() => uploadedFiles.value.length);


// --- 드래그 앤 드롭 이벤트 핸들러 ---
const onDragOver = (event: DragEvent) => {
  isDragging.value = true;
};

const onDragLeave = (event: DragEvent) => {
  isDragging.value = false;
};

const onDrop = async (event: DragEvent) => {
  isDragging.value = false;
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    await handleFiles(Array.from(files));
  }
};

const onFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    await handleFiles(Array.from(input.files));
  }
};

const triggerFileInput = () => {
  if(fileInput && fileInput.value) {
    fileInput.value.click();
    resetViewer();
  }
};

// --- 파일 처리 로직 (다중 파일 처리) ---
const handleFiles = async (files: File[]) => {
  isLoading.value = true;
  for (const file of files) {
    if (uploadedFiles.value.some(f => f.info.name === file.name && f.info.size === file.size)) {
      console.warn(`파일 "${file.name}"은(는) 이미 업로드되었습니다. 스킵합니다.`);
      continue;
    }

    try {
      const arrayBuffer = await readFileAsArrayBuffer(file);
      const fileName = file.name.toLowerCase();
      const newFile: UploadedFile = {
        file: file,
        type: 'image',
        data: arrayBuffer,
        info: {
          name: file.name,
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
        },
      };

      if (fileName.endsWith('.dcm') || file.type === 'application/dicom') {
        newFile.type = 'dicom';
        await parseDicomFile(newFile); // DICOM 파일은 미리 파싱하여 프레임 데이터 저장
      } else if (!file.type.startsWith('image/')) {
        console.warn('지원하지 않는 파일 형식입니다:', file.type);
        alert(`지원하지 않는 파일 형식입니다: ${file.name}. 이미지 또는 DICOM 파일을 드롭해주세요.`);
        continue;
      }
      uploadedFiles.value.push(newFile);
    } catch (error: unknown) { // catch문 수정
  if (error instanceof Error) {
    console.error(`파일 "${file.name}" 처리 중 오류 발생:`, error);
    alert(`파일 "${file.name}" 처리 중 오류가 발생했습니다: ${error.message}`);
  } else {
    console.error(`파일 "${file.name}" 처리 중 예상치 못한 오류 발생:`, error);
    alert(`파일 "${file.name}" 처리 중 예상치 못한 오류가 발생했습니다: ${error}`);
  }
}
  }

  if (uploadedFiles.value.length > 0 && currentFileIndex.value === null) {
    selectFile(0); // 첫 번째 파일 자동 선택
  }
  isLoading.value = false;

};

watch(currentFileIndex, (newIndex) => {
  nextTick(); // DOM 업데이트를 기다림
  const offset = Math.max(((currentFileIndex.value || 1) - 3) / uploadedFiles.value.length, 0);
  if (fileListScrollContainer.value) {
    fileListScrollContainer.value.scrollTop = fileListScrollContainer.value.scrollHeight * offset;
  }
});

const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as ArrayBuffer);
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

// --- 파일 선택 및 제거 ---
const selectFile = async (index: number) => {
  if (index < 0 || index >= uploadedFiles.value.length) return;

  isLoading.value = true;
  currentFileIndex.value = index;
  currentDicomFrame.value = 0; // 새 파일 선택 시 DICOM 프레임 초기화

  await nextTick(); // DOM 업데이트 대기 (캔버스 존재 확인 위함)

  const fileToLoad = uploadedFiles.value[index];

  if (fileToLoad.type === 'image') {
    await loadImageFile(fileToLoad.data, fileToLoad.info.type);
  } else if (fileToLoad.type === 'dicom') {
    if (fileToLoad.dicomImageFrames && fileToLoad.dicomImageFrames.length > 0) {
      renderDicomFrame(currentDicomFrame.value);
    } else {
      console.warn("DICOM 이미지 프레임이 없습니다. 다시 파싱을 시도합니다.");
      await parseDicomFile(fileToLoad); // 다시 파싱하여 프레임 생성
      renderDicomFrame(currentDicomFrame.value);
    }
  }
  isLoading.value = false;
  isShowingResultImage.value = false; // 버튼 초기화
};


// 백엔드로 파일 전송 
const isResultReady = ref(false);  // 백엔드 처리 완료 여부
const resultImageUrl = ref<string | undefined>(undefined); // 백엔드에서 받은 이미지 URL
const imgType = ref<string>('');                 // 이미지 타입
const affCount = ref<number | null>(null);               // 검출 개수
const visible = ref(false);
const uploadFileToBackend = async (): Promise<void> => {
  if (!currentFile.value) return;

  const formData = new FormData();
  formData.append('file', currentFile.value.file); 

  try {
    const response = await axios.post<{ 
      imgtype: string;
      aff_count: number;
      result_image: string;
    }>('http://localhost:8000/upload/predict', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    currentFile.value.result = {
      imgType : response.data.imgtype,
      affCount : response.data.aff_count,
      resultImageUrl : `http://localhost:8000/${response.data.result_image}`
    }
    
  } catch (error) {
    console.error('업로드 실패:', error);
    alert('업로드 중 오류가 발생했습니다.');
  }
  isResultReady.value = true

  if (currentFile.value?.result?.resultImageUrl) {
  await loadImageFile(currentFile.value.result.resultImageUrl);
}

};





const removeFile = (index: number) => {
  if (confirm(`"${uploadedFiles.value[index].info.name}" 파일을 목록에서 제거하시겠습니까?`)) {
    uploadedFiles.value.splice(index, 1);
    if (uploadedFiles.value.length === 0) {
      resetViewer();
    } else if (currentFileIndex.value === index) {
      // 현재 선택된 파일이 제거되면, 새롭게 첫 번째 파일로 이동하거나 (남은 파일이 있다면)
      // 또는 남은 파일 중 가장 가까운 파일로 이동 (여기서는 0번 인덱스로 단순화)
      selectFile(0);
    } else if (currentFileIndex.value !== null && currentFileIndex.value > index) {
      // 제거된 파일보다 뒤에 있는 파일을 보고 있었다면 인덱스 조정
      currentFileIndex.value--;
    }
  }
};


// --- 이미지 파일 로드 및 렌더링 ---


const currentImage = ref<HTMLImageElement | null>(null);

// --- 캔버스 초기화 및 이미지 로드 ---
type ImageSource = ArrayBuffer | string;
let scale = ref(1);
let offsetX = ref(0);
let offsetY = ref(0);
const isDragging = ref(false);


let MIN_SCALE = 1;
let MAX_SCALE = 5;

interface ImageState {
  img: HTMLImageElement;
  scale: number;
  offsetX: number;
  offsetY: number;
} // 이미지 상태 저장

const images = ref<ImageState[]>([]);
const currentIndex = ref<number>(0);
const ZOOM_SENSITIVITY = 0.0008; // 휠 확대/축소 민감도
const PAN_SENSITIVITY = 1;       // 패닝 민감도 (1: 원래, <1 느리게, >1 빠르게)

// --- loadImageFile 함수 ---
const loadImageFile = async (source: ImageSource, type?: string) => {
  return new Promise<void>((resolve, reject) => {
    if (!imageCanvas.value) return reject(new Error('Canvas not available'));

    const img = new Image();
    if (typeof source === 'string') {
      img.crossOrigin = 'anonymous';
      img.src = source;
    } else {
      const blob = new Blob([source], { type: type || 'image/png' });
      const imageUrl = URL.createObjectURL(blob);
      img.src = imageUrl;
      img.onload = () => URL.revokeObjectURL(imageUrl);
    }

    img.onload = () => {
      currentImage.value = img;

      // --- 이전 상태 복원 또는 새 상태 생성 ---
      let state = images.value.find(i => i.img.src === img.src);
      if (state) {
        currentIndex.value = images.value.indexOf(state);
      } else {
        state = { img, scale: 1, offsetX: 0, offsetY: 0 };
        images.value.push(state);
        currentIndex.value = images.value.length - 1;
      }

      // --- canvas 픽셀 크기 설정 ---
      imageCanvas.value!.width = img.naturalWidth;
      imageCanvas.value!.height = img.naturalHeight;

      // --- CSS 화면 표시 크기 ---
      const container = imageCanvas.value!.parentElement;
      const containerWidth = container ? container.clientWidth : window.innerWidth * 0.9;
      const containerHeight = container ? container.clientHeight : window.innerHeight;
      const aspectRatio = img.naturalWidth / img.naturalHeight;

      let displayWidth = containerWidth;
      let displayHeight = containerWidth / aspectRatio;
      if (displayHeight > containerHeight) {
        displayHeight = containerHeight;
        displayWidth = containerHeight * aspectRatio;
      }

      imageCanvas.value!.style.width = `${displayWidth}px`;
      imageCanvas.value!.style.height = `${displayHeight}px`;
      imageCanvas.value!.style.objectFit = 'contain';

      draw();
      enableWheelZoom();
      enablePan();
      resolve();
    };

    img.onerror = (err) => reject(err);
  });
};
// --- draw 함수 ---
const draw = () => {
  if (!imageCanvas.value || !currentImage.value) return;
  const ctx = imageCanvas.value.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, imageCanvas.value.width, imageCanvas.value.height);
  ctx.save();

  const state = images.value[currentIndex.value];
  if (!state) return;

  const drawX = state.scale <= 1
    ? (imageCanvas.value.width - state.img.naturalWidth) / 2
    : state.offsetX;
  const drawY = state.scale <= 1
    ? (imageCanvas.value.height - state.img.naturalHeight) / 2
    : state.offsetY;

  ctx.translate(drawX, drawY);
  ctx.scale(state.scale, state.scale);
  ctx.drawImage(state.img, 0, 0, state.img.naturalWidth, state.img.naturalHeight);
  ctx.restore();
};


// --- 휠 줌 기능  ---

let wheelZoomInitialized = false;
const enableWheelZoom = () => {
  if (!imageCanvas.value || wheelZoomInitialized) return;
  wheelZoomInitialized = true;

  imageCanvas.value.addEventListener('wheel', (e) => {
    e.preventDefault();
    const state = images.value[currentIndex.value];
    if (!state) return;

    const rect = imageCanvas.value!.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const imgCoordX = (mx - state.offsetX) / state.scale;
    const imgCoordY = (my - state.offsetY) / state.scale;

    let newScale = state.scale * (1 - e.deltaY * ZOOM_SENSITIVITY);
    newScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, newScale));
    state.scale = newScale;

    state.offsetX = mx - imgCoordX * state.scale;
    state.offsetY = my - imgCoordY * state.scale;

    // 이동 제한
    const imgWidth = state.img.naturalWidth * state.scale;
    const imgHeight = state.img.naturalHeight * state.scale;
    const minX = imageCanvas.value!.width - imgWidth;
    const minY = imageCanvas.value!.height - imgHeight;
    if (state.offsetX > 0) state.offsetX = 0;
    if (state.offsetY > 0) state.offsetY = 0;
    if (state.offsetX < minX) state.offsetX = minX;
    if (state.offsetY < minY) state.offsetY = minY;

    draw();
  }, { passive: false });
};


// --- 마우스 드래그 팬 기능  ---

let panInitialized = false;
const enablePan = () => {
  if (!imageCanvas.value || panInitialized) return;
  panInitialized = true;

  let lastMouseX = 0;
  let lastMouseY = 0;

  imageCanvas.value!.addEventListener('mousedown', (e) => {
    const state = images.value[currentIndex.value];
    if (!state || state.scale <= 1) return;
    isDragging.value = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  });

  imageCanvas.value!.addEventListener('mousemove', (e) => {
    const state = images.value[currentIndex.value];
    if (!isDragging.value || !state || state.scale <= 1) return;

    const dx = (e.clientX - lastMouseX) * PAN_SENSITIVITY;
    const dy = (e.clientY - lastMouseY) * PAN_SENSITIVITY;

    state.offsetX += dx;
    state.offsetY += dy;

    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    // 이동 제한
    const imgWidth = state.img.naturalWidth * state.scale;
    const imgHeight = state.img.naturalHeight * state.scale;
    const minX = imageCanvas.value!.width - imgWidth;
    const minY = imageCanvas.value!.height - imgHeight;
    if (state.offsetX > 0) state.offsetX = 0;
    if (state.offsetY > 0) state.offsetY = 0;
    if (state.offsetX < minX) state.offsetX = minX;
    if (state.offsetY < minY) state.offsetY = minY;

    draw();
  });

  imageCanvas.value!.addEventListener('mouseup', () => { isDragging.value = false; });
  imageCanvas.value!.addEventListener('mouseleave', () => { isDragging.value = false; });
};




// 버튼 텍스트 계산
const isShowingResultImage = ref(false);
const isProcessing = ref(false); // 분석 중 상태
const buttonLabel = ref(computed(() => isShowingResultImage.value ? '원본 보기' : '분석 하기'));

const toggleImage = async () => {
  if (!currentFile.value) return;

  // 분석 중이면 클릭 무시
  if (isProcessing.value) return;

  if (!isShowingResultImage.value) {
    if (currentFile.value.result?.resultImageUrl) {
      // 이미 분석 완료된 경우
      await loadImageFile(currentFile.value.result.resultImageUrl);
      isShowingResultImage.value = true;
    } else {
      // 분석 중 상태 표시
      isProcessing.value = true;

      try {
        // 백엔드 업로드 및 결과 받기
        await uploadFileToBackend();

        if (currentFile.value.result?.resultImageUrl) {
          // 결과 자동 로드
          await loadImageFile(currentFile.value.result.resultImageUrl);
          isShowingResultImage.value = true;
        }
      } catch (error) {
        console.error('분석 실패:', error);
        alert('분석 중 오류가 발생했습니다.');
      } finally {
        isProcessing.value = false;
      }
    }
  } else {
    // 원본 보기
    const file = currentFile.value.file;
    const arrayBuffer = await file.arrayBuffer();
    await loadImageFile(arrayBuffer, file.type);
    isShowingResultImage.value = false;
  }
};
// --- DICOM 파일 파싱 및 렌더링 ---
function getDicomNumber(tag: any, defaultValue: number): number {
  if (!tag || tag.value == null) return defaultValue;
  let val = tag.value;
  if (Array.isArray(val)) val = val[0];
  const num = Number(val);
  return isNaN(num) ? defaultValue : num;
}

const parseDicomFile = async (uploadedFileEntry: UploadedFile) => {
  try {
    const byteArray = new Uint8Array(uploadedFileEntry.data);
    const dataSet = dicomParser.parseDicom(byteArray);

    const tags: Record<string, { value: any; vr: string; length: number; position: number }> = {};
    for (const tag in dataSet.elements) {
      const element = dataSet.elements[tag];
      let value: any = null;

      if (element.length > 0) {
        try {
          switch (element.vr) {
            case 'AE': case 'AS': case 'CS': case 'DA': case 'DS': case 'DT': case 'IS': case 'LO':
            case 'LT': case 'PN': case 'SH': case 'ST': case 'TM': case 'UI': case 'UR': case 'UT': case 'UC':
              value = dataSet.string(tag);
              break;
            case 'FL': value = dataSet.float(tag); break;
            case 'FD': value = dataSet.double(tag); break;
            case 'SL': value = dataSet.int32(tag); break;
            case 'SS': value = dataSet.int16(tag); break;
            case 'UL': value = dataSet.uint32(tag); break;
            case 'US': value = dataSet.uint16(tag); break;
            case 'OB': case 'OW': case 'OF': case 'SQ': case 'UN': case 'AT':
              value = `(Binary data ${tag} or Complex VR: ${element.vr}, Data Offset: ${element.dataOffset}, Length: ${element.length})`;
              break;
            default:
              try { value = dataSet.string(tag); } catch (strError) { value = `(Unhandled VR or Parsing error for ${tag}: ${element.vr}, ${strError})`; }
              break;
          }
        } catch (e: any) {
          value = `(Parsing error for ${tag} [${element.vr}]: ${e.message || e})`;
        }
      }
      tags[tag] = {
        value: value,
        vr: element.vr ?? "UN", // 수정
        length: element.length,
        position: element.dataOffset,
      };
    }
    uploadedFileEntry.dicomTags = tags;

    const pixelDataElement = dataSet.elements['x7fe00010'];
    if (pixelDataElement) {
      uploadedFileEntry.dicomPixelData = new Uint8Array(
          uploadedFileEntry.data,
          pixelDataElement.dataOffset,
          pixelDataElement.length
      );

      const rows = getDicomNumber(tags['x00280010'], 1);
      const cols = getDicomNumber(tags['x00280011'], 1);
      const samplesPerPixel = getDicomNumber(tags['x00280002'], 1);
      const bitsAllocated = getDicomNumber(tags['x00280100'], 8);
      const photometricInterpretation = tags['x00280004']?.value || 'MONOCHROME2';
      const pixelRepresentation = getDicomNumber(tags['x00280103'], 0);
      const numFrames = getDicomNumber(tags['x00280008'], 1);

      const windowCenterTag = tags['x00281050']?.value;
      const windowWidthTag  = tags['x00281051']?.value;
      const windowCenter = typeof windowCenterTag === 'string' ? Number(windowCenterTag.split('\\')[0]) : 0;
      const windowWidth  = typeof windowWidthTag === 'string' ? Number(windowWidthTag.split('\\')[0]) : 0;

      const rescaleSlope = getDicomNumber(tags['x00281053'], 1);
      const rescaleIntercept = getDicomNumber(tags['x00281052'], 0);

      const frames: ImageData[] = [];
      const pixelBufferGlobal = uploadedFileEntry.dicomPixelData;

      for (let i = 0; i < numFrames; i++) {
        const frameByteLength = rows * cols * samplesPerPixel * (bitsAllocated / 8);
        const frameOffset = i * frameByteLength;
        const pixelBuffer = pixelBufferGlobal.slice(frameOffset, frameOffset + frameByteLength);

        const imageData = new ImageData(cols, rows);

        const wc = windowCenter !== 0 ? windowCenter : 40;
        const ww = windowWidth !== 0 ? windowWidth : 120;
        const lowerBound = wc - ww / 2;
        const upperBound = wc + ww / 2;

        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const pixelIndex = y * cols + x;
            const bufferIndex = samplesPerPixel === 1 ? pixelIndex : pixelIndex * samplesPerPixel;
            let pixelValue = 0;

            if (bitsAllocated === 8) {
              pixelValue = pixelBuffer[bufferIndex];
            } else if (bitsAllocated === 16) {
              const lo = pixelBuffer[bufferIndex * 2];
              const hi = pixelBuffer[bufferIndex * 2 + 1];
              pixelValue = (hi << 8) | lo;
              if (pixelRepresentation === 1 && pixelValue & 0x8000) {
                pixelValue = pixelValue - 0x10000;
              }
            } else {
              pixelValue = 0;
              console.warn(`Unsupported bitsAllocated in rendering: ${bitsAllocated}`);
            }

            const finalPixelValue = pixelValue * rescaleSlope + rescaleIntercept;

            let grayValue = 0;
            if (finalPixelValue <= lowerBound) {
              grayValue = 0;
            } else if (finalPixelValue > upperBound) {
              grayValue = 255;
            } else {
              grayValue = Math.floor(((finalPixelValue - lowerBound) / ww) * 255);
              grayValue = Math.max(0, Math.min(255, grayValue));
            }

            if (photometricInterpretation === 'MONOCHROME1') {
              grayValue = 255 - grayValue;
            }

            const dataIndex = (y * cols + x) * 4;
            imageData.data[dataIndex] = grayValue;
            imageData.data[dataIndex + 1] = grayValue;
            imageData.data[dataIndex + 2] = grayValue;
            imageData.data[dataIndex + 3] = 255;
          }
        }
        frames.push(imageData);
      }
      uploadedFileEntry.dicomImageFrames = frames;
    } else {
      console.warn('DICOM Pixel Data (7FE0,0010) element not found in the dataset.');
    }
  } catch (error: any) {
    console.error('DICOM file parsing or rendering error:', error);
    throw new Error(`DICOM 파일 처리 중 오류가 발생했습니다: ${error.message || error}`);
  }
};

// --- 파일 또는 DICOM 프레임 내비게이션 ---
const prevFile = async () => {
  if (currentFile.value?.type === 'dicom' && currentDicomFrame.value > 0) {
    // 현재 파일이 DICOM이고, 이전 프레임이 있으면 프레임 이동
    currentDicomFrame.value--;
  } else if (currentFileIndex.value !== null && currentFileIndex.value > 0) {
    // 현재 파일의 첫 프레임이고, 이전 파일이 있으면 파일 이동
    await selectFile(currentFileIndex.value - 1);
  }
};

const nextFile = async () => {
  if (currentFile.value?.type === 'dicom' && currentDicomFrame.value < totalDicomFrames.value - 1) {
    // 현재 파일이 DICOM이고, 다음 프레임이 있으면 프레임 이동
    currentDicomFrame.value++;
  } else if (currentFileIndex.value !== null && currentFileIndex.value < totalUploadedFiles.value - 1) {
    // 현재 파일의 마지막 프레임이고, 다음 파일이 있으면 파일 이동
    await selectFile(currentFileIndex.value + 1);
  }
};

// DICOM 프레임 렌더링
const renderDicomFrame = (frameIndex: number) => {
  // 1. canvas 요소와 DICOM 이미지 프레임 데이터가 유효한지 확인
  if (imageCanvas.value && dicomImageFrames.value.length > 0) {
    const ctx = imageCanvas.value.getContext('2d'); // 캔버스 2D 렌더링 컨텍스트 가져오기
    const imageData = dicomImageFrames.value[frameIndex]; // 현재 프레임의 ImageData 가져오기

    // 2. 컨텍스트와 이미지 데이터가 유효한지 다시 확인
    if (ctx && imageData) {
      // 3. 캔버스 크기를 이미지 데이터의 원본 크기에 맞게 설정
      imageCanvas.value.width = imageData.width;
      imageCanvas.value.height = imageData.height;

      // 4. 캔버스를 부모 컨테이너에 맞게 비율 조정하여 표시하기 위한 계산
      //    (부모가 없으면 기본값 사용)
      const containerWidth = imageCanvas.value.parentElement?.clientWidth || window.innerWidth * 0.9;
      const containerHeight = imageCanvas.value.parentElement?.clientHeight || window.innerHeight;

      const aspectRatio = imageData.width / imageData.height; // 이미지의 가로세로 비율
      let drawWidth = containerWidth;
      let drawHeight = containerWidth / aspectRatio;

      // 만약 계산된 높이가 컨테이너 높이보다 크면, 높이를 기준으로 너비 재계산
      if (drawHeight > containerHeight) {
        drawHeight = containerHeight;
        drawWidth = containerHeight * aspectRatio;
      }

      // 5. 계산된 너비와 높이로 캔버스 스타일을 조정하여 컨테이너에 맞게 표시
      imageCanvas.value.style.width = `${drawWidth}px`;
      imageCanvas.value.style.height = `${drawHeight}px`;

      // 6. 계산된 ImageData 객체를 캔버스에 그리기
      //    putImageData는 ImageData 객체의 픽셀 데이터를 캔버스에 직접 씁니다.
      ctx.putImageData(imageData, 0, 0);
    }
  }
};

// 현재 프레임이 변경될 때마다 다시 렌더링
watch(currentDicomFrame, (newFrame) => {
  if (currentFileType.value === 'dicom' && currentFile.value?.dicomImageFrames) {
    renderDicomFrame(newFrame);
  }
});


// 뷰어 초기화

const resetViewer = () => {
  uploadedFiles.value = [];
  currentFileIndex.value = null;
  resetCanvas();
  resetState();
};

const resetCanvas = () => {
  if (!imageCanvas.value) return;
  const ctx = imageCanvas.value.getContext("2d");
  if (ctx) ctx.clearRect(0, 0, imageCanvas.value.width, imageCanvas.value.height);

  // canvas 기본 크기 유지
  imageCanvas.value.width = 800;
  imageCanvas.value.height = 600;
  imageCanvas.value.style.width = '800px';
  imageCanvas.value.style.height = '600px';

  // scale / offset 초기화
  scale.value = 1;
  offsetX.value = 0;
  offsetY.value = 0;

  draw();
};

// 상태 변수 초기화
const resetState = () => {
  isLoading.value = false;
  currentDicomFrame.value = 0;

  wheelZoomInitialized = false; // ← 초기화
  panInitialized = false;       // ← 초기화

  if (fileInput.value) fileInput.value.value = '';
};
// 바이트를 읽기 쉬운 형식으로 변환
const formatBytes = (bytes: number, decimals = 2) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

const handleKeyDown = (event: KeyboardEvent) => {
  if (uploadedFiles.value.length > 0) { // 파일이 로드된 상태에서만 작동
    if (event.key === 'ArrowLeft') {
      prevFile();
    } else if (event.key === 'ArrowRight') {
      nextFile();
    }
  }
};

// --- 라이프사이클 훅 ---
onMounted(() => {
  // 컴포넌트 마운트 시 키보드 이벤트 리스너 추가
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  // 컴포넌트 언마운트 시 키보드 이벤트 리스너 제거 (메모리 누수 방지)
  window.removeEventListener('keydown', handleKeyDown);
});

</script>


<style scoped>
.dicom-viewer-container {
  display: flex;
  width: 100%;
  flex-grow: 1; /* BaseView의 남은 공간을 채움 */
  background: rgba(22, 22, 22, 0.4); /* 컨테이너 배경 */
  border-radius: 12px;
  overflow: hidden; /* 자식 요소 overflow 처리 */
  position: relative;
  /* 드래그 오버 시 시각적 피드백 */
  transition: border 0.3s ease;
  border: 2px dashed rgba(255, 255, 255, 0.2); /* 기본 점선 테두리 */
}

.dicom-viewer-container.drag-over {
  border-color: None; /* JBUH 강조 색상(None으로 수정) */ 
  background-color: None; /* 드래그 오버 시 배경 강조 */
}

/* 드롭 존 메시지 */
.drop-zone-message {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  color: #a0a0a0;
  font-size: 1.2rem;
  width: 100%;
  height: 100%;
}

.drop-zone-message p {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 1.5rem;
  font-weight: 500;
  color: #c0c0c0;
}

.upload-icon {
  width: 50px;
  height: 50px;
  color: #707070;
}

.select-file-button {
  background-color: #ff4500; /* JBUH 오렌지 */
  color: white;
  border: none;
  border-radius: 8px;
  padding: 12px 25px;
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  margin-top: 20px;
  transition: background-color 0.3s ease, transform 0.2s ease;
}

.select-file-button:hover {
  background-color: #cc3700;
  transform: translateY(-2px);
}

/* 로딩 오버레이 */
.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  color: #e0e0e0;
  z-index: 20;
}

.spinner {
  border: 6px solid #f3f3f3; /* Light grey */
  border-top: 6px solid #ff4500; /* Blue */
  border-radius: 50%;
  width: 50px;
  height: 50px;
  animation: spin 1s linear infinite;
  margin-bottom: 15px;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}


/* 뷰어 레이아웃 (9:1 비율) */
.viewer-layout {
  display: flex;
  width: 100%;
  height: 100%;
}

.viewer-main-area {
  flex: 7; /* 90% */
  background-color: #f00; /* DICOM 뷰어 배경 */
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  overflow: hidden; /* 이미지/캔버스가 넘치지 않도록 */
}

.viewer-main-area.loaded {
  background-color: #000; /* 파일이 로드되면 배경색 변경 */
}

.image-canvas {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain; /* 캔버스 내용이 잘리지 않고 비율 유지 */
  display: block; /* 여백 제거 */
}

.dicom-nav-overlay {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(8px);
  border-radius: 10px;
  padding: 8px 15px;
  gap: 15px;
  box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
}

.nav-button {
  background: none;
  border: none;
  color: #fff;
  cursor: pointer;
  padding: 5px;
  border-radius: 5px;
  transition: background-color 0.2s ease;
}

.nav-button:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.nav-button:disabled {
  color: #777;
  cursor: not-allowed;
  background: none;
}

.nav-icon {
  width: 24px;
  height: 24px;
  vertical-align: middle;
}

.frame-indicator {
  font-size: 1.1rem;
  font-weight: 600;
  color: #ff4500; /* JBUH 오렌지 */
}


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

/* 파일 정보 영역 (80%) */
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

/* 보조 버튼 영역 (20%) */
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

.detailed-json {
  font-size: 0.8rem !important;
  text-align: left !important;
  white-space: pre-wrap;   /* 줄바꿈 보장 */
  word-break: break-word;  /* 길면 줄바꿈 */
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

.remove-file-button {
  background: none;
  border: none;
  color: #a0a0a0;
  cursor: pointer;
  padding: 5px;
  border-radius: 4px;
  transition: color 0.2s ease, background-color 0.2s ease;
}

.file-list-item.active .remove-file-button {
  color: #fff;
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

/* 파일 정보 영역의 flex 비율 조정 */
.file-info-area {
  flex: 5; /* 사이드바의 50% 정도를 파일 정보에 할당 */
}

/* 스크롤바 스타일 */
::-webkit-scrollbar {
  width: 8px;
}

::-webkit-scrollbar-track {
  background: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 10px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}

/* 반응형 디자인 (옵션) */
@media (max-width: 1200px) {
  .viewer-sidebar {
    padding: 10px;
  }
  .file-info-area h2 {
    font-size: 1.3rem;
  }
  .info-scroll-container p {
    font-size: 0.9rem;
  }
  .sidebar-button {
    font-size: 0.9rem;
    padding: 8px 12px;
  }
  .button-icon {
    width: 18px;
    height: 18px;
  }
}

@media (max-width: 768px) {
  .dicom-viewer-container {
    flex-direction: column; /* 세로 배열로 변경 */
  }
  .viewer-main-area {
    flex: none;
    width: 100%;
    height: 70vh; /* 메인 뷰어 영역 높이 고정 */
    margin-bottom: 10px;
  }
  .viewer-sidebar {
    flex: none;
    width: 100%;
    height: auto; /* 사이드바 높이 자동 */
    border-left: none;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }
  .file-info-area, .action-buttons-area {
    flex: none; /* 플렉스 비율 해제 */
    width: 100%;
  }
  .file-info-area {
    margin-bottom: 20px;
  }
}

/* 화면 전체를 덮는 오버레이 */
.modal-content {
  position: relative;
  width: 90vw;
  height: 90vh;
  background: #000;
  display: flex;
  justify-content: center;
  align-items: center;
}

.dicom-canvas {
  width: 100%;
  height: 100%;
}

.close-btn {
  position: absolute;
  top: 10px; right: 10px;
  background: transparent;
  color: white;
  border: none;
  font-size: 24px;
  cursor: pointer;
}

.overlay-canvas {
  background-color: black;
}
</style>
