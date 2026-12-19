import { Icon, ICONS } from './Icon';

/** Barra de abajo: Inicio, la IA siempre a mano y Módulos. */
export function Dock({ route, hint }: { route: string; hint: string }) {
  const onHome = route === '';
  const onMods = route.startsWith('modulos') || route.startsWith('m/');
  return (
    <nav class="dock" aria-label="Navegación">
      <div class="dock-in">
        <a href="#/" class={`nav${onHome ? ' on' : ''}`} aria-label="Inicio" aria-current={onHome ? 'page' : undefined}>
          <Icon d={ICONS.home} color={onHome ? 'var(--amber)' : undefined} />
        </a>
        {/* Hasta la fase 2, la IA es la de la versión anterior. */}
        <a href="./antigua/#ia" class="ask">
          <span>{hint}</span>
          <span class="mic"><Icon d={ICONS.mic} color="#0E0D0C" size={18} /></span>
        </a>
        <a href="#/modulos" class={`nav${onMods ? ' on' : ''}`} aria-label="Módulos" aria-current={onMods ? 'page' : undefined}>
          <Icon d={ICONS.grid} color={onMods ? 'var(--amber)' : undefined} />
        </a>
      </div>
    </nav>
  );
}
