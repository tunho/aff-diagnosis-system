<script setup lang="ts">
import { ref, onMounted, watch, nextTick, computed, type Ref } from 'vue'
import type { UploadedFile } from '../types/index.ts'
import { useUiStore } from '../stores/ui'
import { useCanvasTransform } from '../composables/useCanvasTransform'
import { useWindowLevel } from '../composables/useWindowLevel'
import { useMouseManager } from '../composables/useMouseManager'
import { useRuler } from '../composables/useRuler.ts'
import type { MouseTool } from '../stores/ui'

type ImageSource = ArrayBuffer | string

const uiStore = useUiStore()

const props = defineProps<{
  activeTool: MouseTool
  currentFile: UploadedFile | null
  currentDicomFrame: number
  isShowingResultImage: boolean
  currentFileType: 'image' | 'dicom' | null
  currentFileDisplayIndex: number
  totalUploadedFiles: number
  totalDicomFrames: number
}>()

const emit = defineEmits<{ (e: 'prev-file'): void; (e: 'next-file'): void }>()

// ===== Refs / States
const rootRef = ref<HTMLDivElement | null>(null)
const imageCanvas = ref<HTMLCanvasElement | null>(null)
const currentImage = ref<HTMLImageElement | null>(null)

const canvasW = ref(0)
const canvasH = ref(0)
const displayW = ref(0)
const displayH = ref(0)

const activeToolRef = computed<MouseTool>(() => props.activeTool ?? 'none')
const isRulerActive = computed(() => activeToolRef.value === 'ruler')

// ===== VOI / Transform
const { windowState, setOriginalPixelData, adjust, resetWindowLevel } = useWindowLevel(imageCanvas)
const { canvasStyle, pan, zoom, resetTransform } = useCanvasTransform()

// ===== 좌표 변환: 화면(mouse) → 이미지 픽셀
const toImagePoint = (e: MouseEvent) => {
  const cvs = imageCanvas.value!
  const r = cvs.getBoundingClientRect() // transform 반영된 실제 화면 박스
  const xOnCanvasCss = e.clientX - r.left
  const yOnCanvasCss = e.clientY - r.top
  const sx = cvs.width / r.width
  const sy = cvs.height / r.height
  return { x: xOnCanvasCss * sx, y: yOnCanvasCss * sy }
}

// 굵기/폰트 화면 고정
const pxPerImgUnit = computed(() =>
  canvasW.value > 0 && displayW.value > 0 ? displayW.value / canvasW.value : 1
)
const desiredStrokeCssPx = 2.5
const desiredFontCssPx = 20
const strokeWidth = computed(() => Math.max(2, Math.round(desiredStrokeCssPx / (pxPerImgUnit.value || 1))))
const fontSize = computed(() => Math.max(18, Math.round(desiredFontCssPx / (pxPerImgUnit.value || 1))))
const textOutline = computed(() => Math.max(1, Math.round(fontSize.value * 0.08)))

// 룰러
const spacing = computed(() => props.currentFile?.dicomMeta?.spacing ?? { row: 1, col: 1, unit: 'px' as const })
const ruler = useRuler({ toImagePoint, getSpacing: () => spacing.value })

const { handleMouseDown, handleMouseMove, handleMouseUp, handleMouseLeave, handleContextMenu } = useMouseManager({
  canvasRef: imageCanvas,
  activeTool: activeToolRef,
  transform: { pan, zoom, windowLevel: adjust },
  ruler: {
    onMouseDown: ruler.onMouseDown,
    onMouseMove: ruler.onMouseMove,
    onMouseUp: ruler.onMouseUp,
    clear: ruler.clear,
  },
})

// ===== 그리기
const draw = () => {
  if (!imageCanvas.value || !currentImage.value) return
  const ctx = imageCanvas.value.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, imageCanvas.value.width, imageCanvas.value.height)
  ctx.drawImage(currentImage.value, 0, 0, currentImage.value.naturalWidth, currentImage.value.naturalHeight)
}

