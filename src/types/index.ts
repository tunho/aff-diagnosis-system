export interface UploadedFile {
  file: File
  type: 'image' | 'dicom'
  data: ArrayBuffer
  info: { name: string; size: number; type: string; lastModified: number }
  dicomTags?: Record<string, { value: any; vr: string; length: number; position: number }>
  dicomPixelData?: Uint8Array
  dicomImageFrames?: ImageData[]
  result?: { imgType: string; affCount: number; resultImageUrl: string }
  /** 🔥 파싱 시 숫자화해 저장: 룰러/스케일바 등에서 바로 사용 */
  dicomMeta?: {
    spacing: DicomSpacing
    orientation?: DicomOrientation
    position?: DicomPosition
  }
}

// 캔버스에서 사용하던 ImageState 타입도 함께 관리하면 좋습니다.
export interface ImageState {
  img: HTMLImageElement;
  scale: number;
  offsetX: number;
  offsetY: number;
}


export type DicomSpacing = {
  /** 행 방향(mm/px) — DICOM Pixel Spacing의 첫 값 */
  row: number
  /** 열 방향(mm/px) — DICOM Pixel Spacing의 두 번째 값 */
  col: number
  /** DICOM이면 'mm', 그 외엔 'px' */
  unit: 'mm' | 'px'
}

export type DicomOrientation = {
  /** ImageOrientationPatient의 Row direction cosines [r1,r2,r3] */
  row: [number, number, number]
  /** ImageOrientationPatient의 Column direction cosines [c1,c2,c3] */
  col: [number, number, number]
}

export type DicomPosition = [number, number, number] // ImagePositionPatient(mm)