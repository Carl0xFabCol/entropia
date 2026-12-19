// Módulos que trae la app. Registrar aquí es lo único que hace falta para añadir uno.
import { registerModule, allModules } from '../core/registry';
import { rutina } from './rutina';
import { proyectos } from './proyectos';
import { finanzas } from './finanzas';
import { notas } from './notas';
import { panel } from './panel';

/** Herramientas de IA que no son de ningún módulo: objetivos, logros, ajustes y memoria. */
export const CORE_TOOLS = ['crear_objetivo', 'registrar_logro', 'cambiar_ajustes', 'recordar', 'olvidar'];

export function registerBuiltins(): void {
  if (allModules().length) return;
  for (const m of [rutina, proyectos, finanzas, notas, panel]) registerModule(m);
}
