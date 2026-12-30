import type { GlyphRecord, ThemePalette } from '../types/character';

export interface SVGExportOptions {
  width: number;
  height: number;
  transparent: boolean;
  filename: string;
  worldWidth: number;
  worldHeight: number;
  palette: ThemePalette;
}

/**
 * Generates a pure vector SVG where every numerical character is an actual
 * editable <text> node preserving position, font size, rotation, grayscale tone, and opacity.
 */
export function buildArtworkSVG(records: GlyphRecord[], options: SVGExportOptions): string {
  const { width, height, transparent, worldWidth, worldHeight, palette } = options;
  const pad = Math.min(width, height) * 0.06;
  const drawW = width - pad * 2;
  const drawH = height - pad * 2;
  const scale = Math.min(drawW / Math.max(0.01, worldWidth), drawH / Math.max(0.01, worldHeight));
  const cx = width * 0.5;
  const cy = height * 0.5;

  // Painter's sort back-to-front so foreground sculpture numerals sit crisply on top
  const sorted = records.slice().sort((a, b) => a.z - b.z);

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
  );
  if (!transparent) {
    lines.push(`  <rect width="${width}" height="${height}" fill="${palette.background}" />`);
  }
  lines.push(
    `  <g font-family="'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace" font-weight="600" text-anchor="middle" dominant-baseline="central">`
  );

  for (let i = 0; i < sorted.length; i++) {
    const g = sorted[i];
    const sx = cx + g.x * scale;
    const sy = cy - g.y * scale;
    const fontSize = Math.max(2, g.scale * scale * 0.78);
    const deg = (-g.rotation * 180) / Math.PI;

    const lum = Math.max(0, Math.min(1, g.brightness));
    const grayNorm = palette.invertMapping
      ? palette.maxDigitGray + (palette.minDigitGray - palette.maxDigitGray) * lum
      : palette.minDigitGray + (palette.maxDigitGray - palette.minDigitGray) * lum;
    const byte = Math.max(0, Math.min(255, Math.round(grayNorm * 255)));
    const fill = `rgb(${byte},${byte},${byte})`;
    const opacity = Math.max(0.04, Math.min(1, g.opacity)).toFixed(3);

    const xStr = sx.toFixed(1);
    const yStr = sy.toFixed(1);
    const fsStr = fontSize.toFixed(1);
    const transformAttr = Math.abs(deg) > 0.25 ? ` transform="rotate(${deg.toFixed(1)} ${xStr} ${yStr})"` : '';

    lines.push(
      `    <text x="${xStr}" y="${yStr}" font-size="${fsStr}" fill="${fill}" fill-opacity="${opacity}"${transformAttr}>${g.digit}</text>`
    );
  }

  lines.push('  </g>');
  lines.push('</svg>');
  return lines.join('\n');
}

export function exportArtworkSVG(records: GlyphRecord[], options: SVGExportOptions): void {
  const svg = buildArtworkSVG(records, options);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = options.filename.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'numerical-art';
  a.href = url;
  a.download = `${slug}.svg`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
