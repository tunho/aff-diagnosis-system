<template>
  <BaseView>


    <div
        class="dicom-viewer-container"
        @dragover.prevent="onDragOver"
        @dragleave.prevent="onDragLeave"
        @drop.prevent="onDrop"
        :class="{ 'drag-over': isDragging }"
    >
      <div v-if="uploadedFiles.length === 0 && !isLoading" class="drop-zone-message">
        <p>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="upload-icon">
            <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5-5-5 5h3v4h4v-4h3z"/>
          </svg>
          여기에 이미지 또는 DICOM 파일을 드래그하여 업로드하세요.
        </p>
        <input type="file" ref="fileInput" @change="onFileChange" accept="image/*,.dcm" multiple style="display: none;" />
        <button @click="triggerFileInput" class="select-file-button">
          파일 선택
        </button>
      </div>

      <div v-if="isLoading" class="loading-overlay">
        <div class="spinner"></div>
        <p>파일 로딩 중...</p>
      </div>


      <div v-if="uploadedFiles.length > 0" class="viewer-layout">

        <ViewerCanvas
            :current-file="currentFile"
            :isShowingResultImage="isShowingResultImage"  
            :current-dicom-frame="currentDicomFrame"
            :current-file-type="currentFileType"
            :current-file-display-index="currentFileDisplayIndex"
            :total-uploaded-files="totalUploadedFiles"
            :total-dicom-frames="totalDicomFrames"
            @prev-file="prevFile"
            @next-file="nextFile"
        >
        </ViewerCanvas>
        <ViewerSidebar
            :uploadedFiles = "uploadedFiles"
            :currentFileIndex = "currentFileIndex"
            :currentFile = "currentFile" 
            :fileInfo = "fileInfo" 
            :dicomTags = "dicomTags" 
            :currentDicomFrame = "currentDicomFrame"
            :totalDicomFrames = "totalDicomFrames"
            :isShowingResultImage = "!!currentFile?.result?.resultImageUrl"
            @select-file="selectFile"
            @remove-file="removeFile"
            @reset-viewer="resetViewer"
            @toggle-image="toggleImage" >

        </ViewerSidebar>

        
        
      </div>
    
    </div>
  </BaseView>
</template>

<script setup lang="ts">
import {ref, onMounted, computed, watch, nextTick, onUnmounted} from 'vue';
import ViewerSidebar from '../../components/ViewerSidebar.vue';
import ViewerCanvas from '../../components/ViewerCanvas.vue';
import BaseView from "../BaseView.vue";
import * as dicomParser from 'dicom-parser';
import axios from 'axios'; // 추가
import { useUiStore } from '../../stores/ui'
import type { HeaderButton } from '../../stores/ui'


 
// --- 타입 정의 ---
interface UploadedFile {
  file: File;
  type: 'image' | 'dicom';
  data: ArrayBuffer;
  info: { name: string; size: number; type: string; lastModified: number };
  dicomTags?: Record<string, { value: any; vr: string; length: number; position: number }>;
  dicomPixelData?: Uint8Array;
  dicomImageFrames?: ImageData[];
  result?: {
    imgType: string;
    affCount: number;
    resultImageUrl: string;
  };
}

// --- 반응형 상태 변수들 ---

const isDragging = ref(false);
const isLoading = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
//const imageCanvas = ref<HTMLCanvasElement | null>(null);

const uploadedFiles = ref<UploadedFile[]>([]);
const currentFileIndex = ref<number | null>(null);

// 현재 활성화된 파일의 정보 (computed 속성으로 접근)
const currentFile = computed(() => {
  if (currentFileIndex.value !== null && uploadedFiles.value[currentFileIndex.value]) {
    return uploadedFiles.value[currentFileIndex.value];
  }
  return null;
});

const fileLoaded = computed(() => currentFile.value !== null);
const currentFileType = computed(() => currentFile.value?.type || null);
const fileInfo = computed(() => currentFile.value?.info || null);
const dicomTags = computed(() => currentFile.value?.dicomTags || {});
const dicomImageFrames = computed(() => currentFile.value?.dicomImageFrames || []);
const currentDicomFrame = ref(0); // 현재 DICOM 파일 내의 프레임 인덱스
const totalDicomFrames = computed(() => dicomImageFrames.value.length); // 현재 DICOM 파일의 총 프레임 수

