import axios from 'axios';
import type { UploadedFile } from '..//types';
import { imageDataToFile, asFile } from '../lib/image/io';

export type PredictResponse = {
  imgtype: string;
  aff_count: number;
  result_image: string | null;
};

/** 업로드용 파일 결정: DICOM이면 현재 프레임 PNG로 변환, 아니면 원본 */
export async function getUploadableFile(
  cf: UploadedFile,
  frameIdx: number
): Promise<File> {
  const original = asFile(cf.file, cf.info.name || 'upload.png');
  const name = original.name || 'upload.png';  
  const ext = name.split('.').pop()?.toLowerCase() || '';
  const mime = (original.type || '').toLowerCase();

  const isDicom =
    ext === 'dcm' || mime === 'application/dicom' || mime === 'application/dicom+json';
  const isImage = /^image\/(png|jpeg)$/.test(mime) || ['png', 'jpg', 'jpeg'].includes(ext);

  if (isDicom) {
    if (cf.dicomImageFrames?.length) {
      const idx = Math.min(Math.max(0, frameIdx), cf.dicomImageFrames.length - 1);
      const frame = cf.dicomImageFrames[idx];
      const outName = name.replace(/\.dcm$/i, '') + `_f${idx}.png`;
      return imageDataToFile(frame, outName, 'image/png');
    }
    return original; // 파싱 전이면 원본 DICOM 그대로
  }

  if (isImage) return original;
  return original; // 기타 타입은 일단 원본
}

/** 백엔드 예측 호출 */
export async function uploadPredict(
  file: File,
  baseUrl = 'http://localhost:8000'
): Promise<PredictResponse> {
  const formData = new FormData();
  formData.append('file', file, file.name);
  const { data } = await axios.post<PredictResponse>(`${baseUrl}/upload/predict`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}