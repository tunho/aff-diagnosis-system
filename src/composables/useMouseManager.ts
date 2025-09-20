// composables/useMouseManager.ts
import { ref, type Ref } from 'vue'
import type { MouseTool } from '../stores/ui'  // 경로 확인

type TransformFunctions = {
  pan: (dx: number, dy: number) => void
  zoom: (delta: number, mouseX: number, mouseY: number) => void
  windowLevel?: (dx: number, dy: number) => void // 이름 통일
}

type RulerFunctions = {
  onMouseDown: (e: MouseEvent) => void
  onMouseMove: (e: MouseEvent) => void
  onMouseUp:   (e: MouseEvent) => void
  clear: () => void
}

type Args = {
  canvasRef: Ref<HTMLCanvasElement | null>
  activeTool: Ref<MouseTool>
  transform: TransformFunctions
  ruler?: RulerFunctions
}

export const useMouseManager = ({ canvasRef, activeTool, transform, ruler }: Args)=> {
  const state = ref({
    isLeftDragging: false,
    isRightDragging: false,
    lastX: 0,
    lastY: 0,
  })

  const toolNow = () => activeTool.value

  const handleMouseDown = (e: MouseEvent) => {
    const tool = toolNow()

    // 룰러: 좌클릭만 시작
if (tool === 'ruler' && ruler && e.button === 0) {
  state.value.isLeftDragging = true;           // ✅ 중요
  state.value.lastX = e.clientX;
  state.value.lastY = e.clientY;
  ruler.onMouseDown(e);
  e.preventDefault(); e.stopPropagation();
  window.addEventListener('mouseup', handleMouseUp);
  return;
}
    if (e.button === 0) {
      e.preventDefault()
      state.value.isLeftDragging = true
      state.value.lastX = e.clientX
      state.value.lastY = e.clientY
    } else if (e.button === 2) {
      e.preventDefault()
      state.value.isRightDragging = true
      state.value.lastY = e.clientY
    }

    window.addEventListener('mouseup', handleMouseUp)
  }

  const handleMouseMove = (e: MouseEvent) => {
    const tool = toolNow()

    // 룰러 드래그 중
if (tool === 'ruler' && ruler && (state.value.isLeftDragging)) {
  ruler.onMouseMove(e);
  e.preventDefault(); e.stopPropagation();
  return;
}

    if (!state.value.isLeftDragging && !state.value.isRightDragging) return

    const dx = e.clientX - state.value.lastX
    const dy = e.clientY - state.value.lastY

    // 좌클릭 드래그: 도구별
    if (state.value.isLeftDragging) {
      switch (tool) {
        case 'pan':
          transform.pan(dx, dy)
          break
        case 'window-level':
          transform.windowLevel?.(dx, dy)
          break
        case 'zoom':
          // 줌 도구 선택 시 좌클릭 드래그로 줌
          if (canvasRef.value) {
            const rect = canvasRef.value.getBoundingClientRect()
            const delta = 1 + dy * 0.005
            const mx = e.clientX - rect.left
            const my = e.clientY - rect.top
            transform.zoom(delta, mx, my)
          }
          break
        default:
          // 다른 툴은 좌클릭 드래그에서 아무것도 안 함
          break
      }
    }

    // 우클릭 드래그: 공통 줌
    if (state.value.isRightDragging && canvasRef.value) {
      const rect = canvasRef.value.getBoundingClientRect()
      const delta = 1 + dy * 0.005
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      transform.zoom(delta, mx, my)
    }

    state.value.lastX = e.clientX
    state.value.lastY = e.clientY
  }
const handleMouseUp = (e: MouseEvent) => {
  const tool = toolNow();

  if (tool === 'ruler' && ruler) {             // ✅ 플래그 체크 제거
    ruler.onMouseUp(e);
    e.preventDefault(); e.stopPropagation();
  }

  state.value.isLeftDragging = false;
  state.value.isRightDragging = false;
  window.removeEventListener('mouseup', handleMouseUp);
};

  const handleMouseLeave = () => {
    state.value.isLeftDragging = false
    state.value.isRightDragging = false
    window.removeEventListener('mouseup', handleMouseUp)
  }

  const handleContextMenu = (e: Event) => {
    e.preventDefault()
  }

  return { handleMouseDown, handleMouseMove, handleMouseUp, handleMouseLeave, handleContextMenu }
}
