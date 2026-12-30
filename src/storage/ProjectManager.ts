import {
  deleteProjectRecord,
  getProjectRecord,
  listProjectSummaries,
  saveProjectRecord,
} from './IndexedDBStorage';
import {
  serializeProjectToJson,
  parseProjectFromJson,
} from './ProjectSerializer';
import type { NumericalProject, ProjectSummary } from '../types/project';

const PREFS_KEY = 'numerical-art-studio-prefs-v2';

export interface StudioPreferences {
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  leftPanelWidth: number;
  rightPanelWidth: number;
}

const DEFAULT_PREFS: StudioPreferences = {
  leftPanelOpen: true,
  rightPanelOpen: true,
  leftPanelWidth: 228,
  rightPanelWidth: 244,
};

export function loadPreferences(): StudioPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
    return {
      leftPanelOpen: parsed.leftPanelOpen ?? DEFAULT_PREFS.leftPanelOpen,
      rightPanelOpen: parsed.rightPanelOpen ?? DEFAULT_PREFS.rightPanelOpen,
      leftPanelWidth: Math.max(200, Math.min(360, parsed.leftPanelWidth ?? DEFAULT_PREFS.leftPanelWidth)),
      rightPanelWidth: Math.max(220, Math.min(380, parsed.rightPanelWidth ?? DEFAULT_PREFS.rightPanelWidth)),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: StudioPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function createProjectId(): string {
  return `nas_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const ProjectManager = {
  list: (): Promise<ProjectSummary[]> => listProjectSummaries(),
  open: (id: string): Promise<NumericalProject | null> => getProjectRecord(id),
  save: (project: NumericalProject): Promise<void> => saveProjectRecord(project),
  delete: (id: string): Promise<void> => deleteProjectRecord(id),

  async duplicate(id: string): Promise<NumericalProject | null> {
    const src = await getProjectRecord(id);
    if (!src) return null;
    const now = Date.now();
    const copy: NumericalProject = {
      ...src,
      id: createProjectId(),
      name: `${src.name} Copy`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProjectRecord(copy);
    return copy;
  },

  async rename(id: string, newName: string): Promise<void> {
    const src = await getProjectRecord(id);
    if (!src) return;
    src.name = newName.trim() || src.name;
    src.updatedAt = Date.now();
    await saveProjectRecord(src);
  },

  exportJson(project: NumericalProject): void {
    const json = serializeProjectToJson(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'numerical-project';
    a.href = url;
    a.download = `${slug}.numerical.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async importJson(file: File): Promise<NumericalProject> {
    const text = await file.text();
    const project = parseProjectFromJson(text);
    await saveProjectRecord(project);
    return project;
  },
};
