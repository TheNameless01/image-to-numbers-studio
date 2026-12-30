export type ReconstructionMode = 'relief' | 'sculpture';

export type ArrangementMode =
  | 'adaptive'
  | 'regular'
  | 'edge-following'
  | 'texture-sensitive'
  | 'variable-size'
  | 'variable-rotation'
  | 'custom-sequence';

export type ThemePaletteId = 'obsidian' | 'gallery' | 'graphite' | 'custom';

export type QualityLevel = 'eco' | 'balanced' | 'high';

export interface ThemePalette {
  id: ThemePaletteId;
  label: string;
  background: string; // hex
  minDigitGray: number; // 0..1
  maxDigitGray: number; // 0..1
  invertMapping: boolean;
}

export interface GlyphRecord {
  id: number;
  x: number;
  y: number;
  z: number;
  originX: number;
  originY: number;
  originZ: number;
  scale: number;
  originScale: number;
  rotation: number; // radians Z-roll
  originRotation: number;
  digit: number; // 0..9
  originDigit: number;
  brightness: number; // 0..1
  originBrightness: number;
  opacity: number; // 0..1
  originOpacity: number;
  densityPriority: number; // 0..1
  layer: number; // 0 = front shell, >0 = sculpture internal/rear strata
  edgeStrength: number; // 0..1
  selected: boolean;
  phase: number; // deterministic phase seed for fluid coherence
}

export interface ReconstructionConfig {
  mode: ReconstructionMode;
  arrangement: ArrangementMode;
  density: number; // 0.2..1.0
  fidelity: number; // 0..1 (balance vs artistic freedom)
  detailBias: number; // 0..1 (edge/texture priority)
  readability: number; // 0..1 (glyph crispness/size floor)
  minScale: number; // 0.3..1.5
  maxScale: number; // 0.8..3.2
  rotationStrength: number; // 0..1
  contrast: number; // 0.5..2.0
  brightnessShift: number; // -0.4..0.4
  threshold: number; // 0..0.45 cull dark background
  invertBrightness: boolean;
  customSequence: string; // e.g. "0123456789" or "314159"
  spacingJitter: number; // 0..1
  // Relief settings
  reliefDepth: number; // 0..4.5
  surfaceCurvature: number; // -1..1
  // Sculpture settings
  sculptureThickness: number; // 0.5..6.0
  depthExaggeration: number; // 0.5..3.0
  layerSeparation: number; // 0.1..2.0
  layerCount: number; // 2..6
  volumeDistribution: number; // 0..1
  surfaceDeformation: number; // 0..1
  volumeCompletion: boolean;
}

export const THEME_PALETTES: Record<Exclude<ThemePaletteId, 'custom'>, ThemePalette> = {
  obsidian: {
    id: 'obsidian',
    label: 'Black / White',
    background: '#050506',
    minDigitGray: 0.18,
    maxDigitGray: 0.98,
    invertMapping: false,
  },
  gallery: {
    id: 'gallery',
    label: 'White / Black',
    background: '#f2f2f0',
    minDigitGray: 0.04,
    maxDigitGray: 0.72,
    invertMapping: true,
  },
  graphite: {
    id: 'graphite',
    label: 'Gray / Silver',
    background: '#2b2b2e',
    minDigitGray: 0.52,
    maxDigitGray: 0.98,
    invertMapping: false,
  },
};

export const DEFAULT_RECONSTRUCTION_CONFIG: ReconstructionConfig = {
  mode: 'relief',
  arrangement: 'adaptive',
  density: 0.62,
  fidelity: 0.82,
  detailBias: 0.68,
  readability: 0.55,
  minScale: 0.55,
  maxScale: 1.95,
  rotationStrength: 0.42,
  contrast: 1.18,
  brightnessShift: 0.02,
  threshold: 0.045,
  invertBrightness: false,
  customSequence: '0123456789',
  spacingJitter: 0.18,
  reliefDepth: 1.85,
  surfaceCurvature: 0.22,
  sculptureThickness: 2.8,
  depthExaggeration: 1.45,
  layerSeparation: 0.72,
  layerCount: 4,
  volumeDistribution: 0.65,
  surfaceDeformation: 0.25,
  volumeCompletion: true,
};
