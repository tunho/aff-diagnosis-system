// composables/useRuler.ts
import { ref, computed, watch, type Ref } from 'vue'

export type Point = { x: number; y: number }
export type Spacing = { row: number; col: number; unit: 'mm'|'px' }
export type Measurement = { start: Point; end: Point; lengthPx: number; lengthMm?: number }
export type DragHandle = 'segment' | 'start' | 'end'

type Options = {
  toImagePoint: (e: MouseEvent) => Point
  getSpacing: () => Spacing
  /** 🔸 파일/프레임을 구분하는 키. 주면 자동 저장/복원. 안 주면 캐시 기능 꺼짐 */
  keyRef?: Ref<string | null | undefined>
}

/** 🔸 키별 측정값 버킷(모듈 스코프) */
const buckets = new Map<string, Measurement[]>()

/** 깊은 복사(참조 공유 방지) */
const clone = (arr: Measurement[]) =>
  arr.map(m => ({
    start: { ...m.start },
    end:   { ...m.end },
    lengthPx: m.lengthPx,
    lengthMm: m.lengthMm
  }))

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

  // ✅ 헬퍼 (반응성 유지 위해 새 배열로 재할당)
  const appendMeasurement = (m: Measurement) => {
    measurements.value = [...measurements.value, m]
  }

  const finalizeIfDrawing = () => {
    if (!start.value || !end.value) return false
    const dx = end.value.x - start.value.x
    const dy = end.value.y - start.value.y
    const lengthPx = Math.hypot(dx, dy)
    const { row, col, unit } = opts.getSpacing()
    const lengthMm = unit === 'mm' ? Math.hypot(dx * col, dy * row) : undefined

    const newM: Measurement = {
      start: { ...start.value },
      end:   { ...end.value },
      lengthPx,
      lengthMm,
    }

    appendMeasurement(newM)
    start.value = null
    end.value = null
    return true
  }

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

  // ---- 이동 흐름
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

  // ===== 🔸🔸 캐시(키 기반 자동 저장/복원) 🔸🔸 =====
  // 1) 키가 바뀌면: 이전 키 저장 → 새 키 로드
  watch(() => opts.keyRef?.value, (key, prev) => {
    if (prev) {
      // 떠나기 전 저장
      buckets.set(prev, clone(measurements.value))
    }
    // 진행 중 드로잉은 취소
    start.value = null
    end.value = null

    if (key) {
      const saved = buckets.get(key)
      measurements.value = saved ? clone(saved) : []
    } else {
      measurements.value = []
    }
  }, { immediate: true })

  // 2) 측정치 변경되면 현재 키 버킷에 즉시 반영 (깊은 감시)
  watch(measurements, (list) => {
    const key = opts.keyRef?.value
    if (!key) return
    buckets.set(key, clone(list))
  }, { deep: true })

  // (선택) 현재 키 버킷을 비우고 싶을 때 호출할 수 있는 헬퍼
  const clearForCurrentKey = () => {
    const key = opts.keyRef?.value
    measurements.value = []
    if (key) buckets.set(key, [])
  }

  return {
    measurements, start, end, tempLengthPx, tempLengthMm,
    onMouseDown, onMouseMove, onMouseUp, clear, format, formatDual,
    removeAt, beginMove, moveDrag, endMove,
    finalizeIfDrawing, isDrawing,
    /** optional */
    clearForCurrentKey,
  }
}
