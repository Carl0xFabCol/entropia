import { describe, test, expect, beforeAll } from 'vitest';
// La v1 sigue siendo la referencia: los resultados de la v2 tienen que coincidir.
import { normalize as normalizeV1, emptyState as emptyV1 } from '../../../js/store.js';
import { dayStats } from '../../../js/logic.js';
import { TOOLS, MEMORY_TOOLS, READ_TOOLS } from '../../../js/ai-agent.js';
import { registerBuiltins, CORE_TOOLS } from '../modules';
import { allModules, moduleForTool } from './registry';
import { fromV1, normalize, makeCtx, setEnabled, emptyState, KEY_V1, KEY_V2, KEY_V1_BACKUP } from './state';
import { dayCell, level } from './map';
import { Store, loadOrMigrate } from './store';
import { range, addDays } from './dates';
import { rutina } from '../modules/rutina';
import type { StateV2 } from './types';

beforeAll(() => registerBuiltins());

const TODAY = '2026-12-19';

function fixtureV1() {
  return normalizeV1({
    ...emptyV1(),
    goals: [{ id: 'g1', name: 'Salud', color: 'azul' }],
    items: [
      { id: 'h1', kind: 'habit', name: 'Leer', days: [0, 1, 2, 3, 4, 5, 6], start: '2026-11-01', goalId: 'g1',
        schedule: [{ from: '2026-11-01', days: [0, 1, 2, 3, 4, 5, 6] }, { from: '2026-12-01', days: [0, 2, 4] }] },
      { id: 'h2', kind: 'habit', name: 'Agua', days: [0, 1, 2, 3, 4], start: '2026-11-10', target: 8, unit: 'vasos',
        pauses: [{ from: '2026-11-20', to: '2026-11-25' }] },
      { id: 'h3', kind: 'habit', name: 'Commits', days: [0, 1, 2, 3, 4, 5, 6], start: '2026-11-01', auto: 'github', projectId: 'p1' },
      { id: 'e1', kind: 'event', name: 'Dentista', date: '2026-12-03' },
      { id: 'e2', kind: 'event', name: 'Futuro', date: '2026-12-22' },
      { id: 'h4', kind: 'habit', name: 'Viejo', days: [5, 6], start: '2026-10-01', end: '2026-11-15' },
    ],
    logs: Object.fromEntries(range('2026-11-01', TODAY).map((k, i) => {
      const day: Record<string, number> = { h1: i % 3 ? 1 : 0, h2: i % 9, e1: k === '2026-12-03' ? 1 : 0, h4: 1 };
      return [k, Object.fromEntries(Object.entries(day).filter(([, x]) => x))];
    })),
    breaks: [{ id: 'b1', from: '2026-12-05', to: '2026-12-08' }],
    notes: { '2026-12-10': 'Buen día' },
    projects: [{ id: 'p1', name: 'Entropía', links: { repo: 'https://github.com/carl0xfabcol/entropia' }, created: '2026-11-01' }],
    milestones: [{ id: 'm1', projectId: 'p1', name: 'Migrar a Vite', date: TODAY, done: null }, { id: 'm2', projectId: 'p1', name: 'MVP', date: '2026-11-30', done: '2026-11-29' }],
    wins: [{ id: 'w1', date: '2026-12-02', text: 'Primera venta', projectId: 'p1' }],
    money: [{ id: 'mo1', kind: 'gasto', amount: 1250, date: '2026-12-18', category: 'Comida' }, { id: 'mo2', kind: 'ingreso', amount: 60000, date: '2026-12-02', category: 'Trabajo', projectId: 'p1' }],
    assets: [{ id: 'a1', name: 'Cuenta', value: 100000 }],
    activity: { github: { 'Carl0xFabCol/Entropia': { '2026-12-01': 4, '2026-12-18': 2 }, 'otro/repo': { '2026-12-18': 9 } }, 'claude-code': { p1: { '2026-12-17': 1 } } },
    settings: { onboarded: true, theme: 'dark', ai: true, dayModes: { auto: true }, moneyCats: { gasto: [{ name: 'Casa', color: '#fff' }] } },
  });
}

