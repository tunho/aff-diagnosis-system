// parseDicomFile.ts
import { isRef, type Ref } from 'vue'
import * as dicomParser from 'dicom-parser'

// (이미 있다면 기존 것 사용)
export interface UploadedFile {
  file: File;
  type: 'image' | 'dicom';
  data: ArrayBuffer;
  info: { name: string; size: number; type: string; lastModified: number };
  dicomTags?: Record<string, { value: any; vr: string; length: number; position: number }>;
  dicomImageFrames?: ImageData[];
  dicomPixelData?: Uint8Array;
  result?: { imgType: string; affCount: number; resultImageUrl: string };
}

// (이미 있다면 기존 것 사용)
export function getDicomNumber(tag: any, defaultValue: number): number {
  if (!tag || tag.value == null) return defaultValue;
  let val = tag.value;
  if (Array.isArray(val)) val = val[0];
  const num = Number(val);
  return isNaN(num) ? defaultValue : num;
}

// ---- 오버로드 시그니처: Ref/비Ref 모두 지원 ----
export async function parseDicomFile(uploadedFileEntry: UploadedFile): Promise<void>;
export async function parseDicomFile(uploadedFileEntry: Ref<UploadedFile>): Promise<void>;
export async function parseDicomFile(entry: UploadedFile | Ref<UploadedFile>): Promise<void> {
  // ✅ Ref면 언래핑, 객체면 그대로 사용
  const uploadedFileEntry = isRef(entry) ? entry.value : entry;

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
              value = dataSet.string(tag); break;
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
              try { value = dataSet.string(tag); }
              catch (strError) { value = `(Unhandled VR or Parsing error for ${tag}: ${element.vr}, ${strError})`; }
              break;
          }
        } catch (e: any) {
          value = `(Parsing error for ${tag} [${element.vr}]: ${e?.message || e})`;
        }
      }
      tags[tag] = {
        value,
        vr: element.vr ?? 'UN',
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
      const windowWidth  = typeof windowWidthTag  === 'string' ? Number(windowWidthTag.split('\\')[0])  : 0;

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
        const ww = windowWidth  !== 0 ? windowWidth  : 120;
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
              if (pixelRepresentation === 1 && (pixelValue & 0x8000)) {
                pixelValue = pixelValue - 0x10000;
              }
            } else {
              pixelValue = 0;
              console.warn(`Unsupported bitsAllocated in rendering: ${bitsAllocated}`);
            }

            const finalPixelValue = pixelValue * rescaleSlope + rescaleIntercept;

            let grayValue = 0;
            if (finalPixelValue <= lowerBound) grayValue = 0;
            else if (finalPixelValue > upperBound) grayValue = 255;
            else {
              grayValue = Math.floor(((finalPixelValue - lowerBound) / ww) * 255);
              grayValue = Math.max(0, Math.min(255, grayValue));
            }

            if (photometricInterpretation === 'MONOCHROME1') {
              grayValue = 255 - grayValue;
            }

            const dataIndex = (y * cols + x) * 4;
            imageData.data[dataIndex    ] = grayValue;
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
    throw new Error(`DICOM 파일 처리 중 오류가 발생했습니다: ${error?.message || error}`);
  }
}
