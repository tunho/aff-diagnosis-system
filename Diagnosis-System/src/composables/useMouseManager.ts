// composables/useMouseManager.ts
import { ref, type Ref } from 'vue'
import type { MouseTool } from '../stores/ui'

type TransformFunctions = {
  pan: (dx: number, dy: number) => void
  zoom: (delta: number, mouseX: number, mouseY: number) => void
  windowLevel?: (dx: number, dy: number) => void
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
    /** 🔑 우리가 '새 선 그리기'를 시작했는지(= 이 매니저가 드로잉 owner인지) */
    isRulerDrawingOwner: false,
  })

  const toolNow = () => activeTool.value

  const addWinUp = () => window.addEventListener('mouseup', handleMouseUp, { passive: false })
  const rmWinUp  = () => window.removeEventListener('mouseup', handleMouseUp)

   const isUiTarget = (t: EventTarget | null) => {
    const el = t as HTMLElement | null
    return !!el && (el.closest('[data-ui="1"]') || el.closest('.ui-layer'))
  }

  const handleMouseDown = (e: MouseEvent) => {
    if (isUiTarget(e.target)) return; // ✅ 추가: UI 클릭이면 아무 것도 안 함
    const tool = toolNow()

    // Ruler: 새 선 그리기 시작(좌클릭)일 때만 드로잉 owner가 됨
    if (tool === 'ruler' && ruler && e.button === 0) {
      state.value.isLeftDragging = true
      state.value.lastX = e.clientX
      state.value.lastY = e.clientY
      state.value.isRulerDrawingOwner = true   // 🔑 여기!
      ruler.onMouseDown(e)
      e.preventDefault(); e.stopPropagation()
      addWinUp()
      return
    }

    if (e.button === 0) {
      e.preventDefault()
      state.value.isLeftDragging = true
      state.value.lastX = e.clientX
      state.value.lastY = e.clientY
      addWinUp()
    } else if (e.button === 2) {
      e.preventDefault()
      state.value.isRightDragging = true
      state.value.lastX = e.clientX       // ⬅ lastX도 세팅
      state.value.lastY = e.clientY
      addWinUp()
    }
  }

  const handleMouseMove = (e: MouseEvent) => {
    const tool = toolNow()

    // Ruler 드로잉 중(이 매니저가 시작한 경우)에만 임시선 업데이트
    if (tool === 'ruler' && ruler && state.value.isLeftDragging && state.value.isRulerDrawingOwner) {
      ruler.onMouseMove(e)
      e.preventDefault(); e.stopPropagation()
      return
    }

    if (!state.value.isLeftDragging && !state.value.isRightDragging) return

    const dx = e.clientX - state.value.lastX
    const dy = e.clientY - state.value.lastY

    if (state.value.isLeftDragging) {
      switch (tool) {
        case 'pan':
          transform.pan(dx, dy)
          break
        case 'window-level':
          transform.windowLevel?.(dx, dy)
          break
        case 'zoom':
          if (canvasRef.value) {
            const rect = canvasRef.value.getBoundingClientRect()
            const delta = 1 + dy * 0.002
            const mx = e.clientX - rect.left
            const my = e.clientY - rect.top
            transform.zoom(delta, mx, my)
          }
          break
        default:
          break
      }
    }

    if (state.value.isRightDragging && canvasRef.value) {
      const rect = canvasRef.value.getBoundingClientRect()
      const delta = 1 + dy * 0.002
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top
      transform.zoom(delta, mx, my)
    }

    state.value.lastX = e.clientX
    state.value.lastY = e.clientY
  }

  const handleMouseUp = (e: MouseEvent) => {
    const tool = toolNow()

    // 🔒 새 선을 우리가 그리던 경우에만 확정(finalize)
    if (tool === 'ruler' && ruler && state.value.isRulerDrawingOwner) {
      ruler.onMouseUp(e)
      e.preventDefault(); e.stopPropagation()
    }

    state.value.isLeftDragging = false
    state.value.isRightDragging = false
    state.value.isRulerDrawingOwner = false
    rmWinUp()
  }

  const handleMouseLeave = () => {
    // 밖으로 나가면, 우리가 그리던 경우에만 마무리
    if (ruler && state.value.isRulerDrawingOwner) {
      // mouseup 이벤트와 동일 처리
      ruler.onMouseUp(new MouseEvent('mouseup'))
    }
    state.value.isLeftDragging = false
    state.value.isRightDragging = false
    state.value.isRulerDrawingOwner = false
    rmWinUp()
  }

  const handleContextMenu = (e: Event) => {
    e.preventDefault()
  }

  return { handleMouseDown, handleMouseMove, handleMouseUp, handleMouseLeave, handleContextMenu }
}



