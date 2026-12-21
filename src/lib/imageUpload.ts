import { apiFetch } from './api';

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024; // 15 MB before compression
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.84;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

function compressImageToJpegDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
          const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Image processing is not supported in this browser.');
        }
        // Fill white background so transparent PNGs convert cleanly to JPEG
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const output = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        resolve(output);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode this image file. Please try a JPEG, PNG, or WebP photo.'));
    };
    img.src = objectUrl;
  });
}

export async function uploadImageFromGallery(file: File): Promise<{
  id: number;
  url: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose an image file from your gallery.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Please choose an image smaller than 15 MB.');
  }

  let dataUrl: string;
  if (file.type === 'image/gif' && file.size <= 3.5 * 1024 * 1024) {
    dataUrl = await readFileAsDataUrl(file);
  } else {
    try {
      dataUrl = await compressImageToJpegDataUrl(file);
    } catch {
      // Fallback to raw read if browser canvas cannot decode format and file is small
      if (file.size > 3.5 * 1024 * 1024) {
        throw new Error('Could not compress this image. Please choose a smaller JPEG or PNG photo.');
      }
      dataUrl = await readFileAsDataUrl(file);
    }
  }

  return apiFetch<{
    id: number;
    url: string;
    mimeType: string;
    sizeBytes: number;
  }>('/api/uploads/image', {
    method: 'POST',
    body: JSON.stringify({ dataUrl }),
  });
}
