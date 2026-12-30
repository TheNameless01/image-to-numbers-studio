import type { GlyphRecord, QualityLevel, ReconstructionConfig } from '../types/character';
import type { ImageAnalysisData } from '../types/image';
import { applyReliefGeometry } from './ReliefRenderer';
import { buildSculptureGeometry } from './SculptureRenderer';

export interface ReconstructionResult {
  records: GlyphRecord[];
  worldWidth: number;
  worldHeight: number;
  maxZ: number;
}

const QUALITY_CAPS: Record<QualityLevel, number> = {
  eco: 8500,
  balanced: 18500,
  high: 32000,
};

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

function parseSequence(seq: string): number[] {
  const digits = seq.replace(/[^0-9]/g, '');
  if (!digits.length) return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  return Array.from(digits).map((ch) => Number(ch));
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Generates adaptive, visually recognizable numerical reconstructions
 * using empirically measured glyph ink weights and multi-map analysis data.
 */
export function reconstructNumerals(
  analysis: ImageAnalysisData,
  config: ReconstructionConfig,
  sortedByDensity: number[],
  quality: QualityLevel
): ReconstructionResult {
  const aspect = Math.max(0.45, Math.min(2.2, analysis.aspectRatio));
  const worldHeight = aspect >= 1 ? 7.2 / aspect : 7.6;
  const worldWidth = worldHeight * aspect;
  const halfW = worldWidth * 0.5;
  const halfH = worldHeight * 0.5;

  const maxTotal = QUALITY_CAPS[quality];
  const baseTargetBudget = config.mode === 'sculpture'
    ? Math.floor(maxTotal * 0.52)
    : maxTotal;

  // Compute adaptive sampling grid resolution from density control
  const densityFactor = 0.25 + config.density * 0.85;
  const estCells = Math.min(baseTargetBudget * 1.15, 2200 + densityFactor * densityFactor * 20000);
  const rows = Math.max(24, Math.min(220, Math.round(Math.sqrt(estCells / aspect))));
  const cols = Math.max(24, Math.min(240, Math.round(rows * aspect)));

  const cellW = worldWidth / cols;
  const cellH = worldHeight / rows;
  const baseScale = Math.max(cellW, cellH) * 1.24;

  const customSeq = parseSequence(config.customSequence);
  const weightMap = config.invertBrightness ? [...sortedByDensity].reverse() : sortedByDensity;

  const sampleAt = (u: number, v: number) => {
    const cu = clamp01(u);
    const cv = clamp01(v);
    const ix = Math.min(analysis.width - 1, Math.floor(cu * analysis.width));
    const iy = Math.min(analysis.height - 1, Math.floor(cv * analysis.height));
    const idx = iy * analysis.width + ix;
    return {
      lum: analysis.luminance[idx],
      contrast: analysis.contrast[idx],
      edge: analysis.edges[idx],
      angle: analysis.edgeAngle[idx],
      tex: analysis.texture[idx],
      depth: analysis.depth[idx],
    };
  };

  const applyTone = (rawLum: number) => {
    let v = (rawLum - 0.5) * config.contrast + 0.5 + config.brightnessShift;
    if (config.invertBrightness) v = 1 - v;
    return clamp01(v);
  };

  const pickDigit = (tone: number, seed: number, idxCounter: number, edge: number): number => {
    if (config.arrangement === 'custom-sequence') {
      return customSeq[idxCounter % customSeq.length];
    }
    // Map tone to empirical ink density, with slight freedom jitter when fidelity < 1
    const freedom = (1 - config.fidelity) * 2.6;
    const edgeBoost = edge * config.detailBias * 0.16;
    const pos = clamp01(tone + edgeBoost) * 9;
    const jitter = (seededRandom(seed) - 0.5) * freedom;
    const rank = Math.max(0, Math.min(9, Math.round(pos + jitter)));
    return weightMap[rank];
  };

  const records: GlyphRecord[] = [];
  let idCounter = 0;

  // For adaptive mode, merge calm 2x2 macro regions into single bold numerals
  // and split high-edge / high-detail regions into fine crisp micro-numerals.
  const usedMacro = config.arrangement === 'adaptive'
    ? new Uint8Array(Math.ceil(cols / 2) * Math.ceil(rows / 2))
    : null;
  const macroCols = Math.ceil(cols / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      const v = (r + 0.5) / rows;
      const sample = sampleAt(u, v);
      const tone = applyTone(sample.lum);

      // Importance priority combining brightness, edges, contrast & micro-texture
      const importance = clamp01(
        sample.edge * 0.45 +
        sample.tex * 0.25 +
        sample.contrast * 0.3
      );

      // Cull near-pure black background below threshold (except crisp silhouette edges)
      const effectiveFloor = config.threshold * (1 - sample.edge * 0.55);
      if (tone < effectiveFloor && sample.edge < 0.22) continue;

      let wx = -halfW + u * worldWidth;
      let wy = halfH - v * worldHeight;
      let sizeMul = 1.0;
      let rot = 0;
      let opacity = 0.28 + tone * 0.72;
      const seed = r * 197.3 + c * 91.7 + 1.3;

      if (config.arrangement === 'adaptive' && usedMacro) {
        const mc = c >> 1;
        const mr = r >> 1;
        const mIdx = mr * macroCols + mc;

        // If inside a low-detail calm region, place ONE larger readable digit for the 2x2 block
        const detailThreshold = 0.28 - config.detailBias * 0.18;
        if (importance < detailThreshold && tone < 0.78 && sample.edge < 0.2) {
          if (usedMacro[mIdx] === 1) continue;
          if ((c & 1) === 0 && (r & 1) === 0) {
            usedMacro[mIdx] = 1;
            const uM = Math.min(1, (c + 1) / cols);
            const vM = Math.min(1, (r + 1) / rows);
            wx = -halfW + uM * worldWidth;
            wy = halfH - vM * worldHeight;
            sizeMul = 1.48 + (1 - config.readability) * 0.25;
            opacity = 0.24 + tone * 0.62;
          }
        } else {
          // High-detail region: keep crisp small numerals, add micro-fill on strongest edges
          sizeMul = 0.78 + tone * 0.48 + sample.edge * 0.18;
          opacity = 0.45 + tone * 0.55;
        }

        // Subtle organic jitter so grid rigidity dissolves
        const jit = config.spacingJitter * (1 - config.fidelity * 0.55) * 0.42;
        wx += (seededRandom(seed + 11) - 0.5) * cellW * jit;
        wy += (seededRandom(seed + 23) - 0.5) * cellH * jit;
        rot = sample.edge > 0.18
          ? sample.angle * config.rotationStrength * 0.55
          : (seededRandom(seed + 37) - 0.5) * 0.35 * config.rotationStrength;
      } else if (config.arrangement === 'regular') {
        sizeMul = 0.85 + tone * 0.28;
        rot = 0;
        opacity = 0.25 + tone * 0.75;
      } else if (config.arrangement === 'edge-following') {
        // Align characters tangentially along Sobel contours
        const blend = clamp01(sample.edge * 2.2);
        rot = sample.angle * config.rotationStrength * (0.35 + 0.65 * blend);
        sizeMul = sample.edge > 0.2 ? 0.72 + sample.edge * 0.55 : 0.92 + tone * 0.45;
        const jit = config.spacingJitter * 0.35;
        wx += (seededRandom(seed + 5) - 0.5) * cellW * jit;
        wy += (seededRandom(seed + 9) - 0.5) * cellH * jit;
        opacity = 0.32 + Math.max(tone, sample.edge * 0.9) * 0.68;
      } else if (config.arrangement === 'texture-sensitive') {
        // Skip very flat dim areas, cluster dynamically on rich textures
        if (sample.tex < 0.08 && tone < 0.22) continue;
        const jit = (0.15 + sample.tex * 0.55) * Math.max(0.25, config.spacingJitter);
        wx += (seededRandom(seed + 17) - 0.5) * cellW * jit * 1.4;
        wy += (seededRandom(seed + 29) - 0.5) * cellH * jit * 1.4;
        sizeMul = 0.68 + (1 - sample.tex) * 0.7 + tone * 0.42;
        rot = (sample.angle * sample.tex * 0.65 + (seededRandom(seed + 41) - 0.5) * 0.6) * config.rotationStrength;
      } else if (config.arrangement === 'variable-size') {
        // Bold expressive scale variance driven by luminance and local contrast
        const sizeCurve = Math.pow(tone, 0.78);
        sizeMul = 0.55 + sizeCurve * 1.35 + sample.contrast * 0.25;
        rot = (seededRandom(seed + 13) - 0.5) * 0.28 * config.rotationStrength;
        const jit = config.spacingJitter * 0.28;
        wx += (seededRandom(seed + 19) - 0.5) * cellW * jit;
        wy += (seededRandom(seed + 31) - 0.5) * cellH * jit;
      } else if (config.arrangement === 'variable-rotation') {
        // Smooth swirling flow-field angle blended with image edges
        const flowAngle = Math.sin(wx * 0.75) * Math.cos(wy * 0.72) * 1.25;
        rot = (flowAngle * 0.65 + sample.angle * 0.35) * config.rotationStrength;
        sizeMul = 0.75 + tone * 0.7;
        const jit = config.spacingJitter * 0.38;
        wx += (seededRandom(seed + 43) - 0.5) * cellW * jit;
        wy += (seededRandom(seed + 53) - 0.5) * cellH * jit;
      } else if (config.arrangement === 'custom-sequence') {
        sizeMul = 0.58 + tone * 0.92 + sample.edge * 0.18;
        rot = sample.angle * 0.28 * config.rotationStrength;
        opacity = 0.28 + tone * 0.72;
      }

      // Apply user min/max scale limits + readability floor
      const clampedMul = Math.max(config.minScale, Math.min(config.maxScale, sizeMul));
      const readabilityBoost = 0.85 + config.readability * 0.34;
      const finalScale = baseScale * clampedMul * readabilityBoost;
      const finalBrightness = clamp01(tone * 0.9 + sample.edge * config.detailBias * 0.14);
      const digit = pickDigit(tone, seed + 71, idCounter, sample.edge);

      records.push({
        id: idCounter++,
        x: wx,
        y: wy,
        z: 0,
        originX: wx,
        originY: wy,
        originZ: 0,
        scale: finalScale,
        originScale: finalScale,
        rotation: rot,
        originRotation: rot,
        digit,
        originDigit: digit,
        brightness: finalBrightness,
        originBrightness: finalBrightness,
        opacity: clamp01(opacity),
        originOpacity: clamp01(opacity),
        densityPriority: importance,
        layer: 0,
        edgeStrength: sample.edge,
        selected: false,
        phase: seededRandom(seed + 97),
      });
    }
  }

  // If dense/bright imagery produced more primary digits than baseTargetBudget,
  // downsample uniformly across the WHOLE image rather than truncating bottom rows.
  let finalRecords = records;
  if (finalRecords.length > baseTargetBudget) {
    const sampled: GlyphRecord[] = [];
    const step = finalRecords.length / baseTargetBudget;
    for (let k = 0; k < baseTargetBudget; k++) {
      const rec = finalRecords[Math.min(finalRecords.length - 1, Math.floor(k * step))];
      rec.id = k;
      sampled.push(rec);
    }
    finalRecords = sampled;
  }

  // Secondary contour pass: add extra ultra-crisp micro-digits along dominant edges
  // distributed evenly across the ENTIRE image so eyes, lips, and lower contours stay sharp.
  if (config.detailBias > 0.3 && finalRecords.length < baseTargetBudget) {
    const contourBudget = baseTargetBudget - finalRecords.length;
    const contourCandidates: GlyphRecord[] = [];
    const step = config.density > 0.7 ? 1 : 2;
    for (let r = 1; r < rows - 1; r += step) {
      for (let c = 1; c < cols - 1; c += step) {
        const u = (c + 0.5) / cols;
        const v = (r + 0.5) / rows;
        const s = sampleAt(u, v);
        if (s.edge < 0.42 - config.detailBias * 0.16) continue;

        const tone = applyTone(s.lum);
        if (tone < config.threshold * 0.5 && s.edge < 0.55) continue;

        const seed = r * 313.1 + c * 149.9 + 5.7;
        const wx = -halfW + u * worldWidth + (seededRandom(seed) - 0.5) * cellW * 0.45;
        const wy = halfH - v * worldHeight + (seededRandom(seed + 3) - 0.5) * cellH * 0.45;
        const sc = baseScale * Math.max(0.45, config.minScale * 0.85) * (0.75 + s.edge * 0.38);
        const digit = pickDigit(Math.max(tone, s.edge * 0.85), seed + 17, idCounter, s.edge);
        const rot = s.angle * config.rotationStrength * 0.7;

        contourCandidates.push({
          id: idCounter++,
          x: wx,
          y: wy,
          z: 0,
          originX: wx,
          originY: wy,
          originZ: 0,
          scale: sc,
          originScale: sc,
          rotation: rot,
          originRotation: rot,
          digit,
          originDigit: digit,
          brightness: clamp01(Math.max(tone, s.edge * 0.92)),
          originBrightness: clamp01(Math.max(tone, s.edge * 0.92)),
          opacity: clamp01(0.58 + s.edge * 0.4),
          originOpacity: clamp01(0.58 + s.edge * 0.4),
          densityPriority: 1,
          layer: 0,
          edgeStrength: s.edge,
          selected: false,
          phase: seededRandom(seed + 61),
        });
      }
    }

    if (contourCandidates.length <= contourBudget) {
      for (let i = 0; i < contourCandidates.length; i++) {
        finalRecords.push(contourCandidates[i]);
      }
    } else {
      const cStep = contourCandidates.length / contourBudget;
      for (let k = 0; k < contourBudget; k++) {
        finalRecords.push(contourCandidates[Math.min(contourCandidates.length - 1, Math.floor(k * cStep))]);
      }
    }
  }

  // Apply 3D spatial mode: Relief OR volumetric Sculpture
  let maxZ = 1.0;

  if (config.mode === 'relief') {
    maxZ = applyReliefGeometry(finalRecords, analysis, config, worldWidth, worldHeight);
  } else {
    const sculpted = buildSculptureGeometry(
      finalRecords,
      analysis,
      config,
      worldWidth,
      worldHeight,
      maxTotal
    );
    finalRecords = sculpted.records;
    maxZ = sculpted.maxZ;
  }

  return {
    records: finalRecords,
    worldWidth,
    worldHeight,
    maxZ,
  };
}
