import classicalBustUrl from '../assets/images/sample_classical_bust_1798588933336.jpg';
import profileStudyUrl from '../assets/images/sample_chiaroscuro_portrait_1798588933149.jpg';
import spiralAtriumUrl from '../assets/images/sample_brutalist_arch_1798588934136.jpg';

export type AnalysisMapType =
  | 'original'
  | 'grayscale'
  | 'brightness'
  | 'edges'
  | 'texture'
  | 'depth';

export interface ImageTransform {
  rotation: number; // degrees: 0, 90, 180, 270
  flipX: boolean;
  flipY: boolean;
  cropX: number; // 0..1
  cropY: number; // 0..1
  cropW: number; // 0.1..1
  cropH: number; // 0.1..1
  maxDimension: number; // safe analysis resolution limit
}

export interface ImageAnalysisData {
  width: number;
  height: number;
  aspectRatio: number;
  luminance: Float32Array; // 0..1 Rec.709 normalized
  contrast: Float32Array; // 0..1 local contrast
  edges: Float32Array; // 0..1 Sobel magnitude
  edgeAngle: Float32Array; // radians tangent angle along contour
  texture: Float32Array; // 0..1 local variance / micro-detail
  depth: Float32Array; // 0..1 artistic depth interpretation
  meanLuminance: number;
  edgeDensity: number;
  detailScore: number;
}

export interface AnalysisPreviews {
  original: string;
  grayscale: string;
  brightness: string;
  edges: string;
  texture: string;
  depth: string;
}

export interface LoadedImageAsset {
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  transform: ImageTransform;
}

export interface SamplePhotoPreset {
  id: string;
  label: string;
  subject: string;
  url: string;
}

export const DEFAULT_IMAGE_TRANSFORM: ImageTransform = {
  rotation: 0,
  flipX: false,
  flipY: false,
  cropX: 0,
  cropY: 0,
  cropW: 1,
  cropH: 1,
  maxDimension: 480,
};

export const SAMPLE_PHOTOS: SamplePhotoPreset[] = [
  {
    id: 'classical-bust',
    label: 'Classical Bust',
    subject: 'Marble chiaroscuro study',
    url: classicalBustUrl,
  },
  {
    id: 'profile-portrait',
    label: 'Profile Study',
    subject: 'Directional key portrait',
    url: profileStudyUrl,
  },
  {
    id: 'brutalist-atrium',
    label: 'Spiral Atrium',
    subject: 'Concrete architectural light',
    url: spiralAtriumUrl,
  },
];
