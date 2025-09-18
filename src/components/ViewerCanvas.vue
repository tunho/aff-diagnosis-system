<script setup lang="ts">
import {ref, onMounted, watch, nextTick} from 'vue'; // onUnmounted 추가
import type { UploadedFile } from '../types/index.ts'; // 타입 정의 필요
import { useUiStore } from '../stores/ui'
import type { HeaderButton } from '../stores/ui'
import { useCanvasTransform } from '../composables/useCanvasTransform';
import { useWindowLevel } from '../composables/useWindowLevel';
import { useMouseManager } from '../composables/useMouseManager';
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
const canvasX = ref(0);
const canvasY = ref(0);
const canvasScale = ref(1);

const {
  windowState,
  setOriginalPixelData,
  adjust,             // ← 드래그로 밝기/대비 조절
  resetWindowLevel,   // ← 새 이미지/프레임 로드시 초기화
} = useWindowLevel(imageCanvas);

const { transformState, canvasStyle, pan, zoom, resetTransform } = useCanvasTransform();

const { handleMouseDown, handleMouseMove, handleMouseUp, handleMouseLeave, handleContextMenu } =
  useMouseManager(imageCanvas, uiStore, {
    pan,                   
    zoom,                   
    adjustWindowLevel: adjust, 
  });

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

      setOriginalPixelData(); // 현재 캔버스 픽셀을 원본으로 스냅샷
      resetWindowLevel();     
      resetTransform();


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
      setOriginalPixelData();
      resetWindowLevel();
      
    }
  }
};
const onResetClick = () => {
  resetTransform();     // pan/zoom 초기화
  resetWindowLevel();   // 밝기/대비 초기화
  // activeTool은 변경하지 않음 → 버튼 하이라이트 유지
};


defineExpose<{ onResetClick: () => void }>({ onResetClick})

// 🔸 헤더에서 triggerReset()이 호출될 때마다 실행
watch(() => uiStore.resetTick, () => {
  onResetClick();
});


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

    <div class="voi-hud">
      W: {{ Math.round(windowState.width) }}
      &nbsp;&nbsp;L: {{ Math.round(windowState.center) }}
    </div>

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

.canvas-wrap {
  position: relative;
  display: inline-block; /* 캔버스 크기에 맞춰 감싸기 */
}

.voi-hud {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 2px 6px;
  font: 30px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #eee;
  background: rgba(0,0,0,0.45);
  border-radius: 4px;
  user-select: none;
  pointer-events: none; /* HUD가 드래그/줌 방해하지 않도록 */
  letter-spacing: 0.2px;
}
</style>