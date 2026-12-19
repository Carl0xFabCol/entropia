import type { ModuleDef } from './types';

const MODULES = new Map<string, ModuleDef<any>>();

export function registerModule(def: ModuleDef<any>): void {
  if (MODULES.has(def.id)) throw new Error(`Módulo repetido: ${def.id}`);
  const clash = def.tools.find((t) => [...MODULES.values()].some((m) => m.tools.includes(t)));
  if (clash) throw new Error(`La herramienta ${clash} ya es de otro módulo`);
  MODULES.set(def.id, def);
}

export const allModules = (): ModuleDef<any>[] => [...MODULES.values()];
export const getModule = (id: string): ModuleDef<any> | undefined => MODULES.get(id);

/** Módulo dueño de una herramienta de IA, para enrutar lo que pide el agente. */
export const moduleForTool = (tool: string) => allModules().find((m) => m.tools.includes(tool));

/** Solo para pruebas. */
export function _resetRegistry(): void { MODULES.clear(); }
