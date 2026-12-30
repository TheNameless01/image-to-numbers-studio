import type { GlyphRecord } from '../types/character';

function cloneRecords(records: GlyphRecord[]): GlyphRecord[] {
  return records.map((r) => ({ ...r }));
}

export class UndoManager {
  private past: GlyphRecord[][] = [];
  private future: GlyphRecord[][] = [];
  private readonly maxDepth: number;

  constructor(maxDepth = 24) {
    this.maxDepth = maxDepth;
  }

  public push(snapshot: GlyphRecord[]): void {
    this.past.push(cloneRecords(snapshot));
    if (this.past.length > this.maxDepth) {
      this.past.shift();
    }
    this.future = [];
  }

  public undo(current: GlyphRecord[]): GlyphRecord[] | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(cloneRecords(current));
    return prev;
  }

  public redo(current: GlyphRecord[]): GlyphRecord[] | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(cloneRecords(current));
    return next;
  }

  public canUndo(): boolean {
    return this.past.length > 0;
  }

  public canRedo(): boolean {
    return this.future.length > 0;
  }

  public getCounts(): { undo: number; redo: number } {
    return { undo: this.past.length, redo: this.future.length };
  }

  public clear(): void {
    this.past = [];
    this.future = [];
  }
}
