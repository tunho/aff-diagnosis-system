// lib/dicom/parse.ts
import { isRef, type Ref } from 'vue'
import * as dicomParser from 'dicom-parser'
import type { UploadedFile, DicomSpacing, DicomOrientation, DicomPosition } from '../../types'

function parseDSArray(raw: any, expectedLen?: number): number[] | null {
  let arr: number[] = []
  if (typeof raw === 'string') arr = raw.split('\\').map(parseFloat)
  else if (Array.isArray(raw))  arr = raw.map((v: any) => parseFloat(v))
  else return null
  if (arr.some(n => Number.isNaN(n))) return null
  if (expectedLen && arr.length !== expectedLen) return null
  return arr
}

function getPixelSpacing(tags: Record<string, { value: any }>): DicomSpacing {
  // 1순위: Pixel Spacing (0028,0030) => row\col (mm/px)
  let raw = tags['x00280030']?.value
  // 2순위: Imager Pixel Spacing (0018,1164)
  if (!raw) raw = tags['x00181164']?.value

  let row = 1, col = 1, unit: 'mm' | 'px' = 'px'
  const ds = parseDSArray(raw, 2)
  if (ds) {
    row = ds[0]; col = ds[1]; unit = 'mm'
  } else {
    // (옵션) Pixel Aspect Ratio (0028,0034) num\den → 비율만 보정(단위는 px)
    const par = parseDSArray(tags['x00280034']?.value, 2)
    if (par) { col = par[0]; row = par[1]; unit = 'px' }
  }
  return { row, col, unit }
}

function getIOP(tags: Record<string, { value: any }>): DicomOrientation | undefined {
  // ImageOrientationPatient (0020,0037): 6개 숫자 (row cosines 3, col cosines 3)
  const ds = parseDSArray(tags['x00200037']?.value, 6)
  if (!ds) return
  return { row: [ds[0], ds[1], ds[2]], col: [ds[3], ds[4], ds[5]] }
}

function getIPP(tags: Record<string, { value: any }>): DicomPosition | undefined {
  // ImagePositionPatient (0020,0032): 3개 숫자 (mm)
  const ds = parseDSArray(tags['x00200032']?.value, 3)
  if (!ds) return
  return [ds[0], ds[1], ds[2]]
}

export function getDicomNumber(tag: any, def: number): number {
  if (!tag || tag.value == null) return def
  let val = tag.value
  if (Array.isArray(val)) val = val[0]
  const num = Number(val)
  return isNaN(num) ? def : num
}

