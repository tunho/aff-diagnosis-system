<script setup lang="ts">
import {ref, onMounted, computed, watch, nextTick, onUnmounted} from 'vue'; // onUnmounted 추가
import type { UploadedFile, ImageState } from '../types/index.ts'; // 타입 정의 필요
import { useUiStore } from '../stores/ui'
import type { HeaderButton } from '../stores/ui'

type ImageSource = ArrayBuffer | string;
const uiStore = useUiStore()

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
const originalPixelData = ref<ImageData | null>(null) // 원본 픽셀 데이터 저장용
const canvasX = ref(0);
const canvasY = ref(0);
const canvasScale = ref(1);
const windowCenter = ref(127) // 중간 밝기 (8-bit 기준)
const windowWidth = ref(255)  // 최대 대비 (모든 범위)

const state = ref({
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  isDragging: false,
  isRightDragging: false,
  lastX: 0,
  lastY: 0
})


const canvasStyle = computed(() => ({
  transform: `translate(${state.value.offsetX}px, ${state.value.offsetY}px) scale(${state.value.scale})`,
  transformOrigin: "0 0"
}))


const handleMouseDown = (e: MouseEvent) => {
  if (e.button === 0) { // 왼쪽 버튼 → pan
    e.preventDefault() // 기본 컨텍스트 메뉴 막기
    state.value.isDragging = true
    state.value.lastX = e.clientX
    state.value.lastY = e.clientY
  } else if (e.button === 2) { // 오른쪽 버튼 → zoom
    e.preventDefault() // 기본 컨텍스트 메뉴 막기
    state.value.isRightDragging = true
    state.value.lastY = e.clientY
  }

  // ✅ 어떤 버튼이든 눌렸을 때, window에서 mouseup 이벤트를 감지하도록 리스너를 추가합니다.
  window.addEventListener("mouseup", handleMouseUp)
}



const handleMouseMove = (e: MouseEvent) => {
  // 왼쪽 버튼 드래그 → pan
  
  if (state.value.isDragging) {
    const dx = e.clientX - state.value.lastX;
    const dy = e.clientY - state.value.lastY;


    switch (uiStore.activeTool) {
    case 'pan':
      // 💡 activeTool이 'pan'일 경우: 이미지 이동 로직 수행
      state.value.offsetX += dx;
      state.value.offsetY += dy;

      break;
    
    case 'window-level':
      // 💡 activeTool이 'window-level'일 경우: 밝기/대비 조절 로직 수행
      // 좌우 움직임(dx)은 밝기(windowCenter)를, 상하 움직임(dy)은 대비(windowWidth)를 조절
      windowCenter.value += dx * 0.5; // 감도 조절 (필요에 따라 값 변경)
      windowWidth.value -= dy * 0.5;   // 위로 올리면 대비가 높아지도록 dy에 음수 부호

      // 대비(width)는 음수가 될 수 없으므로 최소값을 1로 제한
      if (windowWidth.value < 1) {
        windowWidth.value = 1;
      }
      
      applyWindowLevel(); // 변경된 값으로 캔버스 즉시 업데이트
      break;
    
    default:
      // 기본 도구가 설정되지 않았을 경우, 이동을 기본값으로 사용
      state.value.offsetX += dx;
      state.value.offsetY += dy;
      break;
    
  
  
}
    state.value.lastX = e.clientX
    state.value.lastY = e.clientY

}
  

  // 오른쪽 버튼 드래그 → zoom
  if (state.value.isRightDragging) {
    const dy = e.clientY - state.value.lastY
    const zoomSensitivity = 0.003
    const delta = 1 + dy * zoomSensitivity

    const rect = imageCanvas.value!.getBoundingClientRect()
    const offsetX = e.clientX - rect.left
    const offsetY = e.clientY - rect.top

    const x = (offsetX - state.value.offsetX) / state.value.scale
    const y = (offsetY - state.value.offsetY) / state.value.scale

    state.value.scale *= delta
    state.value.offsetX = offsetX - x * state.value.scale
    state.value.offsetY = offsetY - y * state.value.scale

    state.value.lastY = e.clientY
  }
}

