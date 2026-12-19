import type { DayKey } from '../../core/dates';

export interface Project { id: string; name: string; goalId: string | null; links: Record<string, string>; repos?: string[]; archived: boolean; created?: DayKey; [k: string]: unknown }
export interface Milestone { id: string; projectId: string; name: string; date: DayKey | null; done: DayKey | null; [k: string]: unknown }
export interface ProyectosState { projects: Project[]; milestones: Milestone[] }

export function parseRepo(url: unknown): string | null {
  const m = String(url || '').trim().match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** «dueño/repo» a partir de «dueño/repo» o de un enlace de GitHub, o null. Igual que en la v1. */
export function cleanRepo(v: unknown): string | null {
  const s = String(v || '').trim();
  if (/^[\w.-]+\/[\w.-]+$/.test(s)) return s.replace(/\.git$/i, '');
  return parseRepo(s);
}

export function reposOf(p: Project | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of [...(Array.isArray(p?.repos) ? p!.repos : []), p?.links?.repo]) {
    const r = cleanRepo(v);
    if (r && !seen.has(r.toLowerCase())) { seen.add(r.toLowerCase()); out.push(r); }
  }
  return out;
}

/** Repositorios (en minúsculas) de un proyecto, o de todos si projectId es null. */
export function projectRepos(s: ProyectosState | undefined, projectId: string | null = null): Set<string> {
  const out = new Set<string>();
  for (const p of s?.projects || []) {
    if (projectId && p.id !== projectId) continue;
    for (const r of reposOf(p)) out.add(r.toLowerCase());
  }
  return out;
}