// 현재 표시되는 파일의 (1부터 시작하는) 인덱스
const currentFileDisplayIndex = computed(() =>
                                             currentFileIndex.value !== null ? currentFileIndex.value + 1 : 0
);
// 업로드된 전체 파일 개수
const totalUploadedFiles = computed(() => uploadedFiles.value.length);


// --- 드래그 앤 드롭 이벤트 핸들러 ---
const onDragOver = (event: DragEvent) => {
  isDragging.value = true;
};

const onDragLeave = (event: DragEvent) => {
  isDragging.value = false;
};

const onDrop = async (event: DragEvent) => {
  isDragging.value = false;
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    await handleFiles(Array.from(files));
  }
};

const onFileChange = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    await handleFiles(Array.from(input.files));
  }
};

const triggerFileInput = () => {
  if(fileInput && fileInput.value) {
    fileInput.value.click();
    resetViewer();
  }
};

// --- 파일 처리 로직 (다중 파일 처리) ---
const handleFiles = async (files: File[]) => {
  isLoading.value = true;
  for (const file of files) {
    if (uploadedFiles.value.some(f => f.info.name === file.name && f.info.size === file.size)) {
      console.warn(`파일 "${file.name}"은(는) 이미 업로드되었습니다. 스킵합니다.`);
      continue;
    }

    try {
      const arrayBuffer = await readFileAsArrayBuffer(file);
      const fileName = file.name.toLowerCase();
      const newFile: UploadedFile = {
        file: file,
        type: 'image',
        data: arrayBuffer,
        info: {
          name: file.name,
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
        },
      };

      if (fileName.endsWith('.dcm') || file.type === 'application/dicom') {
        newFile.type = 'dicom';
        await parseDicomFile(newFile); // DICOM 파일은 미리 파싱하여 프레임 데이터 저장
      } else if (!file.type.startsWith('image/')) {
        console.warn('지원하지 않는 파일 형식입니다:', file.type);
        alert(`지원하지 않는 파일 형식입니다: ${file.name}. 이미지 또는 DICOM 파일을 드롭해주세요.`);
        continue;
      }
      uploadedFiles.value.push(newFile);
    } catch (error: unknown) { // catch문 수정
  if (error instanceof Error) {
    console.error(`파일 "${file.name}" 처리 중 오류 발생:`, error);
    alert(`파일 "${file.name}" 처리 중 오류가 발생했습니다: ${error.message}`);
  } else {
    console.error(`파일 "${file.name}" 처리 중 예상치 못한 오류 발생:`, error);
    alert(`파일 "${file.name}" 처리 중 예상치 못한 오류가 발생했습니다: ${error}`);
  }
}
  }

  if (uploadedFiles.value.length > 0 && currentFileIndex.value === null) {
    selectFile(0); // 첫 번째 파일 자동 선택
  }
  isLoading.value = false;

};

const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as ArrayBuffer);
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

// --- 파일 선택 및 제거 ---
const selectFile = (index: number) => {
  if (index < 0 || index >= uploadedFiles.value.length) return;

  // 역할 축소: 오직 상태(index) 변경만 책임집니다.
  currentFileIndex.value = index;
  currentDicomFrame.value = 0; 
  isShowingResultImage.value = false;
};

