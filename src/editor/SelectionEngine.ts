import type { GlyphRecord } from '../types/character';
import type { SelectedGlyphSummary } from '../types/project';

export function selectNearestGlyph(
  records: GlyphRecord[],
  worldX: number,
  worldY: number,
  additive: boolean
): boolean {
  let bestIdx = -1;
  let bestD2 = 0.22 * 0.22;

  for (let i = 0; i < records.length; i++) {
    const g = records[i];
    const dx = g.x - worldX;
    const dy = g.y - worldY;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestIdx = i;
    }
  }

  let changed = false;
  if (!additive) {
    for (let i = 0; i < records.length; i++) {
      if (records[i].selected && i !== bestIdx) {
        records[i].selected = false;
        changed = true;
      }
    }
  }

  if (bestIdx !== -1) {
    records[bestIdx].selected = additive ? !records[bestIdx].selected : true;
    changed = true;
  }

  return changed;
}

export function clearSelection(records: GlyphRecord[]): boolean {
  let changed = false;
  for (let i = 0; i < records.length; i++) {
    if (records[i].selected) {
      records[i].selected = false;
      changed = true;
    }
  }
  return changed;
}

export function summarizeSelection(records: GlyphRecord[]): SelectedGlyphSummary | null {
  let count = 0;
  let sumDigit = 0;
  let sumScale = 0;
  let sumRot = 0;
  let sumBright = 0;
  let sumOp = 0;
  let sumZ = 0;

  for (let i = 0; i < records.length; i++) {
    const g = records[i];
    if (!g.selected) continue;
    count++;
    sumDigit += g.digit;
    sumScale += g.scale;
    sumRot += g.rotation;
    sumBright += g.brightness;
    sumOp += g.opacity;
    sumZ += g.originZ;
  }

  if (count === 0) return null;

  return {
    count,
    avgDigit: Math.round(sumDigit / count),
    avgScale: sumScale / count,
    avgRotationDeg: Math.round(((sumRot / count) * 180) / Math.PI),
    avgBrightness: sumBright / count,
    avgOpacity: sumOp / count,
    avgDepth: sumZ / count,
  };
}

export interface GlyphPatch {
  digit?: number;
  scale?: number;
  rotationDeg?: number;
  brightness?: number;
  opacity?: number;
  depth?: number;
}

export function applyPatchToSelected(records: GlyphRecord[], patch: GlyphPatch): boolean {
  let changed = false;
  for (let i = 0; i < records.length; i++) {
    const g = records[i];
    if (!g.selected) continue;
    if (patch.digit !== undefined) {
      g.digit = Math.max(0, Math.min(9, Math.round(patch.digit)));
    }
    if (patch.scale !== undefined) {
      g.scale = Math.max(0.025, Math.min(1.6, patch.scale));
      g.originScale = g.scale;
    }
    if (patch.rotationDeg !== undefined) {
      g.rotation = (patch.rotationDeg * Math.PI) / 180;
    }
    if (patch.brightness !== undefined) {
      g.brightness = Math.max(0, Math.min(1, patch.brightness));
    }
    if (patch.opacity !== undefined) {
      g.opacity = Math.max(0.05, Math.min(1, patch.opacity));
    }
    if (patch.depth !== undefined) {
      g.originZ = Math.max(-6, Math.min(6, patch.depth));
      g.z = g.originZ;
    }
    changed = true;
  }
  return changed;
}

export function restoreSelectedGlyphs(records: GlyphRecord[]): boolean {
  let changed = false;
  for (let i = 0; i < records.length; i++) {
    const g = records[i];
    if (!g.selected) continue;
    g.x = g.originX;
    g.y = g.originY;
    g.z = g.originZ;
    g.scale = g.originScale;
    g.rotation = g.originRotation;
    g.digit = g.originDigit;
    g.brightness = g.originBrightness;
    g.opacity = g.originOpacity;
    changed = true;
  }
  return changed;
}
