<template>
  <BaseView>
    <div
        class="dicom-viewer-container"
        @dragover.prevent="onDragOver"
        @dragleave.prevent="onDragLeave"
        @drop.prevent="onDrop"
        :class="{ 'drag-over': isDragging }"
    >
      <div v-if="!fileLoaded && !isLoading" class="drop-zone-message">
        <p>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="upload-icon">
            <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5-5-5 5h3v4h4v-4h3z"/>
          </svg>
          여기에 이미지 또는 DICOM 파일을 드래그하여 업로드하세요.
        </p>
        <input type="file" ref="fileInput" @change="onFileChange" accept="image/*,.dcm" style="display: none;" />
        <button @click="triggerFileInput" class="select-file-button">
          파일 선택
        </button>
      </div>

      <div v-if="isLoading" class="loading-overlay">
        <div class="spinner"></div>
        <p>파일 로딩 중...</p>
      </div>

      <div v-if="fileLoaded" class="viewer-layout">
        <div class="viewer-main-area" :class="{
          'loaded': fileLoaded
        }">
          <canvas ref="imageCanvas" class="image-canvas"></canvas>
          <div v-if="currentFileType === 'dicom'" class="dicom-nav-overlay">
            <button @click="prevDicomImage" :disabled="currentDicomFrame === 0" class="nav-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
                <path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z"/>
              </svg>
            </button>
            <span class="frame-indicator">{{ currentDicomFrame + 1 }} / {{ totalDicomFrames }}</span>
            <button @click="nextDicomImage" :disabled="currentDicomFrame === totalDicomFrames - 1" class="nav-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="nav-icon">
                <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="viewer-sidebar">
          <div class="file-info-area">
            <h2>파일 정보</h2>
            <div class="info-scroll-container">
              <div v-if="currentFileType === 'image'">
                <p><strong>파일명:</strong> {{ fileInfo?.name || '' }}</p>
                <p><strong>파일 크기:</strong> {{ formatBytes(fileInfo?.size || 0) }}</p>
                <p><strong>파일 타입:</strong> {{ fileInfo?.type || 'N/A' }}</p>
              </div>
              <div v-else-if="currentFileType === 'dicom'">
                <p><strong>환자 ID:</strong> {{ dicomTags['x00100020']?.value || 'N/A' }}</p>
                <p><strong>환자 이름:</strong> {{ dicomTags['x00100010']?.value || 'N/A' }}</p>
                <p><strong>생년월일:</strong> {{ dicomTags['x00100030']?.value || 'N/A' }}</p>
                <p><strong>성별:</strong> {{ dicomTags['x00100040']?.value || 'N/A' }}</p>
                <p><strong>연구 ID:</strong> {{ dicomTags['x0020000D']?.value || 'N/A' }}</p>
                <p><strong>시리즈 ID:</strong> {{ dicomTags['x0020000E']?.value || 'N/A' }}</p>
                <p><strong>영상 수:</strong> {{ dicomTags['x00280008']?.value || totalDicomFrames }}</p>
                <p><strong>모달리티:</strong> {{ dicomTags['x00080060']?.value || 'N/A' }}</p>
                <p><strong>전송 문법:</strong> {{ dicomTags['x00020010']?.value || 'N/A' }}</p>
                <p><strong>픽셀 데이터:</strong> (0x7FE00010)</p>
                <details>
                  <summary>모든 DICOM 태그 보기</summary>
                  <pre class="detailed-json">{{ JSON.stringify(dicomTags, null, 2) }}</pre>
                </details>
              </div>
            </div>
          </div>
          <div class="action-buttons-area">
            <button @click="resetViewer" class="sidebar-button primary">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M12 5V2L7 7l5 5V9c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
              </svg>
              화면 초기화
            </button>
            <button @click="triggerFileInput" class="sidebar-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z"/>
              </svg>
              새 파일 로딩
            </button>
            <button class="sidebar-button">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="button-icon">
                <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
              </svg>
              보기 설정
            </button>
          </div>
        </div>
      </div>
    </div>
  </BaseView>
</template>

