export interface BrightnessResult {
  luminance: Float32Array;
  contrast: Float32Array;
  meanLuminance: number;
}

/**
 * Computes Rec.709 normalized grayscale luminance and local contrast.
 * L = 0.2126R + 0.7152G + 0.0722B (normalized 0..1)
 */
export function analyzeBrightness(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): BrightnessResult {
  const count = width * height;
  const luminance = new Float32Array(count);
  const contrast = new Float32Array(count);

  let sum = 0;
  let minL = 1;
  let maxL = 0;

  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const r = rgba[p] / 255;
    const g = rgba[p + 1] / 255;
    const b = rgba[p + 2] / 255;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luminance[i] = l;
    sum += l;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
  }

  // Gentle range normalization only when image has very low dynamic range
  const range = maxL - minL;
  if (range > 0.05 && range < 0.75) {
    for (let i = 0; i < count; i++) {
      luminance[i] = (luminance[i] - minL) / range;
    }
  }

  // Compute local contrast using 3x3 neighborhood spread
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(width - 1, x + 1);
      let lo = 1;
      let hi = 0;
      for (let ny = y0; ny <= y1; ny++) {
        const row = ny * width;
        for (let nx = x0; nx <= x1; nx++) {
          const v = luminance[row + nx];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
      contrast[y * width + x] = hi - lo;
    }
  }

  return {
    luminance,
    contrast,
    meanLuminance: count > 0 ? sum / count : 0,
  };
}
