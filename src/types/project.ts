import type { GlyphRecord, QualityLevel, ReconstructionConfig, ThemePalette } from './character';
import type { ImageTransform } from './image';
import type { CameraState, FluidConfig, LightingConfig } from './simulation';

export const PROJECT_SCHEMA_VERSION = '1.0.0';

export interface SerializedGlyphs {
  count: number;
  // Compact flat array: 12 floats per glyph
  // [x, y, z, ox, oy, oz, scale, rotation, digit, brightness, opacity, layer]
  data: number[];
}

export interface NumericalProject {
  version: string;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  imageName: string;
  imageDataUrl: string;
  imageWidth: number;
  imageHeight: number;
  imageTransform: ImageTransform;
  reconstruction: ReconstructionConfig;
  palette: ThemePalette;
  fluid: FluidConfig;
  lighting: LightingConfig;
  camera: CameraState;
  quality: QualityLevel;
  editedGlyphs?: SerializedGlyphs;
  thumbnailDataUrl?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: number;
  imageName: string;
  mode: ReconstructionConfig['mode'];
  glyphCount: number;
  thumbnailDataUrl?: string;
}

export interface EngineStats {
  fps: number;
  glyphCount: number;
  selectedCount: number;
  drawCalls: number;
  isSoftwareGl: boolean;
  fluidEnergy: number;
  contextLost: boolean;
}

export interface SelectedGlyphSummary {
  count: number;
  avgDigit: number;
  avgScale: number;
  avgRotationDeg: number;
  avgBrightness: number;
  avgOpacity: number;
  avgDepth: number;
}

export function serializeGlyphs(glyphs: GlyphRecord[]): SerializedGlyphs {
  const data: number[] = new Array(glyphs.length * 12);
  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    const b = i * 12;
    data[b] = Number(g.x.toFixed(4));
    data[b + 1] = Number(g.y.toFixed(4));
    data[b + 2] = Number(g.z.toFixed(4));
    data[b + 3] = Number(g.originX.toFixed(4));
    data[b + 4] = Number(g.originY.toFixed(4));
    data[b + 5] = Number(g.originZ.toFixed(4));
    data[b + 6] = Number(g.scale.toFixed(4));
    data[b + 7] = Number(g.rotation.toFixed(4));
    data[b + 8] = g.digit;
    data[b + 9] = Number(g.brightness.toFixed(4));
    data[b + 10] = Number(g.opacity.toFixed(4));
    data[b + 11] = g.layer;
  }
  return { count: glyphs.length, data };
}

export function deserializeGlyphs(payload: SerializedGlyphs): GlyphRecord[] {
  const count = Math.min(payload.count, Math.floor(payload.data.length / 12));
  const records: GlyphRecord[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const b = i * 12;
    const x = payload.data[b];
    const y = payload.data[b + 1];
    const z = payload.data[b + 2];
    const ox = payload.data[b + 3];
    const oy = payload.data[b + 4];
    const oz = payload.data[b + 5];
    const scale = payload.data[b + 6];
    const rotation = payload.data[b + 7];
    const digit = Math.max(0, Math.min(9, Math.round(payload.data[b + 8])));
    const brightness = payload.data[b + 9];
    const opacity = payload.data[b + 10];
    const layer = payload.data[b + 11];
    records[i] = {
      id: i,
      x,
      y,
      z,
      originX: ox,
      originY: oy,
      originZ: oz,
      scale,
      originScale: scale,
      rotation,
      originRotation: rotation,
      digit,
      originDigit: digit,
      brightness,
      originBrightness: brightness,
      opacity,
      originOpacity: opacity,
      densityPriority: 0.5,
      layer,
      edgeStrength: 0,
      selected: false,
      phase: (i * 0.61803398875) % 1,
    };
  }
  return records;
}