// ===== 루트 컨테이너 크기 → 표시 크기 계산
const computeDisplaySize = (imgW: number, imgH: number) => {
  const root = rootRef.value
  if (!root) {
    displayW.value = imgW
    displayH.value = imgH
    return
  }
  const cw = root.clientWidth
  const ch = root.clientHeight
  const aspect = imgW / imgH

  let w = cw
  let h = cw / aspect
  if (h > ch) {
    h = ch
    w = ch * aspect
  }
  displayW.value = w
  displayH.value = h
}

// ===== 이미지 파일 로드
const loadImageFile = async (source: ImageSource, mime?: string) => {
  await nextTick()
  if (!imageCanvas.value) throw new Error('Canvas not available')

  return new Promise<void>((resolve, reject) => {
    const img = new Image()
    let objectUrl: string | null = null

    if (typeof source === 'string') {
      img.crossOrigin = 'anonymous'
      img.src = source
    } else {
      const blob = new Blob([source], { type: mime || 'image/png' })
      objectUrl = URL.createObjectURL(blob)
      img.src = objectUrl
    }

    img.onload = () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
        objectUrl = null
      }

      currentImage.value = img

      const canvas = imageCanvas.value!
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      canvasW.value = canvas.width
      canvasH.value = canvas.height

      computeDisplaySize(canvas.width, canvas.height)
      draw()
      setOriginalPixelData()
      resetWindowLevel()
      resetTransform()
      resolve()
    }
    img.onerror = (err) => reject(err)
  })
}

// ===== DICOM 프레임 렌더
const renderDicomFrame = (frameIndex: number) => {
  if (!imageCanvas.value) return
  const frames = props.currentFile?.dicomImageFrames
  if (!frames || frames.length <= frameIndex) return

  const frameData = frames[frameIndex]
  const ctx = imageCanvas.value.getContext('2d')
  if (!ctx) return

  const canvas = imageCanvas.value
  canvas.width = frameData.width
  canvas.height = frameData.height
  canvasW.value = canvas.width
  canvasH.value = canvas.height

  computeDisplaySize(canvas.width, canvas.height)

  ctx.putImageData(frameData, 0, 0)
  setOriginalPixelData()
  resetWindowLevel()
  resetTransform()
}

// ===== 유틸
const onResetClick = () => {
  resetTransform()
  resetWindowLevel()
  ruler.clear()
}

// 측정 목록(그대로 ref 사용: 반응성 안전)
const measurements = ruler.measurements

// 삭제 메뉴 (우클릭)
const contentRef = ref<HTMLDivElement | null>(null)
const deleteMenu = ref<{ show: boolean; x: number; y: number; index: number }>({ show: false, x: 0, y: 0, index: -1 })
const openDeleteMenu = (i: number, e: MouseEvent) => {
  deleteMenu.value = {
    show: true,
    x: e.clientX, // viewport 좌표
    y: e.clientY,
    index: i,
  }
}


const deleteSelected = () => {
  if (deleteMenu.value.index >= 0) ruler.removeAt(deleteMenu.value.index)
  deleteMenu.value.show = false
}

// 도형 이동 (좌클릭)
let moving = false
const onMeasureMouseDown = (i: number, mode: 'segment' | 'start' | 'end', e: MouseEvent) => {
  if (e.button !== 0) return
  ruler.beginMove(i, mode, e)
  moving = true
  document.body.style.cursor = 'grabbing'

  const move = (ev: MouseEvent) => {
    if (moving) ruler.moveDrag(ev)
  }
  const up = () => {
    moving = false
    ruler.endMove()
    document.body.style.cursor = ''
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)

  e.preventDefault()
  e.stopPropagation()
}

// 히트 에어리어(이미지 좌표계)
const hitWidth = computed(() => {
  const cssMin = 12 // 화면 최소 12px
  const pxUnit = pxPerImgUnit.value || 1
  return Math.max(strokeWidth.value * 4, Math.round(cssMin / pxUnit))
})
const endpointVisR = computed(() => Math.max(strokeWidth.value * 1.5, 3))
const endpointHitR = computed(() => Math.max(endpointVisR.value * 2, Math.round(10 / (pxPerImgUnit.value || 1))))

defineExpose<{ onResetClick: () => void }>({ onResetClick })

// ===== Watchers
watch(() => uiStore.resetTick, onResetClick)