// 백엔드로 파일 전송 
const isResultReady = ref(false);  // 백엔드 처리 완료 여부
const resultImageUrl = ref<string | undefined>(undefined); // 백엔드에서 받은 이미지 URL
const imgType = ref<string>('');                 // 이미지 타입
const affCount = ref<number | null>(null);               // 검출 개수
const visible = ref(false);
const uploadFileToBackend = async (): Promise<void> => {
  if (!currentFile.value) return;

  const formData = new FormData();
  formData.append('file', currentFile.value.file); 

  try {
    const response = await axios.post<{ 
      imgtype: string;
      aff_count: number;
      result_image: string;
    }>('http://localhost:8000/upload/predict', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    currentFile.value.result = {
      imgType : response.data.imgtype,
      affCount : response.data.aff_count,
      resultImageUrl : `http://localhost:8000/${response.data.result_image}`
    }
    
  } catch (error) {
    console.error('업로드 실패:', error);
    alert('업로드 중 오류가 발생했습니다.');
  }
  isResultReady.value = true

};



const removeFile = (index: number) => {
  if (confirm(`"${uploadedFiles.value[index].info.name}" 파일을 목록에서 제거하시겠습니까?`)) {
    uploadedFiles.value.splice(index, 1);
    if (uploadedFiles.value.length === 0) {
      resetViewer();
    } else if (currentFileIndex.value === index) {
      // 현재 선택된 파일이 제거되면, 새롭게 첫 번째 파일로 이동하거나 (남은 파일이 있다면)
      // 또는 남은 파일 중 가장 가까운 파일로 이동 (여기서는 0번 인덱스로 단순화)
      selectFile(0);
    } else if (currentFileIndex.value !== null && currentFileIndex.value > index) {
      // 제거된 파일보다 뒤에 있는 파일을 보고 있었다면 인덱스 조정
      currentFileIndex.value--;
    }
  }
};

const isShowingResultImage = ref(false);
const isProcessing = ref(false); // 분석 중 상태
const buttonLabel = ref(computed(() => isShowingResultImage.value ? '원본 보기' : '분석 하기'));

const toggleImage = async () => {
  if (!currentFile.value || isProcessing.value) return;

  if (!isShowingResultImage.value) {
    if (currentFile.value.result?.resultImageUrl) {
      // 이미 분석 결과가 있으면 상태만 변경
      isShowingResultImage.value = true;
    } else {
      // 분석 결과가 없으면 백엔드 호출
      isProcessing.value = true;
      try {
        await uploadFileToBackend();
        // 백엔드 호출 성공 후 상태 변경
        if (currentFile.value.result?.resultImageUrl) {
          isShowingResultImage.value = true;
        }
      } catch (error) {
        // ... 에러 처리
      } finally {
        isProcessing.value = false;
      }
    }
  } else {
    // 원본 보기로 돌아갈 때도 상태만 변경
    isShowingResultImage.value = false;
  }
};
// --- DICOM 파일 파싱 및 렌더링 ---
function getDicomNumber(tag: any, defaultValue: number): number {
  if (!tag || tag.value == null) return defaultValue;
  let val = tag.value;
  if (Array.isArray(val)) val = val[0];
  const num = Number(val);
  return isNaN(num) ? defaultValue : num;
}

const parseDicomFile = async (uploadedFileEntry: UploadedFile) => {
  try {
    const byteArray = new Uint8Array(uploadedFileEntry.data);
    const dataSet = dicomParser.parseDicom(byteArray);

    const tags: Record<string, { value: any; vr: string; length: number; position: number }> = {};
    for (const tag in dataSet.elements) {
      const element = dataSet.elements[tag];
      let value: any = null;

      if (element.length > 0) {
        try {
          switch (element.vr) {
            case 'AE': case 'AS': case 'CS': case 'DA': case 'DS': case 'DT': case 'IS': case 'LO':
            case 'LT': case 'PN': case 'SH': case 'ST': case 'TM': case 'UI': case 'UR': case 'UT': case 'UC':
              value = dataSet.string(tag);
              break;
            case 'FL': value = dataSet.float(tag); break;
            case 'FD': value = dataSet.double(tag); break;
            case 'SL': value = dataSet.int32(tag); break;
            case 'SS': value = dataSet.int16(tag); break;
            case 'UL': value = dataSet.uint32(tag); break;
            case 'US': value = dataSet.uint16(tag); break;
            case 'OB': case 'OW': case 'OF': case 'SQ': case 'UN': case 'AT':
              value = `(Binary data ${tag} or Complex VR: ${element.vr}, Data Offset: ${element.dataOffset}, Length: ${element.length})`;
              break;
            default:
              try { value = dataSet.string(tag); } catch (strError) { value = `(Unhandled VR or Parsing error for ${tag}: ${element.vr}, ${strError})`; }
              break;
          }
        } catch (e: any) {
          value = `(Parsing error for ${tag} [${element.vr}]: ${e.message || e})`;
        }
      }
      tags[tag] = {
        value: value,
        vr: element.vr ?? "UN", // 수정
        length: element.length,
        position: element.dataOffset,
      };
    }
    uploadedFileEntry.dicomTags = tags;

    const pixelDataElement = dataSet.elements['x7fe00010'];
    if (pixelDataElement) {
      uploadedFileEntry.dicomPixelData = new Uint8Array(
          uploadedFileEntry.data,
          pixelDataElement.dataOffset,
          pixelDataElement.length
      );

      const rows = getDicomNumber(tags['x00280010'], 1);
      const cols = getDicomNumber(tags['x00280011'], 1);
      const samplesPerPixel = getDicomNumber(tags['x00280002'], 1);
      const bitsAllocated = getDicomNumber(tags['x00280100'], 8);
      const photometricInterpretation = tags['x00280004']?.value || 'MONOCHROME2';
      const pixelRepresentation = getDicomNumber(tags['x00280103'], 0);
      const numFrames = getDicomNumber(tags['x00280008'], 1);

      const windowCenterTag = tags['x00281050']?.value;
      const windowWidthTag  = tags['x00281051']?.value;
      const windowCenter = typeof windowCenterTag === 'string' ? Number(windowCenterTag.split('\\')[0]) : 0;
      const windowWidth  = typeof windowWidthTag === 'string' ? Number(windowWidthTag.split('\\')[0]) : 0;

      const rescaleSlope = getDicomNumber(tags['x00281053'], 1);
      const rescaleIntercept = getDicomNumber(tags['x00281052'], 0);

      const frames: ImageData[] = [];
      const pixelBufferGlobal = uploadedFileEntry.dicomPixelData;

      for (let i = 0; i < numFrames; i++) {
        const frameByteLength = rows * cols * samplesPerPixel * (bitsAllocated / 8);
        const frameOffset = i * frameByteLength;
        const pixelBuffer = pixelBufferGlobal.slice(frameOffset, frameOffset + frameByteLength);

        const imageData = new ImageData(cols, rows);

        const wc = windowCenter !== 0 ? windowCenter : 40;
        const ww = windowWidth !== 0 ? windowWidth : 120;
        const lowerBound = wc - ww / 2;
        const upperBound = wc + ww / 2;

        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const pixelIndex = y * cols + x;
            const bufferIndex = samplesPerPixel === 1 ? pixelIndex : pixelIndex * samplesPerPixel;
            let pixelValue = 0;

            if (bitsAllocated === 8) {
              pixelValue = pixelBuffer[bufferIndex];
            } else if (bitsAllocated === 16) {
              const lo = pixelBuffer[bufferIndex * 2];
              const hi = pixelBuffer[bufferIndex * 2 + 1];
              pixelValue = (hi << 8) | lo;
              if (pixelRepresentation === 1 && pixelValue & 0x8000) {
                pixelValue = pixelValue - 0x10000;
              }
            } else {
              pixelValue = 0;
              console.warn(`Unsupported bitsAllocated in rendering: ${bitsAllocated}`);
            }

            const finalPixelValue = pixelValue * rescaleSlope + rescaleIntercept;

            let grayValue = 0;
            if (finalPixelValue <= lowerBound) {
              grayValue = 0;
            } else if (finalPixelValue > upperBound) {
              grayValue = 255;
            } else {
              grayValue = Math.floor(((finalPixelValue - lowerBound) / ww) * 255);
              grayValue = Math.max(0, Math.min(255, grayValue));
            }

            if (photometricInterpretation === 'MONOCHROME1') {
              grayValue = 255 - grayValue;
            }

            const dataIndex = (y * cols + x) * 4;
            imageData.data[dataIndex] = grayValue;
            imageData.data[dataIndex + 1] = grayValue;
            imageData.data[dataIndex + 2] = grayValue;
            imageData.data[dataIndex + 3] = 255;
          }
        }
        frames.push(imageData);
      }
      uploadedFileEntry.dicomImageFrames = frames;
    } else {
      console.warn('DICOM Pixel Data (7FE0,0010) element not found in the dataset.');
    }
  } catch (error: any) {
    console.error('DICOM file parsing or rendering error:', error);
    throw new Error(`DICOM 파일 처리 중 오류가 발생했습니다: ${error.message || error}`);
  }
};