const applyWindowLevel = () => {
  if (!imageCanvas.value || !originalPixelData.value) return;
  const ctx = imageCanvas.value.getContext('2d');
  if (!ctx) return;

  const originalData = originalPixelData.value.data;
  const newImageData = ctx.createImageData(originalPixelData.value.width, originalPixelData.value.height);
  const newData = newImageData.data;

  const lower = windowCenter.value - (windowWidth.value / 2);
  const upper = windowCenter.value + (windowWidth.value / 2);

  for (let i = 0; i < originalData.length; i += 4) {
    const intensity = originalData[i]; // Grayscale 이미지로 가정
    let newIntensity = 0;

    if (intensity <= lower) {
      newIntensity = 0;
    } else if (intensity >= upper) {
      newIntensity = 255;
    } else {
      newIntensity = ((intensity - lower) / windowWidth.value) * 255;
    }
    
    newData[i] = newIntensity;
    newData[i+1] = newIntensity;
    newData[i+2] = newIntensity;
    newData[i+3] = 255;
  }
  
  ctx.putImageData(newImageData, 0, 0);
};

const handleMouseUp = (e: MouseEvent) => {
  state.value.isDragging = false
  state.value.isRightDragging = false
  window.removeEventListener("mouseup", handleMouseUp)
}



// 3. 렌더링 로직: 여기에 그림 그리는 함수들이 있어야 합니다.
// (이전 DicomViewer.vue에 있던 함수들을 가져와야 합니다)

const draw = () => {
  if (!imageCanvas.value || !currentImage.value) return;
  const ctx = imageCanvas.value.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, imageCanvas.value.width, imageCanvas.value.height);
  ctx.save();
  // 캔버스 자체를 CSS로 변형하므로, 내부에서는 항상 원본 크기로 그립니다.
  ctx.drawImage(currentImage.value, 0, 0, currentImage.value.naturalWidth, currentImage.value.naturalHeight);
  ctx.restore();
};

const loadImageFile = async (source: ImageSource, type?: string) => {
  await nextTick();
  if (!imageCanvas.value) throw new Error('Canvas not available');

  return new Promise<void>((resolve, reject) => {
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

      const canvas = imageCanvas.value!;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;

      const container = canvas.parentElement;
      const containerWidth = container ? container.clientWidth : 0;
      const containerHeight = container ? container.clientHeight : 0;
      const aspectRatio = img.naturalWidth / img.naturalHeight;

      let displayWidth = containerWidth;
      let displayHeight = containerWidth / aspectRatio;
      if (displayHeight > containerHeight) {
        displayHeight = containerHeight;
        displayWidth = containerHeight * aspectRatio;
      }
      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;

      // 새 파일 로드 시 위치 및 스케일 초기화
      canvasScale.value = 1;
      canvasX.value = (containerWidth - displayWidth) / 2;
      canvasY.value = (containerHeight - displayHeight) / 2;
      
      // 1. 먼저 이미지를 캔버스에 그립니다.
      draw();
     
      // ▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼ 이 부분을 추가하세요 ▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼▼
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // 2. 그려진 캔버스에서 원본 픽셀 데이터를 추출하여
        //    'originalPixelData' ref에 저장합니다.
        originalPixelData.value = ctx.getImageData(0, 0, canvas.width, canvas.height);
      }

      // 3. 새 이미지를 위한 밝기/대비 값을 기본값으로 초기화합니다.
      windowCenter.value = 127; // 8-bit 이미지의 중간값
      windowWidth.value = 255;  // 8-bit 이미지의 전체 범위
      // ▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲▲

      resolve();
    };
    img.onerror = (err) => reject(err);
  });
};