<script setup lang="ts">
import {ref, onMounted, computed, watch, nextTick} from 'vue';
import BaseView from "../BaseView.vue"; // BaseView 컴포넌트 임포트
import * as dicomParser from 'dicom-parser'; // dicom-parser 라이브러리 임포트

// 반응형 상태 변수들
const isDragging = ref(false);
const fileLoaded = ref(false);
const isLoading = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const imageCanvas = ref<HTMLCanvasElement | null>(null);
const currentFileType = ref<'image' | 'dicom' | null>(null);
const fileInfo = ref<{ name: string; size: number; type: string; lastModified: number } | null>(null);
const dicomTags = ref<Record<string, { value: any; vr: string; length: number; position: number }>>({});
const dicomPixelData = ref<Uint8Array | null>(null);
const dicomImageFrames = ref<ImageData[]>([]); // DICOM 이미지 프레임들을 저장할 배열
const currentDicomFrame = ref(0);
const totalDicomFrames = computed(() => dicomImageFrames.value.length);


// 드래그 앤 드롭 이벤트 핸들러
const onDragOver = (event: DragEvent) => {
  isDragging.value = true;
};

const onDragLeave = (event: DragEvent) => {
  isDragging.value = false;
};

const onDrop = (event: DragEvent) => {
  isDragging.value = false;
  const files = event.dataTransfer?.files;
  if (files && files.length > 0) {
    handleFile(files[0]);
  }
};

const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    handleFile(input.files[0]);
  }
};

const triggerFileInput = () => {
  fileInput.value?.click();
};

// 파일 처리 로직
const handleFile = async (file: File) => {
  isLoading.value = true;
  fileLoaded.value = false;
  resetState(); // 이전 파일 정보 초기화

  fileInfo.value = {
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
  };

  const reader = new FileReader();

  reader.onload = async (e) => {
    const arrayBuffer = e.target?.result as ArrayBuffer;
    if (!arrayBuffer) {
      isLoading.value = false;
      return;
    }

    // fileLoaded를 먼저 true로 설정하여 캔버스 DOM이 렌더링되도록 합니다.
    fileLoaded.value = true;

    // 캔버스 DOM이 완전히 렌더링될 때까지 기다립니다.
    await nextTick(); // 이 부분이 중요!

    try {
      const fileName = file.name.toLowerCase();
      if (fileName.endsWith('.dcm') || file.type === 'application/dicom') {
        currentFileType.value = 'dicom';
        await parseDicomFile(arrayBuffer);
      } else if (file.type.startsWith('image/')) {
        currentFileType.value = 'image';
        await loadImageFile(arrayBuffer);
      } else {
        console.warn('지원하지 않는 파일 형식입니다:', file.type);
        alert('지원하지 않는 파일 형식입니다. 이미지 또는 DICOM 파일을 드롭해주세요.');
        resetViewer();
      }
    } catch (error) {
      console.error('파일 처리 중 오류 발생:', error);
      alert(`파일 처리 중 오류가 발생했습니다: ${error.message || error}`);
      resetViewer(); // 오류 발생 시 뷰어 초기화
    } finally {
      isLoading.value = false;
    }
  };

  reader.onerror = (error) => {
    console.error('파일 읽기 오류:', error);
    isLoading.value = false;
    alert('파일을 읽는 중 오류가 발생했습니다.');
  };

  reader.readAsArrayBuffer(file);
};


// 이미지 파일 로드 및 렌더링