// --- 파일 또는 DICOM 프레임 내비게이션 ---
const prevFile = async () => {
  if (currentFile.value?.type === 'dicom' && currentDicomFrame.value > 0) {
    // 현재 파일이 DICOM이고, 이전 프레임이 있으면 프레임 이동
    currentDicomFrame.value--;
  } else if (currentFileIndex.value !== null && currentFileIndex.value > 0) {
    // 현재 파일의 첫 프레임이고, 이전 파일이 있으면 파일 이동
    await selectFile(currentFileIndex.value - 1);
  }
};

const nextFile = async () => {
  if (currentFile.value?.type === 'dicom' && currentDicomFrame.value < totalDicomFrames.value - 1) {
    // 현재 파일이 DICOM이고, 다음 프레임이 있으면 프레임 이동
    currentDicomFrame.value++;
  } else if (currentFileIndex.value !== null && currentFileIndex.value < totalUploadedFiles.value - 1) {
    // 현재 파일의 마지막 프레임이고, 다음 파일이 있으면 파일 이동
    await selectFile(currentFileIndex.value + 1);
  }
};

// DICOM 프레임 렌더링

// 뷰어 초기화
const resetViewer = () => {
  // 1. 핵심 데이터(상태)를 초기화합니다.
  uploadedFiles.value = [];
  currentFileIndex.value = null;

  // 2. 나머지 부모 상태를 초기화합니다.
  resetState();
};

