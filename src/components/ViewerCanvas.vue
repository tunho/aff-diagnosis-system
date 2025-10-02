<script setup lang="ts">
import { ref, onMounted, watch, nextTick, computed, onBeforeUnmount } from 'vue'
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

const rootRef = ref<HTMLDivElement | null>(null) // 메인 영역 컨테이너
const imageCanvas = ref<HTMLCanvasElement | null>(null) // 실제 픽셀을 그리는 캔버스
const canvasW = ref(0) // 캔버스 내부 픽셀 크기
const canvasH = ref(0)
const displayW = ref(0) // 화면에서 보여지는 css 크기 -> 내부 픽셀과 화면 픽셀을 분리해서 정확한 계산
const displayH = ref(0)
const activeToolRef = computed<MouseTool>(() => props.activeTool ?? 'none') 
const isRulerActive = computed(() => activeToolRef.value === 'ruler')
const { windowState, setOriginalPixelData, adjust, resetWindowLevel } = useWindowLevel(imageCanvas) // setoriginal... 현 캔버스 원본 픽셀 버퍼를 내부에 저장, adjust 윈도우 라벨 조 함수
const { canvasStyle, pan, zoom, resetTransform } = useCanvasTransform()  // canvasstyle -> transform 적용된 스타일



// ===== 좌표 변환: 화면(mouse) → 이미지 픽셀

// ruler 기능을 위해서 사용
const toImagePoint = (e: MouseEvent) => {
  const cvs = imageCanvas.value!
  const r = cvs.getBoundingClientRect() // transform 반영된 실제 화면 박스 css 결과까지 반영
  const xOnCanvasCss = e.clientX - r.left // e,clientx -> 브라우저 뷰포트 기준의 마우스 좌표. r.left,r.top-> canvas 사각형의 좌상단 좌표  ->  마우스 클릭 지점이 캔버스 한에서 얼마나 떨어저있는 지 확인
  const yOnCanvasCss = e.clientY - r.top
  const sx = cvs.width / r.width // 캔버스 내부의 실제 픽셀 크기(논리적 해상도) 비율을 구해서 실제 캔버스 픽셀 좌표 변환 스케일 계산 
  const sy = cvs.height / r.height 
  return { x: xOnCanvasCss * sx, y: yOnCanvasCss * sy } // 스케일을 곱해서 실제 좌표로 변환
}

// ruler 굵기/폰트 화면 고정
const pxPerImgUnit = computed(() =>
  canvasW.value > 0 && displayW.value > 0 ? displayW.value / canvasW.value : 1
)
const desiredStrokeCssPx = 2.5 // 원하는 선 두깨
const desiredFontCssPx = 20 // 원하는 px 글자
const strokeWidth = computed(() => Math.max(2, Math.round(desiredStrokeCssPx / (pxPerImgUnit.value || 1))))
const fontSize = computed(() => Math.max(18, Math.round(desiredFontCssPx / (pxPerImgUnit.value || 1))))
const textOutline = computed(() => Math.max(1, Math.round(fontSize.value * 0.08)))

// 룰러
const spacing = computed(() => props.currentFile?.dicomMeta?.spacing ?? { row: 1, col: 1, unit: 'px' as const })  // dicom 픽셀 정보 가지고 오기(픽셀 당 실제 길이)


const makeKey = (f: UploadedFile | null, frame: number, index: number) => {
  if (!f) return null
  const id = (f as any).id ?? (f as any).uid ?? f.info?.name ?? String(index)
  return f.type === 'dicom' ? `${id}#${frame}` : id
}
const rulerKeyRef = computed(() =>
  makeKey(props.currentFile, props.currentDicomFrame, props.currentFileDisplayIndex)
)

const ruler = useRuler({ toImagePoint, getSpacing: () => spacing.value, keyRef: rulerKeyRef })

const { handleMouseDown, handleMouseMove, handleMouseUp, handleMouseLeave, handleContextMenu } = useMouseManager({
  canvasRef: imageCanvas,
  activeTool: activeToolRef,
  transform: { pan, zoom, windowLevel: adjust },
  ruler: {
    onMouseDown: ruler.onMouseDown,
    onMouseMove: ruler.onMouseMove,
    onMouseUp: onRulerMouseUp,   // ← 여기만 원래 ruler.onMouseUp 대신 래퍼로!
    clear: ruler.clear,
  },
})