const renderDicomFrame = (frameIndex: number) => {
  if (
    imageCanvas.value &&
    props.currentFile?.dicomImageFrames &&
    props.currentFile.dicomImageFrames.length > frameIndex
  ) {
    const ctx = imageCanvas.value.getContext('2d');
    const frameData = props.currentFile.dicomImageFrames[frameIndex];

    if (ctx && frameData) {
      const canvas = imageCanvas.value;
      canvas.width = frameData.width;
      canvas.height = frameData.height;

      const container = canvas.parentElement;
      const containerWidth = container ? container.clientWidth : 0;
      const containerHeight = container ? container.clientHeight : 0;
      const aspectRatio = frameData.width / frameData.height;

      let displayWidth = containerWidth;
      let displayHeight = containerWidth / aspectRatio;
      if (displayHeight > containerHeight) {
        displayHeight = containerHeight;
        displayWidth = containerHeight * aspectRatio;
      }
      canvas.style.width = `${displayWidth}px`;
      canvas.style.height = `${displayHeight}px`;

      // 새 파일/프레임 로드 시 위치 및 스케일 초기화
      canvasScale.value = 1;
      canvasX.value = (containerWidth - displayWidth) / 2;
      canvasY.value = (containerHeight - displayHeight) / 2;

      ctx.putImageData(frameData, 0, 0);
      
    }
  }
};



watch(() => props.currentFile, (newFile) => {
  // 🛑 PREVENT WATCHER FROM RUNNING BEFORE MOUNTING
  if (!isMounted.value) {
    return;
  }

  if (newFile) {
    // 새 파일이 선택되면 캔버스의 위치와 스케일을 초기화합니다.
    canvasScale.value = 1;
    // 위치 계산은 loadImageFile/renderDicomFrame에서 수행하므로 여기서는 호출만 합니다.
    
    if (newFile.type === 'image') {
      const source = props.isShowingResultImage && newFile.result?.resultImageUrl
        ? newFile.result.resultImageUrl
        : newFile.data;
      loadImageFile(source, newFile.info.type);
    } else if (newFile.type === 'dicom') {
      renderDicomFrame(props.currentDicomFrame);
    }
  } else {
    // 파일이 모두 제거되면 캔버스를 초기화합니다.
    const canvas = imageCanvas.value;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
}, { deep: true });
watch(() => props.isShowingResultImage, (isResultView) => {
  const file = props.currentFile;
  if (file && file.type === 'image') {
    // 위치(canvasX, canvasY, canvasScale)는 그대로 유지한 채
    // 보여줄 이미지만 변경하여 다시 로드합니다.
    const source = isResultView && file.result?.resultImageUrl
      ? file.result.resultImageUrl
      : file.data;
    loadImageFile(source, file.info.type);
  }
  // DICOM의 경우, 원본/분석 보기 토글 로직이 필요하다면 여기에 추가할 수 있습니다.
});

// ✅ DICOM 프레임 변경 감시자는 그대로 유지
watch(() => props.currentDicomFrame, (newFrame) => {
  if (props.currentFileType === 'dicom' && props.currentFile?.dicomImageFrames) {
    renderDicomFrame(newFrame);
  }
});

// 4. Watch: 부모가 주는 파일(prop)이 바뀌면 렌더링 로직을 실행합니다.
const isMounted = ref(false);
onMounted(() => {
  isMounted.value = true;
  
  // ✅ MANUALLY TRIGGER INITIAL RENDER
  // If a file is already present when the component mounts, render it now.
  if (props.currentFile) {
    if (props.currentFile.type === 'image') {
      const source = props.isShowingResultImage && props.currentFile.result?.resultImageUrl
        ? props.currentFile.result.resultImageUrl
        : props.currentFile.data;
      loadImageFile(source, props.currentFile.info.type);
    } else if (props.currentFile.type === 'dicom') {
      renderDicomFrame(props.currentDicomFrame);
    }
  }
});


</script>

<template>
    <div
      class="viewer-main-area"
      ref="container"
      @mousedown="handleMouseDown"
      @mousemove="handleMouseMove"
      @mouseup="handleMouseUp"
      @mouseleave="handleMouseUp"
      @contextmenu.prevent
  >
      <canvas 
      ref="imageCanvas" 
      class="image-canvas"
      :style="canvasStyle"
    ></canvas>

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

.viewer-main-area {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #2c2c2c;
}

.image-canvas {
  position: absolute;
  object-fit: contain;
  display: block;
  z-index: 1; /* ✅ 다른 요소와의 겹침 방지를 위해 z-index 추가 */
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
  z-index: 10;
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