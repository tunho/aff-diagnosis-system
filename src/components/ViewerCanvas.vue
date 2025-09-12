<script setup lang="ts">
import {ref, onMounted, computed, watch, nextTick, onUnmounted} from 'vue'; // onUnmounted 추가
import type { UploadedFile, ImageState } from '../types/index.ts'; // 타입 정의 필요
type ImageSource = ArrayBuffer | string;

// 1. 부모로부터 받을 데이터(Props) 정의
const props = defineProps<{
  // 1. 캔버스 렌더링에 필요한 핵심 데이터
  currentFile: UploadedFile | null;
  currentDicomFrame: number;
  isShowingResultImage: boolean; 

  // 2. 내비게이션 UI 표시에 필요한 추가 데이터
  currentFileType: 'image' | 'dicom' | null;
  currentFileDisplayIndex: number;
  totalUploadedFiles: number;
  totalDicomFrames: number;
}>();

const emit = defineEmits<{
  (e: 'prev-file'): void;
  (e: 'next-file'): void;
}>()
// 2. Template Ref: 캔버스 요소를 참조하기 위해 내부 변수를 선언합니다.
const imageCanvas = ref<HTMLCanvasElement | null>(null);
const currentImage = ref<HTMLImageElement | null>(null);
let scale = ref(1);
let offsetX = ref(0);
let offsetY = ref(0);
let MIN_SCALE = 1;
let MAX_SCALE = 5;
const ZOOM_SENSITIVITY = 0.0008; // 휠 확대/축소 민감도
const PAN_SENSITIVITY = 1;       // 패닝 민감도 (1: 원래, <1 느리게, >1 빠르게)
const isDragging = ref(false);
const images = ref<ImageState[]>([]);
const currentIndex = ref<number>(0);
let wheelZoomInitialized = false;
let panInitialized = false;

// 3. 렌더링 로직: 여기에 그림 그리는 함수들이 있어야 합니다.
// (이전 DicomViewer.vue에 있던 함수들을 가져와야 합니다)
const drawImageOnCanvas = (imageSource: HTMLImageElement | ImageData) => {
  
  
  const canvas = imageCanvas.value;
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 캔버스 크기를 이미지에 맞춤
  canvas.width = imageSource.width;
  canvas.height = imageSource.height;

  // 캔버스에 그리기
  if (imageSource instanceof HTMLImageElement) {
    ctx.drawImage(imageSource, 0, 0);
  } else { // ImageData
    ctx.putImageData(imageSource, 0, 0);
  }
};


const loadImageFile = async (source: ImageSource, type?: string) => {
  // DOM 업데이트 후 canvas가 확실히 존재하도록 nextTick 사용
  await nextTick();

  if (!imageCanvas.value) {
    throw new Error('Canvas not available');
  }

  return new Promise<void>((resolve, reject) => {
    const img = new Image();

    // 이미지 소스 설정
    if (typeof source === 'string') {
      img.crossOrigin = 'anonymous';
      img.src = source;
    } else {
      const blob = new Blob([source], { type: type || 'image/png' });
      const imageUrl = URL.createObjectURL(blob);
      img.src = imageUrl;
      img.onload = () => URL.revokeObjectURL(imageUrl); // 메모리 해제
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
      const canvas = imageCanvas.value!;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;

      // --- CSS 화면 표시 크기 ---
      const container = canvas.parentElement;
      const containerWidth = container ? container.clientWidth : window.innerWidth * 0.9;
      const containerHeight = container ? container.clientHeight : window.innerHeight;
      const aspectRatio = img.naturalWidth / img.naturalHeight;

      let displayWidth = containerWidth;
      let displayHeight = containerWidth / aspectRatio;
      if (displayHeight > containerHeight) {
        displayHeight = containerHeight;
        displayWidth = containerHeight * aspectRatio;
      }

      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;
      canvas.style.objectFit = 'contain';

      // --- 그리기 및 인터랙션 초기화 ---
      draw();
      enableWheelZoom();
      enablePan();

      resolve();
    };

    img.onerror = (err) => reject(err);
  });
};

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


