import { ref, computed } from 'vue';
import type { Ref } from 'vue';

export function useCanvasTransform() {
  const transformState = ref({
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });

  const canvasStyle = computed(() => ({
    transform: `translate(${transformState.value.offsetX}px, ${transformState.value.offsetY}px) scale(${transformState.value.scale})`,
    transformOrigin: '0 0',
  }));

  const pan = (dx: number, dy: number) => {
    transformState.value.offsetX += dx;
    transformState.value.offsetY += dy;
  };

  /**
   * 특정 지점을 중심으로 캔버스를 확대/축소합니다.
   * @param delta - 확대/축소 비율 (1보다 크면 확대, 1보다 작으면 축소)
   * @param mouseX - 확대/축소의 중심이 될 마우스 x 좌표
   * @param mouseY - 확대/축소의 중심이 될 마우스 y 좌표
   */
  const zoom = (delta: number, mouseX: number, mouseY: number) => {
    const pointX = (mouseX - transformState.value.offsetX) / transformState.value.scale;
    const pointY = (mouseY - transformState.value.offsetY) / transformState.value.scale;
    const newScale = transformState.value.scale * delta;

    transformState.value.offsetX = mouseX - pointX * newScale;
    transformState.value.offsetY = mouseY - pointY * newScale;
    transformState.value.scale = newScale;
  };

  /**
   * 캔버스의 위치와 스케일을 초기 상태로 되돌립니다.
   */
  const resetTransform = () => {
    transformState.value.scale = 1;
    transformState.value.offsetX = 0;
    transformState.value.offsetY = 0;
  };

  return {
    transformState,
    canvasStyle,
    pan,
    zoom,
    resetTransform,
  };
}