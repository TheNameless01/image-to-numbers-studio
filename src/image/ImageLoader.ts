import {
  DEFAULT_IMAGE_TRANSFORM,
  type ImageTransform,
  type LoadedImageAsset,
} from '../types/image';

const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

export function isAcceptedImageFile(file: File): boolean {
  if (ACCEPTED_TYPES.has(file.type.toLowerCase())) return true;
  return /\.(png|jpe?g|webp)$/i.test(file.name);
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!isAcceptedImageFile(file)) {
      reject(new Error('Unsupported format. Please upload PNG, JPG, JPEG, or WEBP.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function loadImageFromUrl(url: string, name: string): Promise<LoadedImageAsset> {
  const img = await loadImageElement(url);
  // Store a clean reasonable-size data URL so projects persist cleanly offline in IndexedDB
  const maxStore = 1024;
  const scale = Math.min(1, maxStore / Math.max(img.naturalWidth, img.naturalHeight));
  const cw = Math.max(1, Math.round(img.naturalWidth * scale));
  const ch = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas unavailable for image loading.');
  }
  ctx.drawImage(img, 0, 0, cw, ch);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

  return {
    name,
    dataUrl,
    width: cw,
    height: ch,
    transform: { ...DEFAULT_IMAGE_TRANSFORM },
  };
}

export async function loadImageFromFile(file: File): Promise<LoadedImageAsset> {
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawUrl);

  // Downsample huge uploads safely to prevent memory pressure in IndexedDB
  const maxStore = 1440;
  const scale = Math.min(1, maxStore / Math.max(img.naturalWidth, img.naturalHeight));
  let dataUrl = rawUrl;
  let width = img.naturalWidth;
  let height = img.naturalHeight;

  if (scale < 1) {
    width = Math.max(1, Math.round(img.naturalWidth * scale));
    height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    }
  }

  return {
    name: file.name.replace(/\.[^.]+$/, '') || 'Uploaded Photo',
    dataUrl,
    width,
    height,
    transform: { ...DEFAULT_IMAGE_TRANSFORM },
  };
}

/**
 * Renders the loaded image with crop, rotation, flip, and safe maxDimension
 * into an ImageData canvas ready for the image analysis engine.
 */
export async function renderTransformedCanvas(
  dataUrl: string,
  transform: ImageTransform
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(dataUrl);

  const sx = Math.max(0, Math.min(0.9, transform.cropX)) * img.naturalWidth;
  const sy = Math.max(0, Math.min(0.9, transform.cropY)) * img.naturalHeight;
  const sw = Math.max(1, Math.min(img.naturalWidth - sx, transform.cropW * img.naturalWidth));
  const sh = Math.max(1, Math.min(img.naturalHeight - sy, transform.cropH * img.naturalHeight));

  const rot = ((transform.rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const orientedW = swap ? sh : sw;
  const orientedH = swap ? sw : sh;

  const maxDim = Math.max(128, Math.min(720, transform.maxDimension));
  const scale = Math.min(1, maxDim / Math.max(orientedW, orientedH));
  const tw = Math.max(32, Math.round(orientedW * scale));
  const th = Math.max(32, Math.round(orientedH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context.');
  }

  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, tw, th);
  ctx.translate(tw / 2, th / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(transform.flipX ? -1 : 1, transform.flipY ? -1 : 1);

  const drawW = swap ? th : tw;
  const drawH = swap ? tw : th;
  ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  return canvas;
}
