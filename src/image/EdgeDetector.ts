export interface EdgeResult {
  edges: Float32Array;
  edgeAngle: Float32Array;
  edgeDensity: number;
}

/**
 * Sobel gradient operator extracting normalized edge magnitudes
 * and tangent angles for edge-following digit alignment.
 */
export function detectEdges(
  luminance: Float32Array,
  width: number,
  height: number
): EdgeResult {
  const count = width * height;
  const edges = new Float32Array(count);
  const edgeAngle = new Float32Array(count);
  let maxMag = 0.0001;
  let strongCount = 0;

  for (let y = 1; y < height - 1; y++) {
    const r0 = (y - 1) * width;
    const r1 = y * width;
    const r2 = (y + 1) * width;
    for (let x = 1; x < width - 1; x++) {
      const tl = luminance[r0 + x - 1];
      const tc = luminance[r0 + x];
      const tr = luminance[r0 + x + 1];
      const ml = luminance[r1 + x - 1];
      const mr = luminance[r1 + x + 1];
      const bl = luminance[r2 + x - 1];
      const bc = luminance[r2 + x];
      const br = luminance[r2 + x + 1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.sqrt(gx * gx + gy * gy);
      const idx = r1 + x;
      edges[idx] = mag;
      // Tangent angle perpendicular to gradient so digits trace contours
      edgeAngle[idx] = Math.atan2(gy, gx) + Math.PI * 0.5;
      if (mag > maxMag) maxMag = mag;
    }
  }

  const norm = Math.max(0.4, Math.min(maxMag, 2.8));
  for (let i = 0; i < count; i++) {
    const v = Math.min(1, edges[i] / norm);
    edges[i] = v;
    if (v > 0.22) strongCount++;
  }

  return {
    edges,
    edgeAngle,
    edgeDensity: count > 0 ? strongCount / count : 0,
  };
}