// ===== 루트 컨테이너 크기 → 표시 크기 계산
const computeDisplaySize = (imgW: number, imgH: number) => {
  const root = rootRef.value
  if (!root) {
    displayW.value = imgW
    displayH.value = imgH
    return
  } // 캔버스 없으면 원본 그대로 -> 화면이 꽉 안참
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


let showSeq = 0; // 최신 요청 식별 토큰

const defer = (cb: () => void) => setTimeout(cb, 0);

// ── 새로 추가: source → ImageBitmap 로더 (가능하면 fetch+createImageBitmap)
const loadBitmapFromSource = async (source: ImageSource, mime?: string): Promise<ImageBitmap> => {
  if (typeof source !== 'string') {
    const blob = new Blob([source], { type: mime || 'image/png' });
    return await createImageBitmap(blob);
  }

  // URL / dataURL
  // 교차 출처도 CORS 허용이면 fetch 경유가 빠르고 안정적
  try {
    const res = await fetch(source, { mode: 'cors', cache: 'force-cache' });
    const blob = await res.blob();
    return await createImageBitmap(blob);
  } catch {
    // fetch 실패 시 Image() + decode로 폴백
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.src = source;
    await img.decode();
    return await createImageBitmap(img); // 브라우저가 허용하면 바로 bitmap 변환
  }
};

// ── 새로 추가: 비트맵을 메인 캔버스로 “한 번에” 스왑
const swapToBitmap = (bmp: ImageBitmap, seq: number) => {
  if (!imageCanvas.value) return;
  if (seq !== showSeq) return; // 최신 요청이 아니면 취소

  const canvas = imageCanvas.value;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = bmp.width;
  const h = bmp.height;

  // 캔버스 내부 해상도 & SVG viewBox 동기화
  canvas.width = w;
  canvas.height = h;
  canvasW.value = w;
  canvasH.value = h;

  // 표시 크기 계산 (부드러운 레이아웃 우선)
  computeDisplaySize(w, h);

  // 실제 그리기 (한 번의 draw로 스왑)
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0);

  // 무거운 초기화는 다음 틱으로 미뤄서 프레임 드랍 방지
  defer(() => {
    if (seq !== showSeq) return;
    setOriginalPixelData();
    resetWindowLevel();
    resetTransform();
  });

  // 리소스 해제
  bmp.close();
};


// ===== 이미지 파일 로드
// ===== 이미지 파일 로드 (새 알고리즘)
const loadImageFile = async (source: ImageSource, mime?: string) => {
  await nextTick();
  if (!imageCanvas.value) throw new Error('Canvas not available');

  const seq = ++showSeq; // 이번 요청 토큰
  const bmp = await loadBitmapFromSource(source, mime);
  swapToBitmap(bmp, seq);
};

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
  ruler.clearForCurrentKey() // 캐시까지 깔끔히 초기화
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

// 도형 관리 
const hoveredIndex = ref<number | null>(null)
const hoveredEnd   = ref<'start'|'end'|null>(null)

const isHovered = (i: number, end: 'start' | 'end') =>
  hoveredIndex.value === i && hoveredEnd.value === end

const onKeyDown = (e: KeyboardEvent) => {
  if ((e.key === 'Backspace' || e.key === 'Delete') && hoveredIndex.value !== null) {
    ruler.removeAt(hoveredIndex.value)
    hoveredIndex.value = null
    e.preventDefault()
  }
}
// 선 끝점 기준으로 일정 거리 떨어진 좌표 계산
const getLabelPosition = (m: { start:{x:number,y:number}, end:{x:number,y:number} }, dist = 14) => {
  const dx = m.end.x - m.start.x
  const dy = m.end.y - m.start.y
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len

  // 1) 선의 "끝나는 방향"으로 dist만큼 전진
  let lx = m.end.x + ux * dist
  let ly = m.end.y + uy * dist

  // 2) 각도에 따라 텍스트 정렬(좌/우/위/아래) 지정
  const rad = Math.atan2(dy, dx)
  const deg = (rad * 180) / Math.PI

  const right = deg > -45 && deg <= 45
  const left  = deg > 135 || deg <= -135
  const up    = deg <= -45 && deg > -135
  const down  = deg > 45 && deg <= 135

  // 수평 정렬: 왼쪽으로 뻗을 땐 'end', 오른쪽은 'start'
  const anchor = right ? 'start' : left ? 'end' : 'middle'
  // 수직 정렬: 위로 뻗으면 baseline 기준, 아래로 뻗으면 hanging
  const baseline = up ? 'baseline' : down ? 'hanging' : 'middle'

  return { lx, ly, anchor, baseline }
}
// 방금 추가된 측정이 너무 짧으면 즉시 취소(삭제)
const minCssLen = 5
const minLenPx = computed(() => Math.max(3, Math.round(minCssLen / (pxPerImgUnit.value || 1))))

function onRulerMouseUp(e: MouseEvent): void {
  const before = measurements.value.length
  ruler.onMouseUp(e)                              // 원래 확정
  const after = measurements.value.length
  if (after > before) {
    const idx = after - 1
    const m = measurements.value[idx]
    const lenPx = Math.hypot(m.end.x - m.start.x, m.end.y - m.start.y)
    if (lenPx < minLenPx.value) {
      ruler.removeAt(idx)                         // 임계값 미만 → 즉시 취소
    }
  }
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
  () => {
    if (!isMounted.value) return;
    const f = props.currentFile;
    if (!f) return;

    if (f.type === 'image') {
      const src = props.isShowingResultImage && f.result?.resultImageUrl
        ? f.result.resultImageUrl
        : f.data;
      loadImageFile(src, f.info.type);
    } else {
      renderDicomFrame(props.currentDicomFrame); // DICOM은 기존대로 (이미 부드럽다 했음)
    }
  }
);