// 오버로드
export async function parseDicomFile(uploaded: UploadedFile): Promise<void>
export async function parseDicomFile(uploaded: Ref<UploadedFile>): Promise<void>
export async function parseDicomFile(entry: UploadedFile | Ref<UploadedFile>): Promise<void> {
  const uploadedFileEntry = isRef(entry) ? entry.value : entry

  try {
    const byteArray = new Uint8Array(uploadedFileEntry.data)
    const dataSet = dicomParser.parseDicom(byteArray)

    const tags: Record<string, { value: any; vr: string; length: number; position: number }> = {}
    for (const tag in dataSet.elements) {
      const el = dataSet.elements[tag]
      let value: any = null
      if (el.length > 0) {
        try {
          switch (el.vr) {
            case 'AE': case 'AS': case 'CS': case 'DA': case 'DS': case 'DT': case 'IS': case 'LO':
            case 'LT': case 'PN': case 'SH': case 'ST': case 'TM': case 'UI': case 'UR': case 'UT': case 'UC':
              value = dataSet.string(tag); break
            case 'FL': value = dataSet.float(tag); break
            case 'FD': value = dataSet.double(tag); break
            case 'SL': value = dataSet.int32(tag); break
            case 'SS': value = dataSet.int16(tag); break
            case 'UL': value = dataSet.uint32(tag); break
            case 'US': value = dataSet.uint16(tag); break
            case 'OB': case 'OW': case 'OF': case 'SQ': case 'UN': case 'AT':
              value = `(Binary data ${tag} or Complex VR: ${el.vr}, Data Offset: ${el.dataOffset}, Length: ${el.length})`
              break
            default:
              try { value = dataSet.string(tag) }
              catch (e: any) { value = `(Unhandled VR or Parsing error for ${tag}: ${el.vr}, ${e?.message || e})` }
              break
          }
        } catch (e: any) {
          value = `(Parsing error for ${tag} [${el.vr}]: ${e?.message || e})`
        }
      }
      tags[tag] = { value, vr: el.vr ?? 'UN', length: el.length, position: el.dataOffset }
    }

    // ✅ 태그 원본 저장
    uploadedFileEntry.dicomTags = tags

    // ✅ 숫자화된 메타 저장(룰러/스케일바/3D계산 등에서 바로 사용)
    uploadedFileEntry.dicomMeta = {
      spacing: getPixelSpacing(tags),
      orientation: getIOP(tags),  // 선택
      position: getIPP(tags),     // 선택
    }

    // ▼ 이하: 기존 프레임 생성 로직 그대로
    const pixelDataElement = dataSet.elements['x7fe00010']
    if (pixelDataElement) {
      uploadedFileEntry.dicomPixelData = new Uint8Array(
        uploadedFileEntry.data,
        pixelDataElement.dataOffset,
        pixelDataElement.length
      )

      const rows = getDicomNumber(tags['x00280010'], 1)
      const cols = getDicomNumber(tags['x00280011'], 1)
      const samplesPerPixel = getDicomNumber(tags['x00280002'], 1)
      const bitsAllocated = getDicomNumber(tags['x00280100'], 8)
      const photometricInterpretation = tags['x00280004']?.value || 'MONOCHROME2'
      const pixelRepresentation = getDicomNumber(tags['x00280103'], 0)
      const numFrames = getDicomNumber(tags['x00280008'], 1)

      const wcTag = tags['x00281050']?.value
      const wwTag = tags['x00281051']?.value
      const wc = typeof wcTag === 'string' ? Number(wcTag.split('\\')[0]) : 0
      const ww = typeof wwTag === 'string' ? Number(wwTag.split('\\')[0]) : 0

      const rescaleSlope = getDicomNumber(tags['x00281053'], 1)
      const rescaleIntercept = getDicomNumber(tags['x00281052'], 0)

      const frames: ImageData[] = []
      const pb = uploadedFileEntry.dicomPixelData

      for (let i = 0; i < numFrames; i++) {
        const frameByteLen = rows * cols * samplesPerPixel * (bitsAllocated / 8)
        const frameOffset = i * frameByteLen
        const buf = pb.slice(frameOffset, frameOffset + frameByteLen)

        const img = new ImageData(cols, rows)

        const _wc = wc !== 0 ? wc : 40
        const _ww = ww !== 0 ? ww : 120
        const lower = _wc - _ww / 2
        const upper = _wc + _ww / 2

        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const pixelIndex = y * cols + x
            const bufferIndex = samplesPerPixel === 1 ? pixelIndex : pixelIndex * samplesPerPixel
            let pv = 0

            if (bitsAllocated === 8) {
              pv = buf[bufferIndex]
            } else if (bitsAllocated === 16) {
              const lo = buf[bufferIndex * 2]
              const hi = buf[bufferIndex * 2 + 1]
              pv = (hi << 8) | lo
              if (pixelRepresentation === 1 && (pv & 0x8000)) pv = pv - 0x10000
            } else {
              pv = 0
              console.warn(`Unsupported bitsAllocated in rendering: ${bitsAllocated}`)
            }

            const finalPV = pv * rescaleSlope + rescaleIntercept

            let g = 0
            if (finalPV <= lower) g = 0
            else if (finalPV > upper) g = 255
            else {
              g = Math.floor(((finalPV - lower) / _ww) * 255)
              g = Math.max(0, Math.min(255, g))
            }

            if (photometricInterpretation === 'MONOCHROME1') g = 255 - g

            const di = (y * cols + x) * 4
            img.data[di    ] = g
            img.data[di + 1] = g
            img.data[di + 2] = g
            img.data[di + 3] = 255
          }
        }
        frames.push(img)
      }

      uploadedFileEntry.dicomImageFrames = frames
    } else {
      console.warn('DICOM Pixel Data (7FE0,0010) not found.')
    }
  } catch (error: any) {
    console.error('DICOM parse/render error:', error)
    throw new Error(`DICOM 파일 처리 중 오류가 발생했습니다: ${error?.message || error}`)
  }
}