const resetState = () => {
  // 부모가 관리하는 상태만 초기화합니다.
  isLoading.value = false;
  currentDicomFrame.value = 0;
  isShowingResultImage.value = false;
  if (fileInput.value) fileInput.value.value = '';
};

// 상태 변수 초기화
const handleKeyDown = (event: KeyboardEvent) => {
  if (uploadedFiles.value.length > 0) { // 파일이 로드된 상태에서만 작동
    if (event.key === 'ArrowLeft') {
      prevFile();
    } else if (event.key === 'ArrowRight') {
      nextFile();
    }
  }
};



const uiStore = useUiStore()

// 헤더에 표시할 9개의 버튼 데이터
const myNineButtons: HeaderButton[] = [
  { id: 'ruler',        label: '측정',        icon: '📏' },
  { id: 'zoom',         label: '돋보기',      icon: '🔍' },
  { id: 'pan',          label: '이동',        icon: '✥' }, // 십자가 화살표 특수문자
  { id: 'mode-3d',      label: '3D 전환',     icon: '🧊' },
  { id: 'window-level', label: '밝기/대비',   icon: '☀️' },
  { id: 'capture',      label: '캡처',        icon: '📷' },
  { id: 'roi-box',      label: '관심영역',    icon: '⊞' }, // 사각형 안 십자가 특수문자
  { id: 'crosshairs',   label: '십자선',      icon: '➕' },
  { id: 'reset',        label: '초기화',      icon: '↺' },
]

watch(uploadedFiles, (newFiles) => {
  if (newFiles.length > 0) {
    uiStore.showHeaderButtonTray(myNineButtons)
  } else {
    uiStore.hideHeaderButtonTray()
  }
}, { deep: true })



// --- 라이프사이클 훅 ---
onMounted(() => {
  // 컴포넌트 마운트 시 키보드 이벤트 리스너 추가
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  // 컴포넌트 언마운트 시 키보드 이벤트 리스너 제거 (메모리 누수 방지)
  window.removeEventListener('keydown', handleKeyDown);
});

</script>

<style scoped>
.dicom-viewer-container {
  display: flex;
  width: 100%;
  flex-grow: 1; /* BaseView의 남은 공간을 채움 */
  background: rgba(22, 22, 22, 0.4); /* 컨테이너 배경 */
  border-radius: 12px;
  overflow: hidden; /* 자식 요소 overflow 처리 */
  position: relative;
  /* 드래그 오버 시 시각적 피드백 */
  transition: border 0.3s ease;
  border: 2px dashed rgba(255, 255, 255, 0.2); /* 기본 점선 테두리 */
}

