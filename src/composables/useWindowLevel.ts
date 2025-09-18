import { ref } from 'vue';
import type { Ref } from 'vue';

export const useWindowLevel = (canvasRef: Ref<HTMLCanvasElement | null>) => {
  const windowState = ref({ center: 127, width: 255 });
  const originalPixelData = ref<ImageData | null>(null);

  // 캐시·재사용 리소스
  let ctx: CanvasRenderingContext2D | null = null;
  let outImageData: ImageData | null = null;
  let rafId: number | null = null;
  const lut = new Uint8ClampedArray(256);
  let lastCenter = -1, lastWidth = -1;

  const ensureCtx = () => {
    if (!canvasRef.value) return null;
    if (!ctx) {
      ctx = canvasRef.value.getContext('2d', { willReadFrequently: true, alpha: false }) as CanvasRenderingContext2D;
    }
    return ctx;
  };

  const recomputeLUT = () => {
    const c = windowState.value.center;
    const w = windowState.value.width;
    const lower = c - w / 2;
    const upper = c + w / 2;
    for (let i = 0; i < 256; i++) {
      let v = 0;
      if (i <= lower) v = 0;
      else if (i >= upper) v = 255;
      else v = ((i - lower) / w) * 255;
      lut[i] = v | 0;
    }
    lastCenter = c; lastWidth = w;
  };

  const render = () => {
    rafId = null;
    if (!canvasRef.value || !originalPixelData.value) return;
    const _ctx = ensureCtx(); if (!_ctx) return;

    // 출력 버퍼 1회만 생성/재사용
    if (!outImageData ||
        outImageData.width  !== originalPixelData.value.width ||
        outImageData.height !== originalPixelData.value.height) {
      outImageData = _ctx.createImageData(originalPixelData.value.width, originalPixelData.value.height);
      // 알파는 고정 255로 미리 채움
      const d = outImageData.data;
      for (let i = 3; i < d.length; i += 4) d[i] = 255;
    }

    // 파라미터 변경시에만 LUT 재계산
    if (windowState.value.center !== lastCenter || windowState.value.width !== lastWidth) {
      recomputeLUT();
    }

    // LUT 적용 (빠른 루프)
    const src = originalPixelData.value.data;
    const dst = outImageData.data;
    for (let i = 0; i < src.length; i += 4) {
      const v = lut[src[i]];
      dst[i] = v; dst[i + 1] = v; dst[i + 2] = v; // A는 이미 255
    }

    _ctx.putImageData(outImageData, 0, 0);
  };

  const schedule = () => {
    if (rafId == null) rafId = requestAnimationFrame(render);
  };

  /** 새 이미지/프레임을 그린 "직후"에 호출 */
  const setOriginalPixelData = () => {
    const _ctx = ensureCtx(); if (!_ctx || !canvasRef.value) return;
    originalPixelData.value = _ctx.getImageData(0, 0, canvasRef.value.width, canvasRef.value.height);
    outImageData = null; // 사이즈 바뀔 수 있으니 재할당 유도
    schedule();          // 한 프레임 안에 바로 렌더
  };

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  // 마우스 이동마다 무거운 렌더 즉시 호출 금지 → 값만 갱신하고 rAF로 스로틀
const adjust = (dx: number, dy: number) => {
  const S = 0.5; // 감도

  // 좌/우 → 대비(width): 왼쪽(음수 dx) ↑, 오른쪽(양수 dx) ↓
  windowState.value.width = clamp(windowState.value.width + dx * S, 1, 255);

  // 위/아래 → 밝기(center): 위(음수 dy) ↑, 아래(양수 dy) ↓
  windowState.value.center = clamp(windowState.value.center + dy * S, 0, 255);

  schedule(); // rAF로 렌더
};

  const reset = () => {
    windowState.value.center = 127;
    windowState.value.width  = 255;
    schedule();
  };

  return {  setOriginalPixelData, adjust, resetWindowLevel: reset };
};
