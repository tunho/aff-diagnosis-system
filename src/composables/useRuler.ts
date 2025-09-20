// composables/useRuler.ts
import { ref, computed } from 'vue'

export type Point = { x: number; y: number }
export type Spacing = { row: number; col: number; unit: 'mm'|'px' }
export type Measurement = { start: Point; end: Point; lengthPx: number; lengthMm?: number }

type Options = {
  /** mouse 이벤트를 이미지 "픽셀 좌표"로 바꿔주는 함수(필수) */
  toImagePoint: (e: MouseEvent) => Point
  /** DICOM spacing 제공자 (없으면 px 단위) */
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
    const dx = end.value.x - start.value.x // x→col
    const dy = end.value.y - start.value.y // y→row
    return Math.hypot(dx * col, dy * row)
  })

  const format = (px: number, mm?: number) => {
    const { unit } = opts.getSpacing()
    return unit === 'mm'
      ? `${(mm ?? 0).toFixed(2)} mm`
      : `${px.toFixed(1)} px`
  }

  // 마우스 핸들러 (룰러 활성일 때만 호출)
  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return
    const p = opts.toImagePoint(e)
    start.value = p
    end.value = p
    e.preventDefault()
    e.stopPropagation()
  }

  const onMouseMove = (e: MouseEvent) => {
    if (!start.value) return
    end.value = opts.toImagePoint(e)
    e.preventDefault()
    e.stopPropagation()
  }

  const onMouseUp = (e: MouseEvent) => {
    if (!start.value || !end.value) return
    const dx = end.value.x - start.value.x
    const dy = end.value.y - start.value.y
    const lengthPx = Math.hypot(dx, dy)

    const { row, col, unit } = opts.getSpacing()
    const lengthMm = unit === 'mm' ? Math.hypot(dx * col, dy * row) : undefined

    measurements.value.push({
      start: { ...start.value },
      end:   { ...end.value },
      lengthPx,
      lengthMm,
    })
    start.value = null
    end.value = null
    e.preventDefault()
    e.stopPropagation()
  }

  const clear = () => { measurements.value = [] }

  return {
    // state
    measurements, start, end, tempLengthPx, tempLengthMm,
    // api
    onMouseDown, onMouseMove, onMouseUp, clear, format,
  }
}