const loadImageFile = async (arrayBuffer: ArrayBuffer) => {
  return new Promise<void>((resolve, reject) => { // reject 추가
    const blob = new Blob([arrayBuffer], { type: fileInfo.value?.type });
    const imageUrl = URL.createObjectURL(blob);

    const img = new Image();

    // 🌟 중요: img.src 할당 전에 onload 이벤트 핸들러를 먼저 설정합니다.
    img.onload = () => {
      if (imageCanvas.value) {
        const ctx = imageCanvas.value.getContext('2d');
        if (ctx) {
          // 캔버스 크기 조정
          imageCanvas.value.width = img.naturalWidth;
          imageCanvas.value.height = img.naturalHeight;

          const container = imageCanvas.value.parentElement;
          const containerWidth = container ? container.clientWidth : window.innerWidth * 0.9;
          const containerHeight = container ? container.clientHeight : window.innerHeight;

          const aspectRatio = img.naturalWidth / img.naturalHeight;
          let drawWidth = containerWidth;
          let drawHeight = containerWidth / aspectRatio;

          if (drawHeight > containerHeight) {
            drawHeight = containerHeight;
            drawWidth = containerHeight * aspectRatio;
          }

          imageCanvas.value.style.width = `${drawWidth}px`;
          imageCanvas.value.style.height = `${drawHeight}px`;
          imageCanvas.value.style.objectFit = 'contain'; // CSS로도 설정되어 있지만, 명시적으로 추가

          ctx.clearRect(0, 0, imageCanvas.value.width, imageCanvas.value.height);
          ctx.drawImage(img, 0, 0, imageCanvas.value.width, imageCanvas.value.height); // 캔버스 크기에 맞춰 그림

          URL.revokeObjectURL(imageUrl); // 이미지를 그린 후 URL 해제
          resolve(); // 성공적으로 이미지 로드 및 렌더링 완료
        } else {
          console.error('캔버스 2D 컨텍스트를 가져올 수 없습니다. imageCanvas.value:', imageCanvas.value);
          URL.revokeObjectURL(imageUrl);
          reject(new Error('Canvas context not available.')); // Promise 실패 처리
        }
      } else {
        console.error('imageCanvas ref가 null입니다.');
        URL.revokeObjectURL(imageUrl);
        reject(new Error('imageCanvas ref is null.')); // Promise 실패 처리
      }
    };

    // 🌟 중요: onerror 이벤트 핸들러도 추가하여 이미지 로드 실패를 감지합니다.
    img.onerror = (error) => {
      console.error('이미지 로드 오류:', error);
      URL.revokeObjectURL(imageUrl);
      reject(new Error('Image failed to load.')); // Promise 실패 처리
    };

    // 이미지를 로드하기 시작합니다.
    img.src = imageUrl;
  });
};

// DICOM 파일 파싱 및 렌더링
function getDicomNumber(tag: any, defaultValue: number): number {
  // 값이 없으면 기본값
  if (!tag || tag.value == null) return defaultValue;
  let val = tag.value;
  // 값이 배열일 경우 첫 번째 값 사용
  if (Array.isArray(val)) val = val[0];
  // 문자열이면 숫자로 변환
  const num = Number(val);
  // 변환 실패시 기본값
  return isNaN(num) ? defaultValue : num;
}


