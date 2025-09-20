<template>
  <div class="cap-backdrop" @click.self="$emit('close')">
    <div class="cap-panel">
      <div class="cap-left">
        <img :src="previewUrl" alt="preview" class="cap-preview" />
      </div>

      <div class="cap-right">
        <h3>내보내기 옵션</h3>

        <div class="form-row">
          <label>포맷</label>
          <div class="seg">
            <button
              :class="{ active: format === 'png' }"
              @click="format = 'png'"
            >PNG</button>
            <button
              :class="{ active: format === 'jpeg' }"
              @click="format = 'jpeg'"
            >JPG</button>
          </div>
        </div>

        <div class="form-row" v-if="format === 'jpeg'">
          <label>품질 (0.1~1.0)</label>
          <input type="number" step="0.1" min="0.1" max="1" v-model.number="quality" />
        </div>

        <div class="form-row">
          <label>사이즈 (px)</label>
          <div class="size">
            <input type="number" min="1" v-model.number="width"  />
            <span>×</span>
            <input type="number" min="1" v-model.number="height" />
          </div>
          <button class="mini" @click="resetSize">원본</button>
        </div>

        <div class="form-row">
          <label>룰러 포함</label>
          <input type="checkbox" v-model="includeRuler" />
        </div>

        <div class="actions">
          <button @click="download">다운로드</button>
          <button class="ghost" @click="$emit('close')">닫기</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'

// ViewerCanvas에서 노출한 메서드들을 호출하기 위해 ref를 prop으로 받습니다.
type CanvasExposed = {
  getImageSize: () => { width: number; height: number };
  generateCaptureDataURL: (opts: {
    width: number; height: number;
    includeRuler: boolean;
    format: 'png'|'jpeg';
    quality?: number;
  }) => string;
}

const props = defineProps<{
  canvas: { value: CanvasExposed | null } // 부모에서 ref 그대로 넘김
}>()
const emit = defineEmits<{ (e:'close'): void }>()

const previewUrl = ref<string>('')
const format = ref<'png'|'jpeg'>('png')
const quality = ref<number>(0.92)
const includeRuler = ref<boolean>(true)
const width  = ref<number>(0)
const height = ref<number>(0)

const refresh = () => {
  const api = props.canvas.value
  if (!api) return
  previewUrl.value = api.generateCaptureDataURL({
    width:  Math.max(1, Math.floor(width.value)),
    height: Math.max(1, Math.floor(height.value)),
    includeRuler: includeRuler.value,
    format: format.value,
    quality: format.value === 'jpeg' ? quality.value : undefined,
  })
}

const resetSize = () => {
  const api = props.canvas.value
  if (!api) return
  const s = api.getImageSize()
  width.value = s.width
  height.value = s.height
}

watch([format, quality, includeRuler, width, height], refresh, { deep: false })

onMounted(() => {
  resetSize()
  refresh()
})

const download = () => {
  const a = document.createElement('a')
  a.href = previewUrl.value
  a.download = `capture.${format.value === 'jpeg' ? 'jpg' : 'png'}`
  a.click()
}
</script>

<style scoped>
.cap-backdrop {
  position: fixed; inset: 0; background: rgba(0,0,0,0.5);
  display: grid; place-items: center; z-index: 2000;
}
.cap-panel {
  width: min(1100px, 96vw); height: min(720px, 90vh);
  background: #161616; color: #eee; border-radius: 14px;
  display: grid; grid-template-columns: 1fr 360px; gap: 0; overflow: hidden;
  box-shadow: 0 10px 40px rgba(0,0,0,0.6);
}
.cap-left { background:#111; display:grid; place-items:center; }
.cap-preview { max-width: 100%; max-height: 100%; object-fit: contain; }

.cap-right { padding: 18px 20px; display:flex; flex-direction:column; gap:14px; }
.form-row { display:flex; align-items:center; gap:10px; }
.form-row label { width: 110px; color:#bbb; }
.size { display:flex; align-items:center; gap:8px; }
.size input { width:110px; }

.seg { display:flex; gap:6px; }
.seg button { padding:6px 10px; border:1px solid #444; background:#222; color:#eee; border-radius:8px; }
.seg button.active { background:#ff6a00; border-color:#ff6a00; }

.mini { padding:4px 8px; border:1px solid #444; background:#222; color:#ddd; border-radius:6px; }

.actions { margin-top:auto; display:flex; gap:10px; }
.actions button { padding:10px 14px; border:none; border-radius:10px; background:#ff6a00; color:#111; font-weight:700; }
.actions .ghost { background:#2b2b2b; color:#ddd; }
</style>
