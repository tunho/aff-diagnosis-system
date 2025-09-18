// useMouseManager.ts
import { ref } from 'vue';
import type { Ref } from 'vue';

// Pan/Zoom에 더해 Window-Level 콜백을 옵션으로 받도록 확장
type TransformFunctions = {
  pan: (dx: number, dy: number) => void;
  zoom: (delta: number, mouseX: number, mouseY: number) => void;
  adjustWindowLevel?: (dx: number, dy: number) => void; // ← 추가
};

type UiStoreLike = { activeTool: string };

export const useMouseManager = (
  canvasRef: Ref<HTMLCanvasElement | null>,
  ui: UiStoreLike,                            // ← 두 번째 인자로 uiStore 주입
  transformFuncs: TransformFunctions
) => {
  const state = ref({
    isLeftDragging: false,
    isRightDragging: false,
    lastX: 0,
    lastY: 0,
  });

  const handleMouseDown = (e: MouseEvent) => {
    if (e.button === 0) {
      e.preventDefault();
      state.value.isLeftDragging = true;
      state.value.lastX = e.clientX;
      state.value.lastY = e.clientY;
    } else if (e.button === 2) {
      e.preventDefault();
      state.value.isRightDragging = true;
      state.value.lastY = e.clientY;
    }
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!state.value.isLeftDragging && !state.value.isRightDragging) return;

    const dx = e.clientX - state.value.lastX;
    const dy = e.clientY - state.value.lastY;

    if (state.value.isLeftDragging) {
      switch (ui.activeTool) {
        case 'pan':
          transformFuncs.pan(dx, dy);
          break;
        case 'window-level':
          // ← 좌클릭 드래그 시 WL 조절
          transformFuncs.adjustWindowLevel?.(dx, dy);
          break;
        case 'ruler' :
          /* */
          break
        case 'zoom' :
          state.value.isRightDragging = true;
          state.value.lastY = e.clientY;
          break
          
        default:
      }
    }

    if (state.value.isRightDragging) {
      // 우클릭 드래그로 zoom
      const zoomSensitivity = 0.005;
      const delta = 1 + dy * zoomSensitivity;
      const rect = canvasRef.value!.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      transformFuncs.zoom(delta, mouseX, mouseY);
    }

    state.value.lastX = e.clientX;
    state.value.lastY = e.clientY;
  };

  const handleMouseUp = () => {
    state.value.isLeftDragging = false;
    state.value.isRightDragging = false;
    window.removeEventListener('mouseup', handleMouseUp);
  };

  const handleMouseLeave = () => {
    state.value.isLeftDragging = false;
    state.value.isRightDragging = false;
  };

  const handleContextMenu = (e: Event) => {
    e.preventDefault();
  };

  return {
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleMouseLeave,
    handleContextMenu,
  };
};
