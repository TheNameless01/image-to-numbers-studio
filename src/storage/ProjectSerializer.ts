import {
  DEFAULT_RECONSTRUCTION_CONFIG,
  THEME_PALETTES,
} from '../types/character';
import { DEFAULT_IMAGE_TRANSFORM } from '../types/image';
import {
  DEFAULT_CAMERA_STATE,
  DEFAULT_FLUID_CONFIG,
  DEFAULT_LIGHTING_CONFIG,
} from '../types/simulation';
import {
  PROJECT_SCHEMA_VERSION,
  type NumericalProject,
} from '../types/project';

export function serializeProjectToJson(project: NumericalProject): string {
  return JSON.stringify(
    {
      ...project,
      version: PROJECT_SCHEMA_VERSION,
    },
    null,
    2
  );
}

/**
 * Safely parses and recovers a versioned project JSON file,
 * filling in defaults for any missing non-critical fields.
 */
export function parseProjectFromJson(raw: string): NumericalProject {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid project file structure.');
  }
  if (typeof parsed.imageDataUrl !== 'string' || !parsed.imageDataUrl.startsWith('data:image/')) {
    throw new Error('Project file is missing valid embedded image data.');
  }

  const now = Date.now();
  const safeName = typeof parsed.name === 'string' && parsed.name.trim()
    ? parsed.name.trim()
    : 'Recovered Project';

  return {
    version: PROJECT_SCHEMA_VERSION,
    id: typeof parsed.id === 'string' && parsed.id ? parsed.id : `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: safeName,
    createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : now,
    updatedAt: now,
    imageName: typeof parsed.imageName === 'string' ? parsed.imageName : 'Image',
    imageDataUrl: parsed.imageDataUrl,
    imageWidth: typeof parsed.imageWidth === 'number' ? parsed.imageWidth : 800,
    imageHeight: typeof parsed.imageHeight === 'number' ? parsed.imageHeight : 1000,
    imageTransform: {
      ...DEFAULT_IMAGE_TRANSFORM,
      ...(typeof parsed.imageTransform === 'object' && parsed.imageTransform ? parsed.imageTransform as object : {}),
    },
    reconstruction: {
      ...DEFAULT_RECONSTRUCTION_CONFIG,
      ...(typeof parsed.reconstruction === 'object' && parsed.reconstruction ? parsed.reconstruction as object : {}),
    },
    palette: {
      ...THEME_PALETTES.obsidian,
      ...(typeof parsed.palette === 'object' && parsed.palette ? parsed.palette as object : {}),
    },
    fluid: {
      ...DEFAULT_FLUID_CONFIG,
      ...(typeof parsed.fluid === 'object' && parsed.fluid ? parsed.fluid as object : {}),
    },
    lighting: {
      ...DEFAULT_LIGHTING_CONFIG,
      ...(typeof parsed.lighting === 'object' && parsed.lighting ? parsed.lighting as object : {}),
    },
    camera: {
      ...DEFAULT_CAMERA_STATE,
      ...(typeof parsed.camera === 'object' && parsed.camera ? parsed.camera as object : {}),
    },
    quality: parsed.quality === 'eco' || parsed.quality === 'high' ? parsed.quality : 'balanced',
    editedGlyphs:
      parsed.editedGlyphs &&
      typeof parsed.editedGlyphs === 'object' &&
      Array.isArray((parsed.editedGlyphs as { data?: unknown }).data)
        ? (parsed.editedGlyphs as NumericalProject['editedGlyphs'])
        : undefined,
    thumbnailDataUrl:
      typeof parsed.thumbnailDataUrl === 'string' ? parsed.thumbnailDataUrl : undefined,
  };
}
