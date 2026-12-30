import type { GlyphRecord } from '../types/character';
import type { BrushConfig } from '../types/simulation';

/**
 * Applies direct editing brushes to the live numerical character array.
 * Every stroke modifies actual rendered instances (positions, depth, scale, density, additions/removals).
 */
export function applyBrushStroke(
  records: GlyphRecord[],
  worldX: number,
  worldY: number,
  brush: BrushConfig,
  shiftKey: boolean
): { records: GlyphRecord[]; changed: boolean } {
  const r = Math.max(0.15, brush.radius);
  const r2 = r * r;
  const strength = Math.max(0.04, brush.strength);
  let changed = false;

  if (brush.tool === 'region-select') {
    for (let i = 0; i < records.length; i++) {
      const g = records[i];
      const dx = g.x - worldX;
      const dy = g.y - worldY;
      if (dx * dx + dy * dy <= r2) {
        const target = !shiftKey;
        if (g.selected !== target) {
          g.selected = target;
          changed = true;
        }
      }
    }
    return { records, changed };
  }

  if (brush.tool === 'remove') {
    const keep: GlyphRecord[] = [];
    for (let i = 0; i < records.length; i++) {
      const g = records[i];
      const dx = g.x - worldX;
      const dy = g.y - worldY;
      if (dx * dx + dy * dy <= r2) {
        changed = true;
        continue;
      }
      keep.push(g);
    }
    return { records: changed ? keep : records, changed };
  }

  if (brush.tool === 'density-down') {
    const keep: GlyphRecord[] = [];
    for (let i = 0; i < records.length; i++) {
      const g = records[i];
      const dx = g.x - worldX;
      const dy = g.y - worldY;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        const prob = (1 - d2 / r2) * strength * 0.45;
        if (Math.random() < prob) {
          changed = true;
          continue;
        }
      }
      keep.push(g);
    }
    return { records: changed ? keep : records, changed };
  }

  if (brush.tool === 'add' || brush.tool === 'density-up') {
    const next = records.slice();
    const spawnCount = brush.tool === 'add'
      ? Math.max(1, Math.round(2 + strength * 5))
      : Math.max(1, Math.round(1 + strength * 4));
    let maxId = 0;
    for (let i = 0; i < next.length; i++) {
      if (next[i].id > maxId) maxId = next[i].id;
    }

    // Inherit local scale/depth/brightness from nearest neighbor for seamless blending
    let refScale = 0.14;
    let refZ = 0.2;
    let refBright = 0.85;
    let bestD2 = Infinity;
    for (let i = 0; i < next.length; i++) {
      const g = next[i];
      const d2 = (g.x - worldX) ** 2 + (g.y - worldY) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        refScale = g.scale;
        refZ = g.z;
        refBright = g.brightness;
      }
    }

    for (let s = 0; s < spawnCount; s++) {
      if (next.length >= 36000) break;
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * r * 0.85;
      const px = worldX + Math.cos(angle) * dist;
      const py = worldY + Math.sin(angle) * dist;
      const digit = brush.tool === 'add'
        ? brush.digitValue
        : Math.floor(Math.random() * 10);
      const scale = refScale * (0.85 + Math.random() * 0.35);

      next.push({
        id: ++maxId,
        x: px,
        y: py,
        z: refZ,
        originX: px,
        originY: py,
        originZ: refZ,
        scale,
        originScale: scale,
        rotation: (Math.random() - 0.5) * 0.25,
        originRotation: 0,
        digit,
        originDigit: digit,
        brightness: Math.max(0.35, Math.min(1, refBright)),
        originBrightness: Math.max(0.35, Math.min(1, refBright)),
        opacity: 0.9,
        originOpacity: 0.9,
        densityPriority: 0.8,
        layer: 0,
        edgeStrength: 0.3,
        selected: false,
        phase: Math.random(),
      });
      changed = true;
    }

    return { records: next, changed };
  }

  // Sculpting brushes: depth-up, depth-down, size-up, size-down
  for (let i = 0; i < records.length; i++) {
    const g = records[i];
    const dx = g.x - worldX;
    const dy = g.y - worldY;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;

    const falloff = 1 - Math.sqrt(d2) / r;
    const delta = falloff * strength;

    if (brush.tool === 'depth-up') {
      g.originZ = Math.min(6, g.originZ + delta * 0.35);
      g.z = g.originZ;
      changed = true;
    } else if (brush.tool === 'depth-down') {
      g.originZ = Math.max(-6, g.originZ - delta * 0.35);
      g.z = g.originZ;
      changed = true;
    } else if (brush.tool === 'size-up') {
      g.scale = Math.min(1.4, g.scale * (1 + delta * 0.2));
      g.originScale = g.scale;
      changed = true;
    } else if (brush.tool === 'size-down') {
      g.scale = Math.max(0.025, g.scale * (1 - delta * 0.16));
      g.originScale = g.scale;
      changed = true;
    }
  }

  return { records, changed };
}