// DICOM 파일 파싱 및 렌더링
const parseDicomFile = async (arrayBuffer: ArrayBuffer) => {
  try {
    const byteArray = new Uint8Array(arrayBuffer);
    const dataSet = dicomParser.parseDicom(byteArray);

    const tags: Record<string, { value: any; vr: string; length: number; position: number }> = {};

    for (const tag in dataSet.elements) {
      const element = dataSet.elements[tag];
      let value: any = null; // Use 'any' for now, or define a more specific type if possible

      if (element.length > 0) {
        try {
          // Determine how to read the value based on its VR (Value Representation)
          // dicom-parser provides helper methods on the dataSet object for common VRs.
          switch (element.vr) {
            case 'AE': // Application Entity
            case 'AS': // Age String
            case 'CS': // Code String
            case 'DA': // Date
            case 'DS': // Decimal String
            case 'DT': // Date Time
            case 'IS': // Integer String
            case 'LO': // Long String
            case 'LT': // Long Text
            case 'PN': // Person Name
            case 'SH': // Short String
            case 'ST': // Short Text
            case 'TM': // Time
            case 'UI': // UID (Unique Identifier)
            case 'UR': // URI
            case 'UT': // Unlimited Text
            case 'UC': // Unlimited Characters
              value = dataSet.string(tag);
              break;
            case 'FL': // Floating Point Single
              value = dataSet.float(tag);
              break;
            case 'FD': // Floating Point Double
              value = dataSet.double(tag);
              break;
            case 'SL': // Signed Long
              value = dataSet.int32(tag);
              break;
            case 'SS': // Signed Short
              value = dataSet.int16(tag);
              break;
            case 'UL': // Unsigned Long
              value = dataSet.uint32(tag);
              break;
            case 'US': // Unsigned Short
              value = dataSet.uint16(tag);
              break;
            case 'OB': // Other Byte
            case 'OW': // Other Word
            case 'OF': // Other Float
            case 'SQ': // Sequence of Items
            case 'UN': // Unknown
            case 'AT': // Attribute Tag (often needs further parsing)
            case 'OW': // Other Word
              value = `(Binary data ${tag} or Complex VR: ${element.vr}, Data Offset: ${element.dataOffset}, Length: ${element.length})`;
              break;
            default:
              // Fallback for unhandled VRs or if direct string access is sufficient
              // You might still try dataSet.string(tag) here if you expect some text
              try {
                value = dataSet.string(tag);
              } catch (strError) {
                value = `(Unhandled VR or Parsing error for ${tag}: ${element.vr}, ${strError})`;
              }
              break;
          }
        } catch (e: any) {
          value = `(Parsing error for ${tag} [${element.vr}]: ${e.message || e})`;
        }
      }

      tags[tag] = {
        value: value,
        vr: element.vr,
        length: element.length,
        position: element.dataOffset,
      };
    }

    dicomTags.value = tags; // 모든 태그 정보가 여기에 저장됩니다.

    // Pixel Data Extraction (this part remains largely the same as it directly accesses the byte array)

    // Pixel Data Extraction (this part remains largely the same as it directly accesses the byte array)
    const pixelDataElement = dataSet.elements['x7fe00010']; // Tag for Pixel Data
    if (pixelDataElement) {
      dicomPixelData.value = new Uint8Array(
          arrayBuffer,
          pixelDataElement.dataOffset,
          pixelDataElement.length
      );

      // DICOM Rendering Logic (Simplified Example, actual rendering requires more robust handling of WL/WW, etc.)
      // 여기서 dataSet.elements['tag']?.long 대신 dicomTags.value['tag']?.value를 사용합니다.
      const rows = dicomTags.value['x00280010']?.value || 1; // Rows
      const cols = dicomTags.value['x00280011']?.value || 1; // Columns
      const samplesPerPixel = dicomTags.value['x00280002']?.value || 1;
      const bitsAllocated = dicomTags.value['x00280100']?.value || 8;
      const photometricInterpretation = dicomTags.value['x00280004']?.value || 'MONOCHROME2';
      const pixelRepresentation = dicomTags.value['x00280103']?.value || 0; // 0 for unsigned, 1 for signed

      // DICOM Image Frame Processing (single or multi-frame)
      const numFrames = dicomTags.value['x00280008']?.value || 1; // Number of Frames
      const frames: ImageData[] = [];

      // JS/TS에서 값이 배열인 경우 첫 번째 값만 사용
      const windowCenterTag = dicomTags.value['x00281050']?.value;
      const windowWidthTag  = dicomTags.value['x00281051']?.value;

      const windowCenter = Number(windowCenterTag.split('\\')[0]);
      const windowWidth  = Number(windowWidthTag.split('\\')[0]);

      const rescaleSlope     = Number(dicomTags.value['x00281053']?.value) || 1;
      const rescaleIntercept = Number(dicomTags.value['x00281052']?.value) || 0;

      for (let i = 0; i < numFrames; i++) {
        const frameByteLength = rows * cols * samplesPerPixel * (bitsAllocated / 8);
        const frameOffset = i * frameByteLength;
        const pixelBuffer = dicomPixelData.value.slice(frameOffset, frameOffset + frameByteLength);

        const imageData = new ImageData(cols, rows);

        // Window Level/Width 설정 (기본값 fallback)
        const wc = typeof windowCenter === 'number' ? windowCenter : 40;
        const ww = typeof windowWidth === 'number' ? windowWidth : 120;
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
              // Little-endian 16bit (default)
              const lo = pixelBuffer[bufferIndex * 2];
              const hi = pixelBuffer[bufferIndex * 2 + 1];
              pixelValue = (hi << 8) | lo;
              // Signed 16bit 처리
              if (pixelRepresentation === 1 && pixelValue & 0x8000) {
                pixelValue = pixelValue - 0x10000;
              }
            } else {
              pixelValue = 0; // 혹시 모를 비정상 값 방어
              console.warn(`Unsupported bitsAllocated in rendering: ${bitsAllocated}`);
            }

            // Rescale
            const slope = typeof rescaleSlope === 'number' ? rescaleSlope : 1;
            const intercept = typeof rescaleIntercept === 'number' ? rescaleIntercept : 0;
            const finalPixelValue = pixelValue * slope + intercept;

            // Window Level/Width 매핑
            let grayValue = 0;
            if (finalPixelValue <= lowerBound) {
              grayValue = 0;
            } else if (finalPixelValue > upperBound) {
              grayValue = 255;
            } else {
              grayValue = Math.floor(((finalPixelValue - lowerBound) / ww) * 255);
              grayValue = Math.max(0, Math.min(255, grayValue));
            }

            // Photometric Interpretation (MONOCHROME1일 때 반전)
            if (photometricInterpretation === 'MONOCHROME1') {
              grayValue = 255 - grayValue;
            }

            // RGBA 채우기
            const dataIndex = (y * cols + x) * 4;
            imageData.data[dataIndex] = grayValue;
            imageData.data[dataIndex + 1] = grayValue;
            imageData.data[dataIndex + 2] = grayValue;
            imageData.data[dataIndex + 3] = 255;
          }
        }

        frames.push(imageData);
      }

      dicomImageFrames.value = frames;
      currentDicomFrame.value = 0; // Reset to the first frame
      renderDicomFrame(currentDicomFrame.value); // Render the first frame

    } else {
      console.warn('DICOM Pixel Data (7FE0,0010) element not found in the dataset.');
    }

  } catch (error: any) {
    console.error('DICOM file parsing or rendering error:', error);
    alert(`DICOM 파일 처리 중 오류가 발생했습니다: ${error.message || error}`);
    resetViewer();
  }
};