const isMounted = ref(false)

watch(
  () => props.currentFile,
  (newFile) => {
    if (!isMounted.value) return
    if (newFile) {
      if (newFile.type === 'image') {
        const source =
          props.isShowingResultImage && newFile.result?.resultImageUrl ? newFile.result.resultImageUrl : newFile.data
        loadImageFile(source, newFile.info.type)
      } else if (newFile.type === 'dicom') {
        renderDicomFrame(props.currentDicomFrame)
      }
    } else {
      const canvas = imageCanvas.value
      canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
    }
  },
  { deep: true }
)

watch(() => props.isShowingResultImage, (isResultView) => {
  const file = props.currentFile
  if (file && file.type === 'image') {
    const source = isResultView && file.result?.resultImageUrl ? file.result.resultImageUrl : file.data
    loadImageFile(source, file.info.type)
  }
})

watch(() => props.currentDicomFrame, (newFrame) => {
  if (props.currentFileType === 'dicom' && props.currentFile?.dicomImageFrames) renderDicomFrame(newFrame)
})

onMounted(() => {
  isMounted.value = true
  if (props.currentFile) {
    if (props.currentFile.type === 'image') {
      const source =
        props.isShowingResultImage && props.currentFile.result?.resultImageUrl
          ? props.currentFile.result.resultImageUrl
          : props.currentFile.data
      loadImageFile(source, props.currentFile.info.type)
    } else if (props.currentFile.type === 'dicom') {
      renderDicomFrame(props.currentDicomFrame)
    }
  }
})
</script>

<template>
  <div
    ref="rootRef"
    class="viewer-main-area"
    @mousedown="handleMouseDown"
    @mousemove="handleMouseMove"
    @mouseup="handleMouseUp"
    @mouseleave="handleMouseLeave"
    @contextmenu.prevent="handleContextMenu"
  >
    <!-- 확대/이동 transform은 stage에만 적용: canvas & svg 동기 이동 -->
    <div class="stage" :style="canvasStyle">
      <div class="content" ref="contentRef" :style="{ width: displayW + 'px', height: displayH + 'px' }">
        <canvas ref="imageCanvas" class="image-canvas"></canvas>

        <svg
          v-if="canvasW && canvasH"
          class="ruler-overlay"
          :class="{ 'pe-none': !isRulerActive }"
          :viewBox="`0 0 ${canvasW} ${canvasH}`"
          preserveAspectRatio="none"
        >
          <!-- 임시선 + 실시간 라벨 -->
          <template v-if="ruler.start?.value && ruler.end?.value">
            <line
              :x1="ruler.start.value.x"
              :y1="ruler.start.value.y"
              :x2="ruler.end.value.x"
              :y2="ruler.end.value.y"
              stroke="deepskyblue"
              :stroke-width="strokeWidth"
              stroke-linecap="round"
              stroke-linejoin="round"
              pointer-events="none"
            />
            <text
              :x="(ruler.start.value.x + ruler.end.value.x) / 2 + 6"
              :y="(ruler.start.value.y + ruler.end.value.y) / 2 - 6"
              :font-size="fontSize"
              fill="orange"
              stroke="black"
              :stroke-width="textOutline"
              style="paint-order: stroke"
              pointer-events="none"
            >
              {{ ruler.formatDual(ruler.tempLengthPx.value, ruler.tempLengthMm.value) }}
            </text>
          </template>

          <!-- 확정된 측정들 -->
          <g v-for="(m, i) in measurements" :key="i">
            <!-- 보이는 선 -->
            <line
              :x1="m.start.x"
              :y1="m.start.y"
              :x2="m.end.x"
              :y2="m.end.y"
              stroke="orange"
              :stroke-width="strokeWidth"
              stroke-linecap="round"
              stroke-linejoin="round"
              pointer-events="none"
            />
            <!-- 히트 전용 선 (투명, 굵게) -->
            <line
              v-if="isRulerActive"
              :x1="m.start.x"
              :y1="m.start.y"
              :x2="m.end.x"
              :y2="m.end.y"
              stroke="transparent"
              :stroke-width="hitWidth"
              pointer-events="stroke"
              @mousedown.stop.prevent="onMeasureMouseDown(i, 'segment', $event)"
              @contextmenu.stop.prevent="openDeleteMenu(i, $event)"
            />
            <!-- 보이는 엔드포인트 -->
            <circle :cx="m.start.x" :cy="m.start.y" :r="endpointVisR" fill="orange" pointer-events="none" />
            <circle :cx="m.end.x" :cy="m.end.y" :r="endpointVisR" fill="orange" pointer-events="none" />
            <!-- 히트 전용 엔드포인트 -->
            <circle
              v-if="isRulerActive"
              :cx="m.start.x"
              :cy="m.start.y"
              :r="endpointHitR"
              fill="transparent"
              pointer-events="all"
              @mousedown.stop.prevent="onMeasureMouseDown(i, 'start', $event)"
              @contextmenu.stop.prevent="openDeleteMenu(i, $event)"
            />
            <circle
              v-if="isRulerActive"
              :cx="m.end.x"
              :cy="m.end.y"
              :r="endpointHitR"
              fill="transparent"
              pointer-events="all"
              @mousedown.stop.prevent="onMeasureMouseDown(i, 'end', $event)"
              @contextmenu.stop.prevent="openDeleteMenu(i, $event)"
            />
            <!-- 라벨 -->
            <text
              :x="(m.start.x + m.end.x) / 2 + 6"
              :y="(m.start.y + m.end.y) / 2 - 6"
              :font-size="fontSize"
              fill="orange"
              stroke="black"
              :stroke-width="textOutline"
              style="paint-order: stroke"
              pointer-events="none"
            >
              {{ ruler.formatDual(m.lengthPx, m.lengthMm) }}
            </text>
          </g>
        </svg>


      </div>
    </div>
          <!-- 삭제 버튼 (SVG 바깥 UI 레이어) -->
        <div class="ui-layer" data-ui="1">
