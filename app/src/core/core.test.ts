import { describe, test, expect, beforeAll } from 'vitest';
// La v1 sigue siendo la referencia: los resultados de la v2 tienen que coincidir.
import { normalize as normalizeV1, emptyState as emptyV1 } from '../../../js/store.js';
import { dayStats } from '../../../js/logic.js';
import { TOOLS, MEMORY_TOOLS, READ_TOOLS } from '../../../js/ai-agent.js';
import { registerBuiltins, CORE_TOOLS } from '../modules';
import { allModules, moduleForTool } from './registry';
import { fromV1, toV1, normalize, makeCtx, setEnabled, emptyState, ENABLED_KEY, SEEN_KEY, KEY_V1, KEY_V2, KEY_V1_BACKUP } from './state';
import { dayCell, level } from './map';
import { Store, loadOrMigrate, v1Saver, v2Saver } from './store';
import { range, addDays } from './dates';
import { rutina } from '../modules/rutina';
import { proyectos } from '../modules/proyectos';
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
    expect(fromV1(normalizeV1(null)).core.enabled).toEqual(['rutina', 'proyectos', 'finanzas', 'notas', 'panel']);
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
    const items = allModules().flatMap((m) => m.today?.(ctx, TODAY, TODAY) || []);
    expect(items.map((i) => `${i.moduleId}:${i.text}`)).toEqual(['rutina:Commits', 'proyectos:Hito: Migrar a Vite']); // Leer va L-X-V desde dic
    expect(rutina.today!(ctx, '2026-12-18', TODAY).find((i) => i.text === 'Commits')?.done).toBe(true);
  });
});

