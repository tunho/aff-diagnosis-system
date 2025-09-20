// composables/useRuler.ts
import { ref, computed } from 'vue'

export type Point = { x: number; y: number }
export type Spacing = { row: number; col: number; unit: 'mm'|'px' }
export type Measurement = { start: Point; end: Point; lengthPx: number; lengthMm?: number }
export type DragHandle = 'segment' | 'start' | 'end'

type Options = {
  toImagePoint: (e: MouseEvent) => Point
  getSpacing: () => Spacing
}

export const useRuler = (opts: Options)=> {
  const measurements = ref<Measurement[]>([])
  const start = ref<Point|null>(null)
  const end   = ref<Point|null>(null)

  const tempLengthPx = computed(() => {
    if (!start.value || !end.value) return 0
    const dx = end.value.x - start.value.x
    const dy = end.value.y - start.value.y
    return Math.hypot(dx, dy)
  })
  const tempLengthMm = computed(() => {
    if (!start.value || !end.value) return 0
    const { row, col, unit } = opts.getSpacing()
    if (unit !== 'mm') return 0
    const dx = end.value.x - start.value.x
    const dy = end.value.y - start.value.y
    return Math.hypot(dx * col, dy * row)
  })

  const recalc = (i: number) => {
    const m = measurements.value[i]
    if (!m) return
    const dx = m.end.x - m.start.x
    const dy = m.end.y - m.start.y
    m.lengthPx = Math.hypot(dx, dy)
    const { row, col, unit } = opts.getSpacing()
    m.lengthMm = unit === 'mm' ? Math.hypot(dx * col, dy * row) : undefined
  }

  const format = (px: number, mm?: number) => {
    const { unit } = opts.getSpacing()
    return unit === 'mm' ? `${(mm ?? 0).toFixed(2)} mm` : `${px.toFixed(1)} px`
  }
  const formatDual = (px: number, mm?: number) => {
    const s = opts.getSpacing()
    return s.unit === 'mm' && typeof mm === 'number'
      ? `${mm.toFixed(2)} mm (${px.toFixed(1)} px)` : `${px.toFixed(1)} px`
  }

  // ---- 생성 흐름
  const isDrawing = () => !!start.value && !!end.value

  // ✅ 헬퍼
const appendMeasurement = (m: Measurement) => {
  // push 대신 새 배열로 재할당 → 반응성 100% 보장
  measurements.value = [...measurements.value, m];
};

const finalizeIfDrawing = () => {
  if (!start.value || !end.value) return false;
  const dx = end.value.x - start.value.x;
  const dy = end.value.y - start.value.y;
  const lengthPx = Math.hypot(dx, dy);
  const { row, col, unit } = opts.getSpacing();
  const lengthMm = unit === 'mm' ? Math.hypot(dx * col, dy * row) : undefined;

  const newM: Measurement = {
    start: { ...start.value },
    end:   { ...end.value },
    lengthPx,
    lengthMm,
  };

  appendMeasurement(newM);   // 🔁 여기!
  start.value = null;
  end.value = null;
  return true;
};

// onMouseUp에서도 동일하게 finalizeIfDrawing()만 호출하도록 유지


  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return
    const p = opts.toImagePoint(e)
    start.value = p
    end.value = p
    e.preventDefault(); e.stopPropagation()
  }
  const onMouseMove = (e: MouseEvent) => {
    if (!start.value) return
    end.value = opts.toImagePoint(e)
    e.preventDefault(); e.stopPropagation()
  }
  const onMouseUp = (e: MouseEvent) => {
    finalizeIfDrawing()
    e.preventDefault(); e.stopPropagation()
  }

  const clear = () => { measurements.value = [] }
  const removeAt = (index: number) => {
    if (index >= 0 && index < measurements.value.length) {
      measurements.value.splice(index, 1)
    }
  }

  // ---- 이동 흐름 (기존 유지)
  const dragState = ref<{
    index: number
    mode: DragHandle
    anchor: Point
    baseStart: Point
    baseEnd: Point
  } | null>(null)

  const beginMove = (index: number, mode: DragHandle, e: MouseEvent) => {
    const m = measurements.value[index]; if (!m) return
    const anchor = opts.toImagePoint(e)
    dragState.value = { index, mode, anchor, baseStart: { ...m.start }, baseEnd: { ...m.end } }
  }
  const moveDrag = (e: MouseEvent) => {
    const st = dragState.value; if (!st) return
    const p = opts.toImagePoint(e)
    const dx = p.x - st.anchor.x
    const dy = p.y - st.anchor.y
    const m = measurements.value[st.index]; if (!m) return
    if (st.mode === 'segment') {
      m.start = { x: st.baseStart.x + dx, y: st.baseStart.y + dy }
      m.end   = { x: st.baseEnd.x   + dx, y: st.baseEnd.y   + dy }
    } else if (st.mode === 'start') {
      m.start = p
    } else {
      m.end = p
    }
    recalc(st.index)
  }
  const endMove = () => { dragState.value = null }

  return {
    measurements, start, end, tempLengthPx, tempLengthMm,
    onMouseDown, onMouseMove, onMouseUp, clear, format, formatDual,
    removeAt, beginMove, moveDrag, endMove,
    finalizeIfDrawing, isDrawing,
  }
}
