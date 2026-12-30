import type { GlyphRecord, ReconstructionConfig } from '../types/character';
import type { ImageAnalysisData } from '../types/image';

/**
 * Applies Numerical Relief 3D spatial transformation:
 * Raises each character forward in Z along estimated depth + luminance,
 * optionally bends the entire relief along a gentle cylindrical/spherical curvature.
 */
export function applyReliefGeometry(
  records: GlyphRecord[],
  analysis: ImageAnalysisData,
  config: ReconstructionConfig,
  worldW: number,
  worldH: number
): number {
  const halfW = worldW * 0.5;
  const halfH = worldH * 0.5;
  const depthScale = config.reliefDepth;
  const curve = config.surfaceCurvature;
  let maxZ = 0.5;

  for (let i = 0; i < records.length; i++) {
    const g = records[i];
    const u = Math.max(0, Math.min(1, (g.originX + halfW) / Math.max(0.001, worldW)));
    const v = Math.max(0, Math.min(1, 1 - (g.originY + halfH) / Math.max(0.001, worldH)));

    const ix = Math.min(analysis.width - 1, Math.floor(u * analysis.width));
    const iy = Math.min(analysis.height - 1, Math.floor(v * analysis.height));
    const idx = iy * analysis.width + ix;

    const d = analysis.depth[idx];
    const lum = analysis.luminance[idx];
    const edge = analysis.edges[idx];

    // Relief height preserves readable front face while carving sculpted elevation
    let z = (d * 0.72 + lum * 0.22 + edge * 0.06 - 0.24) * depthScale;

    // Gentle parabolic surface curvature (positive = bowed toward viewer, negative = concave dish)
    const nx = g.originX / Math.max(0.001, halfW);
    const ny = g.originY / Math.max(0.001, halfH);
    const r2 = nx * nx + ny * ny;
    z += -r2 * curve * 1.15;

    g.originZ = z;
    g.z = z;
    g.layer = 0;
    const az = Math.abs(z);
    if (az > maxZ) maxZ = az;
  }

  return maxZ;
}