// DICOM 프레임 렌더링
const renderDicomFrame = (frameIndex: number) => {
  if (imageCanvas.value && dicomImageFrames.value.length > 0) {
    const ctx = imageCanvas.value.getContext('2d');
    const imageData = dicomImageFrames.value[frameIndex];

    if (ctx && imageData) {
      imageCanvas.value.width = imageData.width;
      imageCanvas.value.height = imageData.height;

      // 부모 컨테이너에 맞게 비율 조정하여 그리기
      const containerWidth = imageCanvas.value.parentElement?.clientWidth || window.innerWidth * 0.9;
      const containerHeight = imageCanvas.value.parentElement?.clientHeight || window.innerHeight;

      const aspectRatio = imageData.width / imageData.height;
      let drawWidth = containerWidth;
      let drawHeight = containerWidth / aspectRatio;

      if (drawHeight > containerHeight) {
        drawHeight = containerHeight;
        drawWidth = containerHeight * aspectRatio;
      }
      imageCanvas.value.style.width = `${drawWidth}px`;
      imageCanvas.value.style.height = `${drawHeight}px`;

      ctx.putImageData(imageData, 0, 0);
    }
  }
};

// 다음/이전 DICOM 프레임
const prevDicomImage = () => {
  if (currentDicomFrame.value > 0) {
    currentDicomFrame.value--;
  }
};

const nextDicomImage = () => {
  if (currentDicomFrame.value < totalDicomFrames.value - 1) {
    currentDicomFrame.value++;
  }
};

// 현재 프레임이 변경될 때마다 다시 렌더링
watch(currentDicomFrame, (newFrame) => {
  renderDicomFrame(newFrame);
});


// 뷰어 초기화
const resetViewer = () => {
  resetState();
  if (imageCanvas.value) {
    const ctx = imageCanvas.value.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, imageCanvas.value.width, imageCanvas.value.height);
      imageCanvas.value.width = 0; // 캔버스 초기화
      imageCanvas.value.height = 0;
      imageCanvas.value.style.width = '0px';
      imageCanvas.value.style.height = '0px';
    }
  }
};

// 상태 변수 초기화
const resetState = () => {
  fileLoaded.value = false;
  isLoading.value = false;
  currentFileType.value = null;
  fileInfo.value = null;
  dicomTags.value = {};
  dicomPixelData.value = null;
  dicomImageFrames.value = [];
  currentDicomFrame.value = 0;
  if (fileInput.value) {
    fileInput.value.value = ''; // input file 초기화
  }
};

