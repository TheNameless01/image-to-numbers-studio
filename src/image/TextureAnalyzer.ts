export interface TextureResult {
  texture: Float32Array;
  detailScore: number;
}

/**
 * Computes local standard-deviation texture map over a 5x5 stride window
 * to identify hair, stone pores, fabric weave, and architectural grain.
 */
export function analyzeTexture(
  luminance: Float32Array,
  width: number,
  height: number
): TextureResult {
  const count = width * height;
  const texture = new Float32Array(count);
  let sumTex = 0;
  let maxTex = 0.0001;

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 2);
    const y1 = Math.min(height - 1, y + 2);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 2);
      const x1 = Math.min(width - 1, x + 2);
      let mean = 0;
      let m2 = 0;
      let n = 0;

      for (let ny = y0; ny <= y1; ny += 2) {
        const row = ny * width;
        for (let nx = x0; nx <= x1; nx += 2) {
          n++;
          const v = luminance[row + nx];
          const delta = v - mean;
          mean += delta / n;
          m2 += delta * (v - mean);
        }
      }

      const std = n > 1 ? Math.sqrt(Math.max(0, m2 / n)) : 0;
      texture[y * width + x] = std;
      if (std > maxTex) maxTex = std;
    }
  }

  const norm = Math.max(0.12, maxTex * 0.85);
  for (let i = 0; i < count; i++) {
    const v = Math.min(1, texture[i] / norm);
    texture[i] = v;
    sumTex += v;
  }

  return {
    texture,
    detailScore: count > 0 ? sumTex / count : 0,
  };
}
