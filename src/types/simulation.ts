export interface FluidConfig {
  enabled: boolean;
  playing: boolean;
  idleEnabled: boolean;
  strength: number; // 0..2.5
  viscosity: number; // 0.1..0.98
  turbulence: number; // 0..2.0
  waveIntensity: number; // 0..2.0
  radius: number; // 0.5..5.0 world units
  recoverySpeed: number; // 0.2..3.0
  speed: number; // 0.1..2.5
  idleAmplitude: number; // 0..1.5
}

export interface LightingConfig {
  keyAzimuth: number; // -180..180 deg
  keyElevation: number; // -60..90 deg
  keyIntensity: number; // 0..2.0
  ambientIntensity: number; // 0..1.0
  rimIntensity: number; // 0..1.5
  depthAttenuation: number; // 0..1.0
  perspectiveFov: number; // 24..72 deg
  showBackdropFrame: boolean;
}

export type CameraProjectionMode = 'perspective' | 'orthographic';

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  projection?: CameraProjectionMode;
  orthoZoom?: number;
}

export type EditorTool =
  | 'orbit'
  | 'select'
  | 'region-select'
  | 'add'
  | 'remove'
  | 'density-up'
  | 'density-down'
  | 'depth-up'
  | 'depth-down'
  | 'size-up'
  | 'size-down';

export interface BrushConfig {
  tool: EditorTool;
  radius: number; // 0.2..3.0 world units
  strength: number; // 0.05..1.0
  digitValue: number; // 0..9 when adding
}

export interface FluidImpulse {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  strength: number;
  age: number; // 0..1 normalized lifetime
}

export const DEFAULT_FLUID_CONFIG: FluidConfig = {
  enabled: true,
  playing: true,
  idleEnabled: true,
  strength: 0.95,
  viscosity: 0.86,
  turbulence: 0.42,
  waveIntensity: 0.38,
  radius: 1.9,
  recoverySpeed: 1.15,
  speed: 1.0,
  idleAmplitude: 0.35,
};

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  keyAzimuth: 32,
  keyElevation: 28,
  keyIntensity: 0.82,
  ambientIntensity: 0.48,
  rimIntensity: 0.42,
  depthAttenuation: 0.28,
  perspectiveFov: 38,
  showBackdropFrame: true,
};

export const DEFAULT_BRUSH_CONFIG: BrushConfig = {
  tool: 'orbit',
  radius: 0.95,
  strength: 0.42,
  digitValue: 8,
};

export const DEFAULT_CAMERA_STATE: CameraState = {
  position: [0, 0.2, 11.4],
  target: [0, 0, 0],
  fov: 38,
};