watch(() => props.isShowingResultImage, (isResultView) => {
  const file = props.currentFile
  if (file && file.type === 'image') {
    const source = isResultView && file.result?.resultImageUrl ? file.result.resultImageUrl : file.data
    loadImageFile(source, file.info.type)
  }
})

watch(() => props.currentDicomFrame, (newFrame) => {
  if (props.currentFileType === 'dicom' && props.currentFile?.dicomImageFrames){ 

  renderDicomFrame(newFrame)}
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

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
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
  <!-- 화살표 정의 (임시선에서만 사용) -->
  <defs>
    <marker
      id="arrow"
      markerWidth="7"
      markerHeight="7"
      refX="4"
      refY="3.5"
      orient="auto"
      markerUnits="strokeWidth"
    >
      <path d="M0,0 L0,7 L5,3.5 z" fill="deepskyblue" />
    </marker>
  </defs>

  <!-- 임시선 + 실시간 라벨 -->
  <template
  v-if="ruler.start?.value && ruler.end?.value "
>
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
      marker-end="url(#arrow)"  
    />
<text
  v-if="ruler.start?.value && ruler.end?.value && ruler.tempLengthPx.value > 0"
  :x="getLabelPosition({ start: ruler.start.value, end: ruler.end.value }).lx"
  :y="getLabelPosition({ start: ruler.start.value, end: ruler.end.value }).ly"
  :text-anchor="getLabelPosition({ start: ruler.start.value, end: ruler.end.value }).anchor"
  :dominant-baseline="getLabelPosition({ start: ruler.start.value, end: ruler.end.value }).baseline"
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

  <!-- 확정된 ruler 측정치 -->
<template v-for="(m, i) in measurements" :key="i">
  <g v-if="m.lengthPx >= minLenPx">
      <!-- 보이는 선 (화살표 ❌) -->
      <line
        :x1="m.start.x"
        :y1="m.start.y"
        :x2="m.end.x"
        :y2="m.end.y"
        :stroke="hoveredIndex === i ? 'white' : 'orange'"
        :stroke-width="strokeWidth"
        stroke-linecap="round"
        stroke-linejoin="round"
        pointer-events="none"
      />

      <!-- 히트 전용 선 (hover/drag/삭제용) -->
      <line
        v-if="isRulerActive"
        :x1="m.start.x"
        :y1="m.start.y"
        :x2="m.end.x"
        :y2="m.end.y"
        stroke="transparent"
        :stroke-width="hitWidth"
        pointer-events="stroke"
        @mouseenter="hoveredIndex = i"
        @mouseleave="hoveredIndex = null"
        @mousedown.stop.prevent="onMeasureMouseDown(i, 'segment', $event)"
        @contextmenu.stop.prevent="openDeleteMenu(i, $event)"
      />

      <!-- 시작점: 히트 전용 원 -->
<circle
  v-if="isRulerActive"
  :cx="m.start.x"
  :cy="m.start.y"
  :r="endpointHitR"
  :fill="isHovered(i,'start') ? 'orange' : 'transparent'"
  :fill-opacity="isHovered(i,'start') ? 0.2 : 0"
  :stroke="isHovered(i,'start') ? 'white' : 'transparent'"
  :stroke-width="isHovered(i,'start') ? Math.max(1, strokeWidth/2) : 0"
  style="transition: fill-opacity 120ms, stroke-width 120ms"
  pointer-events="all"
  @mouseenter="hoveredIndex = i; hoveredEnd = 'start'"
  @mouseleave="hoveredIndex = null; hoveredEnd = null"
  @mousedown.stop.prevent="onMeasureMouseDown(i, 'start', $event)"
  @contextmenu.stop.prevent="openDeleteMenu(i, $event)"
/>

<!-- 끝점: 히트 전용 원 -->
<circle
  v-if="isRulerActive"
  :cx="m.end.x"
  :cy="m.end.y"
  :r="endpointHitR"
  :fill="isHovered(i,'end') ? 'orange' : 'transparent'"
  :fill-opacity="isHovered(i,'end') ? 0.2 : 0"
  :stroke="isHovered(i,'end') ? 'white' : 'transparent'"
  :stroke-width="isHovered(i,'end') ? Math.max(1, strokeWidth/2) : 0"
  style="transition: fill-opacity 120ms, stroke-width 120ms"
  pointer-events="all"
  @mouseenter="hoveredIndex = i; hoveredEnd = 'end'"
  @mouseleave="hoveredIndex = null; hoveredEnd = null"
  @mousedown.stop.prevent="onMeasureMouseDown(i, 'end', $event)"
  @contextmenu.stop.prevent="openDeleteMenu(i, $event)"
/>

      

      <!-- 라벨 -->
<text
  v-for="(m,i) in measurements" :key="'label-'+i"
  v-if="m.lengthPx > 0"
  :x="getLabelPosition(m).lx"
  :y="getLabelPosition(m).ly"
  :text-anchor="getLabelPosition(m).anchor"
  :dominant-baseline="getLabelPosition(m).baseline"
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
  </template>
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
