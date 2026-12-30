import { ProjectManager } from '../storage/ProjectManager';
import type { NumericalProject } from '../types/project';

export function exportPortableProject(project: NumericalProject): void {
  ProjectManager.exportJson(project);
}
