import type { ComponentType } from 'preact';
import type { DayKey } from './dates';
import type { Store } from './store';

/** Objetivo: el paraguas de tareas y proyectos de cualquier módulo. */
export interface Goal { id: string; name: string; color?: string; [k: string]: unknown }

/** Logro: algo que pasó fuera de lo programado. No cambia el color del día. */
export interface Win { id: string; date: DayKey; text: string; projectId: string | null; source: string; at?: string; [k: string]: unknown }

/** Actividad que llega de fuentes externas: { fuente: { clave: { día: número } } }. */
export type Activity = Record<string, Record<string, Record<DayKey, number>>>;

/** Lo que es de todos: ajustes generales, módulos activos, objetivos y el registro de lo que pasó. */
export interface CoreState {
  enabled: string[];
  settings: Record<string, unknown>;
  goals: Goal[];
  log: { wins: Win[]; activity: Activity };
}

export interface StateV2 {
  version: 2;
  core: CoreState;
  modules: Record<string, unknown>;
}

/** Lectura de otros módulos desde uno: así Rutina ve los repos de Proyectos sin conocer su forma. */
export interface Ctx {
  state: StateV2;
  core: CoreState;
  get<T>(moduleId: string): T | undefined;
}

/**
 * Aporte de un módulo a un día del mapa.
 * `scheduled`/`progress` suman al color (lo programado y lo cumplido, de 0 a scheduled);
 * `count` es actividad que no cambia el color (para la capa propia del módulo y el punto).
 */
export interface DayLayer { scheduled: number; progress: number; complete: number; count: number }

/** Algo que toca hoy y se ve en Inicio, venga del módulo que venga. */
export interface TodayItem {
  id: string;
  moduleId: string;
  text: string;
  done: boolean;
  progress: number;
  time?: string | null;
  /** check: se marca con un toque; count: suma uno hasta la meta; auto: se cumple solo (no se toca). */
  kind?: 'check' | 'count' | 'auto';
  value?: number;
  target?: number | null;
  unit?: string;
}

/** Contrato de un módulo: sus datos, cómo migran, su capa del mapa, lo que toca hoy, sus herramientas de IA y sus vistas. */
export interface ModuleDef<S = unknown> {
  id: string;
  name: string;
  description: string;
  /** Trazado SVG (24×24, trazo) para su icono. */
  icon: string;
  /** Si viene activo en una instalación nueva. */
  defaultOn: boolean;
  empty(): S;
  /** Saca su parte de los datos de la versión 1 (la app actual). */
  fromV1(v1: V1State): S;
  /** Deja datos guardados o importados con la forma actual. */
  normalize(raw: unknown): S;
  dayLayer?(ctx: Ctx, key: DayKey, today: DayKey): DayLayer;
  today?(ctx: Ctx, day: DayKey, today: DayKey): TodayItem[];
  /** Toque sobre algo de su lista de hoy (o de ayer). Devuelve el estado nuevo, o el mismo si no cambia nada. */
  tap?(state: StateV2, id: string, day: DayKey, today: DayKey): StateV2;
  /** Nombres de las herramientas de IA que son suyas (las implementa el agente). */
  tools: string[];
  /** Claves de ajustes de la v1 que pasan a ser suyas. */
  settingsKeys?: string[];
  Widget?: ComponentType<{ ctx: Ctx; today: DayKey }>;
  Screen?: ComponentType<ScreenProps>;
}

/** Lo que recibe la pantalla de un módulo: los datos, el almacén para cambiarlos y el aviso con Deshacer. */
export interface ScreenProps { ctx: Ctx; today: DayKey; store: Store; onDone: (msg: string) => void }

/** Forma de los datos de la versión 1 tal y como los deja js/store.js normalize(). */
export interface V1State {
  version?: number;
  goals?: Goal[];
  items?: any[];
  logs?: Record<DayKey, Record<string, number>>;
  breaks?: any[];
  notes?: Record<DayKey, string>;
  projects?: any[];
  milestones?: any[];
  wins?: Win[];
  money?: any[];
  assets?: any[];
  activity?: Activity;
  settings?: Record<string, unknown>;
}