<button
  v-if="deleteMenu.show"
  class="delete-pop"
  :style="{ left: deleteMenu.x + 'px', top: deleteMenu.y + 'px' }"
  @click.stop.prevent="deleteSelected"
>
  삭제
</button>
        </div>

    <!-- HUD -->
    <div class="voi-hud">
      W: {{ Math.round(windowState.width) }} &nbsp;&nbsp;L: {{ Math.round(windowState.center) }}
    </div>

    <!-- 내비게이션 -->
    <div v-if="props.currentFile" class="dicom-nav-overlay">
      <button @click="emit('prev-file')" :disabled="props.currentFileDisplayIndex === 1 && props.currentDicomFrame === 0" class="nav-button">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
          <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" />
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
          <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z" />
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

/* 확대/이동은 stage에 적용 */
.stage {
  position: absolute;
  inset: 0;
  transform-origin: 0 0;
  display: grid;
  place-items: center;
}

/* 표시 크기 그 자체 */
.content {
  position: relative;
}

/* 두 레이어를 같은 원점(0,0)에 겹치기 */
.image-canvas,
.ruler-overlay {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  display: block;
}

.ruler-overlay {
  pointer-events: auto;
  overflow: visible; /* 이미지 밖으로도 보이게 */
  z-index: 2;
}

.pe-none {
  pointer-events: none;
}

.delete-pop {
  position: fixed;   /* 이미지 zoom/pan과 무관하게 */
  transform: translate(-50%, -100%); /* 포인터 바로 위 */
  padding: 6px 10px;
  font-size: 12px;
  border: none;
  border-radius: 8px;
  background: #ff5959;
  color: #fff;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0,0,0,.35);
  z-index: 9999;     /* 항상 최상단 */
}

.delete-pop:hover {
  filter: brightness(1.05);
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
  color: #ff4500;
}

.voi-hud {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 2px 6px;
  font: 30px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: #eee;
  background: rgba(0, 0, 0, 0.45);
  border-radius: 4px;
  user-select: none;
  pointer-events: none;
  letter-spacing: 0.2px;
}

/* UI 레이어: SVG 위에 배치 */
.ui-layer {
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none; /* 기본은 통과 */
}
.ui-layer .delete-pop {
  pointer-events: auto; /* 버튼만 클릭 가능 */
}
</style>
