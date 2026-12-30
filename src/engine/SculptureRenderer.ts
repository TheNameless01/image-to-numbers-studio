import type { GlyphRecord, ReconstructionConfig } from '../types/character';
import type { ImageAnalysisData } from '../types/image';

/**
 * Generates a genuinely distinct volumetric Numerical Sculpture interpretation
 * from the front-facing analysis data:
 * - Sculpted front shell with exaggerated depth
 * - Internal stacked cross-section strata that reveal depth from side/top orbits
 * - Tapered procedural rear volume completion shell (clearly artistic, not unseen-side capture)
 */
export function buildSculptureGeometry(
  frontRecords: GlyphRecord[],
  analysis: ImageAnalysisData,
  config: ReconstructionConfig,
  worldW: number,
  worldH: number,
  maxTotal = 32000
): { records: GlyphRecord[]; maxZ: number } {
  const halfW = worldW * 0.5;
  const halfH = worldH * 0.5;
  const thickness = config.sculptureThickness;
  const exag = config.depthExaggeration;
  const layerSep = config.layerSeparation;
  const layerCount = Math.max(2, Math.min(6, Math.round(config.layerCount)));
  const spread = config.volumeDistribution;
  const deform = config.surfaceDeformation;

  const out: GlyphRecord[] = [];
  const frontMeta: Array<{ g: GlyphRecord; frontZ: number; dome: number; lum: number; edge: number }> = [];
  let maxZ = 1.0;
  let nextId = 0;

  const sampleDepth = (wx: number, wy: number) => {
    const u = Math.max(0, Math.min(1, (wx + halfW) / Math.max(0.001, worldW)));
    const v = Math.max(0, Math.min(1, 1 - (wy + halfH) / Math.max(0.001, worldH)));
    const ix = Math.min(analysis.width - 1, Math.floor(u * analysis.width));
    const iy = Math.min(analysis.height - 1, Math.floor(v * analysis.height));
    const idx = iy * analysis.width + ix;
    return {
      depth: analysis.depth[idx],
      lum: analysis.luminance[idx],
      edge: analysis.edges[idx],
    };
  };

  // Pass 1: ALWAYS emit the COMPLETE front contour shell (Layer 0) top-to-bottom
  for (let i = 0; i < frontRecords.length; i++) {
    const g = frontRecords[i];
    const { depth, lum, edge } = sampleDepth(g.originX, g.originY);

    const nx = g.originX / Math.max(0.001, halfW);
    const ny = g.originY / Math.max(0.001, halfH);
    const dome = Math.max(0, 1 - (nx * nx + ny * ny) * 0.52);

    const warp = deform > 0.001
      ? Math.sin(g.originY * 1.15 + depth * 3.2) * Math.cos(g.originX * 0.95) * deform * 0.35
      : 0;

    const frontZ = (depth * 0.65 + lum * 0.25 + dome * 0.2 + edge * 0.08 - 0.1) * exag * (thickness * 0.42) + warp;
    const rec: GlyphRecord = {
      ...g,
      id: nextId++,
      originZ: frontZ,
      z: frontZ,
      layer: 0,
    };
    out.push(rec);
    frontMeta.push({ g, frontZ, dome, lum, edge });
    if (Math.abs(frontZ) > maxZ) maxZ = Math.abs(frontZ);
  }

  // Pass 2: Build candidate internal/rear volumetric strata, then sample uniformly
  // across the entire image if candidates exceed the remaining budget.
  const remainingBudget = Math.max(0, maxTotal - out.length);
  if (layerCount > 1 && remainingBudget > 0) {
    const strataCandidates: GlyphRecord[] = [];
    const stride = Math.max(1, Math.round(2.4 - spread * 1.25));

    for (let i = 0; i < frontMeta.length; i++) {
      const { g, frontZ, dome, lum, edge } = frontMeta[i];
      if (!(lum > Math.max(0.1, config.threshold + 0.04) || edge > 0.24)) continue;

      for (let l = 1; l < layerCount; l++) {
        const hash = ((i * 73856093) ^ (l * 19349663)) & 1023;
        const isEdgeAnchor = edge > 0.32 && (hash % 3 === 0);
        const isSampled = (i + l) % (stride + Math.min(2, l - 1)) === 0;
        if (!isEdgeAnchor && !isSampled) continue;

        const frac = l / (layerCount - 1);
        let zPos: number;
        let xyScale: number;
        let alphaMul: number;
        let lumMul: number;

        if (config.volumeCompletion && l === layerCount - 1) {
          zPos = -frontZ * 0.68 - thickness * 0.35 * layerSep;
          xyScale = 0.92 - (1 - dome) * 0.08;
          alphaMul = 0.56 + 0.2 * spread;
          lumMul = 0.72;
        } else {
          const sliceZ = frontZ - frac * thickness * (0.65 + 0.45 * layerSep);
          zPos = sliceZ + Math.sin(g.originX * 1.2 + l * 1.7) * deform * 0.16;
          xyScale = 1 - frac * (0.06 + (1 - spread) * 0.14);
          alphaMul = 0.78 - frac * 0.34;
          lumMul = 0.88 - frac * 0.26;
        }

        const ox = g.originX * xyScale + Math.sin(l * 2.1 + i * 0.17) * deform * 0.14;
        const oy = g.originY * xyScale + Math.cos(l * 1.9 + i * 0.13) * deform * 0.14;
        const layerScale = g.originScale * (0.88 - frac * 0.16);
        const layerOp = Math.max(0.18, Math.min(0.95, g.originOpacity * alphaMul));
        const layerBright = Math.max(0.12, Math.min(1, g.originBrightness * lumMul));

        strataCandidates.push({
          ...g,
          id: 0,
          x: ox,
          y: oy,
          z: zPos,
          originX: ox,
          originY: oy,
          originZ: zPos,
          scale: layerScale,
          originScale: layerScale,
          brightness: layerBright,
          originBrightness: layerBright,
          opacity: layerOp,
          originOpacity: layerOp,
          layer: l,
          phase: (g.phase + l * 0.27) % 1,
          selected: false,
        });
      }
    }

    if (strataCandidates.length <= remainingBudget) {
      for (let i = 0; i < strataCandidates.length; i++) {
        const rec = strataCandidates[i];
        rec.id = nextId++;
        out.push(rec);
        const az = Math.abs(rec.originZ);
        if (az > maxZ) maxZ = az;
      }
    } else {
      const step = strataCandidates.length / remainingBudget;
      for (let k = 0; k < remainingBudget; k++) {
        const rec = strataCandidates[Math.min(strataCandidates.length - 1, Math.floor(k * step))];
        rec.id = nextId++;
        out.push(rec);
        const az = Math.abs(rec.originZ);
        if (az > maxZ) maxZ = az;
      }
    }
  }

  return { records: out, maxZ };
}
