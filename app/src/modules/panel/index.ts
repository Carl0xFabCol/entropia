import type { ModuleDef } from '../../core/types';
import { PanelScreen, PanelWidget } from './Screen';

/** Panel: lo que pasa fuera de la app (GitHub, sesiones de agentes, noticias y conexiones). Sin datos propios en la copia. */
export const panel: ModuleDef<Record<string, never>> = {
  id: 'panel',
  name: 'Panel',
  description: 'Tus repos de GitHub, las sesiones de Claude Code y Codex, noticias y conexiones.',
  icon: 'M4 13h6v7H4zM14 4h6v16h-6zM4 4h6v5H4z',
  defaultOn: true,
  empty: () => ({}),
  normalize: () => ({}),
  fromV1: () => ({}),
  Widget: PanelWidget,
  Screen: PanelScreen,
  tools: [],
};