describe('almacén', () => {
  test('deshacer vuelve atrás y guarda cada cambio', () => {
    const saved: string[] = [];
    const store = new Store(fromV1(fixtureV1()), (s) => { saved.push(JSON.stringify(s)); });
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

describe('convivencia con la versión anterior', () => {
  const strip = (v: any) => ({ ...v, settings: Object.fromEntries(Object.entries(v.settings).filter(([k]) => k !== ENABLED_KEY && k !== SEEN_KEY)) });

  test('v1 → v2 → v1 deja los mismos datos', () => {
    const v1 = fixtureV1();
    expect(strip(normalizeV1(toV1(fromV1(v1))))).toEqual(v1);
  });

  test('los módulos activos sobreviven al viaje por la v1', () => {
    const s = setEnabled(fromV1(fixtureV1()), 'finanzas', false);
    const back = fromV1(normalizeV1(JSON.parse(JSON.stringify(toV1(s)))));
    expect(back.core.enabled).toEqual(['rutina', 'proyectos', 'notas', 'panel']);
    expect(back.core.settings).not.toHaveProperty(ENABLED_KEY);
    expect(back.core.settings).not.toHaveProperty(SEEN_KEY);
  });

  test('un módulo nuevo se enciende una vez y luego respeta que lo apagues', () => {
    const v1 = { ...fixtureV1(), settings: { ...fixtureV1().settings, [ENABLED_KEY]: ['rutina', 'notas'] } };
    const s = fromV1(normalizeV1(v1));
    expect(s.core.enabled).toEqual(['rutina', 'notas', 'panel']); // la lista vieja no conocía el Panel
    const off = setEnabled(s, 'panel', false);
    expect(fromV1(normalizeV1(toV1(off))).core.enabled).toEqual(['rutina', 'notas']);
  });

  test('paso a v2: se migra una vez, se guarda en v2 y la v1 queda intacta con copia', () => {
    const mem = new Map<string, string>();
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    const raw = JSON.stringify(fixtureV1());
    mem.set(KEY_V1, raw);
    const first = loadOrMigrate(storage, normalizeV1, true);
    expect(first.migrated).toBe(true);
    expect(mem.get(KEY_V1_BACKUP)).toBe(raw);
    const store = new Store(first.state, v2Saver(storage));
    store.update((st) => rutina.tap!(st, 'h1', '2026-12-18', TODAY));
    expect(mem.get(KEY_V1)).toBe(raw); // la v1 no se toca
    const again = loadOrMigrate(storage, normalizeV1, true);
    expect(again.migrated).toBe(false);
    expect(again.state).toEqual(store.state);
  });

  test('lo que guarda la nueva, la anterior lo pinta igual', () => {
    const mem = new Map<string, string>();
    const save = v1Saver({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } });
    let s = fromV1(fixtureV1());
    s = rutina.tap!(s, 'h1', TODAY, TODAY); // Leer no toca hoy, pero el registro se guarda igual
    s = rutina.tap!(s, 'h2', '2026-12-18', TODAY);
    save(s);
    const v1 = normalizeV1(JSON.parse(mem.get(KEY_V1)!));
    const ctx = makeCtx(s);
    for (const k of range('2026-12-01', TODAY)) {
      const old = dayStats(v1, k, TODAY);
      expect({ k, pct: dayCell(ctx, k, TODAY).pct.toFixed(6) }).toEqual({ k, pct: old.pct.toFixed(6) });
    }
  });
});

describe('acciones', () => {
  // Sin nada apuntado ayer ni hoy, para empezar de cero.
  const s0 = () => {
    const v1 = fixtureV1();
    delete v1.logs['2026-12-18'];
    delete v1.logs[TODAY];
    return fromV1(v1);
  };
  const log = (s: StateV2, day: string, id: string) => (s.modules.rutina as any).logs[day]?.[id];

  test('marcar y desmarcar una tarea de sí o no', () => {
    let s = rutina.tap!(s0(), 'h1', '2026-12-18', TODAY); // ayer se puede
    expect(log(s, '2026-12-18', 'h1')).toBe(true);
    s = rutina.tap!(s, 'h1', '2026-12-18', TODAY);
    expect(log(s, '2026-12-18', 'h1')).toBeUndefined();
  });

  test('las de cantidad suman uno y al pasar la meta vuelven a cero', () => {
    let s = s0();
    for (let i = 0; i < 8; i++) s = rutina.tap!(s, 'h2', TODAY, TODAY);
    expect(log(s, TODAY, 'h2')).toBe(8);
    s = rutina.tap!(s, 'h2', TODAY, TODAY);
    expect(log(s, TODAY, 'h2')).toBeUndefined();
  });

  test('ni antes de ayer ni las que se cumplen solas', () => {
    const s = s0();
    expect(rutina.tap!(s, 'h1', '2026-12-17', TODAY)).toBe(s);
    expect(rutina.tap!(s, 'h3', TODAY, TODAY)).toBe(s);
    expect(rutina.tap!(s, 'nope', TODAY, TODAY)).toBe(s);
  });

  test('cerrar y reabrir un hito', () => {
    let s = proyectos.tap!(s0(), 'm1', TODAY, TODAY);
    expect((s.modules.proyectos as any).milestones.find((m: any) => m.id === 'm1').done).toBe(TODAY);
    s = proyectos.tap!(s, 'm1', TODAY, TODAY);
    expect((s.modules.proyectos as any).milestones.find((m: any) => m.id === 'm1').done).toBeNull();
  });

  test('lo de hoy dice cómo se toca', () => {
    const items = rutina.today!(makeCtx(s0()), '2026-12-18', TODAY);
    expect(items.map((i) => [i.text, i.kind])).toEqual([['Leer', 'check'], ['Agua', 'count'], ['Commits', 'auto']]);
  });

  test('replace carga sin guardar y sin deshacer', () => {
    const saved: unknown[] = [];
    const store = new Store(s0(), (s) => saved.push(s));
    store.update((s) => rutina.tap!(s, 'h2', TODAY, TODAY));
    store.replace(s0());
    expect(saved).toHaveLength(1);
    expect(store.canUndo).toBe(false);
  });
});

describe('Finanzas y Notas', async () => {
  const money = await import('../../../js/money.js');
  const fin = await import('../modules/finanzas/logic');
  const notas = await import('../modules/notas');
  const { updateModule } = await import('./state');

  test('los importes se leen igual que en la v1', () => {
    for (const raw of ['2,40', '2.40', '1.200,50', '3 €', '1.200', '0', '-3', 'abc', '12 euros', 7.5, '']) {
      expect({ raw, v: fin.parseAmount(raw) }).toEqual({ raw, v: money.parseAmount(raw) });
    }
  });

  test('apuntar, editar y borrar un movimiento, y la v1 lo ve', () => {
    let s = fromV1(fixtureV1());
    const m = { id: 'n1', kind: 'gasto', amount: 240, date: TODAY, category: 'Comida', note: '  Café  ', projectId: null, via: 'manual' } as any;
    s = updateModule<any>(s, 'finanzas', (f) => fin.upsertMovement(f, m));
    s = updateModule<any>(s, 'finanzas', (f) => fin.upsertMovement(f, { ...m, amount: 300 }));
    const v1 = normalizeV1(JSON.parse(JSON.stringify(toV1(s))));
    expect(v1.money.filter((x: any) => x.id === 'n1')).toEqual([{ ...m, amount: 300, note: 'Café' }]);
    expect(money.monthSummary(v1, TODAY.slice(0, 7)).gastos).toBe(fin.monthSummary((s.modules as any).finanzas, TODAY.slice(0, 7)).gastos);
    s = updateModule<any>(s, 'finanzas', (f) => fin.deleteMovement(f, 'n1'));
    expect((s.modules as any).finanzas.money.some((x: any) => x.id === 'n1')).toBe(false);
  });

  test('la nota del día se recorta y vacía se borra', () => {
    let n = notas.setNote({ notes: {} }, TODAY, '  Hola  ');
    expect(n.notes[TODAY]).toBe('Hola');
    n = notas.setNote(n, TODAY, 'x'.repeat(400));
    expect(n.notes[TODAY]).toHaveLength(notas.NOTE_MAX);
    n = notas.setNote(n, TODAY, '   ');
    expect(n.notes).toEqual({});
  });
});

describe('IA sobre la versión nueva', async () => {
  const { applyTool, undoTool } = await import('../ai/bridge');
  const s0 = () => { const v1 = fixtureV1(); delete v1.logs[TODAY]; return fromV1(v1); };

  test('una herramienta se aplica sobre la v2 y se deshace sin pisar lo demás', () => {
    const store = new Store(s0());
    const p: any = { id: 'p1', tool: 'registrar_logro', args: { texto: 'Publicada la fase 2', dia: 'hoy' }, status: 'pending' };
    const r = applyTool(store, p, TODAY);
    expect(r.ok).toBe(true);
    expect(store.state.core.log.wins.some((w) => w.text === 'Publicada la fase 2')).toBe(true);
    // Algo que pasa después no se pierde al deshacer.
    store.update((s) => rutina.tap!(s, 'h2', TODAY, TODAY));
    undoTool(store, p);
    expect(store.state.core.log.wins.some((w) => w.text === 'Publicada la fase 2')).toBe(false);
    expect((store.state.modules.rutina as any).logs[TODAY]?.h2).toBe(1);
    expect(p.status).toBe('undone');
  });

  test('marcar una tarea con la IA da lo mismo que tocarla', () => {
    const store = new Store(s0());
    applyTool(store, { id: 'p2', tool: 'marcar_tarea', args: { id: 'h2', dia: 'ayer', valor: 7 }, status: 'pending' } as any, TODAY); // Agua no toca en sábado
    expect((store.state.modules.rutina as any).logs['2026-12-18'].h2).toBe(7);
    expect(store.state.core.enabled).toEqual(['rutina', 'proyectos', 'finanzas', 'notas', 'panel']);
  });

  test('un error del agente no cambia nada', () => {
    const store = new Store(s0());
    const before = store.state;
    const p: any = { id: 'p3', tool: 'marcar_tarea', args: { id: 'no-existe', dia: 'hoy', valor: 1 }, status: 'pending' };
    expect(applyTool(store, p, TODAY).ok).toBe(false);
    expect(store.state).toBe(before);
    expect(p.status).toBe('failed');
  });
});

describe('pantallas de módulo con las reglas de la v1', async () => {
  const { viaV1 } = await import('./legacy');
  const V1: any = await import('../../../js/store.js');

  test('crear y archivar una tarea, con deshacer', () => {
    const store = new Store(fromV1(fixtureV1()));
    const enabled = setEnabled(store.state, 'notas', false).core.enabled;
    store.update((s) => setEnabled(s, 'notas', false));
    expect(viaV1(store, (v) => V1.upsertItem(v, { id: 'n1', kind: 'habit', name: 'Correr', days: [5], schedule: [{ from: TODAY, days: [5] }], start: TODAY, end: null, pauses: [], target: null, unit: '', time: null, goalId: null, projectId: null }))).toBe(true);
    expect((store.state.modules.rutina as any).items.some((i: any) => i.id === 'n1')).toBe(true);
    expect(store.state.core.enabled).toEqual(enabled); // los módulos activos no se pierden
    // Con historial se archiva en vez de borrarse, para no repintar el pasado.
    viaV1(store, (v) => V1.removeItem(v, 'h1', TODAY));
    const h1 = (store.state.modules.rutina as any).items.find((i: any) => i.id === 'h1');
    expect(h1.archived).toBe(true);
    expect(dayCell(makeCtx(store.state), '2026-12-03', TODAY).scheduled).toBeGreaterThan(0);
    store.undo();
    expect((store.state.modules.rutina as any).items.find((i: any) => i.id === 'h1').archived).toBeFalsy();
  });

  test('una regla que no cambia nada no deja un paso de deshacer', () => {
    const store = new Store(fromV1(fixtureV1()));
    expect(viaV1(store, (v) => V1.addWin(v, { date: TODAY, text: '   ' }))).toBe(false);
    expect(store.canUndo).toBe(false);
  });

  test('proyectos, hitos y objetivos', () => {
    const store = new Store(fromV1(fixtureV1()));
    viaV1(store, (v) => V1.upsertProject(v, { id: 'p9', name: 'Blog', goalId: 'g1', repos: ['a/b'], created: TODAY }));
    viaV1(store, (v) => V1.upsertMilestone(v, { id: 'm9', projectId: 'p9', name: 'Lanzar' }));
    viaV1(store, (v) => V1.deleteGoal(v, 'g1'));
    const pr = store.state.modules.proyectos as any;
    expect(pr.projects.find((p: any) => p.id === 'p9').goalId).toBe(null);
    expect(pr.milestones.some((m: any) => m.id === 'm9')).toBe(true);
    expect(store.state.core.goals.length).toBe(0);
  });
});
