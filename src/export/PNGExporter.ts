import type { NumericalArtEngine } from '../engine/NumericalArtEngine';

export interface PNGExportOptions {
  width: number;
  height: number;
  transparent: boolean;
  filename: string;
}

export function exportArtworkPNG(
  engine: NumericalArtEngine,
  options: PNGExportOptions
): void {
  const safeW = Math.max(512, Math.min(4096, Math.round(options.width)));
  const safeH = Math.max(512, Math.min(4096, Math.round(options.height)));
  const dataUrl = engine.renderSnapshot(safeW, safeH, options.transparent);
  const a = document.createElement('a');
  const slug = options.filename.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'numerical-art';
  a.href = dataUrl;
  a.download = `${slug}-${safeW}x${safeH}.png`;
  a.click();
}
