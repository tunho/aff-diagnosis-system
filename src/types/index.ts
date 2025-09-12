export interface UploadedFile {
  file: File;
  type: 'image' | 'dicom';
  data: ArrayBuffer;
  info: { 
    name: string; 
    size: number; 
    type: string; 
    lastModified: number; 
  };
  dicomTags?: Record<string, { 
    value: any; 
    vr: string; 
    length: number; 
    position: number; 
  }>;
  dicomPixelData?: Uint8Array;
  dicomImageFrames?: ImageData[];
  result?: {
    imgType: string;
    affCount: number;
    resultImageUrl: string;
  };
}

// 캔버스에서 사용하던 ImageState 타입도 함께 관리하면 좋습니다.
export interface ImageState {
  img: HTMLImageElement;
  scale: number;
  offsetX: number;
  offsetY: number;
}