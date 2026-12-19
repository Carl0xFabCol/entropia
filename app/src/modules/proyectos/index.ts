import type { ModuleDef } from '../../core/types';
import { ProyectosWidget } from './Widget';
import type { Milestone, Project, ProyectosState } from './logic';

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (raw: unknown, ok: (x: any) => boolean) => (Array.isArray(raw) ? raw : []).filter((x) => isObj(x) && typeof x.id === 'string' && ok(x));

function clean(raw: any): ProyectosState {
  const r = isObj(raw) ? raw : {};
  return {
    projects: list(r.projects, (p) => typeof p.name === 'string').map((p) => ({ goalId: null, links: {}, archived: false, ...p }) as Project),
    milestones: list(r.milestones, (m) => typeof m.name === 'string' && typeof m.projectId === 'string').map((m) => ({ date: null, done: null, ...m }) as Milestone),
  };
}

export const proyectos: ModuleDef<ProyectosState> = {
  id: 'proyectos',
  name: 'Proyectos',
  description: 'Proyectos con hitos, repositorios y sesiones de agentes.',
  icon: 'M3 7h7l2 2h9v10H3z',
  defaultOn: true,
  empty: () => clean({}),
  normalize: clean,
  fromV1: (v1) => clean({ projects: v1.projects, milestones: v1.milestones }),
  /** Actividad del día: commits, sesiones de agentes, hitos cerrados y logros de proyecto. No cambia el color. */
  dayLayer(ctx, key) {
    const s = ctx.get<ProyectosState>('proyectos')!;
    let count = s.milestones.filter((m) => m.done === key).length;
    count += ctx.core.log.wins.filter((w) => w.date === key && w.projectId).length;
    for (const src of ['github', 'claude-code', 'codex']) {
      for (const days of Object.values(ctx.core.log.activity[src] || {})) count += days[key] || 0;
    }
    return { scheduled: 0, progress: 0, complete: 0, count };
  },
  today(ctx, today) {
    const s = ctx.get<ProyectosState>('proyectos')!;
    const live = new Set(s.projects.filter((p) => !p.archived).map((p) => p.id));
    return s.milestones.filter((m) => live.has(m.projectId) && m.date === today)
      .map((m) => ({ id: m.id, moduleId: 'proyectos', text: `Hito: ${m.name}`, done: !!m.done, progress: m.done ? 1 : 0 }));
  },
  Widget: ProyectosWidget,
  tools: ['crear_proyecto', 'crear_hito', 'cerrar_hito'],
};
