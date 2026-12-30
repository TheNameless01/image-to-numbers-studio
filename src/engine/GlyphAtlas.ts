import * as THREE from 'three';

export interface GlyphAtlasResult {
  texture: THREE.CanvasTexture;
  /** Actual measured ink density (0..1) for each digit 0..9 */
  densities: number[];
  /** Digit indices sorted from lightest ink weight to heaviest ink weight */
  sortedByDensity: number[];
  dispose: () => void;
}

const CELL_W = 128;
const CELL_H = 128;

/**
 * Generates a high-resolution 10-cell horizontal glyph atlas for digits 0-9
 * using a crisp monospaced typeface and empirically measures the real ink
 * coverage of each numeral for accurate brightness reconstruction.
 */
export function createGlyphAtlas(maxAnisotropy = 4): GlyphAtlasResult {
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * 10;
  canvas.height = CELL_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not initialize 2D context for glyph atlas.');
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 96px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  const densities: number[] = [];

  for (let d = 0; d < 10; d++) {
    const cx = d * CELL_W + CELL_W * 0.5;
    const cy = CELL_H * 0.53;
    ctx.fillText(String(d), cx, cy);

    // Measure actual pixel alpha density inside this digit cell
    const img = ctx.getImageData(d * CELL_W, 0, CELL_W, CELL_H).data;
    let inkSum = 0;
    for (let i = 3; i < img.length; i += 4) {
      inkSum += img[i] / 255;
    }
    densities.push(inkSum / (CELL_W * CELL_H));
  }

  const sortedByDensity = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(
    (a, b) => densities[a] - densities[b]
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;

  return {
    texture,
    densities,
    sortedByDensity,
    dispose: () => texture.dispose(),
  };
}
