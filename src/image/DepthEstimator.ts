/**
 * Multi-cue artistic depth estimator.
 * Combines smoothed luminance, structural edge preservation, foreground bias,
 * and low-frequency form shading into a cohesive relief heightfield.
 * Note: This is an artistic volumetric interpretation, not unseen-side geometry recovery.
 */
export function estimateDepth(
  luminance: Float32Array,
  edges: Float32Array,
  width: number,
  height: number
): Float32Array {
  const count = width * height;
  const smoothA = new Float32Array(count);
  const smoothB = new Float32Array(count);

  // Separable box blur pass 1 (radius 4)
  const r1 = 4;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let s = 0;
      let c = 0;
      const x0 = Math.max(0, x - r1);
      const x1 = Math.min(width - 1, x + r1);
      for (let nx = x0; nx <= x1; nx++) {
        s += luminance[row + nx];
        c++;
      }
      smoothA[row + x] = s / c;
    }
  }
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r1);
    const y1 = Math.min(height - 1, y + r1);
    for (let x = 0; x < width; x++) {
      let s = 0;
      let c = 0;
      for (let ny = y0; ny <= y1; ny++) {
        s += smoothA[ny * width + x];
        c++;
      }
      smoothB[y * width + x] = s / c;
    }
  }

  // Separable broader blur pass 2 (radius 11) for macro spherical volume
  const r2 = 11;
  const macro = new Float32Array(count);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let s = 0;
      let c = 0;
      const x0 = Math.max(0, x - r2);
      const x1 = Math.min(width - 1, x + r2);
      for (let nx = x0; nx <= x1; nx += 2) {
        s += smoothB[row + nx];
        c++;
      }
      smoothA[row + x] = s / c;
    }
  }
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r2);
    const y1 = Math.min(height - 1, y + r2);
    for (let x = 0; x < width; x++) {
      let s = 0;
      let c = 0;
      for (let ny = y0; ny <= y1; ny += 2) {
        s += smoothA[ny * width + x];
        c++;
      }
      macro[y * width + x] = s / c;
    }
  }

  // Combine macro form + mid luminance + subtle edge crease + gentle center dome bias
  const depth = new Float32Array(count);
  const cx = width * 0.5;
  const cy = height * 0.48;
  const invRx = 1 / Math.max(1, width * 0.55);
  const invRy = 1 / Math.max(1, height * 0.55);

  for (let y = 0; y < height; y++) {
    const dy = (y - cy) * invRy;
    for (let x = 0; x < width; x++) {
      const dx = (x - cx) * invRx;
      const dist2 = dx * dx + dy * dy;
      const centerDome = Math.max(0, 1 - dist2 * 0.65);

      const idx = y * width + x;
      const lum = luminance[idx];
      const form = macro[idx];
      const mid = smoothB[idx];
      const crease = edges[idx] * 0.08;

      // Foreground brightness gate keeps dark background recessed
      const fgMask = Math.min(1, lum * 2.2);
      const h = (form * 0.45 + mid * 0.3 + lum * 0.25 + crease) * (0.65 + 0.35 * centerDome) * (0.2 + 0.8 * fgMask);
      depth[idx] = Math.max(0, Math.min(1, h));
    }
  }

  return depth;
}
