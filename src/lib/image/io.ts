// 순수 유틸: ImageData <-> File, Blob -> File
export const imageDataToFile = (
  img: ImageData,
  filename = 'frame.png',
  type: 'image/png' | 'image/jpeg' = 'image/png',
  quality?: number
): Promise<File> => {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return reject(new Error('Canvas 2D context not available'));
    ctx.putImageData(img, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('이미지 변환 실패'));
      resolve(new File([blob], filename, { type }));
    }, type, quality);
  });
}

export const asFile = (b: Blob, fallbackName = 'upload.png'): File => {
  if (b instanceof File) return b;
  const inferred = b.type?.includes('jpeg') ? 'jpg'
                : b.type?.includes('png')  ? 'png'
                : 'png';
  const name = /\.[a-z0-9]+$/i.test(fallbackName) ? fallbackName : `${fallbackName}.${inferred}`;
  const type = b.type || (inferred === 'jpg' ? 'image/jpeg' : 'image/png');
  return new File([b], name, { type });
}