describe('migración v1 → v2', () => {
  test('cada dato acaba en su sitio y no se pierde nada', () => {
    const v1 = fixtureV1();
    const s = fromV1(v1);
    const m = s.modules as any;
    expect(m.rutina.items).toHaveLength(v1.items.length);
    expect(m.rutina.logs).toEqual(v1.logs);
    expect(m.rutina.breaks).toEqual(v1.breaks);
    expect(m.rutina.settings.dayModes).toEqual({ auto: true });
    expect(m.proyectos.projects).toEqual(v1.projects);
    expect(m.proyectos.milestones).toEqual(v1.milestones);
    expect(m.finanzas.money).toEqual(v1.money);
    expect(m.finanzas.assets).toEqual(v1.assets);
    expect(m.finanzas.cats.gasto[0].name).toBe('Casa');
    expect(m.notas.notes).toEqual(v1.notes);
    expect(s.core.goals).toEqual(v1.goals);
    expect(s.core.log.wins).toEqual(v1.wins);
    expect(s.core.log.activity).toEqual(v1.activity);
    // Ajustes sin dueño se quedan en el núcleo; los de un módulo, no.
    expect(s.core.settings).toMatchObject({ onboarded: true, theme: 'dark', ai: true });
    expect(s.core.settings).not.toHaveProperty('moneyCats');
    expect(s.core.settings).not.toHaveProperty('dayModes');
  });

  test('guardar y volver a cargar deja lo mismo', () => {
    const s = fromV1(fixtureV1());
    expect(normalize(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  test('datos vacíos o rotos dan un estado vacío', () => {
    expect(normalize(null)).toEqual(emptyState());
    expect(normalize({ version: 1 })).toEqual(emptyState());
    expect(fromV1(normalizeV1(null)).core.enabled).toEqual(['rutina', 'proyectos', 'finanzas', 'notas']);
  });

  test('migrar guarda una copia intacta de la v1 y no la toca', () => {
    const raw = JSON.stringify(fixtureV1());
    const mem = new Map<string, string>([[KEY_V1, raw]]);
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    const r = loadOrMigrate(storage, normalizeV1, true);
    expect(r.migrated).toBe(true);
    expect(mem.get(KEY_V1)).toBe(raw);
    expect(mem.get(KEY_V1_BACKUP)).toBe(raw);
    expect(JSON.parse(mem.get(KEY_V2)!).version).toBe(2);
    // La segunda vez ya lee la v2.
    expect(loadOrMigrate(storage, normalizeV1, true).migrated).toBe(false);
  });

  test('sin persistir no escribe nada', () => {
    const mem = new Map<string, string>([[KEY_V1, JSON.stringify(fixtureV1())]]);
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    loadOrMigrate(storage, normalizeV1, false);
    expect([...mem.keys()]).toEqual([KEY_V1]);
  });
});

describe('el mapa da lo mismo que la v1', () => {
  test('tipo, porcentaje, total y cumplidas en cada día de dos meses', () => {
    const v1 = fixtureV1();
    const ctx = makeCtx(fromV1(v1));
    for (const k of range('2026-11-01', addDays(TODAY, 5))) {
      const old = dayStats(v1, k, TODAY);
      const cell = dayCell(ctx, k, TODAY);
      expect({ k, kind: cell.kind, total: cell.scheduled, complete: cell.complete, pct: cell.pct.toFixed(6) })
        .toEqual({ k, kind: old.kind, total: old.total, complete: old.complete, pct: old.pct.toFixed(6) });
    }
  });

  test('los módulos sin tareas no cambian el color pero sí su capa', () => {
    const ctx = makeCtx(fromV1(fixtureV1()));
    expect(dayCell(ctx, '2026-12-18', TODAY, 'finanzas')).toMatchObject({ count: 1, scheduled: 0, kind: 'rest' });
    expect(dayCell(ctx, '2026-12-18', TODAY, 'proyectos').count).toBe(11);
    expect(dayCell(ctx, '2026-12-10', TODAY, 'notas').count).toBe(1);
  });

  test('apagar Rutina deja el mapa global en descanso', () => {
    const s = setEnabled(fromV1(fixtureV1()), 'rutina', false);
    expect(dayCell(makeCtx(s), '2026-12-01', TODAY).kind).toBe('rest');
  });

  test('niveles iguales a la v1', () => {
    expect([0, 0.25, 0.33, 0.5, 0.75, 0.999, 1].map(level)).toEqual([0, 1, 1, 2, 3, 3, 4]);
  });
});

describe('módulos', () => {
  test('cada herramienta de IA de la v1 tiene un dueño, y solo uno', () => {
    const names = [...TOOLS, ...MEMORY_TOOLS, ...READ_TOOLS].map((t: any) => t.name);
    for (const n of names) {
      const owners = allModules().filter((m) => m.tools.includes(n)).length + (CORE_TOOLS.includes(n) ? 1 : 0);
      expect({ n, owners }).toEqual({ n, owners: 1 });
    }
    expect(moduleForTool('apuntar_movimiento')?.id).toBe('finanzas');
  });

  test('Hoy junta lo de todos los módulos', () => {
    const ctx = makeCtx(fromV1(fixtureV1()));
    const items = allModules().flatMap((m) => m.today?.(ctx, TODAY) || []);
    expect(items.map((i) => `${i.moduleId}:${i.text}`)).toEqual(['rutina:Commits', 'proyectos:Hito: Migrar a Vite']); // Leer va L-X-V desde dic
    expect(rutina.today!(ctx, '2026-12-18').find((i) => i.text === 'Commits')?.done).toBe(true);
  });
});

describe('almacén', () => {
  test('deshacer vuelve atrás y guarda cada cambio', () => {
    const saved: string[] = [];
    const store = new Store(fromV1(fixtureV1()), { getItem: () => null, setItem: (_k, v) => { saved.push(v); } });
    const seen: StateV2[] = [];
    store.subscribe((s) => seen.push(s));
    const before = store.state;
    expect(store.update((s) => setEnabled(s, 'finanzas', false))).toBe(true);
    expect(store.state.core.enabled).not.toContain('finanzas');
    expect(store.update((s) => s)).toBe(false);
    expect(store.undo()).toBe(true);
    expect(store.state).toBe(before);
    expect(store.canUndo).toBe(false);
    expect(seen).toHaveLength(2);
    expect(saved).toHaveLength(2);
  });
});