const renderDicomFrame = (frameIndex: number) => {
  // --- 1. 유효성 검사 수정 ---
  // 캔버스가 있고, 현재 파일에 dicomImageFrames 배열이 있으며,
  // 요청된 frameIndex가 배열 범위 안에 있는지 확인합니다.
  if (
    imageCanvas.value &&
    props.currentFile?.dicomImageFrames &&
    props.currentFile.dicomImageFrames.length > frameIndex
  ) {
    const ctx = imageCanvas.value.getContext('2d');
    
    // --- 2. 데이터 접근 경로 수정 ---
    // props.currentFile을 통해 dicomImageFrames에 접근합니다.
    const frameData = props.currentFile.dicomImageFrames[frameIndex];

    // 컨텍스트와 프레임 데이터가 모두 유효한지 최종 확인합니다.
    if (ctx && frameData) {
      // 3. 캔버스 크기를 이미지 데이터의 원본 크기에 맞게 설정합니다.
      imageCanvas.value.width = frameData.width;
      imageCanvas.value.height = frameData.height;

      // 4. 캔버스를 부모 컨테이너에 맞게 비율 조정하여 표시하기 위한 계산입니다.
      const container = imageCanvas.value.parentElement;
      const containerWidth = container ? container.clientWidth : window.innerWidth * 0.9;
      const containerHeight = container ? container.clientHeight : window.innerHeight;
      const aspectRatio = frameData.width / frameData.height;

      let displayWidth = containerWidth;
      let displayHeight = containerWidth / aspectRatio;

      if (displayHeight > containerHeight) {
        displayHeight = containerHeight;
        displayWidth = containerHeight * aspectRatio;
      }

      // 5. 계산된 너비와 높이로 캔버스 스타일을 조정하여 컨테이너에 맞게 표시합니다.
      imageCanvas.value.style.width = `${displayWidth}px`;
      imageCanvas.value.style.height = `${displayHeight}px`;

      // 6. 최종적으로 ImageData 객체를 캔버스에 그립니다.
      ctx.putImageData(frameData, 0, 0);
    }
  }
};




watch(() => props.currentDicomFrame, (newFrame) => {
  // 'currentFileType'과 'currentFile' 대신 'props.currentFileType'과 'props.currentFile'을 사용합니다.
  if (props.currentFileType === 'dicom' && props.currentFile?.dicomImageFrames) {
    renderDicomFrame(newFrame);
  }
});




// 4. Watch: 부모가 주는 파일(prop)이 바뀌면 렌더링 로직을 실행합니다.
const isMounted = ref(false);

onMounted(() => {
  isMounted.value = true;
});

watch(
  // currentFile 또는 isShowingResultImage가 변경될 때마다 감시
  [() => props.currentFile, () => props.isShowingResultImage],
  ([newFile, isResultView]) => {
    if (!newFile) {
      // 파일이 없으면 캔버스 클리어
      const canvas = imageCanvas.value;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    // --- 일반 이미지 파일 처리 ---
    if (newFile.type === 'image') {
      // isResultView 상태에 따라 원본 데이터 또는 결과 이미지 URL을 source로 결정
      const source = isResultView && newFile.result?.resultImageUrl
        ? newFile.result.resultImageUrl
        : newFile.data;
      const type = newFile.info.type;

      // ✅ 핵심: drawImageOnCanvas 대신 loadImageFile을 호출합니다.
      // 이렇게 하면 줌/팬 기능이 활성화됩니다.
      loadImageFile(source, type);

    // --- DICOM 파일 처리 ---
    } else if (newFile.type === 'dicom') {
      // DICOM은 프레임 기반으로 렌더링하므로 기존 renderDicomFrame을 사용합니다.
      renderDicomFrame(props.currentDicomFrame);
    }
  },
  { deep: true }
);
// DICOM 프레임이 바뀔 때도 다시 그림
watch(() => props.currentDicomFrame, (newFrame) => {
  if (props.currentFile?.type === 'dicom' && props.currentFile.dicomImageFrames) {
    const frameData = props.currentFile.dicomImageFrames[newFrame];
    if (frameData) {
      drawImageOnCanvas(frameData);
    }
  }
});










</script>

<template>
  <div class="viewer-main-area">
    <canvas ref="imageCanvas" class="image-canvas"></canvas>

    <div v-if="props.currentFile" class="dicom-nav-overlay">
      
      <button 
        @click="emit('prev-file')" 
        :disabled="props.currentFileDisplayIndex === 1&& props.currentDicomFrame === 0" 
        class="nav-button"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
          <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>
        </svg>
      </button>

      <span class="frame-indicator">
        <span v-if="props.currentFileType === 'dicom' && props.totalDicomFrames > 1">
          {{ props.currentDicomFrame + 1 }} / {{ props.totalDicomFrames }} ({{ props.currentFileDisplayIndex }} / {{ props.totalUploadedFiles }})
        </span>
        <span v-else>
          {{ props.currentFileDisplayIndex }} / {{ props.totalUploadedFiles }}
        </span>
      </span>

      <button 
        @click="emit('next-file')" 
        :disabled="props.currentFileDisplayIndex === props.totalUploadedFiles && props.currentDicomFrame === props.totalDicomFrames - 1" 
        class="nav-button"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
          <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/>
        </svg>
      </button>

    </div>

  </div>

</template>

<style scoped>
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


</style>