// 바이트를 읽기 쉬운 형식으로 변환
const formatBytes = (bytes: number, decimals = 2) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

onMounted(() => {
  // 컴포넌트 마운트 시 초기 상태 설정 (필요하다면)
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
  border-color: #ff4500; /* JBUH 강조 색상 */
  background-color: rgba(255, 69, 0, 0.1); /* 드래그 오버 시 배경 강조 */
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
  background-color: #f00; /* DICOM 뷰어 배경 */
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  overflow: hidden; /* 이미지/캔버스가 넘치지 않도록 */
}

.viewer-main-area.loaded {
  background-color: #000; /* 파일이 로드되면 배경색 변경 */
}

.image-canvas {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain; /* 캔버스 내용이 잘리지 않고 비율 유지 */
  display: block; /* 여백 제거 */
}

.dicom-nav-overlay {
  position: absolute;
  bottom: 20px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(8px);
  border-radius: 10px;
  padding: 8px 15px;
  gap: 15px;
  box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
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


.viewer-sidebar {
  flex: 1; /* 10% */
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.05); /* 사이드바 배경 */
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  padding: 15px;
  gap: 15px; /* 정보 영역과 버튼 영역 사이 간격 */
  text-align: left;
  min-width: 300px;
}

/* 파일 정보 영역 (80%) */
.file-info-area {
  flex: 8; /* 사이드바의 80% */
  display: flex;
  flex-direction: column;
  color: #e0e0e0;
  overflow: hidden; /* 스크롤 컨테이너를 위해 */
}

.file-info-area h2 {
  font-size: 1.4rem;
  color: #ff4500; /* JBUH 오렌지 */
  margin-top: 0;
  margin-bottom: 15px;
  text-align: center;
  border-bottom: 1px solid rgba(255, 69, 0, 0.3);
  padding-bottom: 10px;
}

.info-scroll-container {
  flex-grow: 1; /* 남은 공간을 채우고 스크롤 가능하게 */
  overflow-y: auto; /* 내용이 넘치면 스크롤 */
  padding-right: 10px; /* 스크롤바 공간 확보 */
}

.info-scroll-container p {
  font-size: 0.95rem;
  margin-bottom: 8px;
  line-height: 1.4;
  word-break: break-all; /* 긴 텍스트 줄바꿈 */
}

.info-scroll-container p strong {
  color: #fff;
}

.info-scroll-container pre {
  background: rgba(0, 0, 0, 0.3);
  border-radius: 8px;
  padding: 10px;
  font-size: 0.8rem;
  overflow-x: auto; /* 긴 코드 스크롤 */
  color: #90ee90; /* 연한 초록색 */
}

.info-scroll-container summary {
  cursor: pointer;
  font-weight: bold;
  color: #ffb74d; /* 노란색 계열 */
  margin-top: 10px;
  margin-bottom: 5px;
}

/* 보조 버튼 영역 (20%) */
.action-buttons-area {
  flex: 2; /* 사이드바의 20% */
  display: flex;
  flex-direction: column;
  justify-content: flex-end; /* 버튼들을 아래로 정렬 */
  gap: 10px; /* 버튼 간 간격 */
  padding-top: 15px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.sidebar-button {
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 8px;
  padding: 10px 15px;
  color: #e0e0e0;
  font-size: 0.95rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.3s ease, transform 0.2s ease, box-shadow 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%; /* 너비 꽉 채우기 */
  box-sizing: border-box; /* 패딩이 너비에 포함되도록 */
}

.sidebar-button:hover {
  background-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
}

.sidebar-button.primary {
  background-color: #ff4500; /* 강조 색상 */
  border-color: #ff4500;
}

.sidebar-button.primary:hover {
  background-color: #cc3700;
  border-color: #cc3700;
}

.button-icon {
  width: 20px;
  height: 20px;
  fill: currentColor;
}

.detailed-json {
  font-size: 0.8rem !important;
  text-align: left !important;
  white-space: pre-wrap;   /* 줄바꿈 보장 */
  word-break: break-word;  /* 길면 줄바꿈 */
  min-width: 300px;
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
</style>