.dicom-viewer-container.drag-over {
  border-color: None; /* JBUH 강조 색상(None으로 수정) */ 
  background-color: None; /* 드래그 오버 시 배경 강조 */
}

/* 드롭 존 메시지 */
.drop-zone-message {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  color: #a0a0a0;
  font-size: 1.2rem;
  width: 100%;
  height: 100%;
}

.drop-zone-message p {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 1.5rem;
  font-weight: 500;
  color: #c0c0c0;
}

.upload-icon {
  width: 50px;
  height: 50px;
  color: #707070;
}

.select-file-button {
  background-color: #ff4500; /* JBUH 오렌지 */
  color: white;
  border: none;
  border-radius: 8px;
  padding: 12px 25px;
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  margin-top: 20px;
  transition: background-color 0.3s ease, transform 0.2s ease;
}

.select-file-button:hover {
  background-color: #cc3700;
  transform: translateY(-2px);
}

/* 로딩 오버레이 */
.loading-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  color: #e0e0e0;
  z-index: 20;
}

.spinner {
  border: 6px solid #f3f3f3; /* Light grey */
  border-top: 6px solid #ff4500; /* Blue */
  border-radius: 50%;
  width: 50px;
  height: 50px;
  animation: spin 1s linear infinite;
  margin-bottom: 15px;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}


/* 뷰어 레이아웃 (9:1 비율) */
.viewer-layout {
  display: flex;
  width: 100%;
  height: 100%;
}

.viewer-main-area {
  flex: 7; /* 90% */
  background-color: black; /* DICOM 뷰어 배경 */
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  overflow: hidden; /* 이미지/캔버스가 넘치지 않도록 */
}

.viewer-main-area.loaded {
  background-color: #000; /* 파일이 로드되면 배경색 변경 */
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

.nav-button:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.nav-button:disabled {
  color: #777;
  cursor: not-allowed;
  background: none;
}

.nav-icon {
  width: 24px;
  height: 24px;
  vertical-align: middle;
}

.frame-indicator {
  font-size: 1.1rem;
  font-weight: 600;
  color: #ff4500; /* JBUH 오렌지 */
}

.file-info-area {
  flex: 5; /* 사이드바의 50% 정도를 파일 정보에 할당 */
}

/* 스크롤바 스타일 */
::-webkit-scrollbar {
  width: 8px;
}

::-webkit-scrollbar-track {
  background: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 10px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.3);
}

/* 반응형 디자인 (옵션) */
@media (max-width: 1200px) {
  .viewer-sidebar {
    padding: 10px;
  }
  .file-info-area h2 {
    font-size: 1.3rem;
  }
  .info-scroll-container p {
    font-size: 0.9rem;
  }
  .sidebar-button {
    font-size: 0.9rem;
    padding: 8px 12px;
  }
  .button-icon {
    width: 18px;
    height: 18px;
  }
}

@media (max-width: 768px) {
  .dicom-viewer-container {
    flex-direction: column; /* 세로 배열로 변경 */
  }
  .viewer-main-area {
    flex: none;
    width: 100%;
    height: 70vh; /* 메인 뷰어 영역 높이 고정 */
    margin-bottom: 10px;
  }
  .viewer-sidebar {
    flex: none;
    width: 100%;
    height: auto; /* 사이드바 높이 자동 */
    border-left: none;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }
  .file-info-area, .action-buttons-area {
    flex: none; /* 플렉스 비율 해제 */
    width: 100%;
  }
  .file-info-area {
    margin-bottom: 20px;
  }
}

/* 화면 전체를 덮는 오버레이 */
.modal-content {
  position: relative;
  width: 90vw;
  height: 90vh;
  background: #000;
  display: flex;
  justify-content: center;
  align-items: center;
}

.dicom-canvas {
  width: 100%;
  height: 100%;
}

.close-btn {
  position: absolute;
  top: 10px; right: 10px;
  background: transparent;
  color: white;
  border: none;
  font-size: 24px;
  cursor: pointer;
}

.overlay-canvas {
  background-color: black;
}
</style>
