// Notas en Markdown para Obsidian (o cualquier carpeta de notas): el día y la semana.
import { addDays, fromKey, longDate, shortDate, capitalize, WEEKDAY_INITIALS } from './dates.js';
import { dayStats, winsOn, weekSummary, progress } from './logic.js';
import { WIN_SOURCES } from './store.js';
import { fmtMoney } from './money.js';

const pct = (p) => `${Math.round(p * 100)} %`;
const SOURCES = { ...WIN_SOURCES, finanzas: 'Finanzas' };

/** Semana ISO: [año, número]. */
export function isoWeek(key) {
  const d = fromKey(key);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const week = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return [y, week];
}

export const weekId = (monday) => {
  const [y, w] = isoWeek(monday);
  return `${y}-W${String(w).padStart(2, '0')}`;
};

const projectName = (state, id) => (state.projects || []).find((p) => p.id === id)?.name || '';
const cell = (d) => (d.kind === 'rest' ? '·' : d.kind === 'future' || d.kind === 'none' ? ' ' : ['□', '▤', '▥', '▦', '■'][d.pct >= 1 ? 4 : d.pct <= 0 ? 0 : d.pct <= 0.33 ? 1 : d.pct <= 0.66 ? 2 : 3]);

/** Nota de un día: lo programado, lo hecho, los logros, el dinero y la nota. */
export function dayMarkdown(state, key, today) {
  const st = dayStats(state, key, today);
  const wins = winsOn(state, key);
  const money = (state.money || []).filter((m) => m.date === key);
  const lines = [
    '---',
    `fecha: ${key}`,
    'origen: entropia',
    st.kind === 'done' ? `cumplido: ${Math.round(st.pct * 100)}` : null,
    `logros: ${wins.length}`,
    'tags: [entropia/dia]',
    '---',
    '',
    `# ${capitalize(longDate(key))}`,
    '',
  ].filter((l) => l !== null);
  if (st.items.length) {
    lines.push(`## Tareas (${st.kind === 'done' ? pct(st.pct) : 'por venir'})`, '');
    for (const it of st.items) {
      const v = st.log[it.id];
      const done = progress(it, v) >= 1;
      const p = projectName(state, it.projectId);
      lines.push(`- [${done ? 'x' : ' '}] ${it.name}${it.target ? ` (${v || 0}/${it.target} ${it.unit || ''})`.replace(' )', ')') : ''}${p ? ` · ${p}` : ''}`);
    }
    lines.push('');
  } else {
    lines.push(st.brk ? 'Vacaciones.' : 'Nada programado: descanso.', '');
  }
  if (wins.length) {
    lines.push('## Logros', '');
    for (const w of wins) {
      const p = projectName(state, w.projectId);
      lines.push(`- ${w.text}${p ? ` · ${p}` : ''} _(${SOURCES[w.source] || w.source})_`);
    }
    lines.push('');
  }
  if (money.length) {
    lines.push('## Dinero', '');
    for (const m of money) lines.push(`- ${fmtMoney(m.amount, m.kind)} · ${m.category}${m.note ? ` · ${m.note}` : ''}`);
    lines.push('');
  }
  if (state.notes?.[key]) lines.push('## Nota', '', `> ${state.notes[key]}`, '');
  return lines.join('\n');
}

/** Resumen de la semana que empieza en `monday`. */
export function weekMarkdown(state, monday, today) {
  const w = weekSummary(state, monday, today);
  const id = weekId(monday);
  const lines = [
    '---',
    `semana: ${id}`,
    `desde: ${w.from}`,
    `hasta: ${w.to}`,
    'origen: entropia',
    w.avg === null ? null : `cumplido: ${Math.round(w.avg * 100)}`,
    `logros: ${w.wins.length}`,
    `hitos_cerrados: ${w.closed.length}`,
    'tags: [entropia/semana]',
    '---',
    '',
    `# Semana del ${shortDate(w.from)} al ${shortDate(w.to)}`,
    '',
    `| ${WEEKDAY_INITIALS.join(' | ')} |`,
    `|${' :-: |'.repeat(7)}`,
    `| ${w.days.map(cell).join(' | ')} |`,
    '',
    `- Programado hecho: ${w.avg === null ? '—' : pct(w.avg)}${w.perfect ? ` (${w.perfect} ${w.perfect === 1 ? 'día perfecto' : 'días perfectos'})` : ''}`,
    `- Logros: ${w.wins.length}`,
    `- Hitos cerrados: ${w.closed.length}`,
    '',
  ].filter((l) => l !== null);
  if (w.moved.length) {
    lines.push('## Se movió', '');
    for (const m of w.moved) {
      lines.push(`### ${m.project.name}`, '');
      for (const h of m.milestones) lines.push(`- [x] Hito: ${h.name}`);
      for (const x of m.wins) lines.push(`- ${x.text} (${shortDate(x.date)})`);
      lines.push('');
    }
  }
  if (w.stalled.length) {
    lines.push('## Se paró', '');
    for (const s of w.stalled) lines.push(`- ${s.project.name}: ${s.days} días sin actividad`);
    lines.push('');
  }
  const vida = w.wins.filter((x) => !x.projectId);
  if (vida.length) {
    lines.push('## Otros logros', '');
    for (const x of vida) lines.push(`- ${x.text} (${shortDate(x.date)})`);
    lines.push('');
  }
  const notes = w.days.filter((d) => state.notes?.[d.key]);
  if (notes.length) {
    lines.push('## Notas', '');
    for (const d of notes) lines.push(`- **${shortDate(d.key)}**: ${state.notes[d.key]}`);
    lines.push('');
  }
  return lines.join('\n');
}

