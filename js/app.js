import {
  todayKey, toKey, addDays, weekday, fromKey, longDate, shortDate, capitalize, daysInMonth,
  MONTHS, WEEKDAYS, WEEKDAY_INITIALS,
} from './dates.js';
import {
  PALETTES, GOAL_COLORS, dayStats, level, canEdit, yearStats, daySummary, progress, toCSV, daysOn,
  VIDA, PROYECTOS, winsOn, winDays, projectLastActivity, daysSince, weekSummary, STALE_DAYS,
  DAY_MODES, modeConfig, modeAt, toMin, pickNext, laterItems, AUTO_SOURCES, projectRepos,
} from './logic.js';
import { LANES, LANE_BY_ID, withSessions, laneValue, series, leveler, seriesStats, hasSource, unlinkedRepos, registryText } from './activity.js';
import {
  load, save, clear, normalize, emptyState, uid, setLog, upsertGoal, deleteGoal, upsertItem,
  removeItem, togglePause, isPausedNow, pauseEnd, currentBreak, startBreak, endBreak, setNote, NOTE_MAX,
  upsertProject, deleteProject, upsertMilestone, toggleMilestone, deleteMilestone, addWin, deleteWin,
  upsertMoney, deleteMoney, upsertAsset, deleteAsset, WIN_MAX, WIN_SOURCES,
} from './store.js';
import { CAT_COLORS, OTHER, CAT_MAX, categories, catColor as moneyColor, setCategories, fmtMoney, parseAmount, periodSummary, monthSummary, addMonths, monthOf, assetSummary, bubbleSizes } from './money.js';
import { dayMarkdown, weekMarkdown, weekId } from './export-md.js';
import { vaultSupported, writeToVault, bridgeFolder, readText, writeText } from './vault.js';
import { STATE_FILE, INBOX_FILE, parseInbox, inboxText, stateFileText, applyOps, describeOp } from './bridge.js';
import { loadGithub, saveGithub, connectedGithub, disconnectedGithub, needsRefresh, readGithubReturn, installUrl, countInstallations, syncGithub, githubProjects, whoAmI, scanYears, importHistory, reposOf, cleanRepo, projectsWithRepo, loadRepoCache, saveRepoCache, listRepos, fetchRepoDetail, importRepo, linkRepo, unlinkRepo, IMPORT_DEFAULTS } from './github.js';
import { CARDS, CARD_NAMES, NEWS_SOURCES, TOPIC_MAX, panelConfig, loadPanelCache, savePanelCache, cleanGhUser, fetchRecentRepos, repoStats, heatLevel, agentStats, isActive, sessionMins, tokensOf, shortTokens, shortMinutes, fetchNews, newsKey } from './panel.js';
import { loadRemote, saveRemote, remoteOn, cleanUrl, syncRemote, sendMessage, deleteMessage, TOOL_NAMES, lastSessionByProject, sessionMinutes } from './remote.js';
import { SERVER_URL } from './config.js';
import { githubConnect, githubTicket, githubRefresh, authConfig, startEmail, verifyEmail, redeemTicket, oauthStart, getMe, renameMe, logout, closeSession, unlink, newKey, dropKey, deleteAccount, accountState, deviceLabel, markedDays, firstSyncPlan, mergeStates, readReturn, initialOf, PROVIDER_LABELS } from './account.js';
import { icons } from './icons.js';
import * as reminders from './reminders.js';
import { makeBackup, backupFileName, readBackup, summarize, isEmpty } from './backup.js';
import { PROVIDERS, providerName, detectProvider, maskKey, loadAi, saveAi, clearAi, currentPick, preferredModel, addUsage, usageSummary } from './ai-keys.js';
import { listModels, isFree, toolOnly } from './ai-providers.js';
import { MAX_SECONDS, canRecord, pickTranscriber, voiceAvailable, startRecording, transcribeBlob, startDictation } from './ai-voice.js';
import { runAgent, apply as applyAi, diffPatch, applyPatch, CONFIRM_MODES, CONTEXT_MODES } from './ai-agent.js';
import { providerIcons } from './provider-icons.js';
import { specialties, dueForCheck, checkModel, healthKey } from './ai-models.js';
import { archiveCurrent, resumeSession, renameSession, deleteSession, sessionList, matchesSession, addMemory, removeMemory, editMemory, memoryBlock, MEMORY_LEN } from './ai-sessions.js';

// ——— Estado ———
let state = load();
let today = todayKey();
const ui = {
  hoyDay: today,
  hoyManual: null, // { mode, base }: modo elegido a mano y el de la hora cuando se eligió
  hoyShown: null,
  hoyOpen: {},
  hoyDir: null,
  mapYear: fromKey(today).getFullYear(),
  mapGoal: null,
  mapSel: today,
  mapMode: 'cump', // 'cump' (lo que te propusiste) o 'act' (lo que pasó, por fuente)
  mapLane: 'todo',
  sheet: null,
  onb: { step: 0, goal: '', picks: new Set(['leer', 'agua']), custom: '', reminder: '21:00' },
  confirmWipe: false,
  installEvent: null,
  aiDraft: loadDraft(),
  aiBusy: false,
  aiUnread: false,
  bridgeBusy: false,
  bridgeAsk: false,
  remoteBusy: false,
  ghBusy: false,
  ghScan: null, // null, 'busy', { login, years } o un texto de error
  ghImport: null,
  aiAbort: null,
  aiKeyEdit: null,
  aiKeyDel: null,
  aiScroll: false,
  aiRec: null,
  aiTranscribing: false,
  aiProv: '',
  aiOnlyFree: false,
  aiOnlyActive: false,
  aiMaintaining: false,
  aiMaintainedAt: 0,
  finMonth: today.slice(0, 7),
  finYear: Number(today.slice(0, 4)),
  finPeriod: 'mes',
  finKind: 'gasto',
  finSel: null,
  catKind: 'gasto',
  week: null,
  panelShown: null,
  panelGhBusy: false,
  panelNewsBusy: false,
  panelAgentDays: 1,
  panelAgentFilter: 'todas',
  panelTopic: null,
  panelConnOpen: null,
};

// Modo IA: claves y conversación, guardadas aparte de los datos (no van en la copia).
let ai = loadAi();

// Estado de antes de la última restauración, para poder deshacerla.
const UNDO_KEY = 'entropia:antes-de-restaurar';

const app = document.getElementById('app');
const sheetRoot = document.getElementById('sheet');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pctText = (p) => `${Math.round(p * 100)} %`;
const goalById = (id) => state.goals.find((g) => g.id === id);
const projectById = (id) => (id ? (state.projects || []).find((p) => p.id === id) : null);
const activeProjects = () => (state.projects || []).filter((p) => !p.archived);
const mondayOf = (key) => addDays(key, -weekday(key));

// Días con logros por filtro del mapa; se recalcula cuando cambian los datos.
let winCache = new Map();
function hasWin(key, filter = null) {
  const f = filter ?? '';
  if (!winCache.has(f)) winCache.set(f, winDays(state, filter || null));
  return winCache.get(f).has(key);
}
const paletteOf = (goal) => PALETTES[goal?.color] || PALETTES.ambar;
const paletteVars = (pal) => pal.steps.map((c, i) => `--p${i}:${c}`).join(';');

function commit(next) {
  state = next;
  winCache = new Map();
  save(state);
  markChanged();
  bridgeSoon();
  render();
  reminders.schedule(state.settings, () => dayStats(state, today, today));
}

function route() {
  const r = location.hash.replace(/^#\/?/, '');
  if (r === 'ia') return state.settings.ai ? 'ia' : 'hoy';
  if (r === 'objetivos') return 'proyectos';
  if (r === 'panel' || r.startsWith('panel/')) return 'panel';
  if (r === 'repos') return 'repos';
  if (r.startsWith('repo/')) return 'repo';
  return ['hoy', 'mapa', 'proyectos', 'semana', 'finanzas'].includes(r) ? r : 'hoy';
}

function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 2400);
}

// ——— Piezas comunes ———
function cellClass(st, key, extra = '', filter = null) {
  let c = 'cell';
  if (st.kind === 'future') c += ' future';
  else if (st.kind === 'none') c += ' none';
  else if (st.kind === 'done') c += ` l${level(st.pct)}`;
  if (st.brk && st.kind !== 'done') c += ' brk';
  if (key && state.notes?.[key]) c += ' has-note';
  if (key && hasWin(key, filter)) c += ' has-win';
  if (key === today) c += ' today';
  return `${c} ${extra}`.trim();
}

/** Campo de la nota del día. Se guarda mientras escribes, sin repintar la pantalla. */
function noteField(key, label, hideLabel = false) {
  const v = state.notes?.[key] || '';
  return `
    <div class="field note-field">
      <label for="note-${key}" class="${hideLabel ? 'sr-only' : 'section-title'}">${esc(label)}</label>
      <textarea id="note-${key}" class="input note" data-note="${key}" maxlength="${NOTE_MAX}" rows="2"
        placeholder="¿Qué pasó? Una línea basta: por qué salió bien, o por qué no.">${esc(v)}</textarea>
    </div>`;
}

function statusText(st) {
  if (st.brk && (st.kind === 'rest' || st.kind === 'none')) return 'Vacaciones';
  if (st.kind === 'rest') return 'Descanso: nada programado';
  if (st.kind === 'none') return 'Por venir: nada programado';
  if (st.kind === 'future') return `Por venir: ${st.total} ${st.total === 1 ? 'tarea programada' : 'tareas programadas'}`;
  return `${pctText(st.pct)} · ${st.complete} de ${st.total} ${st.total === 1 ? 'tarea' : 'tareas'}`;
}

function itemMeta(it) {
  const goal = goalById(it.goalId);
  const proj = projectById(it.projectId);
  const kind = it.auto ? `Sola · ${AUTO_SOURCES[it.auto]?.name || ''}` : it.kind === 'habit' ? 'Se repite' : 'Una vez';
  return `${it.time ? `${esc(it.time)} · ` : ''}${esc(kind)} · ${proj ? esc(proj.name) : goal ? esc(goal.name) : 'Sin objetivo'}`;
}

function scheduleText(it) {
  if (it.kind === 'event') return capitalize(longDate(it.date));
  const days = daysOn(it, today);
  if (days.length === 7) return 'Todos los días';
  if (days.join() === '0,1,2,3,4') return 'De lunes a viernes';
  if (days.join() === '5,6') return 'Fines de semana';
  return days.map((d) => WEEKDAY_INITIALS[d]).join(' · ');
}

function taskRow(it, key, value, editable) {
  if (it.auto) editable = false;
  const p = progress(it, value);
  const done = p >= 1;
  if (it.target) {
    const v = value || 0;
    return `
      <div class="task ${done ? 'done' : ''} ${editable ? '' : 'readonly'}" ${editable ? `data-press="${it.id}" data-day="${key}"` : ''}>
        <div class="check qty num" aria-hidden="true">${v}/${it.target}</div>
        <div class="body">
          <div class="name">${esc(it.name)}</div>
          <div class="meta">${v} de ${it.target} ${esc(it.unit)} · ${itemMeta(it)}</div>
        </div>
        ${editable ? `<button type="button" class="plus" data-act="inc" data-id="${it.id}" data-day="${key}" aria-label="Sumar 1 a ${esc(it.name)} (mantén pulsado para escribir la cantidad)">+</button>` : ''}
      </div>`;
  }
  const inner = `
    <div class="check" aria-hidden="true">${done ? icons.check : ''}</div>
    <div class="body">
      <div class="name">${esc(it.name)}</div>
      <div class="meta">${itemMeta(it)}</div>
    </div>`;
  return editable
    ? `<button type="button" class="task ${done ? 'done' : ''}" data-act="toggle" data-id="${it.id}" data-day="${key}" aria-pressed="${done}">${inner}</button>`
    : `<div class="task readonly ${done ? 'done' : ''}">${inner}</div>`;
}

function nav(current) {
  const tab = (id, label, icon) =>
    `<a href="#${id}" ${current === id || (id === 'proyectos' && (current === 'semana' || current === 'repos')) || (id === 'panel' && current === 'finanzas') ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  const fab = current === 'ia' || current === 'panel' || current === 'repos' ? ''
    : current === 'finanzas'
      ? ui.finKind === 'patrimonio'
        ? `<button type="button" class="fab" data-act="new-asset" aria-label="Añadir activo o deuda">${icons.plus}</button>`
        : `<button type="button" class="fab" data-act="new-money" aria-label="Apuntar gasto o ingreso">${icons.plus}</button>`
      : `<button type="button" class="fab" data-act="new-item" aria-label="Añadir tarea">${icons.plus}</button>`;
  return `
    ${fab}
    <nav class="tabs ${state.settings.ai ? 'five' : 'four'}" aria-label="Secciones"><div class="inner">
      ${tab('hoy', 'Hoy', icons.sun)}${tab('mapa', 'Mapa', icons.grid)}${state.settings.ai ? tab('ia', 'IA', icons.spark) : ''}${tab('panel', 'Panel', icons.panel)}${tab('proyectos', 'Proyectos', icons.folder)}
    </div></nav>`;
}

const SOURCE_NAMES = { ...WIN_SOURCES, finanzas: 'Finanzas' };
function winRow(w, editable) {
  const proj = projectById(w.projectId);
  const meta = [SOURCE_NAMES[w.source] || w.source, proj ? esc(proj.name) : null, w.amount ? fmtMoney(w.amount, 'ingreso') : null,
    w.at && w.source !== 'finanzas' ? new Date(w.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : null].filter(Boolean).join(' · ');
  const del = editable && !w.moneyId
    ? `<button type="button" class="icon-btn sm" data-act="delete-win" data-id="${w.id}" aria-label="Borrar el logro «${esc(w.text)}»">${icons.close}</button>` : '';
  return `
    <div class="win-row">
      <span class="win-dot" aria-hidden="true"></span>
      <div class="body"><div class="name">${w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">${esc(w.text)}</a>` : esc(w.text)}</div><div class="meta">${meta}</div></div>
      ${del}
    </div>`;
}

// ——— Hoy ———
let celebrateKey = null;

const MODE_INFO = {
  planear: { label: 'Planear', icon: icons.sunrise },
  hacer: { label: 'Hacer', icon: icons.sun },
  cerrar: { label: 'Cerrar', icon: icons.moon },
};
// Qué secciones se ven desplegadas en cada modo (planear, hacer, cerrar). El orden nunca cambia.
const SEC_OPEN = { avisos: [1, 0, 0], tareas: [1, 0, 1], movido: [0, 0, 1], nota: [0, 0, 1] };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const focusId = () => (state.settings.focus?.date === today ? state.settings.focus.id : null);

/** El modo de Hoy: el de la hora, salvo que lo hayas cambiado a mano (dura hasta el siguiente cambio). */
function hoyMode() {
  const cfg = modeConfig(state.settings);
  const auto = modeAt(nowMin(), cfg);
  const m = ui.hoyManual;
  if (!cfg.auto) return m?.mode || auto;
  if (m && m.base === auto) return m.mode;
  ui.hoyManual = null;
  return auto;
}

function setHoyMode(mode) {
  if (!DAY_MODES.includes(mode) || mode === hoyMode()) return;
  const cfg = modeConfig(state.settings);
  const auto = modeAt(nowMin(), cfg);
  ui.hoyManual = cfg.auto && mode === auto ? null : { mode, base: auto };
  render();
  window.scrollTo(0, 0);
}

function whenDue(date) {
  if (date < today) return `venció el ${shortDate(date)}`;
  if (date === today) return 'vence hoy';
  if (date === addDays(today, 1)) return 'vence mañana';
  return `vence el ${WEEKDAYS[weekday(date)]}`;
}

/** Lo que no deberías olvidar hoy: lo próximo con hora, hitos que vencen y gastos sin apuntar. */
function hoyAvisos(st) {
  const out = [];
  const now = nowMin();
  const next = st.items
    .filter((it) => toMin(it.time) != null && toMin(it.time) > now && progress(it, st.log[it.id]) < 1)
    .sort((a, b) => toMin(a.time) - toMin(b.time))[0];
  if (next) out.push({ t: `${next.name} a las ${next.time}`, m: next.kind === 'event' ? 'Una vez' : 'Se repite', c: 'var(--amber)' });
  const soon = addDays(today, 7);
  (state.milestones || [])
    .filter((m) => !m.done && m.date && m.date <= soon && !projectById(m.projectId)?.archived)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3)
    .forEach((m) => out.push({ t: `${m.name}: ${whenDue(m.date)}`, m: `Hito · ${projectById(m.projectId)?.name || 'Proyecto'}`, c: m.date < today ? '#FF8A75' : 'var(--amber-2)' }));
  const gastos = (state.money || []).filter((m) => m.kind === 'gasto');
  if (gastos.length) {
    const last = gastos.reduce((a, m) => (m.date > a ? m.date : a), '');
    if (last < addDays(today, -1)) out.push({ t: `Sin gastos apuntados desde el ${shortDate(last)}`, m: 'Finanzas', c: 'var(--amber-3)' });
  }
  return out;
}

function avisoRow(a) {
  return `
    <div class="win-row">
      <span class="win-dot" style="background:${a.c};border-radius:2px" aria-hidden="true"></span>
      <div class="body"><div class="name">${esc(a.t)}</div><div class="meta">${esc(a.m)}</div></div>
    </div>`;
}

/** Sección plegable de Hoy: misma cabecera y mismo sitio en todos los modos. */
function fold(k, title, summary, body, isOpen) {
  return `
    <section class="fold ${isOpen ? 'open' : ''}">
      <button type="button" class="fold-head" data-act="hoy-sec" data-k="${k}" aria-expanded="${isOpen}">
        <span class="t">${title}</span><span class="s">${esc(summary)}</span>${icons.chev}
      </button>
      ${isOpen ? `<div class="fold-body">${body}</div>` : ''}
    </section>`;
}

/** Línea del día: de las 6 (o antes) a medianoche, con las tareas con hora y la hora actual. */
function timeline(st) {
  const cfg = modeConfig(state.settings);
  const from = Math.min(360, Math.floor(toMin(cfg.planear) / 60) * 60);
  const pos = (m) => `${Math.max(0, Math.min(100, ((m - from) / (1440 - from)) * 100)).toFixed(2)}%`;
  const marks = st.items.filter((it) => toMin(it.time) != null).map((it) => {
    const done = progress(it, st.log[it.id]) >= 1;
    return `<div class="tl-mark ${done ? 'done' : ''}" style="left:${pos(toMin(it.time))}" title="${esc(it.name)}"><span class="num">${esc(it.time)}</span><i></i></div>`;
  }).join('');
  const hours = [];
  for (let h = Math.ceil(from / 360) * 6; h <= 24; h += 6) hours.push(`<span style="left:${pos(h * 60)}">${h}</span>`);
  return `
    <div class="tl" aria-hidden="true">
      <div class="tl-line"></div><div class="tl-past" style="width:${pos(nowMin())}"></div>
      ${marks}<div class="tl-now" style="left:${pos(nowMin())}"></div>
      <div class="tl-hours">${hours.join('')}</div>
    </div>`;
}

function bigCheck(it, key, st) {
  if (it.auto) {
    const v = st.log[it.id] || 0;
    return `<span class="big-check auto" role="img" aria-label="${esc(it.name)}: se marca sola con ${esc(AUTO_SOURCES[it.auto]?.name || '')}${v ? `, llevas ${v}` : ''}"><span class="num">${it.target ? `${v}/${it.target}` : v ? icons.check : '<span class="small muted">sola</span>'}</span></span>`;
  }
  if (it.target) {
    const v = st.log[it.id] || 0;
    return `<button type="button" class="big-check qty" data-act="inc" data-id="${it.id}" data-day="${key}" data-press="${it.id}"
      aria-label="Sumar 1 a ${esc(it.name)}: llevas ${v} de ${it.target}"><span class="num">${v}/${it.target}</span></button>`;
  }
  return `<button type="button" class="big-check" data-act="toggle" data-id="${it.id}" data-day="${key}" aria-label="Hecho: ${esc(it.name)}">${icons.check}</button>`;
}

function weeksStrip(weeks) {
  const start = addDays(today, -weekday(today) - 7 * (weeks - 1));
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const k = addDays(start, i);
    const s = dayStats(state, k, today);
    cells += `<span class="${cellClass(s, k)}" title="${esc(shortDate(k))}: ${esc(statusText(s))}"></span>`;
  }
  return `
    <div class="strip-wrap" aria-hidden="true">
      <div class="strip-days"><div>L</div><div></div><div>X</div><div></div><div>V</div><div></div><div>D</div></div>
      <div class="strip">${cells}</div>
    </div>`;
}

function viewHoy() {
  const yesterday = addDays(today, -1);
  if (ui.hoyDay !== today && ui.hoyDay !== yesterday) ui.hoyDay = today;
  const key = ui.hoyDay;
  const st = dayStats(state, key, today);
  const sum = daySummary(st);
  const isToday = key === today;
  const celebrate = celebrateKey === key;
  celebrateKey = null;

  // Ayer se ve siempre como cierre del día.
  const mode = isToday ? hoyMode() : 'cerrar';
  const idx = DAY_MODES.indexOf(mode);
  const prev = ui.hoyShown;
  const changed = isToday && prev && prev !== mode;
  if (changed) ui.hoyOpen = {};
  const dir = ui.hoyDir || (DAY_MODES.indexOf(mode) > DAY_MODES.indexOf(prev) ? 'r' : 'l');
  ui.hoyDir = null;
  if (isToday) ui.hoyShown = mode;
  const open = (k) => (k in ui.hoyOpen ? ui.hoyOpen[k] : !!SEC_OPEN[k][idx]);
  const manual = isToday && (!!ui.hoyManual || !modeConfig(state.settings).auto);

  const hasItems = state.items.some((i) => !i.archived);
  const fid = focusId();
  const focus = st.items.find((it) => it.id === fid);

  // ——— Protagonista del modo ———
  let hero;
  if (!hasItems) {
    hero = `<div class="card empty"><p>Aún no tienes tareas. Empieza por una pequeña.</p>
      <button type="button" class="btn primary" data-act="new-item">Crear el primero</button></div>`;
  } else if (!st.items.length && st.brk) {
    hero = `<div class="card empty stack"><p>${esc(breakText(st.brk))} Tus hábitos descansan contigo; el mapa pinta estos días como vacaciones.</p>
      ${isToday ? `<button type="button" class="btn" data-act="end-break" data-id="${st.brk.id}">He vuelto: terminar vacaciones</button>` : ''}</div>`;
  } else if (!st.items.length) {
    hero = `<div class="card empty"><p>${isToday ? 'Hoy' : 'Ayer'} no había nada programado. Descansar también es parte del año.</p></div>`;
  } else if (mode === 'planear') {
    hero = `
      <section class="card hero">
        <div class="hero-k">${icons.star}Foco</div>
        <div class="hero-t ${focus ? '' : 'muted'}">${focus ? esc(focus.name) : 'Elige el foco con la estrella'}</div>
        ${timeline(st)}
      </section>`;
  } else if (mode === 'hacer') {
    const next = pickNext(st.items, st.log, fid, nowMin());
    const later = laterItems(st.items, st.log, next);
    hero = next ? `
      <section class="card hero do">
        <div class="hero-k amber">${next.time ? `A las ${esc(next.time)}` : next.id === fid ? 'Foco del día' : 'Siguiente'}</div>
        <div class="do-row">${bigCheck(next, key, st)}<div class="hero-t">${esc(next.name)}</div></div>
        ${later.length ? `<div class="later">${later.map((it) => `<div><span>${esc(it.name)}</span><span class="num">${it.time ? esc(it.time) : it.id === fid ? 'Foco' : ''}</span></div>`).join('')}</div>` : ''}
      </section>` : `
      <section class="card hero do">
        <div class="do-row"><span class="cell big l4 ${celebrate ? 'celebrate' : ''}"></span><div class="hero-t">Todo hecho</div></div>
      </section>`;
  } else {
    hero = `
      <section class="card hero">
        <div class="close-row">
          <span class="${cellClass(st, null, `big ${celebrate ? 'celebrate' : ''}`)}"></span>
          <div><div class="hero-n num">${st.complete} de ${st.total}</div><div class="muted">${pctText(st.pct)} cumplido</div></div>
        </div>
        ${weeksStrip(16)}
        <a href="#mapa" class="link-btn" style="align-self:flex-start;text-decoration:none">Ver el año</a>
      </section>`;
  }

  const prog = st.items.length ? `
    <div class="prog">
      <span class="${cellClass(st, null, `mid ${celebrate ? 'celebrate' : ''}`)}" aria-hidden="true"></span>
      <div class="pbar" aria-hidden="true"><i style="width:${(st.pct * 100).toFixed(1)}%"></i></div>
      <span class="num muted">${st.complete}/${st.total}</span>
      <span class="sr-only" role="status">${esc(sum.title)}. ${esc(sum.hint)}</span>
    </div>` : '';

  // ——— Secciones ———
  const avisos = isToday ? hoyAvisos(st) : [];
  const row = (it) => {
    const r = taskRow(it, key, st.log[it.id], true);
    if (mode !== 'planear') return r;
    const on = it.id === fid;
    return `<div class="plan-row">${r}<button type="button" class="star-btn ${on ? 'on' : ''}" data-act="hoy-focus" data-id="${it.id}" aria-pressed="${on}" aria-label="Foco del día: ${esc(it.name)}">${icons.star}</button></div>`;
  };
  let tasks = '';
  if (st.items.some((it) => it.projectId) && st.items.some((it) => !it.projectId)) {
    const group = (title, list) => `<h3 class="group-title">${title}</h3>${list.map(row).join('')}`;
    tasks = group('Vida', st.items.filter((it) => !it.projectId)) + group('Proyectos', st.items.filter((it) => it.projectId));
  } else {
    tasks = st.items.map(row).join('');
  }
  const wins = winsOn(state, key);
  const note = state.notes?.[key] || '';

  const sections = [
    avisos.length ? fold('avisos', 'Avisos', String(avisos.length), avisos.map(avisoRow).join(''), open('avisos')) : '',
    st.items.length ? fold('tareas', isToday ? 'Tareas' : 'Tareas de ayer', `${st.complete} de ${st.total}`, `<div class="stack">${tasks}</div>`, open('tareas')) : '',
    fold('movido', isToday ? 'Movido hoy' : 'Movido ayer', String(wins.length),
      `${wins.map((w) => winRow(w, true)).join('')}<button type="button" class="link-btn" data-act="new-win" data-day="${key}">+ Apuntar logro</button>`, open('movido')),
    fold('nota', isToday ? 'Nota del día' : 'Nota de ayer', note || 'Vacía', noteField(key, isToday ? 'Nota de hoy' : 'Nota de ayer', true), open('nota')),
  ].join('');

  const fromIdx = changed ? DAY_MODES.indexOf(prev) : idx;
  return `
  <main class="screen hoy">
    <header class="head">
      <div>
        <div class="kicker">${signedIn() && isToday && mode === 'planear' ? `${esc(greeting())}, ${esc(remote.user.name)} · ` : ''}${esc(capitalize(longDate(key)))}</div>
        <h1>${isToday ? 'Hoy' : 'Ayer'}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="btn sm ghost" data-act="hoy-day" data-day="${isToday ? yesterday : today}">${isToday ? 'Ayer' : 'Volver a hoy'}</button>
        ${signedIn()
    ? `<button type="button" class="avatar-btn" data-act="account-open" aria-label="Tu cuenta (${esc(remote.user.name)}): ${esc(syncLine())}">${avatarHtml(remote.user)}</button>`
    : `<button type="button" class="icon-btn" data-act="settings" aria-label="Ajustes">${icons.gear}</button>`}
      </div>
    </header>

    ${isToday ? `
    <div class="modebar">
      <div class="modes" role="group" aria-label="Modo de Hoy" style="--i:${fromIdx}" data-to="${idx}">
        <span class="modes-pill" aria-hidden="true"></span>
        ${DAY_MODES.map((m) => `<button type="button" data-act="hoy-mode" data-mode="${m}" aria-pressed="${m === mode}">${MODE_INFO[m].icon}${MODE_INFO[m].label}</button>`).join('')}
      </div>
      <button type="button" class="icon-btn modes-clock ${manual ? 'manual' : ''}" data-act="modes" aria-label="Horas de los modos${manual ? ' (elegido a mano)' : ''}">${icons.clock}</button>
    </div>` : ''}

    <div class="hoy-swipe ${changed ? `enter-${dir}` : ''}">
      ${hero}
      ${prog}
      ${sections}
      ${accountCard()}
      ${signedIn() && isToday ? `<p class="sync-foot"><i class="adot ${ui.remoteBusy ? 'busy' : remote.error ? 'bad' : 'ok'}" aria-hidden="true"></i>${esc(syncLine())}</p>` : ''}
    </div>
  </main>
  ${nav('hoy')}`;
}

// ——— Mapa ———
const laneName = (id) => (id === 'todo' ? 'Todo' : LANE_BY_ID[id]?.name || id);
const lanePal = (id) => PALETTES[LANE_BY_ID[id]?.palette] || PALETTES.ambar;

/** Líneas del registro de un día: commits por repo y sesiones de agentes. */
function registryRows(key, projectId = null) {
  const rows = [];
  const repos = projectId ? projectRepos(state, projectId) : null;
  for (const [repo, days] of Object.entries(state.activity?.github || {})) {
    const n = days?.[key] || 0;
    if (!n || (repos && !repos.has(repo.toLowerCase()))) continue;
    rows.push({ lane: 'github', text: `${registryText('github', n)} en ${repo.split('/')[1] || repo}`, meta: `GitHub · ${repo}`, url: `https://github.com/${repo}/commits` });
  }
  for (const tool of ['claude-code', 'codex']) {
    for (const [pid, days] of Object.entries(state.activity?.[tool] || {})) {
      const n = days?.[key] || 0;
      if (!n || (projectId && pid !== projectId)) continue;
      const proj = projectById(pid);
      rows.push({ lane: tool, text: `${registryText(tool, n)} de ${LANE_BY_ID[tool].name}`, meta: proj ? proj.name : 'Sin proyecto' });
    }
  }
  if (!rows.length) return '';
  return `<div class="registry"><div class="section-title">Registro · lo que pasó solo</div>${rows.map((r) => `
    <div class="reg-row"><span class="dot" style="background:${lanePal(r.lane).steps[4]}" aria-hidden="true"></span>
      <div class="body"><div>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.text)}</a>` : esc(r.text)}</div><div class="small muted">${esc(r.meta)}</div></div></div>`).join('')}</div>`;
}

function mapModeSeg() {
  return `<div class="seg" role="group" aria-label="Qué pinta el mapa">
    <button type="button" data-act="map-mode" data-mode="cump" aria-pressed="${ui.mapMode === 'cump'}">Cumplimiento</button>
    <button type="button" data-act="map-mode" data-mode="act" aria-pressed="${ui.mapMode === 'act'}">Actividad</button>
  </div>`;
}

function viewMapaActividad() {
  const year = ui.mapYear;
  const lane = ui.mapLane;
  const pal = lane === 'todo' ? PALETTES.ambar : lanePal(lane);
  const thisYear = fromKey(today).getFullYear();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const list = series(state, lane, from, to < today ? to : today, today);
  const byKey = new Map(list.map((x) => [x.key, x.v]));
  const lv = leveler(list.map((x) => x.v));
  const st = seriesStats(list);
  const unit = lane === 'tareas' ? ['tarea cumplida', 'tareas cumplidas'] : lane === 'todo' ? ['cosa', 'cosas'] : lane === 'github' ? ['commit', 'commits'] : ['sesión', 'sesiones'];
  const chips = [{ id: 'todo' }, ...LANES].map((l) => `
    <button type="button" class="chip" data-act="map-lane" data-id="${l.id}" aria-pressed="${l.id === lane}">
      <span class="dot" style="background:${(l.id === 'todo' ? PALETTES.ambar : lanePal(l.id)).steps[4]}" aria-hidden="true"></span>${esc(laneName(l.id))}
    </button>`).join('');

  let months = '';
  for (let m = 0; m < 12; m++) {
    const first = `${year}-${String(m + 1).padStart(2, '0')}-01`;
    let cells = '<span></span>'.repeat(weekday(first));
    for (let d = 1; d <= daysInMonth(year, m); d++) {
      const k = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const v = byKey.get(k) || 0;
      const cls = k > today ? 'cell none' : `cell l${lv(v)}${k === today ? ' today' : ''}${k === ui.mapSel && k !== today ? ' sel' : ''}`;
      cells += `<button type="button" class="${cls}" data-act="map-sel" data-day="${k}" aria-label="${esc(capitalize(longDate(k)))}: ${v} ${v === 1 ? unit[0] : unit[1]}"></button>`;
    }
    const current = year === thisYear && m === fromKey(today).getMonth();
    months += `<div class="month ${current ? 'current' : ''}"><div class="mname">${capitalize(MONTHS[m].slice(0, 3))}</div><div class="mgrid">${cells}</div></div>`;
  }

  if (fromKey(ui.mapSel).getFullYear() !== year) ui.mapSel = year === thisYear ? today : `${year}-01-01`;
  const sel = dayStats(state, ui.mapSel, today);
  const done = sel.items.filter((it) => progress(it, sel.log[it.id]) >= 1);
  const empty = !Object.keys(state.activity || {}).length;
  return `
  <main class="screen" style="${paletteVars(pal)}">
    <header class="head">
      <div>
        <div class="kicker">Todo lo que pasó</div>
        <h1 class="num">${year}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-act="map-year" data-delta="-1" aria-label="Año anterior">${icons.left}</button>
        <button type="button" class="icon-btn" data-act="map-year" data-delta="1" aria-label="Año siguiente" ${year >= thisYear ? 'disabled' : ''}>${icons.right}</button>
      </div>
    </header>
    ${mapModeSeg()}
    <div class="chips" role="group" aria-label="Fuente">${chips}</div>
    <div class="stats">
      <div class="stat"><div class="v num" style="color:${pal.steps[4]}">${st.total}</div><div class="k">${unit[1]}</div></div>
      <div class="stat"><div class="v num">${st.active}</div><div class="k">días con algo</div></div>
      <div class="stat"><div class="v num">${st.streak}</div><div class="k">racha más larga</div></div>
    </div>
    ${empty ? '<p class="hint" style="margin:-8px 0 0">Aún no hay registro de GitHub ni de agentes. Trae tu historial en Ajustes → GitHub.</p>' : ''}
    <div class="months">${months}</div>
    <div class="legend" aria-hidden="true">
      <span>Menos</span>${[0, 1, 2, 3, 4].map((l) => `<span class="cell l${l}"></span>`).join('')}<span>Más</span>
    </div>
    <section class="card day-card" aria-live="polite">
      <div class="top">
        <div>
          <div class="title">${ui.mapSel === today ? 'Hoy, ' : ''}${esc(longDate(ui.mapSel))}</div>
          <div class="small muted">${esc(statusText(sel))}</div>
        </div>
      </div>
      ${done.length ? `<div class="stack">${done.map((it) => taskRow(it, ui.mapSel, sel.log[it.id], false)).join('')}</div>` : ''}
      ${registryRows(ui.mapSel) || (done.length ? '' : '<p class="hint">Nada registrado este día.</p>')}
    </section>
  </main>
  ${nav('mapa')}`;
}

function viewMapa() {
  if (ui.mapMode === 'act') return viewMapaActividad();
  const year = ui.mapYear;
  const special = ui.mapGoal === VIDA || ui.mapGoal === PROYECTOS;
  if (special && !activeProjects().length && !state.items.some((i) => i.projectId)) ui.mapGoal = null;
  const goal = ui.mapGoal && !special ? goalById(ui.mapGoal) : null;
  if (ui.mapGoal && !goal && !special) ui.mapGoal = null;
  const gid = special && ui.mapGoal ? ui.mapGoal : goal ? goal.id : null;
  const pal = paletteOf(goal);
  const thisYear = fromKey(today).getFullYear();
  const ys = yearStats(state, year, today, gid);

  const withProjects = (state.projects || []).length > 0;
  const split = withProjects ? [{ id: VIDA, name: 'Vida', color: 'ambar' }, { id: PROYECTOS, name: 'Proyectos', color: 'ambar' }] : [];
  const chips = [{ id: null, name: 'Todo', color: 'ambar' }, ...split, ...state.goals].map((g) => `
    <button type="button" class="chip" data-act="map-goal" data-id="${g.id ?? ''}" aria-pressed="${(g.id ?? null) === gid}">
      <span class="dot" style="background:${paletteOf(g).steps[4]}" aria-hidden="true"></span>${esc(g.name)}
    </button>`).join('');

  let months = '';
  for (let m = 0; m < 12; m++) {
    const first = `${year}-${String(m + 1).padStart(2, '0')}-01`;
    let cells = '<span></span>'.repeat(weekday(first));
    for (let d = 1; d <= daysInMonth(year, m); d++) {
      const k = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const s = dayStats(state, k, today, gid);
      cells += `<button type="button" class="${cellClass(s, k, k === ui.mapSel && k !== today ? 'sel' : '', gid)}" data-act="map-sel" data-day="${k}"
        aria-label="${esc(capitalize(longDate(k)))}: ${esc(statusText(s))}${hasWin(k, gid) ? ', con logros' : ''}"></button>`;
    }
    const current = year === thisYear && m === fromKey(today).getMonth();
    months += `<div class="month ${current ? 'current' : ''}"><div class="mname">${capitalize(MONTHS[m].slice(0, 3))}</div><div class="mgrid">${cells}</div></div>`;
  }

  const selYear = fromKey(ui.mapSel).getFullYear();
  if (selYear !== year) ui.mapSel = year === thisYear ? today : `${year}-01-01`;
  const sel = dayStats(state, ui.mapSel, today, gid);
  const editable = canEdit(ui.mapSel, today) && sel.items.length;
  const selItems = sel.kind === 'done' || sel.kind === 'future'
    ? sel.items.map((it) => taskRow(it, ui.mapSel, sel.log[it.id], editable && sel.kind === 'done')).join('')
    : '';

  return `
  <main class="screen" style="${paletteVars(pal)}">
    <header class="head">
      <div>
        <div class="kicker">Tu año en casillas</div>
        <h1 class="num">${year}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-act="map-year" data-delta="-1" aria-label="Año anterior">${icons.left}</button>
        <button type="button" class="icon-btn" data-act="map-year" data-delta="1" aria-label="Año siguiente" ${year >= thisYear ? 'disabled' : ''}>${icons.right}</button>
      </div>
    </header>

    ${mapModeSeg()}
    ${state.goals.length || withProjects ? `<div class="chips" role="group" aria-label="Filtrar el mapa">${chips}</div>` : ''}

    <div class="stats">
      <div class="stat"><div class="v num" style="color:${pal.steps[4]}">${ys.perfect}</div><div class="k">días al 100 %</div></div>
      <div class="stat"><div class="v num">${ys.avg === null ? '—' : pctText(ys.avg)}</div><div class="k">media del año</div></div>
      <div class="stat"><div class="v">${ys.bestMonth === null ? '—' : capitalize(MONTHS[ys.bestMonth].slice(0, 3))}</div><div class="k">mejor mes</div></div>
    </div>
    <p class="small muted" style="margin:-8px 0 0">${ys.lit} ${ys.lit === 1 ? 'día encendido' : 'días encendidos'} ${year === thisYear ? 'este año' : `en ${year}`}.</p>

    <div class="months">${months}</div>

    <div class="legend" aria-hidden="true">
      <span>Menos</span>
      ${[0, 1, 2, 3, 4].map((l) => `<span class="cell l${l}"></span>`).join('')}
      <span>Más</span>
      <span class="cell gap"></span><span>Descanso</span>
      <span class="cell future gap"></span><span>Por venir</span>
      <span class="cell brk gap"></span><span>Vacaciones</span>
      <span class="cell has-note gap"></span><span>Con nota</span>
      <span class="cell has-win gap"></span><span>Con logro</span>
    </div>

    <section class="card day-card" aria-live="polite">
      <div class="top">
        <span class="${cellClass(sel, '')} big" aria-hidden="true"></span>
        <div>
          <div class="title">${ui.mapSel === today ? 'Hoy, ' : ''}${esc(longDate(ui.mapSel))}</div>
          <div class="small muted">${esc(statusText(sel))}</div>
        </div>
      </div>
      ${selItems ? `<div class="stack">${selItems}</div>` : ''}
      ${(() => { const ws = winsOn(state, ui.mapSel, gid); return ws.length ? `<div class="wins">${ws.map((w) => winRow(w, false)).join('')}</div>` : ''; })()}
      ${gid ? '' : registryRows(ui.mapSel)}
      ${sel.items.length && !editable && sel.kind === 'done' ? '<p class="hint">Solo puedes marcar hoy y ayer, para que el mapa sea honesto.</p>' : ''}
      ${canEdit(ui.mapSel, today) ? noteField(ui.mapSel, 'Nota del día') : state.notes?.[ui.mapSel] ? `<blockquote class="note-text">${esc(state.notes[ui.mapSel])}</blockquote>` : ''}
    </section>
  </main>
  ${nav('mapa')}`;
}

// ——— Objetivos ———
function itemRow(it) {
  const tags = [];
  if (it.target) tags.push(`${it.target} ${esc(it.unit)}`);
  if (isPausedNow(it, today)) tags.push(pauseEnd(it, today) ? `En pausa hasta el ${esc(shortDate(pauseEnd(it, today)))}` : 'En pausa');
  if (it.kind === 'event' && it.date < today) {
    tags.push(progress(it, state.logs[it.date]?.[it.id]) >= 1 ? 'Hecho' : 'Pasado');
  }
  return `
    <button type="button" class="item-row" data-act="edit-item" data-id="${it.id}">
      <div class="body">
        <div class="name">${esc(it.name)}</div>
        <div class="meta">${it.auto ? `Sola · ${esc(AUTO_SOURCES[it.auto]?.name || '')}` : it.kind === 'habit' ? 'Se repite' : 'Una vez'} · ${esc(scheduleText(it))}</div>
      </div>
      ${tags.map((t) => `<span class="tag">${t}</span>`).join('')}
      <span class="chev">${icons.chev}</span>
    </button>`;
}

function miniStrip(gid) {
  const start = addDays(today, -weekday(today) - 7 * 11);
  let cells = '';
  for (let i = 0; i < 84; i++) {
    const k = addDays(start, i);
    cells += `<span class="${cellClass(dayStats(state, k, today, gid), k)}"></span>`;
  }
  return `<div class="strip" aria-hidden="true">${cells}</div>`;
}

function activityText(p) {
  const last = projectLastActivity(state, p.id);
  const d = daysSince(last || p.created || null, today);
  if (!last && (d === null || d < STALE_DAYS)) return { text: 'Sin actividad todavía', stale: false };
  if (d === 0) return { text: 'Activo hoy', stale: false };
  if (d === 1) return { text: 'Activo ayer', stale: false };
  return { text: d >= STALE_DAYS ? `Parado ${d} días` : `Activo hace ${d} días`, stale: d >= STALE_DAYS };
}

const LINK_LABELS = { repo: 'Repositorio', obsidian: 'Obsidian', claude: 'Claude', otro: 'Enlace' };
const safeUrl = (u) => (/^(https?:|obsidian:)/i.test(u || '') ? u : null);

function milestoneRow(m) {
  const done = !!m.done;
  return `
    <div class="ms-row ${done ? 'done' : ''}">
      <button type="button" class="ms-check" data-act="toggle-ms" data-id="${m.id}" aria-pressed="${done}" aria-label="${done ? 'Volver a abrir' : 'Cerrar'} el hito «${esc(m.name)}»">${done ? icons.check : ''}</button>
      <button type="button" class="ms-name" data-act="edit-ms" data-id="${m.id}">${esc(m.name)}</button>
      <span class="ms-date">${done ? `Hecho ${esc(shortDate(m.done))}` : m.date ? esc(shortDate(m.date)) : ''}</span>
    </div>`;
}

/** Carriles del proyecto: una tira de 26 semanas por fuente con algo que contar. */
function projectLanes(p) {
  const from = addDays(mondayOf(today), -7 * 25);
  const end = addDays(mondayOf(today), 6);
  const hasTasks = state.items.some((i) => i.projectId === p.id);
  const lanes = LANES.filter((l) => (l.id === 'tareas' ? hasTasks : hasSource(state, l.id, p.id)));
  if (!lanes.length || (lanes.length === 1 && lanes[0].id === 'tareas')) return '';
  return `<div class="lanes">${lanes.map((l) => {
    const list = series(state, l.id, from, today, today, p.id);
    const lv = leveler(list.map((x) => x.v));
    const st = seriesStats(list);
    const pal = lanePal(l.id);
    let cells = '';
    for (let k = from; k <= end; k = addDays(k, 1)) cells += k > today ? '<i class="future"></i>' : `<i class="l${lv(list.find((x) => x.key === k)?.v || 0)}"></i>`;
    const sum = l.id === 'tareas' ? `${st.total} cumplidas` : l.id === 'github' ? `${st.total} commits` : `${st.total} sesiones`;
    return `<div class="lane" style="${paletteVars(pal)}">
      <div class="lane-head"><span><span class="dot" style="background:${pal.steps[4]}" aria-hidden="true"></span>${esc(l.name)}</span><span class="small muted">${sum} · ${st.active} días</span></div>
      <div class="lane-grid" role="img" aria-label="${esc(l.name)}: ${sum} en ${st.active} días de los últimos seis meses">${cells}</div>
    </div>`;
  }).join('')}</div>`;
}

function projectBlock(p, sortItems) {
  const act = activityText(p);
  const links = reposOf(p).map((r) => `<a class="tag link-tag" href="${repoHref(r)}">${icons.github}<span class="mono">${esc(r.split('/')[1])}</span></a>`).join('')
    + Object.entries(p.links || {}).filter(([k, u]) => k !== 'repo' && safeUrl(u))
      .map(([k, u]) => `<a class="tag link-tag" href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${icons.link}${LINK_LABELS[k] || 'Enlace'}</a>`).join('');
  const ms = (state.milestones || []).filter((m) => m.projectId === p.id)
    .sort((a, b) => (!!a.done - !!b.done) || String(a.date || '9999').localeCompare(String(b.date || '9999')));
  const items = sortItems(state.items.filter((i) => !i.archived && i.projectId === p.id));
  return `
    <div class="project">
      <div class="row-between">
        <button type="button" class="pname" data-act="edit-project" data-id="${p.id}">${esc(p.name)}</button>
        <span class="small ${act.stale ? 'stale' : 'muted'}">${act.text}</span>
      </div>
      ${links ? `<div class="tags">${links}</div>` : ''}
      ${lastSessionLine(p)}
      ${projectLanes(p)}
      ${ms.length ? `<div class="ms-list">${ms.map(milestoneRow).join('')}</div>` : ''}
      ${items.length ? `<div>${items.map(itemRow).join('')}</div>` : ''}
      <div class="row-gap">
        <button type="button" class="link-btn" data-act="new-ms" data-project="${p.id}">+ Hito</button>
        <button type="button" class="link-btn" data-act="new-item" data-project="${p.id}" data-goal="${p.goalId || ''}">+ Tarea</button>
        <button type="button" class="link-btn" data-act="new-win" data-day="${today}" data-project="${p.id}">+ Logro</button>
        ${reposOf(p).length ? `<button type="button" class="link-btn" data-act="gh-sync" ${ui.ghBusy ? 'disabled' : ''}>${ui.ghBusy ? 'Trayendo de GitHub…' : 'Traer de GitHub'}</button>` : ''}
      </div>
    </div>`;
}

function viewProyectos() {
  const active = state.items.filter((i) => !i.archived);
  const sortItems = (list) => [...list].sort((a, b) =>
    a.kind === b.kind ? (a.kind === 'event' ? a.date.localeCompare(b.date) : 0) : a.kind === 'habit' ? -1 : 1);
  const year = fromKey(today).getFullYear();
  const projects = activeProjects();

  const goalCards = state.goals.map((g) => {
    const items = sortItems(active.filter((i) => i.goalId === g.id && !projectById(i.projectId)));
    const projs = projects.filter((p) => p.goalId === g.id);
    const ys = yearStats(state, year, today, g.id);
    const pal = paletteOf(g);
    return `
      <section class="card goal-card" style="${paletteVars(pal)}">
        <div class="goal-head">
          <span class="dot" style="background:${pal.steps[4]}" aria-hidden="true"></span>
          <h2 class="gname" style="margin:0">${esc(g.name)}</h2>
          <button type="button" class="icon-btn" data-act="edit-goal" data-id="${g.id}" aria-label="Editar objetivo ${esc(g.name)}">${icons.gear}</button>
        </div>
        <div class="small muted">${g.deadline ? `Hasta el ${esc(shortDate(g.deadline))} · ` : ''}${ys.perfect} ${ys.perfect === 1 ? 'día' : 'días'} al 100 % · media ${ys.avg === null ? '—' : pctText(ys.avg)}</div>
        ${miniStrip(g.id)}
        ${projs.map((p) => projectBlock(p, sortItems)).join('')}
        ${items.length ? `<div>${items.map(itemRow).join('')}</div>` : !projs.length ? '<p class="hint" style="padding-top:6px">Sin proyectos ni tareas todavía.</p>' : ''}
        <div class="row-gap">
          <button type="button" class="link-btn" data-act="new-project" data-goal="${g.id}">+ Proyecto</button>
          <button type="button" class="link-btn" data-act="new-item" data-goal="${g.id}">+ Tarea</button>
        </div>
      </section>`;
  }).join('');

  const looseProjects = projects.filter((p) => !p.goalId || !goalById(p.goalId));
  const loose = sortItems(active.filter((i) => (!i.goalId || !goalById(i.goalId)) && !projectById(i.projectId)));
  const looseCard = loose.length || looseProjects.length ? `
    <section class="card goal-card">
      <div class="goal-head"><span class="dot" style="background:var(--dim)" aria-hidden="true"></span><h2 class="gname" style="margin:0">Sin objetivo</h2></div>
      ${looseProjects.map((p) => projectBlock(p, sortItems)).join('')}
      ${loose.length ? `<div>${loose.map(itemRow).join('')}</div>` : ''}
    </section>` : '';

  const archived = state.items.filter((i) => i.archived);
  const archivedProjects = (state.projects || []).filter((p) => p.archived);
  return `
  <main class="screen">
    <header class="head">
      <div>
        <div class="kicker">Objetivos, proyectos e hitos</div>
        <h1>Proyectos</h1>
      </div>
      <div class="head-actions">
        ${remoteOn(remote) ? `<button type="button" class="icon-btn" data-act="open-sessions" aria-label="Sesiones de Claude Code y Codex">${icons.history}</button>` : ''}
        <a class="btn sm" href="#semana">Semana</a>
        <button type="button" class="icon-btn" data-act="new-goal" aria-label="Nuevo objetivo">${icons.plus}</button>
      </div>
    </header>
    ${projectsSeg('proyectos')}
    ${goalCards}
    ${looseCard}
    ${!state.goals.length ? `<div class="card empty"><p>Un objetivo agrupa proyectos y tareas, y tiene su propio mapa. Un proyecto tiene hitos y logros.</p>
      <button type="button" class="btn primary" data-act="new-goal">Crear un objetivo</button></div>` : ''}
    ${state.goals.length && !projects.length ? `<button type="button" class="btn block dashed" data-act="new-project">+ Nuevo proyecto</button>` : ''}
    ${archived.length ? `<p class="hint">${archived.length} ${archived.length === 1 ? 'tarea archivada' : 'tareas archivadas'}: siguen contando en los días pasados del mapa.</p>` : ''}
    ${archivedProjects.length ? `<p class="hint">${archivedProjects.length} ${archivedProjects.length === 1 ? 'proyecto archivado' : 'proyectos archivados'}: ${archivedProjects.map((p) => `<button type="button" class="link-btn" data-act="edit-project" data-id="${p.id}">${esc(p.name)}</button>`).join(', ')}.</p>` : ''}
  </main>
  ${nav('proyectos')}`;
}

// ——— Semana ———
function viewSemana() {
  const monday = ui.week || mondayOf(today);
  const thisMonday = mondayOf(today);
  const w = weekSummary(state, monday, today);
  const days = w.days.map((d, i) => `
    <div class="wday">
      <span class="small muted">${WEEKDAY_INITIALS[i]}</span>
      <span class="${cellClass(d, d.key)} big" title="${esc(shortDate(d.key))}: ${esc(statusText(d))}"></span>
    </div>`).join('');
  const moved = w.moved.map((m) => `
    <div class="moved">
      <div><strong>${esc(m.project.name)}</strong> <span class="small muted">· ${plural(m.wins.length, 'logro', 'logros')}${m.milestones.length ? ` · ${plural(m.milestones.length, 'hito cerrado', 'hitos cerrados')}` : ''}</span></div>
      <ul class="small">${[...m.milestones.map((h) => `<li>Hito cerrado: ${esc(h.name)}</li>`), ...m.wins.slice(0, 4).map((x) => `<li>${esc(x.text)}</li>`)].join('')}${m.wins.length > 4 ? `<li class="muted">y ${m.wins.length - 4} más</li>` : ''}</ul>
    </div>`).join('');
  const stalled = w.stalled.map((x) => `
    <div class="moved">
      <div><strong>${esc(x.project.name)}</strong> <span class="small stale">· ${x.days} días sin actividad</span></div>
      <div class="small muted">¿Pausarlo o ponerle un hito nuevo?</div>
    </div>`).join('');
  return `
  <main class="screen">
    <header class="head">
      <div>
        <a href="#proyectos" class="kicker" style="text-decoration:none;color:var(--amber)">‹ Proyectos</a>
        <h1 style="font-size:24px">Semana del ${esc(shortDate(w.from))} al ${esc(shortDate(w.to))}</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-act="week" data-delta="-1" aria-label="Semana anterior">${icons.left}</button>
        <button type="button" class="icon-btn" data-act="week" data-delta="1" aria-label="Semana siguiente" ${monday >= thisMonday ? 'disabled' : ''}>${icons.right}</button>
      </div>
    </header>
    <section class="card stack">
      <div class="wdays">${days}</div>
      <div class="stats" style="margin:0">
        <div class="stat"><div class="v num" style="color:var(--amber)">${w.avg === null ? '—' : pctText(w.avg)}</div><div class="k">programado hecho</div></div>
        <div class="stat"><div class="v num">${w.wins.length}</div><div class="k">${w.wins.length === 1 ? 'logro' : 'logros'}</div></div>
        <div class="stat"><div class="v num">${w.closed.length}</div><div class="k">${w.closed.length === 1 ? 'hito cerrado' : 'hitos cerrados'}</div></div>
      </div>
    </section>
    <section class="stack">
      <h2 class="section-title">Se movió</h2>
      ${moved ? `<div class="card stack">${moved}</div>` : '<p class="hint">Ningún proyecto tiene logros ni hitos esta semana.</p>'}
    </section>
    ${stalled ? `<section class="stack"><h2 class="section-title">Se paró</h2><div class="card stack">${stalled}</div></section>` : ''}
    <section class="stack">
      <h2 class="section-title">Llevar a Obsidian</h2>
      <div class="row-gap">
        ${vaultSupported() ? `<button type="button" class="btn primary" data-act="vault-week">${icons.download}Guardar en el vault</button>` : ''}
        <button type="button" class="btn" data-act="md-week">Descargar .md</button>
        <button type="button" class="btn" data-act="md-day">Nota de hoy .md</button>
      </div>
      <p class="hint">${vaultSupported() ? 'Elige la carpeta de tu vault una vez: Entropía escribe en «Entropía/Semanas» y «Entropía/Días».' : 'En Chrome o Edge de escritorio puedes guardarlo directamente en la carpeta de tu vault.'}</p>
    </section>
  </main>
  ${nav('semana')}`;
}

// ——— Finanzas ———
const catColor = (kind, name) => moneyColor(state, kind, name);
const pctOf = (v, total) => (total ? `${Math.round((v / total) * 100)} %` : '');

/** Un anillo partido en secciones, una por categoría. Cada sección se puede señalar o pulsar. */
function ringSegs(cats, kind, cx, r, width, chart) {
  const total = cats.reduce((a, x) => a + x.total, 0);
  if (!total) return `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--zero)" stroke-width="${width}"/>`;
  const sel = ui.finSel;
  const attrs = (x) => {
    const on = sel && sel.chart === chart && sel.kind === kind && sel.name === x.name;
    return `class="arc${on ? ' on' : ''}" data-act="fin-seg" data-chart="${chart}" data-kind="${kind}" data-name="${esc(x.name)}" data-amount="${esc(fmtMoney(x.total, null, true))}"
      tabindex="0" role="button" aria-label="${esc(x.name)}: ${esc(fmtMoney(x.total))}" stroke="${catColor(kind, x.name)}" stroke-width="${width}" fill="none"`;
  };
  if (cats.length === 1) return `<circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" ${attrs(cats[0])}/>`;
  const gap = Math.min(0.12, 3 / r); // separación entre secciones, en radianes
  const pt = (ang) => `${(cx + r * Math.cos(ang)).toFixed(2)} ${(cx + r * Math.sin(ang)).toFixed(2)}`;
  let acc = -Math.PI / 2;
  return cats.map((x) => {
    const span = (x.total / total) * 2 * Math.PI;
    const g = Math.min(gap, span / 3);
    const a0 = acc + g / 2; const a1 = acc + span - g / 2;
    acc += span;
    return `<path d="M ${pt(a0)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${pt(a1)}" ${attrs(x)}/>`;
  }).join('');
}

/** Círculo de Finanzas: anillos y, en el centro, el total o la sección señalada. */
function finChart(chart, d, rings, label, value, negative) {
  const s = ui.finSel && ui.finSel.chart === chart ? ui.finSel : null;
  const fs = Math.max(13, Math.min(19, Math.round(d * 0.11)));
  return `
    <div class="fchart${s ? ' has-sel' : ''}" data-chart="${chart}" data-label="${esc(label)}" data-value="${esc(value)}" data-neg="${negative ? 1 : ''}" style="width:${d}px;height:${d}px">
      <svg width="${d}" height="${d}" viewBox="0 0 ${d} ${d}" role="group" aria-label="${esc(label)}">${rings}</svg>
      <div class="fc-center" aria-live="polite">
        <div class="fc-k">${esc(s ? s.name : label)}</div>
        <div class="fc-v num${!s && negative ? ' neg' : ''}" style="font-size:${fs}px">${esc(s ? s.amount : value)}</div>
      </div>
    </div>`;
}

/** Periodo elegido en Finanzas: fechas, etiqueta y si se puede avanzar. */
function finRange() {
  const p = ui.finPeriod;
  if (p === 'año') {
    const y = ui.finYear;
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), next: y < Number(today.slice(0, 4)), step: true };
  }
  if (p === 'total') return { from: '0000-01-01', to: '9999-12-31', label: 'Desde el principio', next: false, step: false };
  const [y, m] = ui.finMonth.split('-').map(Number);
  return { from: `${ui.finMonth}-01`, to: `${ui.finMonth}-31`, label: `${capitalize(MONTHS[m - 1])} ${y}`, next: ui.finMonth < today.slice(0, 7), step: true };
}

function moneyRow(m) {
  const proj = projectById(m.projectId);
  const meta = [esc(m.category), proj ? esc(proj.name) : null, m.date === today ? 'hoy' : m.date === addDays(today, -1) ? 'ayer' : esc(shortDate(m.date)), m.via === 'ia' ? 'con el agente' : null].filter(Boolean).join(' · ');
  return `
    <button type="button" class="money-row" data-act="edit-money" data-id="${m.id}">
      <span class="sw" style="background:${catColor(m.kind, m.category)}" aria-hidden="true"></span>
      <div class="body"><div class="name">${esc(m.note || m.category)}</div><div class="meta">${meta}</div></div>
      <span class="amt ${m.kind}">${fmtMoney(m.amount, m.kind)}</span>
    </button>`;
}

function assetRow(a) {
  const debt = a.kind === 'deuda';
  return `
    <button type="button" class="money-row" data-act="edit-asset" data-id="${a.id}">
      <span class="sw" style="background:${debt ? '#FF8A75' : catColor('patrimonio', a.category)}" aria-hidden="true"></span>
      <div class="body"><div class="name">${esc(a.name)}</div><div class="meta">${debt ? 'Deuda' : esc(a.category)}${a.updated ? ` · al ${esc(shortDate(a.updated))}` : ''}</div></div>
      <span class="amt ${debt ? 'gasto' : ''}">${debt ? '−' : ''}${fmtMoney(a.value)}</span>
    </button>`;
}

function breakdown(cats, kind, total) {
  if (!cats.length) return '';
  return `<ul class="breakdown" aria-label="Por categoría">${cats.map((x) => `
    <li>
      <span class="sw" style="background:${catColor(kind, x.name)}" aria-hidden="true"></span>
      <span class="n">${esc(x.name)}</span>
      <span class="p muted">${pctOf(x.total, total)}</span>
      <span class="a num">${fmtMoney(x.total)}</span>
      <span class="bar" aria-hidden="true"><span style="width:${total ? (x.total / total) * 100 : 0}%;background:${catColor(kind, x.name)}"></span></span>
    </li>`).join('')}</ul>`;
}

function viewFinanzas() {
  const rg = finRange();
  const sum = periodSummary(state, rg.from, rg.to);
  const pat = assetSummary(state);
  const kind = ui.finKind;
  const [dFlow, dPat] = bubbleSizes([sum.balance, pat.neto]);
  const flowRings = (() => {
    const d = dFlow; const c = d / 2;
    const w1 = Math.max(10, Math.round(d * 0.085)); const w2 = Math.max(8, Math.round(d * 0.07));
    const r1 = c - w1 / 2 - 1; const r2 = r1 - w1 / 2 - w2 / 2 - 4;
    return ringSegs(sum.cats.ingreso, 'ingreso', c, r1, w1, 'flujo') + ringSegs(sum.cats.gasto, 'gasto', c, r2, w2, 'flujo');
  })();
  const patRings = (() => {
    const d = dPat; const c = d / 2; const w = Math.max(12, Math.round(d * 0.1));
    return ringSegs(pat.cats, 'patrimonio', c, c - w / 2 - 1, w, 'patrimonio');
  })();
  const neg = (v) => (v < 0 ? 'neg' : '');

  const tabs = [['gasto', 'Gastos'], ['ingreso', 'Ingresos'], ['patrimonio', 'Patrimonio']];
  let detail;
  if (kind === 'patrimonio') {
    detail = `
      ${breakdown(pat.cats, 'patrimonio', pat.activos)}
      <section class="stack">
        <div class="row-between">
          <h2 class="section-title">Activos y deudas</h2>
          <button type="button" class="link-btn" data-act="new-asset">+ Añadir</button>
        </div>
        ${pat.list.length ? `<div class="card list-card">${[...pat.list].sort((a, b) => (a.kind === 'deuda') - (b.kind === 'deuda') || b.value - a.value).map(assetRow).join('')}</div>`
          : '<p class="hint">Añade tus cuentas, inversiones, casa o deudas con su valor de hoy. Actualízalos cuando cambien; el círculo crece con tu patrimonio neto.</p>'}
      </section>`;
  } else {
    const list = sum.list.filter((m) => m.kind === kind);
    const total = kind === 'gasto' ? sum.gastos : sum.ingresos;
    detail = `
      ${breakdown(sum.cats[kind], kind, total)}
      <section class="stack">
        <div class="row-between">
          <h2 class="section-title">${kind === 'gasto' ? 'Gastos' : 'Ingresos'} · ${esc(rg.label.toLowerCase())}</h2>
          <button type="button" class="link-btn" data-act="new-money" data-kind="${kind}">+ Apuntar</button>
        </div>
        ${list.length ? `<div class="card list-card">${list.slice(0, 100).map(moneyRow).join('')}</div>`
          : `<p class="hint">Nada apuntado en este periodo.${state.settings.ai ? ' Prueba a decirle al agente «me he gastado 2,40 en un café».' : ''}</p>`}
      </section>`;
  }

  return `
  <main class="screen">
    <header class="head">
      <div>
        <div class="kicker">Ingresos, gastos y patrimonio</div>
        <h1>Finanzas</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="btn sm" data-act="edit-cats">Categorías</button>
      </div>
    </header>

    <div class="row-between fin-period">
      <div class="seg" role="group" aria-label="Periodo">
        ${[['mes', 'Mes'], ['año', 'Año'], ['total', 'Total']].map(([v, l]) => `<button type="button" data-act="fin-period" data-p="${v}" aria-pressed="${ui.finPeriod === v}">${l}</button>`).join('')}
      </div>
      ${rg.step ? `<div class="head-actions">
        <button type="button" class="icon-btn sm" data-act="fin-step" data-delta="-1" aria-label="Periodo anterior">${icons.left}</button>
        <button type="button" class="icon-btn sm" data-act="fin-step" data-delta="1" aria-label="Periodo siguiente" ${rg.next ? '' : 'disabled'}>${icons.right}</button>
      </div>` : ''}
    </div>

    <section class="fin-panel" aria-label="${esc(rg.label)}">
      <div class="fin-label">${esc(rg.label)}</div>
      <div class="bubbles" style="min-height:${Math.max(dFlow, dPat)}px">
        ${finChart('flujo', dFlow, flowRings, 'Balance', `${sum.balance > 0 ? '+' : ''}${fmtMoney(sum.balance, null, true)}`, sum.balance < 0)}
        ${finChart('patrimonio', dPat, patRings, 'Patrimonio', fmtMoney(pat.neto, null, true), pat.neto < 0)}
      </div>
    </section>

    <div class="seg" role="group" aria-label="Detalle">
      ${tabs.map(([v, l]) => `<button type="button" data-act="fin-kind" data-kind="${v}" aria-pressed="${kind === v}">${l}</button>`).join('')}
    </div>
    ${detail}
  </main>
  ${nav('finanzas')}`;
}

function sheetAsset({ id }) {
  const a = id ? (state.assets || []).find((x) => x.id === id) : null;
  const kind = a?.kind || 'activo';
  return `
  <h2 id="sheet-title">${a ? 'Editar' : 'Añadir al patrimonio'}</h2>
  <form data-form="asset" data-id="${a?.id || ''}">
    <div class="seg" role="group" aria-label="Tipo">
      <button type="button" data-act="kind" data-kind="activo" aria-pressed="${kind === 'activo'}">Activo</button>
      <button type="button" data-act="kind" data-kind="deuda" aria-pressed="${kind === 'deuda'}">Deuda</button>
    </div>
    <input type="hidden" name="kind" value="${kind}">
    <div class="field">
      <label for="as-name">Nombre</label>
      <input id="as-name" name="aname" class="input" required maxlength="60" value="${esc(a?.name || '')}" placeholder="Cuenta del banco" autocomplete="off">
    </div>
    <div class="field">
      <label for="as-value">Valor actual (€)</label>
      <input id="as-value" name="value" class="input num" required inputmode="decimal" autocomplete="off" placeholder="12.000" value="${a ? (a.value / 100).toFixed(2).replace('.', ',') : ''}">
    </div>
    <div class="field" data-only="activo" ${kind === 'activo' ? '' : 'hidden'}>
      <div class="label">Categoría</div>
      ${catSelect('as-cat', 'patrimonio', a?.kind === 'activo' ? a.category : null)}
    </div>
    <p class="hint" data-only="deuda" ${kind === 'deuda' ? '' : 'hidden'}>Lo que queda por pagar (hipoteca, préstamo, tarjeta). Resta del patrimonio neto.</p>
    <div class="actions">
      <button type="submit" class="btn primary block">${a ? 'Guardar' : 'Añadir'}</button>
      ${a ? `<button type="button" class="btn danger block" data-act="delete-asset" data-id="${a.id}">${ui.confirmWipe === a.id ? 'Toca otra vez para eliminar' : 'Eliminar'}</button>` : ''}
    </div>
  </form>`;
}

function catRow(c, i) {
  const other = c.name === OTHER;
  return `
    <div class="cat-row" data-cat-row>
      <button type="button" class="cat-sw" data-act="cat-color" aria-label="Cambiar color de ${esc(c.name)}" style="background:${c.color}"></button>
      <input type="hidden" data-cat-color value="${c.color}">
      <input class="input" data-cat-name data-old="${esc(c.old ?? c.name)}" value="${esc(c.name)}" maxlength="30" aria-label="Nombre de la categoría ${i + 1}" ${other ? 'readonly' : ''} placeholder="Nueva categoría">
      ${other ? '<span class="cat-fixed small muted">fija</span>' : `<button type="button" class="icon-btn sm" data-act="cat-del" aria-label="Quitar ${esc(c.name)}">${icons.close}</button>`}
    </div>`;
}

function sheetCats() {
  const kind = ui.catKind;
  const cats = categories(state, kind);
  const names = { gasto: 'Gastos', ingreso: 'Ingresos', patrimonio: 'Patrimonio' };
  return `
  <h2 id="sheet-title">Categorías</h2>
  <div class="seg" role="group" aria-label="Tipo de categoría">
    ${Object.entries(names).map(([k, l]) => `<button type="button" data-act="cat-kind" data-kind="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}
  </div>
  <form data-form="cats" data-kind="${kind}">
    <div class="cat-list" data-cat-list>${cats.map(catRow).join('')}</div>
    <button type="button" class="link-btn" data-act="cat-add">+ Añadir categoría</button>
    <p class="hint">Toca el color para cambiarlo. Renombrar mueve sus apuntes a la categoría nueva; quitar una pasa sus apuntes a «${OTHER}».</p>
    <div class="actions"><button type="submit" class="btn primary block">Guardar</button></div>
  </form>`;
}

// ——— Bienvenida ———
const TEMPLATES = {
  leer: { name: 'Leer 20 páginas', days: [0, 1, 2, 3, 4, 5, 6] },
  ejercicio: { name: 'Hacer ejercicio 30 min', days: [0, 2, 4] },
  agua: { name: 'Beber agua', days: [0, 1, 2, 3, 4, 5, 6], target: 8, unit: 'vasos' },
  meditar: { name: 'Meditar 10 min', days: [0, 1, 2, 3, 4, 5, 6] },
};

function viewOnboarding() {
  const o = ui.onb;
  if (o.step === 0) {
    const year = fromKey(today).getFullYear();
    let months = '';
    for (let m = 0; m < 12; m++) {
      const first = `${year}-${String(m + 1).padStart(2, '0')}-01`;
      let cells = '<span></span>'.repeat(weekday(first));
      for (let d = 1; d <= daysInMonth(year, m); d++) {
        const k = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        cells += `<span class="cell ${k === today ? 'today l4' : k > today ? 'future' : ''}"></span>`;
      }
      months += `<div class="month"><div class="mname">${capitalize(MONTHS[m].slice(0, 3))}</div><div class="mgrid">${cells}</div></div>`;
    }
    return `
    <main class="onb">
      <div>
        <div class="step">Entropía</div>
        <h1 style="margin-top:14px">El tiempo siempre avanza. Tú decides de qué color.</h1>
        <p class="lead">Cada casilla es un día que va a pasar igual. Marca tus pequeños logros y mira cómo se enciende tu año.</p>
      </div>
      <div class="months" aria-hidden="true">${months}</div>
      <div class="stack">
        <button type="button" class="btn primary block" data-act="onb-next">Empezar</button>
        ${serverUrl() ? '<button type="button" class="btn block" data-act="account-open">Entrar o crear cuenta</button>' : ''}
        <label class="btn ghost block" for="import-file-onb">Ya uso Entropía: restaurar una copia</label>
        <input id="import-file-onb" type="file" accept=".json,application/json,text/plain" class="sr-only" data-import>
      </div>
    </main>`;
  }
  if (o.step === 1) {
    return `
    <main class="onb">
      <form data-form="onb-goal" style="display:flex;flex-direction:column;gap:20px;flex-grow:1;justify-content:space-between">
        <div style="display:flex;flex-direction:column;gap:20px">
          <div class="step">Paso 1 de 3</div>
          <h1>¿Qué quieres conseguir?</h1>
          <p class="lead" style="margin:0">Un objetivo agrupa los hábitos que te acercan a él. Puedes saltarlo y crearlo luego.</p>
          <div class="field">
            <label for="onb-goal">Tu primer objetivo</label>
            <input id="onb-goal" name="goal" class="input" maxlength="60" placeholder="Correr una media maratón" value="${esc(o.goal)}" autocomplete="off">
          </div>
        </div>
        <div class="actions">
          <button type="submit" class="btn primary block">Siguiente</button>
          <button type="button" class="btn ghost block" data-act="onb-skip-goal">Saltar</button>
        </div>
      </form>
    </main>`;
  }
  if (o.step === 2) {
    const items = Object.entries(TEMPLATES).map(([id, t]) => {
      const on = o.picks.has(id);
      return `<button type="button" class="task ${on ? 'done' : ''}" data-act="onb-pick" data-id="${id}" aria-pressed="${on}">
        <div class="check" aria-hidden="true">${on ? icons.check : ''}</div>
        <div class="body"><div class="name">${t.name}</div><div class="meta">${t.target ? `${t.target} ${t.unit} · ` : ''}${t.days.length === 7 ? 'Todos los días' : 'Lunes, miércoles y viernes'}</div></div>
      </button>`;
    }).join('');
    return `
    <main class="onb">
      <form data-form="onb-habits" style="display:flex;flex-direction:column;gap:20px;flex-grow:1;justify-content:space-between">
        <div style="display:flex;flex-direction:column;gap:20px">
          <div class="step">Paso 2 de 3</div>
          <h1>Elige de 1 a 3 hábitos</h1>
          <p class="lead" style="margin:0">Pequeños y frecuentes. Podrás cambiarlos cuando quieras.</p>
          <div class="templates">${items}</div>
          <div class="field">
            <label for="onb-custom">Otro hábito (opcional)</label>
            <input id="onb-custom" name="custom" class="input" maxlength="60" placeholder="Escribir el diario" value="${esc(o.custom)}" autocomplete="off">
          </div>
        </div>
        <div class="actions">
          <button type="submit" class="btn primary block">Siguiente</button>
          <p class="hint" style="text-align:center">${o.picks.size} de 3 elegidos</p>
        </div>
      </form>
    </main>`;
  }
  return `
  <main class="onb">
    <form data-form="onb-reminder" style="display:flex;flex-direction:column;gap:20px;flex-grow:1;justify-content:space-between">
      <div style="display:flex;flex-direction:column;gap:20px">
        <div class="step">Paso 3 de 3</div>
        <h1>¿Te recuerdo marcar el día?</h1>
        <p class="lead" style="margin:0">Un aviso a la hora que elijas, solo si te quedan tareas.</p>
        <div class="field">
          <label for="onb-time">Hora del recordatorio</label>
          <input id="onb-time" name="time" type="time" class="input" value="${esc(o.reminder)}">
        </div>
      </div>
      <div class="actions">
        <button type="submit" class="btn primary block">Activar recordatorio</button>
        <button type="button" class="btn ghost block" data-act="onb-finish">Ahora no</button>
      </div>
    </form>
  </main>`;
}

function finishOnboarding(reminder) {
  let next = { ...state, settings: { ...state.settings, onboarded: true, reminder } };
  let goalId = null;
  if (ui.onb.goal.trim()) {
    goalId = uid();
    next = upsertGoal(next, { id: goalId, name: ui.onb.goal.trim(), color: 'azul', deadline: null });
  }
  const habits = [...ui.onb.picks].map((id) => TEMPLATES[id]);
  if (ui.onb.custom.trim()) habits.push({ name: ui.onb.custom.trim(), days: [0, 1, 2, 3, 4, 5, 6] });
  for (const t of habits) {
    next = upsertItem(next, {
      id: uid(), kind: 'habit', name: t.name, goalId, days: t.days, schedule: [{ from: today, days: t.days }],
      target: t.target || null, unit: t.unit || '', start: today, end: null, pauses: [],
    });
  }
  location.hash = "#hoy";
  commit(next);
}

// ——— Hojas: crear y editar ———
const dotIcon = (color) => `<span class="sw" style="background:${color}"></span>`;

function projectSelect(id, selected, label = 'Sin proyecto', title = 'Proyecto') {
  const ps = (state.projects || []).filter((p) => !p.archived || p.id === selected);
  const options = [{ value: '', label }, ...ps.map((p) => ({ value: p.id, label: p.name, icon: dotIcon(paletteOf(goalById(p.goalId)).steps[4]) }))];
  return cselect({ id, name: 'project', value: selected || '', options, label: title });
}

function goalSelect(id, selected) {
  const options = [{ value: '', label: 'Sin objetivo' }, ...state.goals.map((g) => ({ value: g.id, label: g.name, icon: dotIcon(paletteOf(g).steps[4]) }))];
  return cselect({ id, name: 'goal', value: selected || '', options, label: 'Objetivo' });
}

function catSelect(id, kind, selected) {
  const options = categories(state, kind).map((c) => ({ value: c.name, label: c.name, icon: dotIcon(c.color) }));
  return cselect({ id, name: `cat_${kind}`, value: selected || options[0].value, options, label: 'Categoría' });
}

function sheetItem({ id, goalId, projectId }) {
  const it = id ? state.items.find((i) => i.id === id) : null;
  const pid = it ? it.projectId : projectId || null;
  const kind = it?.kind || 'habit';
  const days = it ? daysOn(it, today) : [0, 1, 2, 3, 4, 5, 6];
  const qty = !!it?.target;
  const g = it ? it.goalId : goalId || null;
  return `
  <h2 id="sheet-title">${it ? 'Editar tarea' : 'Nueva tarea'}</h2>
  <form data-form="item" data-id="${it?.id || ''}">
    ${it ? `<input type="hidden" name="kind" value="${kind}">` : `
    <div class="seg" role="group" aria-label="Ritmo">
      <button type="button" data-act="kind" data-kind="habit" aria-pressed="${kind === 'habit'}">Se repite</button>
      <button type="button" data-act="kind" data-kind="event" aria-pressed="${kind === 'event'}">Una vez</button>
    </div>
    <input type="hidden" name="kind" value="${kind}">`}
    <div class="field">
      <label for="f-name">Nombre</label>
      <input id="f-name" name="name" class="input" required maxlength="60" value="${esc(it?.name || '')}" placeholder="${kind === 'habit' ? 'Leer 20 páginas' : 'Inscribirme en la carrera'}" autocomplete="off">
    </div>
    <div class="field" data-only="habit" ${kind === 'habit' ? '' : 'hidden'}>
      <div class="label" id="days-label">Qué días</div>
      <div class="daypick" role="group" aria-labelledby="days-label">
        ${WEEKDAY_INITIALS.map((d, i) => `<button type="button" data-act="day" data-d="${i}" aria-pressed="${days.includes(i)}" aria-label="${['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'][i]}">${d}</button>`).join('')}
      </div>
      <p class="hint" data-days-error hidden style="color:#FF8A75">Elige al menos un día.</p>
    </div>
    <div class="field" data-only="event" ${kind === 'event' ? '' : 'hidden'}>
      <label for="f-date">Fecha</label>
      <input id="f-date" name="date" type="date" class="input" value="${esc(it?.date || today)}">
    </div>
    <div class="field">
      <label for="f-time">Hora (opcional)</label>
      <input id="f-time" name="time" type="time" class="input" value="${esc(it?.time || '')}">
    </div>
    <div class="field">
      <div class="label">Cómo se cumple</div>
      <div class="seg wrap" role="group" aria-label="Cómo se cumple">
        ${[['', 'A mano'], ...Object.entries(AUTO_SOURCES).map(([k, v]) => [k, v.name])].map(([k, n]) => `<button type="button" data-act="auto-mode" data-auto="${k}" aria-pressed="${(it?.auto || '') === k}">${esc(n)}</button>`).join('')}
      </div>
      <input type="hidden" name="auto" value="${esc(it?.auto || '')}">
      <p class="hint" data-auto-hint>${autoHint(it?.auto || '')}</p>
    </div>
    <div class="field">
      <div class="label">Meta</div>
      <div class="seg" role="group" aria-label="Meta">
        <button type="button" data-act="qty-mode" data-q="0" aria-pressed="${!qty}">Sí / no</button>
        <button type="button" data-act="qty-mode" data-q="1" aria-pressed="${qty}">Cantidad</button>
      </div>
      <input type="hidden" name="qty" value="${qty ? 1 : 0}">
      <div class="row" data-qty-fields ${qty ? '' : 'hidden'}>
        <div class="field"><label for="f-target">Cantidad</label><input id="f-target" name="target" type="number" inputmode="numeric" min="1" max="9999" class="input" value="${it?.target || 8}"></div>
        <div class="field"><label for="f-unit">Unidad</label><input id="f-unit" name="unit" class="input" maxlength="20" value="${esc(it?.unit || 'vasos')}"></div>
      </div>
    </div>
    ${(state.projects || []).length ? `
    <div class="field">
      <div class="label">Proyecto</div>
      ${projectSelect('f-project', pid, 'Ninguno: es de mi vida personal')}
    </div>` : ''}
    <div class="field">
      <div class="label">Objetivo</div>
      ${goalSelect('f-goal', g)}
      ${(state.projects || []).length ? '<p class="hint">Si eliges un proyecto, la tarea va al objetivo del proyecto.</p>' : ''}
    </div>
    <div class="actions">
      <button type="submit" class="btn primary block">${it ? 'Guardar' : 'Crear'}</button>
      ${it && kind === 'habit' ? (isPausedNow(it, today)
        ? `<button type="button" class="btn block" data-act="pause" data-id="${it.id}">Reanudar tarea</button>
           <p class="hint">${pauseEnd(it, today) ? `En pausa hasta el ${esc(shortDate(pauseEnd(it, today)))}; después vuelve solo.` : 'En pausa sin fecha de vuelta.'}</p>`
        : `<div class="row pause-row">
             <button type="button" class="btn" data-act="pause" data-id="${it.id}">Pausar tarea</button>
             <div class="field"><label for="f-pause-until">Hasta (opcional)</label><input id="f-pause-until" type="date" class="input" min="${today}"></div>
           </div>
           <p class="hint">Pausar lo saca del cálculo (lesión, una temporada sin poder) sin borrar su historial. Para pausarlo todo, usa las vacaciones en Ajustes.</p>`) : ''}
      ${it ? `<button type="button" class="btn danger block" data-act="delete-item" data-id="${it.id}">${ui.confirmWipe === it.id ? 'Toca otra vez para eliminar' : 'Eliminar'}</button>` : ''}
    </div>
  </form>`;
}

function autoHint(auto) {
  if (auto === 'github') return 'Se marca sola con tus commits en el repositorio del proyecto (o en cualquiera, si no tiene proyecto). Con «Cantidad», cuenta los commits.';
  if (auto) return `Se marca sola cuando llega una sesión de ${esc(AUTO_SOURCES[auto].name)} del proyecto (o cualquiera, si no tiene proyecto). Necesita el servidor de Entropía.`;
  return 'La marcas tú: sí o no, o una cantidad.';
}

function sheetGoal({ id }) {
  const g = id ? goalById(id) : null;
  const color = g?.color || GOAL_COLORS[state.goals.length % GOAL_COLORS.length];
  return `
  <h2 id="sheet-title">${g ? 'Editar objetivo' : 'Nuevo objetivo'}</h2>
  <form data-form="goal" data-id="${g?.id || ''}">
    <div class="field">
      <label for="g-name">Nombre</label>
      <input id="g-name" name="name" class="input" required maxlength="60" value="${esc(g?.name || '')}" placeholder="Correr una media maratón" autocomplete="off">
    </div>
    <div class="field">
      <div class="label" id="color-label">Color de su mapa</div>
      <div class="swatches" role="group" aria-labelledby="color-label">
        ${GOAL_COLORS.map((c) => `<button type="button" class="swatch" data-act="swatch" data-c="${c}" aria-pressed="${c === color}" aria-label="${PALETTES[c].name}"><span style="background:${PALETTES[c].steps[4]}"></span></button>`).join('')}
      </div>
      <input type="hidden" name="color" value="${color}">
      <p class="hint">La vista general del mapa siempre es ámbar; este color se ve al filtrar por el objetivo.</p>
    </div>
    <div class="field">
      <label for="g-deadline">Fecha límite (opcional)</label>
      <input id="g-deadline" name="deadline" type="date" class="input" value="${esc(g?.deadline || '')}">
    </div>
    <div class="actions">
      <button type="submit" class="btn primary block">${g ? 'Guardar' : 'Crear objetivo'}</button>
      ${g ? `<button type="button" class="btn danger block" data-act="delete-goal" data-id="${g.id}">${ui.confirmWipe === g.id ? 'Toca otra vez: sus tareas quedan sin objetivo' : 'Eliminar objetivo'}</button>` : ''}
    </div>
  </form>`;
}

function sheetProject({ id, goalId }) {
  const p = id ? projectById(id) : null;
  const g = p ? p.goalId : goalId || null;
  const link = (k, label, ph) => `
    <div class="field"><label for="p-${k}">${label}</label>
      <input id="p-${k}" name="${k}" class="input" type="url" inputmode="url" value="${esc(p?.links?.[k] || '')}" placeholder="${ph}" autocomplete="off"></div>`;
  return `
  <h2 id="sheet-title">${p ? 'Editar proyecto' : 'Nuevo proyecto'}</h2>
  <form data-form="project" data-id="${p?.id || ''}">
    <div class="field">
      <label for="p-name">Nombre</label>
      <input id="p-name" name="name" class="input" required maxlength="60" value="${esc(p?.name || '')}" placeholder="Mi SaaS" autocomplete="off">
    </div>
    <div class="field">
      <div class="label">Objetivo</div>
      ${goalSelect('p-goal', g)}
    </div>
    <div class="field">
      <label for="p-repos">Repositorios de GitHub</label>
      <textarea id="p-repos" name="repos" class="input note" rows="2" placeholder="dueño/repo (uno por línea)" autocomplete="off" spellcheck="false">${esc((p ? reposOf(p) : []).join('\n'))}</textarea>
      <p class="hint">También puedes elegirlos en Proyectos › Repositorios.</p>
    </div>
    <details class="field" ${p && Object.entries(p.links || {}).some(([k, v]) => k !== 'repo' && v) ? 'open' : ''}>
      <summary class="label">Enlaces (opcional)</summary>
      ${link('obsidian', 'Nota o carpeta de Obsidian', 'obsidian://open?vault=…')}
      ${link('claude', 'Proyecto o sesión de Claude', 'https://claude.ai/…')}
    </details>
    <div class="actions">
      <button type="submit" class="btn primary block">${p ? 'Guardar' : 'Crear proyecto'}</button>
      ${p ? `<button type="button" class="btn block" data-act="archive-project" data-id="${p.id}">${p.archived ? 'Reactivar proyecto' : 'Archivar proyecto'}</button>
      <button type="button" class="btn danger block" data-act="delete-project" data-id="${p.id}">${ui.confirmWipe === p.id ? 'Toca otra vez: se borran sus hitos' : 'Eliminar proyecto'}</button>` : ''}
    </div>
  </form>`;
}

function sheetMilestone({ id, projectId }) {
  const m = id ? (state.milestones || []).find((x) => x.id === id) : null;
  const proj = projectById(m ? m.projectId : projectId);
  return `
  <h2 id="sheet-title">${m ? 'Editar hito' : `Nuevo hito${proj ? ` en ${esc(proj.name)}` : ''}`}</h2>
  <form data-form="milestone" data-id="${m?.id || ''}" data-project="${esc(m ? m.projectId : projectId)}">
    <div class="field">
      <label for="m-name">Hito</label>
      <input id="m-name" name="name" class="input" required maxlength="80" value="${esc(m?.name || '')}" placeholder="Publicar la versión 1" autocomplete="off">
    </div>
    <div class="field">
      <label for="m-date">Fecha objetivo (opcional)</label>
      <input id="m-date" name="date" type="date" class="input" value="${esc(m?.date || '')}">
    </div>
    <div class="actions">
      <button type="submit" class="btn primary block">${m ? 'Guardar' : 'Crear hito'}</button>
      ${m ? `<button type="button" class="btn danger block" data-act="delete-ms" data-id="${m.id}">${ui.confirmWipe === m.id ? 'Toca otra vez para eliminar' : 'Eliminar hito'}</button>` : ''}
    </div>
  </form>`;
}

function sheetWin({ day, projectId }) {
  const key = day && canEdit(day, today) ? day : today;
  return `
  <h2 id="sheet-title">Apuntar logro de ${key === today ? 'hoy' : 'ayer'}</h2>
  <form data-form="win" data-day="${key}">
    <div class="field">
      <label for="w-text">Qué has conseguido</label>
      <input id="w-text" name="text" class="input" required maxlength="${WIN_MAX}" placeholder="Publicada la vista Semana" autocomplete="off">
    </div>
    ${(state.projects || []).length ? `
    <div class="field">
      <div class="label">Proyecto</div>
      ${projectSelect('w-project', projectId || null, 'Ninguno')}
    </div>` : ''}
    <p class="hint">Un logro no cambia el color del día: el mapa lo marca con un punto. Los agentes también pueden apuntarlos.</p>
    <div class="actions"><button type="submit" class="btn primary block">Apuntar</button></div>
  </form>`;
}

function sheetMoney({ id, kind: k0 }) {
  const m = id ? (state.money || []).find((x) => x.id === id) : null;
  const kind = m?.kind || k0 || (ui.finKind === 'ingreso' ? 'ingreso' : 'gasto');
  const catField = (k) => `
    <div class="field" data-only="${k}" ${kind === k ? '' : 'hidden'}>
      <div class="label">Categoría</div>
      ${catSelect(`mo-cat-${k}`, k, m?.kind === k ? m.category : null)}
    </div>`;
  return `
  <h2 id="sheet-title">${m ? 'Editar movimiento' : 'Apuntar'}</h2>
  <form data-form="money" data-id="${m?.id || ''}">
    <div class="seg" role="group" aria-label="Tipo">
      <button type="button" data-act="kind" data-kind="gasto" aria-pressed="${kind === 'gasto'}">Gasto</button>
      <button type="button" data-act="kind" data-kind="ingreso" aria-pressed="${kind === 'ingreso'}">Ingreso</button>
    </div>
    <input type="hidden" name="kind" value="${kind}">
    <div class="row">
      <div class="field"><label for="mo-amount">Importe (€)</label>
        <input id="mo-amount" name="amount" class="input num" required inputmode="decimal" autocomplete="off" placeholder="2,40" value="${m ? (m.amount / 100).toFixed(2).replace('.', ',') : ''}"></div>
      <div class="field"><label for="mo-date">Fecha</label>
        <input id="mo-date" name="date" type="date" class="input" max="${today}" value="${esc(m?.date || today)}"></div>
    </div>
    ${catField('gasto')}${catField('ingreso')}
    <div class="field">
      <label for="mo-note">Concepto (opcional)</label>
      <input id="mo-note" name="note" class="input" maxlength="80" value="${esc(m?.note || '')}" placeholder="Café" autocomplete="off">
    </div>
    ${(state.projects || []).length ? `
    <div class="field">
      <div class="label">Proyecto</div>
      ${projectSelect('mo-project', m?.projectId || null, 'Ninguno')}
      <p class="hint">Un ingreso enlazado a un proyecto cuenta como logro suyo.</p>
    </div>` : ''}
    <div class="actions">
      <button type="submit" class="btn primary block">${m ? 'Guardar' : 'Apuntar'}</button>
      ${m ? `<button type="button" class="btn danger block" data-act="delete-money" data-id="${m.id}">${ui.confirmWipe === m.id ? 'Toca otra vez para eliminar' : 'Eliminar'}</button>` : ''}
    </div>
  </form>`;
}

function sheetQty({ id, day }) {
  const it = state.items.find((i) => i.id === id);
  const v = state.logs[day]?.[id] || 0;
  return `
  <h2 id="sheet-title">${esc(it.name)}</h2>
  <form data-form="qty" data-id="${id}" data-day="${day}">
    <div class="field">
      <label for="q-v">Cantidad de ${day === today ? 'hoy' : 'ayer'} (meta: ${it.target} ${esc(it.unit)})</label>
      <input id="q-v" name="v" type="number" inputmode="numeric" min="0" max="99999" class="input" value="${v}" autofocus>
    </div>
    <div class="actions"><button type="submit" class="btn primary block">Guardar</button></div>
  </form>`;
}

function sheetSettings() {
  const s = state.settings;
  const perm = reminders.permission();
  const iosHint = /iphone|ipad/i.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches;
  return `
  <h2 id="sheet-title">Ajustes</h2>
  ${accountSettingsRow()}
  <form data-form="settings">
    <div>
      <div class="setting"><label for="s-theme">Tema claro</label>
        <input id="s-theme" name="light" type="checkbox" role="switch" class="switch" ${s.theme === 'light' ? 'checked' : ''}></div>
      <div class="setting"><label for="s-rem">Recordatorio diario</label>
        <input id="s-rem" name="reminder" type="time" class="input" value="${esc(s.reminder || '')}"></div>
      <div class="setting"><label for="s-close">Aviso de cierre del día</label>
        <input id="s-close" name="closeReminder" type="time" class="input" value="${esc(s.closeReminder || '')}"></div>
    </div>
    <p class="hint">${perm === 'unsupported' ? 'Este navegador no permite avisos.' : perm === 'denied' ? 'Los avisos están bloqueados en el navegador; actívalos en sus ajustes del sitio.' : 'Deja la hora vacía para desactivarlo. Los avisos llegan mientras la app sigue abierta o en segundo plano.'}</p>
    <button type="submit" class="btn primary block">Guardar ajustes</button>
  </form>
  ${breakSection()}
  ${aiSection()}
  ${githubSection()}
  ${remoteSection()}
  ${bridgeSection()}
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">Tus datos</h3>
    <p class="hint">${signedIn() ? 'Todo se guarda en este dispositivo y en tu cuenta' : 'Todo se guarda solo en este dispositivo'}${s.ai ? ' (salvo lo que envías a la IA cuando hablas con ella)' : ''}. La copia es un archivo con todos tus objetivos, hábitos, días y ajustes: guárdala en la nube o envíatela, y restáurala en otro dispositivo para seguir donde lo dejaste.</p>
    <p class="hint">${lastBackupText()}</p>
    <button type="button" class="btn primary block" data-act="export-json">Guardar copia de seguridad</button>
    <label class="btn block" for="import-file">Restaurar una copia</label>
    <input id="import-file" type="file" accept=".json,application/json,text/plain" class="sr-only" data-import>
    ${hasUndo() ? '<button type="button" class="btn ghost block" data-act="undo-restore">Deshacer la última restauración</button>' : ''}
    <button type="button" class="btn block" data-act="export-csv">Exportar CSV (para hojas de cálculo)</button>
    ${ui.installEvent ? '<button type="button" class="btn block" data-act="install">Instalar Entropía</button>' : ''}
    ${iosHint ? '<p class="hint">Para instalarla en iPhone: botón Compartir y luego «Añadir a pantalla de inicio».</p>' : ''}
    <button type="button" class="btn danger block" data-act="wipe">${ui.confirmWipe === 'all' ? 'Toca otra vez para borrar todo' : 'Borrar todos los datos'}</button>
    <p class="hint" style="text-align:center">Entropía 0.12.0 · datos locales</p>
  </div>`;
}

function sheetModes() {
  const c = modeConfig(state.settings);
  return `
  <h2 id="sheet-title">Modos de Hoy</h2>
  ${ui.hoyManual ? '<button type="button" class="btn block" data-act="modes-reset" style="margin-bottom:12px">Volver al modo de la hora</button>' : ''}
  <form data-form="modes">
    <div>
      <div class="setting"><label for="m-auto">Cambiar con la hora</label>
        <input id="m-auto" name="auto" type="checkbox" role="switch" class="switch" ${c.auto ? 'checked' : ''}></div>
      <div class="setting"><label for="m-planear">Planear desde</label>
        <input id="m-planear" name="planear" type="time" class="input" required value="${c.planear}"></div>
      <div class="setting"><label for="m-hacer">Hacer desde</label>
        <input id="m-hacer" name="hacer" type="time" class="input" required value="${c.hacer}"></div>
      <div class="setting"><label for="m-cerrar">Cerrar desde</label>
        <input id="m-cerrar" name="cerrar" type="time" class="input" required value="${c.cerrar}"></div>
    </div>
    <p class="hint" data-modes-error hidden style="color:#FF8A75">Van en orden: Planear, Hacer y Cerrar.</p>
    <button type="submit" class="btn primary block">Guardar</button>
  </form>`;
}

function breakText(b) {
  const vuelta = b.to ? ` hasta el ${shortDate(b.to)}` : ', sin fecha de vuelta';
  return b.from > today ? `Vacaciones programadas del ${shortDate(b.from)}${b.to ? ` al ${shortDate(b.to)}` : ' en adelante'}.` : `Estás de vacaciones${vuelta}.`;
}

function breakSection() {
  const b = currentBreak(state, today);
  const body = b
    ? `<p class="hint">${esc(breakText(b))} Tus hábitos no cuentan esos días: se pintan como vacaciones, no como fallo. Los eventos siguen contando.</p>
       <button type="button" class="btn block" data-act="end-break" data-id="${b.id}">${b.from > today ? 'Cancelar vacaciones' : 'He vuelto: terminar vacaciones'}</button>`
    : `<p class="hint">Pausa todos tus hábitos a la vez (viaje, enfermedad, un descanso). Esos días no cuentan como fallo.</p>
       <form data-form="break" class="stack">
         <div class="row">
           <div class="field"><label for="b-from">Desde</label><input id="b-from" name="from" type="date" class="input" min="${addDays(today, -1)}" value="${today}" required></div>
           <div class="field"><label for="b-to">Hasta (opcional)</label><input id="b-to" name="to" type="date" class="input" min="${addDays(today, -1)}"></div>
         </div>
         <button type="submit" class="btn block">Empezar vacaciones</button>
       </form>`;
  return `<div class="stack" style="margin-top:24px"><h3 class="section-title">Vacaciones</h3>${body}</div>`;
}

function lastBackupText() {
  const last = state.settings.lastBackup;
  if (!last) return 'Aún no has guardado ninguna copia.';
  const days = Math.round((fromKey(today) - fromKey(last)) / 864e5);
  const when = days <= 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
  return `Última copia: ${when}${days >= 30 ? '. Conviene guardar otra.' : '.'}`;
}

function hasUndo() {
  try { return !!localStorage.getItem(UNDO_KEY); } catch { return false; }
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function summaryList(st) {
  const s = summarize(st);
  const range = s.from ? (s.from === s.to ? ` (${shortDate(s.from)})` : ` (del ${shortDate(s.from)} al ${shortDate(s.to)})`) : '';
  return `<ul class="hint backup-sum">
    <li>${plural(s.goals, 'objetivo', 'objetivos')}</li>
    <li>${plural(s.habits, 'hábito activo', 'hábitos activos')}${s.events ? ` y ${plural(s.events, 'evento', 'eventos')}` : ''}</li>
    <li>${plural(s.days, 'día con marcas', 'días con marcas')}${range}</li>
    ${s.notes ? `<li>${plural(s.notes, 'nota', 'notas')}</li>` : ''}
  </ul>`;
}

function sheetRestore(sh) {
  const when = sh.exportedAt ? new Date(sh.exportedAt) : null;
  const whenText = when && !isNaN(when) ? ` guardada el ${when.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })} a las ${when.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : '';
  const replacing = !isEmpty(state) && state.settings.onboarded;
  return `
  <h2 id="sheet-title">Restaurar copia</h2>
  <div class="stack">
    <p class="hint">Copia${esc(whenText)}. Contiene:</p>
    ${summaryList(sh.pending)}
    ${replacing ? `<p class="hint"><strong>Sustituirá todo lo que hay ahora en este dispositivo</strong>:</p>${summaryList(state)}<p class="hint">Si te equivocas, podrás deshacerlo desde Ajustes.</p>` : ''}
    <div class="actions">
      <button type="button" class="btn primary block" data-act="restore-confirm">Restaurar</button>
      <button type="button" class="btn ghost block" data-act="restore-cancel">Cancelar</button>
    </div>
  </div>`;
}

function renderSheet() {
  const s = ui.sheet;
  if (!s) { sheetRoot.innerHTML = ''; return; }
  const body = { item: sheetItem, goal: sheetGoal, project: sheetProject, milestone: sheetMilestone, win: sheetWin, money: sheetMoney, asset: sheetAsset, cats: sheetCats, qty: sheetQty, settings: sheetSettings, modes: sheetModes, restore: sheetRestore, 'ai-models': sheetModels, 'ai-prov': sheetProviders, 'ai-history': sheetHistory, 'ai-memory': sheetMemory, sessions: sheetSessions, entrar: sheetEntrar, datos: sheetDatos, cuenta: sheetCuenta, 'panel-cards': sheetPanelCards, 'panel-news': sheetPanelNews, 'repo-add': sheetRepoAdd }[s.type](s);
  const wasOpen = !!sheetRoot.firstElementChild;
  // Al repintar una hoja abierta se conserva dónde estaba el scroll.
  const prev = wasOpen && sheetRoot.querySelector('.sheet');
  const top = prev ? prev.scrollTop : 0;
  sheetRoot.innerHTML = `
    <div class="sheet-backdrop" data-act="close-sheet" style="${wasOpen ? 'animation:none' : ''}">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" style="${wasOpen ? 'animation:none' : ''}">
        <div class="grab" aria-hidden="true"></div>${body}
      </div>
    </div>`;
  if (wasOpen) { const sh = sheetRoot.querySelector('.sheet'); if (sh) sh.scrollTop = top; }
  else sheetRoot.querySelector('input:not([type=hidden]), select, button:not(.grab)')?.focus({ preventScroll: true });
}

function openSheet(sheet) {
  ui.sheet = sheet;
  ui.confirmWipe = false;
  sheetRoot.innerHTML = '';
  renderSheet();
}

function closeSheet() {
  ui.sheet = null;
  ui.confirmWipe = false;
  renderSheet();
}

// ——— Modo IA ———
const keyById = (id) => ai.keys.find((k) => k.id === id);
const pIcon = (p) => `<span class="pbadge pbadge-${p}" aria-hidden="true">${providerIcons[p] || ''}</span>`;
const sameProviderCount = (p) => ai.keys.filter((k) => k.provider === p).length;
const keyLabel = (k) => `${providerName(k.provider, true)}${sameProviderCount(k.provider) > 1 ? ` (${maskKey(k.key)})` : ''}`;

// ——— Selector propio (desplegable con el estilo de la app) ———
function csInner(o) {
  return `${o.icon ? `<span class="cs-ico">${o.icon}</span>` : ''}<span class="cs-txt"><span class="cs-main">${esc(o.label)}</span>${o.hint ? `<span class="cs-hint">${esc(o.hint)}</span>` : ''}</span>`;
}

/** Desplegable: botón + lista. Guarda el valor en un input oculto (para formularios) y avisa con «cs-change». */
function cselect({ id, name = '', value = '', options, placeholder = 'Elegir…', label = '', manual = false }) {
  const cur = options.find((o) => o.value === value);
  return `
    <div class="cselect" data-cs="${id}" ${manual ? 'data-manual="1"' : ''}>
      <input type="hidden" ${name ? `name="${name}"` : ''} value="${esc(value)}" data-cs-value>
      <button type="button" class="input cs-btn" data-act="cs-toggle" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(label)}">
        <span class="cs-label">${cur ? csInner(cur) : `<span class="cs-placeholder">${esc(placeholder)}</span>`}</span><span class="cs-caret" aria-hidden="true"></span>
      </button>
      <div class="cs-list" role="listbox" aria-label="${esc(label)}" hidden>
        ${options.map((o) => `<button type="button" role="option" class="cs-opt" data-act="cs-pick" data-value="${esc(o.value)}" aria-selected="${o.value === value}">${csInner(o)}${o.value === value ? `<span class="cs-check">${icons.checkThin}</span>` : ''}</button>`).join('')}
      </div>
      <template data-cs-placeholder>${esc(placeholder)}</template>
    </div>`;
}

function setCs(root, value) {
  const hidden = root.querySelector('[data-cs-value]');
  hidden.value = value;
  const opt = root.querySelector(`.cs-opt[data-value="${CSS.escape(value)}"]`);
  root.querySelector('.cs-label').innerHTML = opt
    ? opt.innerHTML.replace(/<span class="cs-check">[\s\S]*<\/span>$/, '')
    : `<span class="cs-placeholder">${root.querySelector('[data-cs-placeholder]').innerHTML}</span>`;
  root.querySelectorAll('.cs-opt').forEach((o) => {
    const on = o.dataset.value === value;
    o.setAttribute('aria-selected', on);
    o.querySelector('.cs-check')?.remove();
    if (on) o.insertAdjacentHTML('beforeend', `<span class="cs-check">${icons.checkThin}</span>`);
  });
}

function closeCs(except = null) {
  document.querySelectorAll('.cselect.open').forEach((c) => {
    if (c === except) return;
    c.classList.remove('open');
    c.querySelector('.cs-list').hidden = true;
    c.querySelector('.cs-btn').setAttribute('aria-expanded', 'false');
  });
}

const providerCsOptions = () => Object.entries(PROVIDERS).map(([id, p]) => ({ value: id, label: p.short || p.name, icon: providerIcons[id] }));

// ——— Modelos: especialidades, estado y selector ———
/** Lo que se guarda de cada modelo: lo justo para el selector. */
function slimModels(provider, models) {
  return models.map((m) => ({
    id: m.id, name: m.name, tags: specialties(provider, m),
    ...(m.free ? { free: true } : {}), ...(m.audio ? { audio: true } : {}),
  }));
}

const health = (k, m) => (ai.health || {})[healthKey(k.id, m.id)] || null;

function statusDot(k, m) {
  const h = health(k, m);
  if (!h) return isFree(k.provider, m) ? '<span class="mstat wait" title="Sin comprobar todavía">sin comprobar</span>' : '';
  if (h.ok) return `<span class="mstat ok" title="${esc(h.why || '')}">activo</span>`;
  if (h.ok === false) return `<span class="mstat ${h.limited ? 'warn' : 'bad'}" title="${esc(h.why || '')}">${h.limited ? 'sin cupo' : 'no responde'}</span>`;
  return '';
}

const tagPills = (m) => (m.tags || []).map((t) => `<span class="mtag">${esc(t)}</span>`).join('');

function setHealth(k, modelId, h) {
  ai = { ...ai, health: { ...(ai.health || {}), [healthKey(k.id, modelId)]: { ...h, at: new Date().toISOString() } } };
}

/** Al abrir la IA: refresca listas de modelos viejas y comprueba los gratuitos, sin molestar. */
async function maintainModels() {
  if (ui.aiMaintaining || !navigator.onLine) return;
  ui.aiMaintaining = true;
  ui.aiMaintainedAt = Date.now();
  let changed = false;
  try {
    for (const k of [...ai.keys]) {
      const stale = !k.fetchedAt || Date.now() - Date.parse(k.fetchedAt) > 24 * 3600e3 || (k.models || []).some((m) => !m.tags || toolOnly(m));
      if (!stale) continue;
      try {
        const models = slimModels(k.provider, await listModels(k.provider, k.key));
        if (models.length) {
          ai = { ...ai, keys: ai.keys.map((x) => (x.id === k.id ? { ...x, models, fetchedAt: new Date().toISOString() } : x)) };
          changed = true;
        }
      } catch { /* sin red o clave caducada: se queda la lista que había */ }
    }
    saveAi(ai);
    for (const k of ai.keys) {
      for (const m of dueForCheck(k, ai.health || {})) {
        const h = await checkModel(k, m);
        if (h.ok === null) continue;
        setHealth(k, m.id, h);
        changed = true;
        saveAi(ai);
        if (ui.sheet?.type === 'ai-models') renderSheet();
        if (k.provider === 'google') await new Promise((r) => setTimeout(r, 1200));
      }
    }
  } finally {
    ui.aiMaintaining = false;
    // Solo repinta si algo cambió: repintar siempre volvía a lanzar la comprobación
    // y la pantalla se redibujaba sin parar (scroll al inicio, toques perdidos).
    if (changed && route() === 'ia' && !ui.aiBusy && document.activeElement?.id !== 'ai-input') render();
  }
}

function sheetProviders() {
  const row = (id, icon, name, sub) => `
    <button type="button" class="prow ${ui.aiProv === id ? 'sel' : ''}" data-act="ai-prov-pick" data-id="${id}">
      ${icon}<span class="body"><span class="name">${esc(name)}</span><span class="meta">${esc(sub)}</span></span>
      ${ui.aiProv === id ? `<span class="cs-check">${icons.checkThin}</span>` : ''}
    </button>`;
  const total = ai.keys.reduce((n, k) => n + (k.models?.length || 0), 0);
  return `
  <h2 id="sheet-title">Proveedor</h2>
  <div class="plist">
    ${row('', `<span class="pbadge all" aria-hidden="true">${icons.grid}</span>`, 'Todos los proveedores', plural(total, 'modelo', 'modelos'))}
    ${ai.keys.map((k) => {
      const free = (k.models || []).filter((m) => isFree(k.provider, m)).length;
      return row(k.id, pIcon(k.provider), keyLabel(k), `${plural(k.models?.length || 0, 'modelo', 'modelos')}${free ? ` · ${free} gratis` : ''}`);
    }).join('')}
  </div>
  <p class="hint" style="margin-top:14px">Filtra la lista de modelos. Para añadir otro proveedor, pon su clave en Ajustes.</p>`;
}

function sheetModels() {
  const pick = currentPick(ai);
  const keys = ai.keys.filter((k) => !ui.aiProv || k.id === ui.aiProv);
  const rows = [];
  for (const k of keys) {
    for (const m of k.models || []) {
      if (toolOnly(m)) continue;
      const free = isFree(k.provider, m);
      const h = health(k, m);
      if (ui.aiOnlyFree && !free) continue;
      if (ui.aiOnlyActive && !h?.ok) continue;
      rows.push({ k, m, free, h });
    }
  }
  const rank = (r) => (r.free ? 0 : 2) + (r.h?.ok ? 0 : 1);
  rows.sort((a, b) => rank(a) - rank(b));
  const row = ({ k, m, free }) => {
    const sel = pick && pick.keyId === k.id && pick.model === m.id;
    return `
    <button type="button" class="mrow ${sel ? 'sel' : ''}" data-act="ai-model-pick" data-key="${k.id}" data-model="${esc(m.id)}"
      data-search="${esc(`${m.name} ${m.id} ${(m.tags || []).join(' ')} ${providerName(k.provider)}`.toLowerCase())}">
      ${pIcon(k.provider)}
      <span class="body">
        <span class="name">${esc(m.name)}</span>
        <span class="mtags">${free ? '<span class="mtag free">gratis</span>' : ''}${tagPills(m)}</span>
      </span>
      <span class="mside">${statusDot(k, m)}${sel ? `<span class="cs-check">${icons.checkThin}</span>` : ''}</span>
    </button>`;
  };
  const freeRows = rows.filter((r) => r.free);
  const paidRows = rows.filter((r) => !r.free);
  const chip = (act, on, label) => `<button type="button" class="chip" data-act="${act}" aria-pressed="${on}">${label}</button>`;
  return `
  <h2 id="sheet-title">Elegir modelo</h2>
  <div class="stack mpick">
    <div class="chips">
      ${chip('ai-prov-chip', !ui.aiProv, 'Todos')}
      ${ai.keys.map((k) => `<button type="button" class="chip" data-act="ai-prov-chip" data-id="${k.id}" aria-pressed="${ui.aiProv === k.id}">${pIcon(k.provider)}${esc(keyLabel(k))}</button>`).join('')}
    </div>
    <input class="input" type="search" placeholder="Buscar por nombre o para qué sirve (código, rápido…)" data-ai-search autocomplete="off" aria-label="Buscar modelo">
    <div class="chips">
      ${chip('ai-only-free', ui.aiOnlyFree, 'Solo gratis')}
      ${chip('ai-only-active', ui.aiOnlyActive, 'Solo activos')}
    </div>
    ${freeRows.length ? `<h3 class="section-title">Gratis</h3><div class="mlist">${freeRows.map(row).join('')}</div>` : ''}
    ${paidRows.length ? `<h3 class="section-title">De pago</h3><div class="mlist">${paidRows.map(row).join('')}</div>` : ''}
    ${!rows.length ? '<p class="hint">No hay modelos con estos filtros.</p>' : ''}
    <p class="hint" data-ai-noresults hidden>Ningún modelo coincide con la búsqueda.</p>
    <p class="hint">«Activo»: comprobado en las últimas horas. En OpenRouter se mira el estado de sus servidores, sin gastar tu cupo gratuito; en Google, con una llamada mínima con tu clave.${ui.aiMaintaining ? ' Comprobando ahora…' : ''}</p>
  </div>`;
}

function aiSection() {
  const on = !!state.settings.ai;
  const toggle = `
    <div class="setting">
      <div><div style="font-weight:600">Modo IA</div><div class="hint">Un asistente que conoce tus hábitos y te propone cambios.</div></div>
      <button type="button" class="switch" role="switch" aria-checked="${on}" aria-label="Modo IA" data-act="ai-toggle"><span></span></button>
    </div>`;
  if (!on) {
    return `<div class="stack" style="margin-top:24px"><h3 class="section-title">Inteligencia artificial</h3>${toggle}
      <p class="hint">Usa tu propia clave de OpenRouter, Claude, OpenAI o Google AI Studio. Al hablar con la IA, tus datos se envían a ese proveedor.</p></div>`;
  }
  const rows = ai.keys.map((k) => (ui.aiKeyEdit === k.id ? keyEditRow(k) : `
    <div class="key-row">
      ${pIcon(k.provider)}
      <div class="body">
        <div class="name">${esc(providerName(k.provider))}</div>
        <div class="meta"><span class="mono">${esc(maskKey(k.key))}</span> · ${plural(k.models?.length || 0, 'modelo', 'modelos')}${(k.models || []).some((m) => isFree(k.provider, m)) ? `, ${(k.models || []).filter((m) => isFree(k.provider, m)).length} gratis` : ''}</div>
      </div>
      <button type="button" class="icon-btn sm" data-act="ai-key-edit" data-id="${k.id}" aria-label="Editar clave de ${esc(providerName(k.provider))}">${icons.pencil}</button>
      ${ui.aiKeyDel === k.id
        ? `<button type="button" class="btn danger sm" data-act="ai-key-del" data-id="${k.id}">¿Eliminar?</button>`
        : `<button type="button" class="icon-btn sm" data-act="ai-key-del" data-id="${k.id}" aria-label="Eliminar clave de ${esc(providerName(k.provider))}">${icons.trash}</button>`}
    </div>`)).join('');
  return `
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">Inteligencia artificial</h3>
    ${toggle}
    <div class="field"><div class="label">Pedir confirmación para</div>
      ${cselect({ id: 'ai-confirm', value: state.settings.aiConfirm || 'importantes', label: 'Pedir confirmación para', options: Object.entries(CONFIRM_MODES).map(([v, t]) => ({ value: v, label: t })) })}</div>
    <div class="field"><div class="label">Datos que se envían en cada mensaje</div>
      ${cselect({ id: 'ai-context', value: state.settings.aiContext || 'minimo', label: 'Datos que se envían en cada mensaje', options: Object.entries(CONTEXT_MODES).map(([v, t]) => ({ value: v, label: t })) })}</div>
    <p class="hint">Con «Lo mínimo», la IA solo recibe tus objetivos, tus tareas, hoy, ayer y su memoria, y pide el historial o el detalle cuando la pregunta lo necesita: gasta menos tokens y envía menos datos. «Todo» va mejor con modelos que no usan bien las herramientas.</p>
    <p class="hint">Con «Solo los cambios importantes», el tema, los recordatorios, marcar tareas y la nota del día se aplican al momento; crear, editar, pausar, borrar y las vacaciones esperan a que pulses Aplicar. Lo aplicado se puede deshacer desde el chat.</p>
    <form data-form="ai-key" class="stack" autocomplete="off">
      <label for="k-key" class="label-sm">Añadir clave API</label>
      <div class="key-input">
        <input id="k-key" name="key" class="input mono" type="password" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="Pega aquí tu clave" data-key-input>
        ${cselect({ id: 'key-provider', name: 'provider', label: 'Proveedor', placeholder: 'Proveedor', options: providerCsOptions() })}
      </div>
      <p class="hint key-status" data-key-status role="status">Se detecta el proveedor al pegarla. Funciona con ${Object.values(PROVIDERS).map((p) => `<a href="${p.site}" target="_blank" rel="noopener">${esc(p.short || p.name)}</a>`).join(', ')}.</p>
      <button type="submit" class="btn block" data-key-submit>Añadir</button>
    </form>
    ${ai.keys.length ? `<div class="key-list">${rows}</div>` : ''}
    <div class="plist"><button type="button" class="prow" data-act="ai-memory-open" data-back="settings">
      <span class="pbadge all" aria-hidden="true">${icons.brain}</span>
      <span class="body"><span class="name">Memoria de la IA</span><span class="meta">${ai.memory?.length ? plural(ai.memory.length, 'recuerdo', 'recuerdos') : 'Nada todavía'}</span></span>
    </button></div>
    ${usageSection()}
    <p class="hint">Las claves se guardan solo en este dispositivo y no van en la copia de seguridad. Las conversaciones y la memoria de la IA tampoco. Cuando hablas con la IA, los datos que elijas arriba, su memoria y lo que consulte se envían al proveedor que elijas; nada pasa por servidores de Entropía. Cada proveedor cobra el uso en tu cuenta.</p>
  </div>`;
}

const fmtTokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} M` : n >= 1e4 ? `${Math.round(n / 1e3)} mil` : n.toLocaleString('es-ES'));
const fmtCost = (c) => `${c < 0.01 ? c.toFixed(4) : c.toFixed(2)} $`.replace('.', ',');

/** Registro de consumo: plegado, para consultarlo cuando quieras. */
function usageSection() {
  const list = ai.usage || [];
  if (!list.length) return '';
  const sum = usageSummary(list);
  const line = (t) => `${fmtTokens(t.input)} de entrada · ${fmtTokens(t.output)} de salida · ${plural(t.requests, 'llamada', 'llamadas')}${t.hasCost ? ` · ${fmtCost(t.cost)}` : ''}`;
  const recent = list.slice(-15).reverse().map((u) => {
    const d = new Date(u.at);
    return `<tr><td>${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</td>
      <td>${esc(u.model)}${u.kind === 'voz' ? ' (voz)' : ''}</td><td class="num">${fmtTokens((u.input || 0) + (u.output || 0))}</td></tr>`;
  }).join('');
  return `
    <details class="usage" data-usage ${ui.aiUsageOpen ? 'open' : ''}>
      <summary>Consumo de tokens</summary>
      <div class="stack">
        <p class="hint"><strong>Hoy:</strong> ${line(sum.today)}</p>
        <p class="hint"><strong>Últimos 30 días:</strong> ${line(sum.last30)}</p>
        <h4 class="section-title" style="margin-top:6px">Por modelo</h4>
        <table class="usage-table"><tbody>
          ${sum.models.map((m) => `<tr><td>${esc(m.model)}<div class="hint">${esc(providerName(m.provider, true))} · ${plural(m.requests, 'llamada', 'llamadas')}${m.hasCost ? ` · ${fmtCost(m.cost)}` : ''}</div></td>
            <td class="num">${fmtTokens(m.input)} / ${fmtTokens(m.output)}</td></tr>`).join('')}
        </tbody></table>
        <p class="hint">Entrada / salida. Cada mensaje cuenta tus datos como entrada, por eso la entrada pesa más. ${sum.all.hasCost ? 'El coste solo lo informa OpenRouter.' : ''}</p>
        <h4 class="section-title" style="margin-top:6px">Últimas llamadas</h4>
        <table class="usage-table"><tbody>${recent}</tbody></table>
        <button type="button" class="btn ghost sm" data-act="ai-usage-clear">${ui.aiKeyDel === 'usage' ? 'Toca otra vez para borrar el registro' : 'Borrar registro'}</button>
      </div>
    </details>`;
}

function keyEditRow(k) {
  return `
    <form class="key-row editing" data-form="ai-key-edit" data-id="${k.id}" autocomplete="off">
      ${pIcon(k.provider)}
      <div class="body stack">
        <div class="key-input">
          <input name="key" class="input mono" type="password" autocomplete="off" spellcheck="false" placeholder="Nueva clave" data-key-input aria-label="Nueva clave">
          ${cselect({ id: 'key-provider', name: 'provider', value: k.provider, label: 'Proveedor', options: providerCsOptions(), manual: true })}
        </div>
        <p class="hint key-status" data-key-status role="status">Guardar comprueba la clave y actualiza su lista de modelos.</p>
        <div class="row">
          <button type="submit" class="btn primary sm" data-key-submit>Guardar</button>
          <button type="button" class="btn ghost sm" data-act="ai-key-cancel">Cancelar</button>
        </div>
      </div>
    </form>`;
}

/** Al escribir la clave, el selector se ajusta solo; si no la reconoce, lo dice. */
function onKeyInput(input) {
  const form = input.closest('form');
  const cs = form.querySelector('[data-cs="key-provider"]');
  const sel = cs.querySelector('[data-cs-value]');
  const status = form.querySelector('[data-key-status]');
  const v = input.value.trim();
  const det = detectProvider(v);
  if (det) { setCs(cs, det); cs.dataset.manual = ''; } else if (cs.dataset.manual !== '1' && form.dataset.form === 'ai-key') setCs(cs, '');
  status.classList.remove('bad', 'good');
  if (!v) { status.textContent = form.dataset.form === 'ai-key-edit' ? 'Se mantiene la clave actual.' : 'Se detecta el proveedor al pegarla.'; return; }
  if (det) { status.textContent = `Detectado: ${providerName(det)}.`; status.classList.add('good'); return; }
  if (sel.value) { status.textContent = `No la reconozco; se usará ${providerName(sel.value)}, como elegiste.`; return; }
  status.textContent = 'No reconozco el proveedor de esta clave. Elígelo en el selector.';
  status.classList.add('bad');
}

function keyFormBusy(form, busy, text) {
  const btn = form.querySelector('[data-key-submit]');
  btn.disabled = busy;
  if (busy) { btn.dataset.label = btn.textContent; btn.textContent = text; } else if (btn.dataset.label) btn.textContent = btn.dataset.label;
  form.querySelectorAll('input:not([type=hidden]), select, .cs-btn').forEach((el) => { el.disabled = busy; });
}

function keyFormError(form, text) {
  const status = form.querySelector('[data-key-status]');
  status.textContent = text;
  status.classList.remove('good');
  status.classList.add('bad');
}

async function checkKey(form, provider, key) {
  keyFormBusy(form, true, 'Comprobando la clave…');
  try {
    const models = await listModels(provider, key);
    if (!models.length) throw new Error('La clave funciona, pero no tiene modelos de chat disponibles.');
    return slimModels(provider, models);
  } catch (err) {
    keyFormBusy(form, false);
    keyFormError(form, err.message || 'No se pudo comprobar la clave.');
    return null;
  }
}

async function addKey(form) {
  const key = form.elements.key.value.trim();
  const provider = form.elements.provider.value;
  if (!key) { form.elements.key.focus(); return; }
  if (!provider) { keyFormError(form, 'No reconozco el proveedor de esta clave. Elígelo en el selector.'); form.querySelector('.cs-btn')?.focus(); return; }
  if (ai.keys.some((k) => k.key === key)) { keyFormError(form, 'Esa clave ya está guardada.'); return; }
  const models = await checkKey(form, provider, key);
  if (!models) return;
  const entry = { id: uid(), provider, key, models, addedAt: new Date().toISOString(), fetchedAt: new Date().toISOString() };
  ai = { ...ai, keys: [...ai.keys, entry] };
  ui.aiMaintainedAt = 0; // que la próxima vista de IA compruebe ya sus modelos gratuitos
  if (!currentPick({ ...ai, keys: ai.keys.filter((k) => k.id !== entry.id) })) ai.pick = { keyId: entry.id, model: preferredModel(provider, models) };
  saveAi(ai);
  renderSheet(); // el campo vuelve vacío y la clave aparece en la lista
  render();
  toast(`Clave de ${providerName(provider, true)} añadida: ${plural(models.length, 'modelo', 'modelos')}.`);
}

async function saveKeyEdit(form) {
  const k = keyById(form.dataset.id);
  if (!k) return;
  const key = form.elements.key.value.trim() || k.key;
  const provider = form.elements.provider.value;
  if (ai.keys.some((x) => x.key === key && x.id !== k.id)) { keyFormError(form, 'Esa clave ya está guardada.'); return; }
  const models = await checkKey(form, provider, key);
  if (!models) return;
  ai = { ...ai, keys: ai.keys.map((x) => (x.id === k.id ? { ...x, key, provider, models, fetchedAt: new Date().toISOString() } : x)) };
  if (ai.pick?.keyId === k.id && !models.some((m) => m.id === ai.pick.model)) ai.pick = { keyId: k.id, model: preferredModel(provider, models) };
  ui.aiKeyEdit = null;
  saveAi(ai);
  renderSheet();
  render();
  toast('Clave guardada.');
}

/** Markdown mínimo y seguro: negrita, cursiva, código, listas y párrafos. */
function md(text) {
  const inline = (t) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return String(text || '').trim().split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
      const ordered = /^\s*\d/.test(lines[0]);
      const items = lines.map((l) => `<li>${inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''))}</li>`).join('');
      return ordered ? `<ol>${items}</ol>` : `<ul>${items}</ul>`;
    }
    const h = block.match(/^#{1,4}\s+(.*)$/);
    if (h && lines.length === 1) return `<p><strong>${inline(h[1])}</strong></p>`;
    return `<p>${lines.map(inline).join('<br>')}</p>`;
  }).join('');
}

const TOOL_ICON = {
  crear_objetivo: 'target', crear_habito: 'plus', crear_evento: 'calendar', editar_tarea: 'pencil', pausar_habito: 'pause',
  reanudar_habito: 'play', eliminar_tarea: 'trash', programar_vacaciones: 'calendar', terminar_vacaciones: 'calendar',
  marcar_tarea: 'checkThin', escribir_nota: 'note', cambiar_ajustes: 'gear',
  registrar_logro: 'star', crear_proyecto: 'folder', crear_hito: 'flag', cerrar_hito: 'flag', apuntar_movimiento: 'pie',
};
const TOOL_KIND = {
  crear_objetivo: 'Objetivo', crear_habito: 'Hábito', crear_evento: 'Evento', editar_tarea: 'Cambio', pausar_habito: 'Pausa',
  reanudar_habito: 'Reanudar', eliminar_tarea: 'Eliminar', programar_vacaciones: 'Vacaciones', terminar_vacaciones: 'Vacaciones',
  marcar_tarea: 'Progreso', escribir_nota: 'Nota', cambiar_ajustes: 'Ajustes',
  registrar_logro: 'Logro', crear_proyecto: 'Proyecto', crear_hito: 'Hito', cerrar_hito: 'Hito', apuntar_movimiento: 'Finanzas',
};

function proposalCard(m, p) {
  const ids = `data-m="${m.id}" data-p="${p.id}"`;
  const foot = {
    applied: `<span class="pill ok">${icons.checkThin}Aplicado</span>${p.patch ? `<button type="button" class="btn ghost sm" data-act="ai-undo" ${ids}>Deshacer</button>` : ''}`,
    undone: '<span class="pill">Deshecho</span>',
    dismissed: '<span class="pill">Descartado</span>',
    failed: `<span class="pill bad">No se pudo aplicar</span><span class="hint">${esc(p.error || '')}</span>`,
  }[p.status] || `
      <button type="button" class="btn primary sm" data-act="ai-apply" ${ids}>Aplicar</button>
      <button type="button" class="btn ghost sm" data-act="ai-dismiss" ${ids}>Descartar</button>`;
  const danger = p.tool === 'eliminar_tarea';
  return `
    <article class="prop ${p.status} ${danger ? 'danger' : ''}">
      <div class="phead">
        <span class="pico-wrap" aria-hidden="true">${icons[TOOL_ICON[p.tool]] || icons.spark}</span>
        <div class="ptext">
          <div class="pkind">${esc(TOOL_KIND[p.tool] || 'Cambio')}</div>
          <div class="ptitle">${esc(p.title)}</div>
        </div>
      </div>
      ${p.lines?.length ? `<ul class="plines">${p.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
      <div class="pfoot">${foot}</div>
    </article>`;
}

function messageHtml(m) {
  if (m.role === 'user') {
    // Sin respuesta (se cerró la app o se paró a mitad): se puede volver a pedir.
    const orphan = ai.chat[ai.chat.length - 1]?.id === m.id && !ui.aiBusy;
    return `<div class="msg user">${esc(m.text).replace(/\n/g, '<br>')}</div>${orphan ? '<div class="msg-retry"><span class="hint">Sin respuesta.</span><button type="button" class="btn sm" data-act="ai-retry-last">Pedir respuesta</button></div>' : ''}`;
  }
  if (m.role === 'error') {
    const last = ai.chat[ai.chat.length - 1]?.id === m.id;
    return `<div class="msg err" role="alert">${esc(m.text)}${last && !ui.aiBusy ? `<div><button type="button" class="btn sm" data-act="ai-retry" data-m="${m.id}">Reintentar</button></div>` : ''}</div>`;
  }
  const pending = (m.proposals || []).filter((p) => p.status === 'pending').length;
  return `
    <div class="msg bot">
      ${m.text ? md(m.text) : ''}
      ${(m.memories || []).map(memoryNote).join('')}
      ${(m.proposals || []).map((p) => proposalCard(m, p)).join('')}
      ${pending > 1 ? `<button type="button" class="btn sm" data-act="ai-apply-all" data-m="${m.id}">Aplicar las ${pending}</button>` : ''}
    </div>`;
}

/** Aviso discreto cuando la IA guarda u olvida algo de su memoria. */
function memoryNote(x) {
  const still = x.action === 'saved' && (ai.memory || []).some((m) => m.id === x.id);
  return `<div class="mem-note">${icons.brain}<span><strong>${x.action === 'saved' ? 'Recordado' : 'Olvidado'}:</strong> ${esc(x.text)}</span>${still ? `<button type="button" class="btn ghost sm" data-act="ai-mem-forget" data-id="${x.id}">Olvidar</button>` : ''}</div>`;
}

function whenShort(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return '';
  const k = toKey(d);
  const hm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (k === today) return `Hoy, ${hm}`;
  if (k === addDays(today, -1)) return `Ayer, ${hm}`;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(k.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });
}

function sheetHistory() {
  const list = sessionList(ai);
  const rows = list.map((s) => {
    if (ui.aiSessEdit === s.id) {
      return `<form class="hrow editing" data-form="ai-session-rename" data-id="${esc(s.id)}" autocomplete="off">
        <input name="title" class="input" value="${esc(s.title)}" maxlength="60" aria-label="Nombre de la conversación">
        <button type="submit" class="btn primary sm">Guardar</button>
        <button type="button" class="btn ghost sm" data-act="ai-session-cancel">Cancelar</button>
      </form>`;
    }
    return `<div class="hrow ${s.current ? 'sel' : ''}" data-search="${esc(s.id)}">
      <button type="button" class="hopen" data-act="${s.current ? 'ai-sheet-close' : 'ai-session-open'}" data-id="${esc(s.id)}">
        <span class="name">${esc(s.title)}</span>
        <span class="meta">${s.current ? '<span class="mtag free">abierta</span> ' : ''}${esc(whenShort(s.updated))} · ${plural(s.count, 'mensaje', 'mensajes')}</span>
      </button>
      <button type="button" class="icon-btn sm" data-act="ai-session-rename" data-id="${esc(s.id)}" aria-label="Renombrar «${esc(s.title)}»">${icons.pencil}</button>
      ${s.current ? '' : ui.aiSessDel === s.id
        ? `<button type="button" class="btn danger sm" data-act="ai-session-del" data-id="${esc(s.id)}">¿Borrar?</button>`
        : `<button type="button" class="icon-btn sm" data-act="ai-session-del" data-id="${esc(s.id)}" aria-label="Borrar «${esc(s.title)}»">${icons.trash}</button>`}
    </div>`;
  }).join('');
  const n = ai.memory?.length || 0;
  return `
  <h2 id="sheet-title">Conversaciones</h2>
  <div class="stack">
    <div class="plist"><button type="button" class="prow" data-act="ai-memory-open" data-back="ai-history">
      <span class="pbadge all" aria-hidden="true">${icons.brain}</span>
      <span class="body"><span class="name">Lo que recuerda la IA</span><span class="meta">${n ? plural(n, 'recuerdo', 'recuerdos') : 'Nada todavía'}</span></span>
    </button></div>
    ${list.length > 4 ? '<input class="input" type="search" placeholder="Buscar en las conversaciones" data-ai-hsearch autocomplete="off" aria-label="Buscar conversación">' : ''}
    ${list.length ? `<div class="hlist">${rows}</div>` : '<p class="hint">Aún no hay conversaciones guardadas.</p>'}
    <p class="hint" data-ai-hnoresults hidden>Ninguna conversación coincide.</p>
    <p class="hint">Al empezar una nueva, la anterior se guarda aquí (hasta 50). Solo en este dispositivo.</p>
  </div>`;
}

function sheetMemory(s) {
  const list = ai.memory || [];
  const rows = list.map((m) => (ui.aiMemEdit === m.id
    ? `<form class="memrow editing stack" data-form="ai-mem-edit" data-id="${m.id}">
        <textarea name="text" class="input" rows="2" maxlength="${MEMORY_LEN}" aria-label="Editar recuerdo">${esc(m.text)}</textarea>
        <div class="row"><button type="submit" class="btn primary sm">Guardar</button><button type="button" class="btn ghost sm" data-act="ai-mem-cancel">Cancelar</button></div>
      </form>`
    : `<div class="memrow">
        <span class="body">${esc(m.text)}<span class="meta">${m.source === 'persona' ? 'Añadido por ti' : 'Lo guardó la IA'} · ${esc(whenShort(m.at))}</span></span>
        <button type="button" class="icon-btn sm" data-act="ai-mem-edit" data-id="${m.id}" aria-label="Editar recuerdo">${icons.pencil}</button>
        <button type="button" class="icon-btn sm" data-act="ai-mem-del" data-id="${m.id}" aria-label="Borrar recuerdo">${icons.trash}</button>
      </div>`)).join('');
  return `
  <h2 id="sheet-title">${s.back ? `<button type="button" class="icon-btn sm back" data-act="ai-sheet-back" data-back="${s.back}" aria-label="Volver">${icons.left}</button>` : ''}Lo que recuerda la IA</h2>
  <div class="stack">
    <p class="hint">La IA guarda aquí lo que le cuentas y conviene recordar (preferencias, horarios, por qué haces algo) y lo tiene en cuenta en todas las conversaciones. También puedes pedirle en el chat que olvide algo.</p>
    ${list.length ? `<div class="memlist">${rows}</div>` : '<p class="hint"><em>Todavía no recuerda nada.</em></p>'}
    <form data-form="ai-mem-add" class="key-row mem-add" autocomplete="off">
      <input name="text" class="input" maxlength="${MEMORY_LEN}" placeholder="Añadir algo que deba saber" aria-label="Añadir recuerdo">
      <button type="submit" class="btn sm">Añadir</button>
    </form>
    ${list.length ? `<button type="button" class="btn ghost sm" data-act="ai-mem-clear">${ui.aiMemClear ? 'Toca otra vez para borrar toda la memoria' : 'Borrar toda la memoria'}</button>` : ''}
  </div>`;
}

const SUGGESTIONS = [
  'Quiero leer 20 minutos de lunes a viernes',
  '¿Cómo me ha ido esta semana?',
  '¿Qué hábito se me resiste más y qué cambiarías?',
  'Me voy de viaje del 24 al 31 de diciembre',
];

function modelBar(pick) {
  const k = pick && keyById(pick.keyId);
  const m = k?.models?.find((x) => x.id === pick.model);
  const fk = ui.aiProv && keyById(ui.aiProv);
  return `
    <div class="model-bar">
      <button type="button" class="pbtn" data-act="ai-prov-open" aria-label="Filtrar por proveedor: ${esc(fk ? keyLabel(fk) : 'todos')}">
        ${k ? pIcon(k.provider) : fk ? pIcon(fk.provider) : ''}<span class="pcaret" aria-hidden="true"></span>
      </button>
      <button type="button" class="model-btn" data-act="ai-models-open" aria-label="Cambiar de modelo (ahora ${esc(m?.name || pick?.model || '')})">
        <span class="body">
          <span class="name">${esc(m?.name || pick?.model || 'Elegir modelo')}</span>
          <span class="mtags">${m && isFree(k.provider, m) ? '<span class="mtag free">gratis</span>' : ''}${m ? tagPills(m) : ''}</span>
        </span>
        ${k && m ? statusDot(k, m) : ''}<span class="cs-caret" aria-hidden="true"></span>
      </button>
    </div>`;
}

function viewIa() {
  const pick = currentPick(ai);
  const k = pick && keyById(pick.keyId);
  let body;
  if (!pick) {
    body = `<div class="card empty"><p>Para hablar con la IA, añade en Ajustes una clave de OpenRouter, Claude, OpenAI o Google AI Studio.</p>
      <button type="button" class="btn primary" data-act="settings">Añadir una clave</button></div>`;
  } else {
    const msgs = ai.chat.map(messageHtml).join('');
    const intro = ai.chat.length ? '' : `
      <div class="card stack ai-intro">
        <p style="margin:0">Pídele que cree hábitos o eventos, que te cuente cómo vas o que ajuste la app. Cualquier cambio te lo propone y tú decides si aplicarlo. Recuerda lo importante de una conversación a otra.</p>
        <p class="hint">Cuando escribes, ${(state.settings.aiContext || 'minimo') === 'completo' ? 'tus objetivos, hábitos, marcas de los últimos 30 días y notas se envían' : 'tus objetivos, tareas y el día de hoy se envían (y lo que la IA consulte)'} a ${esc(providerName(k.provider))} con tu clave.</p>
        <div class="chips">${SUGGESTIONS.map((t) => `<button type="button" class="chip" data-act="ai-suggest" data-text="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </div>`;
    body = `
      ${intro}
      <section class="msgs" aria-label="Conversación" aria-live="polite">
        ${msgs}
        ${ui.aiBusy ? '<div class="msg bot typing" aria-label="Pensando"><span></span><span></span><span></span></div>' : ''}
      </section>`;
  }
  return `
  <main class="screen chat-screen">
    <header class="chat-top">
      <div class="chat-title">
        <h1>IA</h1>
        ${ui.aiBusy ? '<span class="busy-pill"><span class="spinner"></span>Pensando</span>' : ''}
        <div class="head-actions">
          ${pick && (ai.sessions?.length || ai.chat.length) ? `<button type="button" class="icon-btn" data-act="ai-history" aria-label="Conversaciones y memoria">${icons.history}</button>` : ''}
          ${ai.chat.length || ui.aiBusy ? `<button type="button" class="icon-btn" data-act="ai-new-chat" aria-label="Nueva conversación">${icons.newchat}</button>` : ''}
          <button type="button" class="icon-btn" data-act="settings" aria-label="Ajustes">${icons.gear}</button>
        </div>
      </div>
      ${pick ? modelBar(pick) : ''}
    </header>
    ${body}
  </main>
  ${pick ? `
  ${composer()}` : ''}
  ${nav('ia')}`;
}

function composer() {
  if (ui.aiRec) {
    return `
    <div class="composer recording" role="group" aria-label="Grabando mensaje de voz">
      <button type="button" class="icon-btn" data-act="ai-rec-cancel" aria-label="Descartar grabación">${icons.close}</button>
      <div class="rec-bar"><span class="rec-dot" aria-hidden="true"></span><span data-rec-time class="num">${recTime()}</span>
        <span class="rec-text" data-rec-text>${ui.aiRec.dictation ? esc(ui.aiRec.live || 'Habla, te escucho…') : 'Grabando…'}</span></div>
      <button type="button" class="send" data-act="ai-rec-stop" aria-label="Terminar y transcribir">${icons.checkThin}</button>
    </div>`;
  }
  const empty = !ui.aiDraft.trim();
  const mic = !ui.aiBusy && voiceAvailable(ai.keys);
  return `
  <form class="composer" data-form="ai-chat">
    <textarea id="ai-input" name="msg" class="input" rows="1" maxlength="4000" placeholder="${ui.aiTranscribing ? 'Transcribiendo tu audio…' : 'Escribe o graba un audio…'}" aria-label="Mensaje" enterkeyhint="send" ${ui.aiTranscribing ? 'disabled' : ''}>${esc(ui.aiDraft)}</textarea>
    ${ui.aiBusy
      ? `<button type="button" class="send" data-act="ai-stop" aria-label="Parar">${icons.stop}</button>`
      : ui.aiTranscribing
        ? '<span class="send busy" aria-label="Transcribiendo"><span class="spinner"></span></span>'
        : `${mic ? `<button type="button" class="send mic" data-act="ai-rec" aria-label="Grabar mensaje de voz" ${empty ? '' : 'hidden'}>${icons.mic}</button>` : ''}
           <button type="submit" class="send" aria-label="Enviar" ${empty && mic ? 'hidden' : ''}>${icons.send}</button>`}
  </form>`;
}

function recTime() {
  const s = Math.floor((Date.now() - (ui.aiRec?.startedAt || Date.now())) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let recTimer = null;
function tickRec() {
  const el = document.querySelector('[data-rec-time]');
  if (el) el.textContent = recTime();
  if (ui.aiRec && !ui.aiRec.dictation && Date.now() - ui.aiRec.startedAt >= MAX_SECONDS * 1000) {
    toast('Máximo 3 minutos por audio.');
    stopRecording();
  }
}

async function beginRecording() {
  if (ui.aiRec || ui.aiTranscribing) return;
  const pick = currentPick(ai);
  const k = canRecord() ? pickTranscriber(ai.keys, pick?.keyId) : null;
  try {
    if (k) {
      ui.aiRec = await startRecording();
      ui.aiRec.keyId = k.id;
    } else {
      const base = ui.aiDraft.trim();
      ui.aiRec = startDictation((t) => {
        if (!ui.aiRec) return;
        ui.aiRec.live = t;
        const el = document.querySelector('[data-rec-text]');
        if (el) el.textContent = t || 'Habla, te escucho…';
      }, (t) => {
        const wasActive = !!ui.aiRec;
        ui.aiRec = null;
        clearInterval(recTimer);
        if (wasActive && t) ui.aiDraft = base ? `${base} ${t}` : t;
        render();
        document.getElementById('ai-input')?.focus();
      });
      if (!ui.aiRec) { toast('Este navegador no permite dictar.'); return; }
    }
  } catch (err) {
    toast(err.message || 'No se pudo grabar.');
    return;
  }
  navigator.vibrate?.(10);
  clearInterval(recTimer);
  recTimer = setInterval(tickRec, 500);
  render();
}

async function stopRecording() {
  const rec = ui.aiRec;
  if (!rec) return;
  clearInterval(recTimer);
  if (rec.dictation) { rec.stop(); return; } // onEnd pone el texto
  ui.aiRec = null;
  if (Date.now() - rec.startedAt < 700) { rec.cancel(); render(); toast('Mantén la grabación un poco más.'); return; }
  ui.aiTranscribing = true;
  render();
  const k = keyById(rec.keyId);
  try {
    const blob = await rec.stop();
    const out = await transcribeBlob(blob, k);
    ai = addUsage(ai, { provider: k.provider, model: out.model, kind: 'voz', ...out.usage });
    saveAi(ai);
    if (!out.text) toast('No he entendido nada en el audio.');
    else ui.aiDraft = ui.aiDraft.trim() ? `${ui.aiDraft.trim()} ${out.text}` : out.text;
  } catch (err) {
    toast(err?.message || 'No se pudo transcribir el audio.');
  } finally {
    ui.aiTranscribing = false;
    persistDraft();
    if (route() === 'ia') {
      render();
      const input = document.getElementById('ai-input');
      if (input) { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); }
    } else {
      updateAiDock();
      if (ui.aiDraft.trim()) toast('Tu audio ya está escrito en el chat.');
    }
  }
}

function cancelRecording() {
  const rec = ui.aiRec;
  if (!rec) return;
  ui.aiRec = null;
  clearInterval(recTimer);
  rec.cancel();
  render();
}

/** Con texto se ve Enviar; sin texto, el micrófono. Sin repintar para no perder el foco. */
function syncComposerButtons(input) {
  const form = input.closest('form');
  const mic = form?.querySelector('.send.mic');
  const send = form?.querySelector('button[type=submit]');
  if (!mic || !send) return;
  const empty = !input.value.trim();
  mic.hidden = !empty;
  send.hidden = empty;
}

function afterIaRender(focused, y) {
  const input = document.getElementById('ai-input');
  if (input) growInput(input);
  if (ui.aiScroll) {
    ui.aiScroll = false;
    requestAnimationFrame(() => window.scrollTo(0, document.documentElement.scrollHeight));
  } else window.scrollTo(0, y);
  if (focused && input) {
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

function growInput(el) {
  if (!el.value) { el.style.height = ''; el.style.overflowY = 'hidden'; return; }
  el.style.height = 'auto';
  const border = el.offsetHeight - el.clientHeight;
  const h = el.scrollHeight + border;
  el.style.height = `${Math.min(h, 160)}px`;
  el.style.overflowY = h > 160 ? 'auto' : 'hidden';
}

async function sendAi(raw, retry = false) {
  const text = String(raw || '').trim();
  const pick = currentPick(ai);
  const k = pick && keyById(pick.keyId);
  if ((!text && !retry) || ui.aiBusy || !k) return;
  if (!retry) ai.chat.push({ id: uid(), role: 'user', text, at: new Date().toISOString() });
  ui.aiDraft = '';
  ui.aiBusy = true;
  ui.aiScroll = true;
  saveAi(ai);
  render();
  const controller = new AbortController();
  ui.aiAbort = controller;
  try {
    const out = await runAgent({
      provider: k.provider, key: k.key, model: pick.model, state: () => state, today, chat: ai.chat, signal: controller.signal,
      mode: state.settings.aiConfirm || 'importantes',
      context: state.settings.aiContext || 'minimo',
      applyNow: (p) => { const ok = applyProposal(p, true); return ok ? { ok } : { error: p.error }; },
      memory: {
        block: memoryBlock(ai.memory),
        remember: (t) => { const r = addMemory(ai, t); ai = r.ai; return r; },
        forget: (id) => { const r = removeMemory(ai, id); ai = r.ai; return r; },
      },
    });
    ai = addUsage(ai, { provider: k.provider, model: pick.model, ...out.usage });
    setHealth(k, pick.model, { ok: true, why: 'ha respondido en el chat' });
    if (controller.signal.aborted) return;
    ai.chat.push({
      id: uid(), role: 'assistant', model: pick.model, at: new Date().toISOString(), proposals: out.proposals,
      ...(out.memories?.length ? { memories: out.memories } : {}),
      text: out.text || (out.proposals.length || out.memories?.length ? '' : 'No he recibido respuesta. Prueba otra vez o con otro modelo.'),
    });
  } catch (err) {
    if (err?.usage?.requests) ai = addUsage(ai, { provider: k.provider, model: pick.model, ...err.usage });
    if (err?.status === 404 || err?.status >= 500) setHealth(k, pick.model, { ok: false, why: err.message });
    if (err?.status === 429) setHealth(k, pick.model, { ok: false, limited: true, why: err.message });
    if (err?.name === 'AbortError' || controller.signal.aborted) return;
    ai.chat.push({ id: uid(), role: 'error', model: pick.model, text: err?.message || 'Algo ha fallado al hablar con la IA.' });
  } finally {
    if (ui.aiAbort === controller) {
      ui.aiBusy = false;
      ui.aiAbort = null;
      ui.aiScroll = true;
      saveAi(ai);
      if (route() === 'ia') render();
      else { ui.aiUnread = !controller.signal.aborted; updateAiDock(); }
    }
  }
}

function findProposal(mid, pid) {
  const m = ai.chat.find((x) => x.id === mid);
  return m?.proposals?.find((p) => p.id === pid) || null;
}

function applyProposal(p, quiet = false) {
  if (!p || p.status !== 'pending') return false;
  const r = applyAi(state, p.tool, p.args, today);
  if (r.error) {
    p.status = 'failed';
    p.error = r.error;
    saveAi(ai);
    render();
    if (!quiet) toast(r.error);
    return false;
  }
  p.status = 'applied';
  p.patch = diffPatch(state, r.state);
  saveAi(ai);
  if (r.reminders) reminders.askPermission();
  if (r.day) markWithCelebration(r.day, () => r.state);
  else commit(r.state);
  if (!quiet) toast(r.msg);
  return true;
}

const aiActions = {
  'ai-toggle': () => {
    const on = !state.settings.ai;
    if (!on) { ui.aiAbort?.abort(); ui.aiBusy = false; ui.aiAbort = null; }
    commit({ ...state, settings: { ...state.settings, ai: on } });
    if (!on && location.hash === '#ia') location.hash = '#hoy';
    toast(on ? 'Modo IA activado: tienes la pestaña IA en la barra de abajo.' : 'Modo IA desactivado. Tus claves siguen guardadas.');
  },
  'ai-key-edit': (el) => { ui.aiKeyEdit = el.dataset.id; ui.aiKeyDel = null; renderSheet(); },
  'ai-key-cancel': () => { ui.aiKeyEdit = null; renderSheet(); },
  'ai-key-del': (el) => {
    const id = el.dataset.id;
    if (ui.aiKeyDel !== id) { ui.aiKeyDel = id; renderSheet(); return; }
    const k = keyById(id);
    ai = { ...ai, keys: ai.keys.filter((x) => x.id !== id) };
    if (ai.pick?.keyId === id) ai.pick = null;
    ui.aiKeyDel = null;
    saveAi(ai);
    renderSheet();
    render();
    toast(`Clave de ${providerName(k?.provider, true)} eliminada de este dispositivo.`);
  },
  'ai-new-chat': () => {
    cancelRecording();
    ui.aiAbort?.abort();
    ui.aiAbort = null;
    ui.aiBusy = false;
    ai = archiveCurrent(ai);
    saveAi(ai);
    render();
  },
  'ai-history': () => { ui.aiSessEdit = null; ui.aiSessDel = null; openSheet({ type: 'ai-history' }); },
  'ai-memory-open': (el) => { ui.aiMemEdit = null; openSheet({ type: 'ai-memory', back: el.dataset.back || null }); },
  'ai-sheet-back': (el) => openSheet({ type: el.dataset.back }),
  'ai-sheet-close': () => closeSheet(),
  'ai-session-open': (el) => {
    if (ui.aiBusy) { toast('Espera a que termine la respuesta.'); return; }
    cancelRecording();
    ai = resumeSession(ai, el.dataset.id);
    ui.aiScroll = true;
    saveAi(ai);
    closeSheet();
    render();
  },
  'ai-session-rename': (el) => { ui.aiSessEdit = el.dataset.id; ui.aiSessDel = null; renderSheet(); sheetRoot.querySelector('[data-form="ai-session-rename"] input')?.select(); },
  'ai-session-cancel': () => { ui.aiSessEdit = null; renderSheet(); },
  'ai-session-del': (el) => {
    if (ui.aiSessDel !== el.dataset.id) { ui.aiSessDel = el.dataset.id; renderSheet(); return; }
    ai = deleteSession(ai, el.dataset.id);
    ui.aiSessDel = null;
    saveAi(ai);
    renderSheet();
    render();
  },
  'ai-mem-edit': (el) => { ui.aiMemEdit = el.dataset.id; renderSheet(); sheetRoot.querySelector('[data-form="ai-mem-edit"] textarea')?.focus(); },
  'ai-mem-cancel': () => { ui.aiMemEdit = null; renderSheet(); },
  'ai-mem-del': (el) => {
    ai = removeMemory(ai, el.dataset.id).ai;
    saveAi(ai);
    if (ui.sheet) renderSheet();
    render();
  },
  'ai-mem-forget': (el) => {
    const r = removeMemory(ai, el.dataset.id);
    if (r.error) { toast('Ya no estaba en la memoria.'); return; }
    ai = r.ai;
    saveAi(ai);
    toast('Olvidado.');
    render();
  },
  'ai-mem-clear': () => {
    if (ui.aiMemClear !== true) { ui.aiMemClear = true; renderSheet(); return; }
    ai = { ...ai, memory: [] };
    ui.aiMemClear = false;
    saveAi(ai);
    renderSheet();
  },
  'ai-stop': () => {
    ui.aiAbort?.abort();
    ui.aiAbort = null;
    ui.aiBusy = false;
    render();
  },
  'ai-suggest': (el) => sendAi(el.dataset.text),
  'cs-toggle': (el) => {
    const cs = el.closest('.cselect');
    const open = !cs.classList.contains('open');
    closeCs();
    if (!open) return;
    cs.classList.add('open');
    cs.querySelector('.cs-list').hidden = false;
    el.setAttribute('aria-expanded', 'true');
    (cs.querySelector('.cs-opt[aria-selected=true]') || cs.querySelector('.cs-opt'))?.focus();
  },
  'cs-pick': (el) => {
    const cs = el.closest('.cselect');
    setCs(cs, el.dataset.value);
    closeCs();
    cs.querySelector('.cs-btn').focus();
    cs.dispatchEvent(new CustomEvent('cs-change', { bubbles: true, detail: el.dataset.value }));
  },
  'ai-prov-open': () => openSheet({ type: 'ai-prov' }),
  'ai-prov-pick': (el) => { ui.aiProv = el.dataset.id || ''; openSheet({ type: 'ai-models' }); },
  'ai-prov-chip': (el) => { ui.aiProv = el.dataset.id || ''; renderSheet(); render(); },
  'ai-models-open': () => openSheet({ type: 'ai-models' }),
  'ai-only-free': () => { ui.aiOnlyFree = !ui.aiOnlyFree; renderSheet(); },
  'ai-only-active': () => { ui.aiOnlyActive = !ui.aiOnlyActive; renderSheet(); },
  'ai-model-pick': (el) => {
    ai.pick = { keyId: el.dataset.key, model: el.dataset.model };
    saveAi(ai);
    closeSheet();
    render();
  },
  'ai-retry-last': () => sendAi('', true),
  'ai-dock-close': () => { ui.aiUnread = false; updateAiDock(); },
  'mcp-toggle': () => {
    const on = !state.settings.mcp;
    commit({ ...state, settings: { ...state.settings, mcp: on } });
    renderSheet();
    if (on) syncBridge({ ask: true, quiet: false });
  },
  'mcp-sync': () => syncBridge({ ask: true, quiet: false }),
  'remote-sync': () => runRemoteSync({ quiet: false }),
  'remote-forget': () => { remote = { ...loadRemote({ getItem: () => null }) }; saveRemote(remote); renderSheet(); render(); },
  'open-sessions': () => { openSheet({ type: 'sessions' }); runRemoteSync(); },
  'msg-delete': async (el) => {
    try { await deleteMessage(remote, el.dataset.id); } catch (err) { toast(err.message); return; }
    remote = { ...remote, messages: remote.messages.filter((m) => m.id !== el.dataset.id) };
    saveRemote(remote);
    renderSheet();
  },
  'mcp-choose': () => syncBridge({ ask: true, choose: true, quiet: false }),
  'gh-sync': () => runGithubSync({ quiet: false }),
  'gh-scan': () => runGithubScan(),
  'gh-import': () => runGithubImport(),
  'gh-new-project': (el) => {
    const repo = el.dataset.repo;
    if (!repo) return;
    commit(upsertProject(state, { id: uid(), name: repo.split('/')[1] || repo, goalId: null, links: {}, repos: [repo], archived: false, created: today }));
    toast(`Proyecto «${repo.split('/')[1] || repo}» creado con su historial.`);
    if (ui.sheet?.type === 'settings') renderSheet();
  },
  'repo-filter': (el) => { ui.repoFilter = el.dataset.f; render(); },
  'repo-select': () => { ui.repoSel = ui.repoSel ? null : new Set(); render(); },
  'repo-pick': (el) => {
    if (!ui.repoSel) return;
    if (el.checked) ui.repoSel.add(el.dataset.repo); else ui.repoSel.delete(el.dataset.repo);
    render();
  },
  'repo-add': (el) => openSheet({ type: 'repo-add', repos: [el.dataset.repo], where: 'new' }),
  'repo-add-sel': (el) => { if (ui.repoSel?.size) openSheet({ type: 'repo-add', repos: [...ui.repoSel], where: el.dataset.where }); },
  'repos-reload': () => runRepos({ quiet: false }),
  'repo-reload': (el) => runRepoDetail(el.dataset.repo),
  'repo-tab': (el) => { ui.repoTab = el.dataset.tab; render(); },
  'repo-unlink': (el) => {
    const pid = el.dataset.project;
    if (ui.repoUnlink !== pid) { ui.repoUnlink = pid; render(); return; }
    ui.repoUnlink = null;
    commit(unlinkRepo(state, pid, el.dataset.repo));
    toast('Repo quitado del proyecto. Lo que se trajo se queda.');
  },
  'gh-token-clear': () => { gh = disconnectedGithub(gh); saveGithub(gh); repoCache = { at: null, who: '', list: [] }; saveRepoCache(repoCache); renderSheet(); render(); },
  'gh-connect': () => connectGithub(),
  'ai-retry': (el) => {
    ai.chat = ai.chat.filter((x) => x.id !== el.dataset.m);
    sendAi('', true);
  },
  'ai-rec': () => beginRecording(),
  'ai-rec-stop': () => stopRecording(),
  'ai-rec-cancel': () => cancelRecording(),
  'ai-usage-clear': () => {
    if (ui.aiKeyDel !== 'usage') { ui.aiKeyDel = 'usage'; renderSheet(); return; }
    ai = { ...ai, usage: [] };
    ui.aiKeyDel = null;
    saveAi(ai);
    renderSheet();
  },
  'ai-apply': (el) => applyProposal(findProposal(el.dataset.m, el.dataset.p)),
  'ai-undo': (el) => {
    const p = findProposal(el.dataset.m, el.dataset.p);
    if (!p || p.status !== 'applied' || !p.patch) return;
    const patch = p.patch;
    p.status = 'undone';
    delete p.patch;
    saveAi(ai);
    commit(applyPatch(state, patch));
    toast('Deshecho.');
  },
  'ai-dismiss': (el) => {
    const p = findProposal(el.dataset.m, el.dataset.p);
    if (!p || p.status !== 'pending') return;
    p.status = 'dismissed';
    saveAi(ai);
    render();
  },
  'ai-apply-all': (el) => {
    const m = ai.chat.find((x) => x.id === el.dataset.m);
    const pending = (m?.proposals || []).filter((p) => p.status === 'pending');
    const ok = pending.filter((p) => applyProposal(p, true)).length;
    toast(ok === pending.length ? 'Todo aplicado.' : `Aplicados ${ok} de ${pending.length}.`);
  },
};

document.addEventListener('input', (e) => {
  if (e.target.matches?.('[data-key-input]')) onKeyInput(e.target);
  if (e.target.id === 'ai-input') { ui.aiDraft = e.target.value; growInput(e.target); syncComposerButtons(e.target); persistDraft(); }
});
document.addEventListener('change', (e) => {
});
document.addEventListener('input', (e) => {
  if (!e.target.matches?.('[data-repo-search]')) return;
  ui.repoQuery = e.target.value;
  filterRepoRows();
});
function filterRepoRows() {
  const q = (ui.repoQuery || '').trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('.repo-row').forEach((r) => { const on = !q || r.dataset.search.includes(q); r.hidden = !on; if (on) shown++; });
  const none = document.querySelector('[data-repo-none]');
  if (none) none.hidden = shown > 0 || !document.querySelector('.repo-row');
}
document.addEventListener('cs-change', (e) => {
  const cs = e.target;
  if (cs.dataset.cs === 'key-provider') {
    cs.dataset.manual = e.detail ? '1' : '';
    const input = cs.closest('form').querySelector('[data-key-input]');
    if (input) onKeyInput(input);
  }
  if (cs.dataset.cs === 'ai-context') {
    commit({ ...state, settings: { ...state.settings, aiContext: e.detail } });
    toast('Guardado.');
  }
  if (cs.dataset.cs === 'ai-confirm') {
    commit({ ...state, settings: { ...state.settings, aiConfirm: e.detail } });
    toast('Guardado.');
  }
});
// Fuera del desplegable, se cierra.
document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.cselect')) closeCs(); }, true);
document.addEventListener('keydown', (e) => {
  const cs = e.target.closest?.('.cselect.open');
  if (!cs) return;
  const opts = [...cs.querySelectorAll('.cs-opt')];
  const i = opts.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.stopPropagation(); closeCs(); cs.querySelector('.cs-btn').focus(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); opts[Math.min(i + 1, opts.length - 1)]?.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); opts[Math.max(i - 1, 0)]?.focus(); }
}, true);
// Buscar modelos sin repintar (no se pierde el foco del campo).
document.addEventListener('input', (e) => {
  if (!e.target.matches?.('[data-ai-search]')) return;
  const q = e.target.value.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('.mrow').forEach((r) => { const on = !q || r.dataset.search.includes(q); r.hidden = !on; if (on) shown++; });
  document.querySelectorAll('.mpick .mlist').forEach((l) => { const h = l.previousElementSibling; const any = [...l.children].some((c) => !c.hidden); l.hidden = !any; if (h?.matches('h3')) h.hidden = !any; });
  const nr = document.querySelector('[data-ai-noresults]');
  if (nr) nr.hidden = shown > 0;
});
document.addEventListener('input', (e) => {
  if (!e.target.matches?.('[data-ai-hsearch]')) return;
  const entries = sessionList(ai);
  let shown = 0;
  document.querySelectorAll('.hlist .hrow').forEach((r) => {
    const en = entries.find((x) => x.id === r.dataset.search);
    const on = !en || matchesSession(ai, en, e.target.value);
    r.hidden = !on;
    if (on) shown++;
  });
  const nr = document.querySelector('[data-ai-hnoresults]');
  if (nr) nr.hidden = shown > 0;
});
document.addEventListener('keydown', (e) => {
  // Intro envía en ordenador; Mayús+Intro hace salto de línea. En móvil, Intro es salto de línea.
  if (e.target.id === 'ai-input' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer: coarse)').matches) {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
});

// ——— Chat: barra flotante y borrador ———
// El borrador se guarda en el dispositivo para que no se pierda al cerrar la app.
function loadDraft() {
  try { return localStorage.getItem('entropia:ia-borrador') || ''; } catch { return ''; }
}
let savedDraft = null;
function persistDraft() {
  if (ui.aiDraft === savedDraft) return;
  savedDraft = ui.aiDraft;
  try {
    if (ui.aiDraft.trim()) localStorage.setItem('entropia:ia-borrador', ui.aiDraft.slice(0, 4000));
    else localStorage.removeItem('entropia:ia-borrador');
  } catch { /* sin espacio */ }
}

/** Fuera de la pestaña IA: grabación en curso, transcripción, respuesta en camino o lista. */
function aiDockHtml() {
  if (!state.settings.ai || !state.settings.onboarded || route() === 'ia') return '';
  if (ui.aiRec) {
    return `<div class="ai-dock rec" role="group" aria-label="Grabando mensaje de voz">
      <span class="rec-dot" aria-hidden="true"></span>
      <span class="dock-text">${ui.aiRec.dictation ? 'Dictando' : 'Grabando'} <span class="mono" data-rec-time>${recTime()}</span></span>
      <button type="button" class="icon-btn sm" data-act="ai-rec-cancel" aria-label="Descartar audio">${icons.trash}</button>
      <button type="button" class="btn primary sm" data-act="ai-rec-stop">Parar</button>
    </div>`;
  }
  if (ui.aiTranscribing) return `<a class="ai-dock" href="#ia"><span class="spinner" aria-hidden="true"></span><span class="dock-text">Transcribiendo tu audio…</span></a>`;
  if (ui.aiBusy) return `<a class="ai-dock" href="#ia"><span class="spinner" aria-hidden="true"></span><span class="dock-text">La IA está respondiendo…</span><span class="dock-go">Ver</span></a>`;
  if (ui.aiUnread) {
    return `<div class="ai-dock">
      <a class="dock-text" href="#ia">La IA ha respondido</a>
      <a class="dock-go" href="#ia">Ver</a>
      <button type="button" class="icon-btn sm" data-act="ai-dock-close" aria-label="Cerrar aviso">${icons.close}</button></div>`;
  }
  return '';
}

let dockEl = null;
function updateAiDock() {
  if (!dockEl) {
    dockEl = document.createElement('div');
    dockEl.id = 'ai-dock';
    dockEl.setAttribute('aria-live', 'polite');
    document.body.append(dockEl);
  }
  const html = aiDockHtml();
  if (dockEl.dataset.html !== html) { dockEl.innerHTML = html; dockEl.dataset.html = html; }
}

// ——— Agentes externos (MCP) ———
// La app deja una foto de los datos en la carpeta del vault y recoge lo que los agentes
// han apuntado en la bandeja (ver js/bridge.js y mcp/server.js).
const BRIDGE_KEY = 'entropia:puente';
function bridgeMemo() {
  try { return JSON.parse(localStorage.getItem(BRIDGE_KEY) || 'null') || {}; } catch { return {}; }
}
function saveBridgeMemo(m) {
  try { localStorage.setItem(BRIDGE_KEY, JSON.stringify(m)); } catch { /* sin espacio */ }
}

let bridgeTimer = null;
function bridgeSoon() {
  if (!state.settings.mcp && !remoteOn(remote)) return;
  clearTimeout(bridgeTimer);
  bridgeTimer = setTimeout(() => { syncBridge(); runRemoteSync(); }, 2500);
}

async function syncBridge({ ask = false, choose = false, quiet = true } = {}) {
  if (!state.settings.mcp || !state.settings.onboarded || !vaultSupported() || ui.bridgeBusy) return;
  ui.bridgeBusy = true;
  let note = null;
  try {
    const f = await bridgeFolder({ ask, choose });
    if (!f) { ui.bridgeAsk = true; return; }
    ui.bridgeAsk = false;
    const memo = bridgeMemo();
    const seen = new Set(memo.seen || []);
    const inbox = parseInbox(await readText(f.dir, INBOX_FILE));
    if (inbox.ops.length) {
      const r = applyOps(state, inbox.ops, seen);
      const done = new Set([...r.applied, ...r.failed.map((x) => x.op)].map((o) => o.id));
      const fresh = r.applied.filter((o) => !seen.has(o.id)).length;
      memo.seen = [...new Set([...seen, ...done])].slice(-300);
      memo.failed = [...r.failed.map((x) => ({ text: describeOp(x.op), error: x.error, at: new Date().toISOString() })), ...(memo.failed || [])].slice(0, 10);
      saveBridgeMemo(memo); // antes de vaciar la bandeja, para no aplicar nada dos veces
      if (r.state !== state) commit(r.state);
      const again = parseInbox(await readText(f.dir, INBOX_FILE));
      await writeText(f.dir, INBOX_FILE, inboxText({ ...again, ops: again.ops.filter((o) => !done.has(o.id)) }));
      if (fresh) note = `${fresh} ${fresh === 1 ? 'cambio' : 'cambios'} de agentes externos aplicados.`;
      if (r.failed.length) note = `${note ? `${note} ` : ''}${r.failed.length} no se pudieron aplicar (mira Ajustes).`;
    }
    await writeText(f.dir, STATE_FILE, stateFileText(state));
    saveBridgeMemo({ ...memo, at: new Date().toISOString(), root: f.root, error: null });
    if (!note && !quiet) note = 'Carpeta sincronizada.';
  } catch (err) {
    if (err?.name !== 'AbortError') {
      saveBridgeMemo({ ...bridgeMemo(), error: err?.message || 'Error al escribir en la carpeta.' });
      if (!quiet) note = 'No se pudo sincronizar con la carpeta.';
    }
  } finally {
    ui.bridgeBusy = false;
    if (note) toast(note);
    if (ui.sheet?.type === 'settings') renderSheet();
  }
}

const timeAgo = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return toKey(d) === today ? `hoy a las ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : shortDate(toKey(d));
};

function bridgeSection() {
  const title = '<h3 class="section-title">Agentes externos (MCP)</h3>';
  const what = 'Claude Code, Claude Desktop u otros agentes pueden leer tus proyectos y apuntar logros e hitos. Se comunican a través de la carpeta de tu vault (Entropía/estado.json y bandeja.json); los cambios llegan aquí al abrir la app.';
  if (!vaultSupported()) return `<div class="stack" style="margin-top:24px">${title}<p class="hint">${what}</p><p class="hint">Necesita Chrome o Edge de escritorio, que permiten usar una carpeta del ordenador.</p></div>`;
  const on = !!state.settings.mcp;
  const memo = bridgeMemo();
  const toggle = `
    <div class="setting">
      <div><div style="font-weight:600">Compartir con agentes</div><div class="hint">Escribe una foto de tus datos en la carpeta y recoge lo que apunten.</div></div>
      <button type="button" class="switch" role="switch" aria-checked="${on}" aria-label="Compartir con agentes" data-act="mcp-toggle"><span></span></button>
    </div>`;
  if (!on) return `<div class="stack" style="margin-top:24px">${title}${toggle}<p class="hint">${what}</p></div>`;
  const status = ui.bridgeBusy ? 'Sincronizando…'
    : ui.bridgeAsk ? 'El navegador necesita que vuelvas a dar permiso a la carpeta.'
      : memo.error ? `Último intento con error: ${memo.error}`
        : memo.at ? `Sincronizado ${timeAgo(memo.at)} con «${memo.root || 'la carpeta'}/Entropía».` : 'Aún no has elegido carpeta.';
  const failed = (memo.failed || []).slice(0, 3).map((x) => `<li>${esc(x.text)}: ${esc(x.error)}</li>`).join('');
  const cmd = 'claude mcp add entropia -- node RUTA/entropia/mcp/server.js --dir "RUTA/DEL/VAULT"';
  return `
  <div class="stack" style="margin-top:24px">
    ${title}
    ${toggle}
    <p class="hint">${esc(status)}</p>
    ${failed ? `<div class="hint">No se pudieron aplicar:<ul class="backup-sum">${failed}</ul></div>` : ''}
    <div class="row">
      <button type="button" class="btn primary" data-act="mcp-sync" ${ui.bridgeBusy ? 'disabled' : ''}>${ui.bridgeAsk ? 'Dar permiso' : 'Sincronizar ahora'}</button>
      <button type="button" class="btn" data-act="mcp-choose">Cambiar carpeta</button>
    </div>
    <details class="usage"><summary>Cómo conectar un agente</summary>
      <p class="hint">Con Node instalado y una copia del repositorio de Entropía en el ordenador, añade el servidor a tu agente. En Claude Code:</p>
      <pre class="code">${esc(cmd)}</pre>
      <p class="hint">Herramientas: resumen, listar_proyectos, leer_progreso, registrar_logro, crear_hito, actualizar_hito y pendientes.</p>
    </details>
  </div>`;
}

// ——— GitHub ———
let gh = loadGithub();
ui.ghCfg = undefined; // /auth/config del servidor: ¿hay botón de GitHub y cómo se llama la app?

/** Renueva el token del botón «Conectar con GitHub» si caduca. Sin servidor o sin renovación, no hace nada. */
let ghRefreshing = null;
async function ensureGithub() {
  if (!needsRefresh(gh) || !serverUrl()) return;
  ghRefreshing ||= (async () => {
    try {
      gh = connectedGithub(gh, { ...(await githubRefresh(serverUrl(), gh.refresh)), login: gh.login });
    } catch (err) {
      if (err.status !== 401) return; // sin red o servidor caído: se intenta con el que hay
      gh = { ...disconnectedGithub(gh), error: 'La conexión con GitHub ha caducado. Vuelve a conectar en Ajustes.' };
    } finally { saveGithub(gh); ghRefreshing = null; }
  })();
  await ghRefreshing;
}

function loadGhCfg() {
  const server = serverUrl();
  if (!server || ui.ghCfg !== undefined) return;
  ui.ghCfg = null;
  authConfig(server).then((c) => { ui.ghCfg = c; }, () => { ui.ghCfg = { methods: {} }; })
    .finally(() => { if (ui.sheet?.type === 'settings') renderSheet(); });
}
const ghButton = () => !!(serverUrl() && ui.ghCfg?.methods?.github);

async function connectGithub() {
  const server = serverUrl();
  if (!server) { toast('No hay servidor configurado.'); return; }
  ui.ghConnecting = true; renderSheet();
  try { location.href = (await githubConnect(server, appBack())).url; } catch (err) { ui.ghConnecting = false; renderSheet(); toast(err.message); }
}

/** Vuelta de GitHub: ?github=… (canjear), ?github_error=… o ?installation_id=… (repos elegidos). */
async function handleGithubReturn() {
  const ret = readGithubReturn(location.href);
  if (!ret) return;
  history.replaceState(null, '', ret.clean);
  if (ret.error) { toast(ret.error); return; }
  if (ret.installed && !ret.ticket) {
    toast('Repos actualizados en GitHub.');
    if (gh.token) { repoCache = { at: null, who: '', list: [] }; saveRepoCache(repoCache); runRepos({ quiet: false }); }
    return;
  }
  const server = serverUrl();
  if (!server) return;
  try {
    const t = await githubTicket(server, ret.ticket);
    gh = connectedGithub(gh, t);
    saveGithub(gh);
    repoCache = { at: null, who: '', list: [] }; saveRepoCache(repoCache);
    // Una GitHub App sin instalar no ve ningún repo: se manda a elegirlos y GitHub vuelve aquí.
    if (gh.refresh) {
      if (!ui.ghCfg) { try { ui.ghCfg = await authConfig(server); } catch { /* sin nombre de app */ } }
      const slug = ui.ghCfg?.githubApp;
      if (slug && (await countInstallations(gh.token)) === 0) { toast('Ahora elige qué repos ve Entropía.'); location.href = installUrl(slug); return; }
    }
    toast(`GitHub conectado${gh.login ? ` como @${gh.login}` : ''}.`);
    render();
    runGithubSync({ quiet: true });
  } catch (err) { toast(err.message); }
}

function maybeGithub() {
  if (!navigator.onLine || !state.settings.onboarded || !githubProjects(state).length) return;
  if (gh.at && Date.now() - new Date(gh.at).getTime() < 3 * 3600e3) return;
  runGithubSync();
}

async function runGithubSync({ quiet = true } = {}) {
  if (ui.ghBusy) return;
  if (!githubProjects(state).length) { if (!quiet) toast('Ningún proyecto tiene enlazado un repositorio de GitHub.'); return; }
  if (!navigator.onLine) { if (!quiet) toast('Sin conexión.'); return; }
  ui.ghBusy = true;
  if (!quiet) { render(); if (ui.sheet?.type === 'settings') renderSheet(); }
  let note = null;
  try {
    await ensureGithub();
    const r = await syncGithub(state, gh, { today });
    const err = r.errors[0];
    gh = { ...r.gh, at: new Date().toISOString(), error: err ? (err.project ? `«${err.project.name}»: ${err.error}` : err.error) : null };
    saveGithub(gh);
    if (r.state !== state) commit(r.state);
    if (r.added) note = `${r.added} ${r.added === 1 ? 'logro nuevo' : 'logros nuevos'} desde GitHub.`;
    else if (!quiet) note = gh.error || 'GitHub: nada nuevo.';
  } finally {
    ui.ghBusy = false;
    const typing = document.activeElement?.matches?.('textarea, input');
    if (!typing) render();
    if (ui.sheet?.type === 'settings') renderSheet();
    if (note) toast(note);
  }
}

function githubSection() {
  const list = githubProjects(state);
  const rows = list.length
    ? `<ul class="backup-sum">${list.map(({ project, repo }) => `<li>${esc(project.name)} · <span class="mono">${esc(repo)}</span></li>`).join('')}</ul>`
    : '<p class="hint">Ningún proyecto tiene enlazado un repositorio de GitHub. Añádelo desde Proyectos › Repositorios o al editar el proyecto.</p>';
  loadGhCfg();
  const manual = `<form data-form="gh-token" class="stack">
        <input name="token" type="password" class="input" autocomplete="off" placeholder="Token de GitHub" aria-label="Token de GitHub">
        <button type="submit" class="btn ghost block">Guardar token</button>
      </form>
      <p class="hint">Crea un token «fine-grained» de solo lectura con «All repositories» y permisos Contents, Pull requests, Issues y Actions. Se guarda solo en este dispositivo y no va en la copia.</p>`;
  const slug = ui.ghCfg?.githubApp || '';
  let token;
  if (gh.token && gh.via === 'app') {
    token = `<div class="setting"><div><div style="font-weight:600">Conectado${gh.login ? ` como @${esc(gh.login)}` : ''}</div><div class="hint">Solo lectura. Entropía ve los repos que elegiste en GitHub.</div></div>
        <button type="button" class="btn ghost sm" data-act="gh-token-clear">Desconectar</button></div>
      <a class="btn ghost block" href="${esc(installUrl(slug))}" rel="noopener">Elegir qué repos ve Entropía</a>`;
  } else if (gh.token) {
    token = `<div class="setting"><div><div style="font-weight:600">Token guardado</div><div class="hint">${gh.login ? `Solo tus commits (${esc(gh.login)}).` : 'Se comprobará en la próxima sincronización.'}</div></div>
        <button type="button" class="btn ghost sm" data-act="gh-token-clear">Quitar</button></div>
      ${ghButton() ? '<p class="hint">Puedes cambiarlo por el botón «Conectar con GitHub»: quita el token y aparecerá.</p>' : ''}`;
  } else if (ghButton()) {
    token = `<button type="button" class="btn block" data-act="gh-connect" ${ui.ghConnecting ? 'disabled' : ''}>${ui.ghConnecting ? 'Abriendo GitHub…' : 'Conectar con GitHub'}</button>
      <p class="hint">Se abre GitHub, eliges qué repos compartir (también privados) y vuelves aquí ya conectado. Solo lectura.</p>
      <details><summary class="hint">Usar un token a mano</summary>${manual}</details>`;
  } else {
    token = `${manual}<p class="hint">Sin token solo ve repositorios públicos y cuenta los commits de todos.</p>`;
  }
  return `
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">GitHub</h3>
    <p class="hint">Trae los commits y los PR fusionados de los repositorios de tus proyectos y los apunta como logros: uno por PR y uno por día con commits. Se mira sola cada pocas horas al abrir la app.</p>
    ${rows}
    ${token}
    ${gh.at ? `<p class="hint">Última vez: ${timeAgo(gh.at)}${gh.error ? ` · ${esc(gh.error)}` : ''}.</p>` : ''}
    <button type="button" class="btn block" data-act="gh-sync" ${ui.ghBusy || !list.length ? 'disabled' : ''}>${ui.ghBusy ? 'Trayendo…' : 'Traer actividad ahora'}</button>
    ${githubHistory()}
  </div>`;
}

/** Historial completo: primero se mira en qué años hay actividad y luego se traen los elegidos. */
function githubHistory() {
  const imported = Object.entries(state.activity?.github || {});
  const total = imported.reduce((n, [, d]) => n + Object.values(d).reduce((a, b) => a + b, 0), 0);
  const linked = projectRepos(state);
  const loose = unlinkedRepos(state, linked).slice(0, 8);
  const scan = ui.ghScan;
  let body;
  if (!gh.token) body = '<p class="hint">Para traer el historial hace falta conectar GitHub (arriba). GitHub no deja consultarlo sin eso.</p>';
  else if (scan === 'busy') body = '<p class="hint">Mirando en qué años tienes actividad…</p>';
  else if (scan?.years) {
    body = scan.years.length ? `
      <p class="hint">${scan.login ? `Cuenta ${esc(scan.login)}. ` : ''}Hay actividad en ${scan.years.length === 1 ? 'este año' : 'estos años'}. Marca los que quieras traer.</p>
      <div class="year-pick" data-years>${scan.years.map((y, i) => `
        <label><input type="checkbox" name="gh-year" value="${y.year}" ${i < 2 ? 'checked' : ''}><span>${y.year}${y.year === fromKey(today).getFullYear() ? ' (este año)' : ''}</span>
        <span>${y.commits} commits${y.private ? ` · ${y.private} en privados que el token no ve` : ''}</span></label>`).join('')}</div>
      <button type="button" class="btn primary block" data-act="gh-import" ${ui.ghImport ? 'disabled' : ''}>${ui.ghImport ? esc(ui.ghImport) : 'Traer los años marcados'}</button>`
      : '<p class="hint">GitHub no muestra actividad en esta cuenta.</p>';
  } else {
    body = `<button type="button" class="btn block" data-act="gh-scan">Buscar años con actividad</button>
      ${typeof scan === 'string' ? `<p class="hint" style="color:#FF8A75">${esc(scan)}</p>` : ''}`;
  }
  return `
    <h3 class="section-title" style="margin-top:12px">Historial de GitHub</h3>
    <p class="hint">Trae cuántos commits hiciste cada día, en todos tus repositorios, de los años que elijas. Va al registro: se ve en el mapa (modo Actividad) y en los carriles de cada proyecto, y cumple las tareas que se marcan solas con GitHub.</p>
    ${total ? `<p class="hint">Ya tienes ${total} commits de ${imported.length} ${imported.length === 1 ? 'repositorio' : 'repositorios'}.</p>` : ''}
    ${body}
    ${loose.length ? `<p class="hint">Repositorios sin proyecto: puedes crear uno para cada uno y verlos en Proyectos.</p>
      <ul class="backup-sum">${loose.map((r) => `<li><span class="mono">${esc(r.repo)}</span> · ${r.commits} commits · <button type="button" class="link-btn" data-act="gh-new-project" data-repo="${esc(r.repo)}">Crear proyecto</button></li>`).join('')}</ul>` : ''}`;
}

async function runGithubScan() {
  ui.ghScan = 'busy';
  renderSheet();
  try {
    await ensureGithub();
    ui.ghScan = await scanYears({ token: gh.token });
  } catch (err) {
    ui.ghScan = err.message || 'No se pudo hablar con GitHub.';
  }
  if (ui.sheet?.type === 'settings') renderSheet();
}

async function runGithubImport() {
  const years = [...document.querySelectorAll('[data-years] input[name=gh-year]:checked')].map((i) => Number(i.value)).sort((a, b) => b - a);
  if (!years.length) { toast('Marca al menos un año.'); return; }
  let note;
  try {
    await ensureGithub();
    const r = await importHistory(state, years, { token: gh.token, onYear: (y) => { ui.ghImport = `Trayendo ${y}…`; if (ui.sheet?.type === 'settings') renderSheet(); } });
    if (r.state !== state) commit(r.state);
    const n = Object.values(r.repos).reduce((a, b) => a + b, 0);
    const nr = Object.keys(r.repos).length;
    note = n ? `${n} ${n === 1 ? 'commit' : 'commits'} de ${nr} ${nr === 1 ? 'repositorio' : 'repositorios'} en ${r.days} ${r.days === 1 ? 'día' : 'días'}.` : 'No había commits en esos años.';
  } catch (err) {
    note = err.message || 'No se pudo traer el historial.';
  } finally {
    ui.ghImport = null;
    if (ui.sheet?.type === 'settings') renderSheet();
    toast(note);
  }
}

// ——— Repositorios (pestaña de Proyectos) ———
let repoCache = loadRepoCache();
const repoWho = () => (gh.token ? `t:${gh.login || ''}` : `u:${ghWho()}`);
const LANG_COLORS = {
  JavaScript: '#F1E05A', TypeScript: '#3178C6', Python: '#3572A5', HTML: '#E34C26', CSS: '#663399', Shell: '#89E051', Go: '#00ADD8',
  Rust: '#DEA584', Java: '#B07219', Kotlin: '#A97BFF', Swift: '#F05138', 'C#': '#178600', 'C++': '#F34B7D', C: '#555555', Ruby: '#701516',
  PHP: '#4F5D95', Dart: '#00B4AB', Vue: '#41B883', Svelte: '#FF3E00', Astro: '#FF5A03', 'Jupyter Notebook': '#DA5B0B', Lua: '#000080', SCSS: '#C6538C',
};
const langColor = (l) => LANG_COLORS[l] || 'var(--dim)';
const repoHref = (full) => `#repo/${full.split('/').map(encodeURIComponent).join('/')}`;
const repoFromRoute = () => decodeURIComponent(location.hash.replace(/^#\/?repo\//, '')).replace(/[^\w./-]/g, '');

function projectsSeg(cur) {
  const a = (id, label) => `<a href="#${id}" ${cur === id ? 'aria-current="page"' : ''}>${label}</a>`;
  return `<div class="seg pseg" role="navigation" aria-label="Vista de Proyectos">${a('proyectos', 'Proyectos')}${a('repos', 'Repositorios')}</div>`;
}

/** Commits por día que la app ya tiene de un repo (registro + panel). */
function repoDays(full) {
  const key = full.toLowerCase();
  const out = {};
  for (const [r, days] of Object.entries(state.activity?.github || {})) if (r.toLowerCase() === key) Object.assign(out, days);
  const pc = (panelCache.github?.repos || []).find((r) => r.full?.toLowerCase() === key);
  for (const [d, n] of Object.entries(pc?.days || {})) out[d] = Math.max(out[d] || 0, n);
  return out;
}

/** Barras de commits por semana de las últimas 12 semanas. */
function repoSpark(full) {
  const days = repoDays(full);
  const start = addDays(mondayOf(today), -7 * 11);
  const weeks = Array.from({ length: 12 }, (_, w) => {
    let n = 0;
    for (let i = 0; i < 7; i++) n += days[addDays(start, w * 7 + i)] || 0;
    return n;
  });
  const max = Math.max(...weeks);
  if (!max) return '';
  return `<span class="spark" style="${paletteVars(lanePal('github'))}" aria-label="${weeks.reduce((a, b) => a + b, 0)} commits en 12 semanas" role="img">${weeks.map((n) => `<i class="l${n ? Math.min(4, 1 + Math.floor((n / max) * 3.99)) : 0}" style="height:${n ? 4 + Math.round((n / max) * 14) : 3}px"></i>`).join('')}</span>`;
}

const lockIcon = '<svg class="lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="Privado"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

function repoRow(r, selecting) {
  const projs = projectsWithRepo(state, r.full).filter((p) => !p.archived);
  const meta = [r.language ? `<span class="lang"><i style="background:${langColor(r.language)}"></i>${esc(r.language)}</span>` : '', r.fork ? 'fork' : '', r.archived ? 'archivado' : '', r.pushed ? esc(relTime(r.pushed)) : ''].filter(Boolean).join(' · ');
  const search = esc(`${r.full} ${r.desc} ${r.language || ''} ${(r.topics || []).join(' ')}`.toLowerCase());
  const head = `<span class="repo-name"><span class="mono">${esc(r.owner !== ghWho() && r.owner !== gh.login ? r.full : r.name)}</span>${r.private ? lockIcon : ''}</span>${repoSpark(r.full)}`;
  const desc = r.desc ? `<span class="repo-desc">${esc(r.desc)}</span>` : '';
  if (selecting) {
    const on = ui.repoSel.has(r.full);
    return `<label class="card repo-row picking" data-search="${search}">
      <input type="checkbox" data-act="repo-pick" data-repo="${esc(r.full)}" ${on ? 'checked' : ''} ${projs.length ? 'aria-describedby="rp-has"' : ''}>
      <span class="repo-body"><span class="repo-top">${head}</span>${desc}<span class="repo-meta small muted">${meta}${projs.length ? ` · en ${esc(projs.map((p) => p.name).join(', '))}` : ''}</span></span>
    </label>`;
  }
  const right = projs.length
    ? `<span class="tags">${projs.map((p) => `<span class="tag pchip"><span class="dot" style="background:${paletteOf(goalById(p.goalId)).steps[4]}" aria-hidden="true"></span>${esc(p.name)}</span>`).join('')}</span>`
    : `<button type="button" class="link-btn" data-act="repo-add" data-repo="${esc(r.full)}">+ Añadir a proyecto</button>`;
  return `<div class="card repo-row" data-search="${search}">
    <a class="repo-body" href="${repoHref(r.full)}"><span class="repo-top">${head}</span>${desc}</a>
    <div class="repo-foot"><span class="small muted">${meta}</span>${right}</div>
  </div>`;
}

function viewRepos() {
  const list = repoCache.list;
  const linked = projectRepos(state);
  const live = list.filter((r) => !r.archived);
  const groups = {
    todos: live,
    proyecto: live.filter((r) => linked.has(r.full.toLowerCase())),
    sin: live.filter((r) => !linked.has(r.full.toLowerCase())),
    archivados: list.filter((r) => r.archived),
  };
  const f = groups[ui.repoFilter] ? ui.repoFilter : 'todos';
  const shown = groups[f];
  const selecting = !!ui.repoSel;
  const chip = (id, label) => `<button type="button" class="chip" data-act="repo-filter" data-f="${id}" aria-pressed="${f === id}">${label}${groups[id].length ? ` ${groups[id].length}` : ''}</button>`;
  const priv = list.filter((r) => r.private).length;
  let body;
  if (!ghReady()) {
    body = `<div class="card empty stack"><p>Aquí verás todos tus repositorios de GitHub y podrás llevarlos a tus proyectos.</p>
      <p class="hint">Guarda un token de GitHub en Ajustes para ver también los privados, o escribe tu usuario en la tarjeta de GitHub del Panel para ver los públicos.</p>
      <button type="button" class="btn primary" data-act="settings">Abrir Ajustes</button></div>`;
  } else if (!list.length) {
    body = ui.reposBusy ? '<p class="hint">Leyendo tus repositorios de GitHub…</p>'
      : ui.reposError ? `<div class="card empty stack"><p>${esc(ui.reposError)}</p><button type="button" class="btn" data-act="repos-reload">Probar otra vez</button></div>`
        : '<p class="hint">Esta cuenta no tiene repositorios.</p>';
  } else {
    body = `
      <p class="small muted">${esc(gh.login || ghWho() || 'Tu cuenta')} · ${list.length} ${list.length === 1 ? 'repo' : 'repos'}${priv ? `, ${priv} ${priv === 1 ? 'privado' : 'privados'}` : gh.token ? '' : ' (sin token solo se ven los públicos)'}${repoCache.at ? ` · leído ${esc(relTime(repoCache.at))}` : ''}${ui.reposError ? ` · <span style="color:#FF8A75">${esc(ui.reposError)}</span>` : ''}</p>
      <div class="search-box">${icons.search || ''}<input type="search" class="input" data-repo-search placeholder="Buscar repositorio" aria-label="Buscar repositorio" value="${esc(ui.repoQuery || '')}" autocomplete="off"></div>
      <div class="chips">${chip('todos', 'Todos')}${chip('proyecto', 'En proyecto')}${chip('sin', 'Sin proyecto')}${groups.archivados.length ? chip('archivados', 'Archivados') : ''}</div>
      ${selecting ? '<p class="hint" id="rp-has">Marca los repos que quieras llevar a proyectos.</p>' : ''}
      <div class="repo-list">${shown.map((r) => repoRow(r, selecting)).join('') || '<p class="hint">Nada por aquí.</p>'}</div>
      <p class="hint" data-repo-none hidden>Ningún repo coincide con la búsqueda.</p>`;
  }
  const n = selecting ? ui.repoSel.size : 0;
  const bar = selecting ? `
    <div class="sel-bar" role="region" aria-label="Repos elegidos">
      <div class="small"><b>${n ? `${n} ${n === 1 ? 'repo elegido' : 'repos elegidos'}` : 'Elige uno o varios repos'}.</b>${n ? ' <span class="muted">Se crea un proyecto con el nombre de cada uno y se trae su historial.</span>' : ''}</div>
      <div class="row-gap">
        <button type="button" class="btn primary sm" data-act="repo-add-sel" data-where="new" ${n ? '' : 'disabled'}>${n > 1 ? `Crear ${n} proyectos` : 'Crear proyecto'}</button>
        <button type="button" class="btn sm" data-act="repo-add-sel" data-where="existing" ${n && (state.projects || []).some((p) => !p.archived) ? '' : 'disabled'}>Añadir a uno…</button>
        <button type="button" class="btn ghost sm" data-act="repo-select">Cancelar</button>
      </div>
    </div>` : '';
  return `
  <main class="screen repos ${selecting ? 'with-bar' : ''}">
    <header class="head">
      <div><div class="kicker">Tu cuenta de GitHub</div><h1>Proyectos</h1></div>
      <div class="head-actions">
        ${list.length && !selecting ? '<button type="button" class="btn sm" data-act="repo-select">Elegir</button>' : ''}
        ${ghReady() ? `<button type="button" class="icon-btn" data-act="repos-reload" aria-label="Volver a leer de GitHub" ${ui.reposBusy ? 'disabled' : ''}>${icons.refresh}</button>` : ''}
      </div>
    </header>
    ${projectsSeg('repos')}
    ${body}
  </main>
  ${bar}
  ${nav('repos')}`;
}

function maybeRepos() {
  if (route() !== 'repos' || !navigator.onLine || !ghReady() || ui.reposBusy) return;
  const stale = !repoCache.at || Date.now() - Date.parse(repoCache.at) > 3600e3 || repoCache.who !== repoWho();
  if (stale && !ui.reposTried) runRepos();
}

async function runRepos({ quiet = true } = {}) {
  if (ui.reposBusy || !ghReady()) return;
  if (!navigator.onLine) { if (!quiet) toast('Sin conexión.'); return; }
  ui.reposBusy = true;
  ui.reposTried = true;
  render();
  try {
    await ensureGithub();
    if (gh.token && !gh.login) { gh = { ...gh, login: await whoAmI(gh.token) }; saveGithub(gh); }
    const list = await listRepos({ token: gh.token, user: ghWho() });
    repoCache = { at: new Date().toISOString(), who: repoWho(), list };
    saveRepoCache(repoCache);
    ui.reposError = null;
  } catch (err) {
    ui.reposError = err.message || 'No se pudo hablar con GitHub.';
  } finally {
    ui.reposBusy = false;
    const typing = document.activeElement?.matches?.('textarea, input:not([type=checkbox])');
    if (!typing && (route() === 'repos' || route() === 'repo')) render();
  }
}

// ——— Detalle de un repo ———
function repoYearGrid(full, d) {
  const pal = lanePal('github');
  let days = repoDays(full);
  let mine = true;
  if (!Object.keys(days).length && d?.weeks) {
    mine = false;
    days = {};
    for (const w of d.weeks) w.days.forEach((n, i) => { if (n) days[toKey(new Date((w.week + i * 86400) * 1000))] = n; });
  }
  const from = addDays(mondayOf(today), -7 * 52);
  const end = addDays(mondayOf(today), 6);
  const vals = [];
  for (let k = from; k <= today; k = addDays(k, 1)) vals.push(days[k] || 0);
  const total = vals.reduce((a, b) => a + b, 0);
  const active = vals.filter(Boolean).length;
  const lv = leveler(vals);
  let cells = '';
  for (let k = from; k <= end; k = addDays(k, 1)) cells += k > today ? '<i class="future"></i>' : `<i class="l${lv(days[k] || 0)}"></i>`;
  if (!total && !d?.weeks) return d ? '<p class="hint">GitHub está calculando los commits de este repo. Vuelve en un momento.</p>' : '';
  return `<div class="card mini stack" style="${paletteVars(pal)}">
    <div class="row-between small"><b>Último año</b><span class="muted">${total} commits en ${active} días${mine ? '' : ' · de todos'}</span></div>
    <div class="lane-grid year-grid" role="img" aria-label="${total} commits en el último año">${cells}</div>
  </div>`;
}

const FEED_ICON = {
  merged: ['PR', '#3E2563', '#C9A2FF'], open: ['PR', '#173A5C', '#7CC4FF'], closed: ['PR', '#2E2B28', '#A39C93'],
  release: ['v', '#5C3B10', '#FFC24A'], ok: ['✓', '#163D2A', '#7BE0A6'], ko: ['✕', '#4A1E17', '#FF8A75'], run: ['…', '#24211E', '#A39C93'], issue: ['#', '#24211E', '#A39C93'],
};
function feedRow(kind, title, meta, url) {
  const [t, bg, fg] = FEED_ICON[kind];
  const name = safeUrl(url) ? `<a href="${esc(safeUrl(url))}" target="_blank" rel="noopener">${esc(title)}</a>` : esc(title);
  return `<div class="feed-row"><span class="feed-ic" style="background:${bg};color:${fg}" aria-hidden="true">${t}</span><div class="body"><div>${name}</div><div class="small muted">${meta}</div></div></div>`;
}

function repoFeed(d, tab) {
  const when = (iso) => esc(relTime(iso));
  const prs = d.pulls.map((p) => ({ at: p.at, html: feedRow(p.state, `#${p.number} ${p.title}`, `${p.state === 'merged' ? 'fusionada' : p.state === 'open' ? (p.draft ? 'borrador' : 'abierta') : 'cerrada'} ${when(p.at)}${p.user ? ` · ${esc(p.user)}` : ''}`, p.url) }));
  const rels = d.releases.map((r) => ({ at: r.at, html: feedRow('release', `Release ${r.tag}${r.name && r.name !== r.tag ? ` · ${r.name}` : ''}`, `${when(r.at)}${r.pre ? ' · prerelease' : ''}`, r.url) }));
  const runs = d.runs.map((r) => ({ at: r.at, html: feedRow(r.status !== 'completed' ? 'run' : r.conclusion === 'success' ? 'ok' : 'ko', `${r.name}: ${r.status !== 'completed' ? 'en marcha' : r.conclusion === 'success' ? 'correcto' : r.conclusion === 'cancelled' ? 'cancelado' : 'falló'}`, `${when(r.at)}${r.branch ? ` · ${esc(r.branch)}` : ''}`, r.url) }));
  const iss = d.issues.map((i) => ({ at: i.at, html: feedRow('issue', `#${i.number} ${i.title}`, `abierta ${when(i.at)}${i.comments ? ` · ${i.comments} comentarios` : ''}`, i.url) }));
  const pick = { act: [...prs, ...rels, ...runs, ...iss], pr: prs, issues: iss, rel: rels, actions: runs }[tab] || [];
  const empty = { act: 'Sin actividad reciente.', pr: 'No hay PR.', issues: 'No hay issues abiertas.', rel: 'No hay releases.', actions: 'No hay ejecuciones de Actions (o el token no tiene permiso para verlas).' }[tab];
  const rows = pick.sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, tab === 'act' ? 12 : 30);
  return rows.length ? `<div class="feed">${rows.map((x) => x.html).join('')}</div>` : `<p class="hint">${empty}</p>`;
}

function viewRepo() {
  const full = repoFromRoute();
  const entry = ui.repoDetail?.[full.toLowerCase()];
  const d = entry?.data;
  const r = d?.repo || repoCache.list.find((x) => x.full.toLowerCase() === full.toLowerCase()) || { full, name: full.split('/')[1] || full, desc: '', topics: [] };
  const projs = projectsWithRepo(state, r.full);
  const langs = Object.entries(d?.languages || {});
  const lsum = langs.reduce((a, [, n]) => a + n, 0) || 1;
  const langBar = langs.length ? `<div class="stack" style="gap:6px">
    <div class="lang-bar" aria-hidden="true">${langs.map(([l, n]) => `<i style="width:${(n / lsum) * 100}%;background:${langColor(l)}"></i>`).join('')}</div>
    <div class="small muted row-gap">${langs.slice(0, 4).map(([l, n]) => `<span>${esc(l)} ${Math.round((n / lsum) * 100)} %</span>`).join('')}${r.created ? `<span style="margin-left:auto">desde ${esc(shortDate(toKey(new Date(r.created))))}</span>` : ''}</div></div>` : '';
  const merged = d ? d.pulls.filter((p) => p.state === 'merged').length : 0;
  const stats = d ? `<div class="kpis">${kpi(merged + (d.pulls.length >= 30 ? '+' : ''), 'PR fusionadas')}${kpi(d.pulls.filter((p) => p.state === 'open').length, 'PR abiertas')}${kpi(d.releases.length + (d.releases.length >= 20 ? '+' : ''), 'releases')}${kpi(d.issues.length + (d.issues.length >= 30 ? '+' : ''), 'issues abiertas')}${kpi(d.milestones.filter((m) => m.state === 'open').length, 'milestones')}${kpi(r.stars || 0, 'estrellas')}</div>` : '';
  const tab = ui.repoTab || 'act';
  const tabBtn = (id, label) => `<button type="button" data-act="repo-tab" data-tab="${id}" aria-pressed="${tab === id}">${label}</button>`;
  const ms = d ? d.milestones.filter((m) => m.state === 'open' || (m.closed && Date.now() - Date.parse(m.closed) < 90 * 864e5)) : [];
  const projBox = projs.length
    ? projs.map((p) => `<div class="card mini repo-proj"><span class="dot" style="background:${paletteOf(goalById(p.goalId)).steps[4]}" aria-hidden="true"></span>
        <div class="body"><div style="font-weight:600">En el proyecto ${esc(p.name)}</div><div class="small muted">${reposOf(p).length > 1 ? `Junto con ${esc(reposOf(p).filter((x) => x.toLowerCase() !== r.full.toLowerCase()).join(', '))}` : 'Su único repo'}${p.goalId && goalById(p.goalId) ? ` · ${esc(goalById(p.goalId).name)}` : ''}</div></div>
        <button type="button" class="link-btn" data-act="repo-unlink" data-repo="${esc(r.full)}" data-project="${p.id}">${ui.repoUnlink === p.id ? 'Toca otra vez' : 'Quitar'}</button></div>`).join('')
      + `<button type="button" class="link-btn" style="align-self:flex-start;padding:0" data-act="repo-add" data-repo="${esc(r.full)}">+ Añadir a otro proyecto</button>`
    : `<button type="button" class="btn primary block" data-act="repo-add" data-repo="${esc(r.full)}">Llevar a un proyecto</button>`;
  let body = '';
  if (entry?.error && !d) body = `<div class="card empty stack"><p>${esc(entry.error)}</p><button type="button" class="btn" data-act="repo-reload" data-repo="${esc(full)}">Probar otra vez</button></div>`;
  else if (!d) body = '<p class="hint">Leyendo el repo en GitHub…</p>';
  else body = `
    ${stats}
    ${repoYearGrid(r.full, d)}
    <div class="seg repo-tabs" role="group" aria-label="Qué ver">${tabBtn('act', 'Actividad')}${tabBtn('pr', 'PR')}${tabBtn('issues', 'Issues')}${tabBtn('rel', 'Releases')}${tabBtn('actions', 'Actions')}</div>
    ${repoFeed(d, tab)}
    ${ms.length ? `<h2 class="section-title">Milestones <span class="small muted" style="font-weight:400">· llegan como hitos al proyecto</span></h2>
      ${ms.map((m) => { const tot = m.open + m.done; const pct = tot ? Math.round((m.done / tot) * 100) : m.state === 'closed' ? 100 : 0; return `<div class="card mini stack" style="gap:6px">
        <div class="row-between"><span>${safeUrl(m.url) ? `<a href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener">${esc(m.title)}</a>` : esc(m.title)}</span><span class="small muted">${m.state === 'closed' ? 'cerrado' : m.due ? `vence ${esc(shortDate(toKey(new Date(m.due))))}` : 'sin fecha'}</span></div>
        <div class="ms-bar"><i style="width:${pct}%"></i></div><div class="small muted">${m.done} de ${tot} issues cerradas</div></div>`; }).join('')}` : ''}
    <p class="hint">${entry?.at ? `Leído ${esc(relTime(entry.at))}. ` : ''}Lo que traes a un proyecto se queda guardado aunque el repo cambie o se borre en GitHub.</p>`;
  return `
  <main class="screen repos">
    <a href="#repos" class="kicker" style="text-decoration:none;color:var(--amber)">‹ Repositorios</a>
    <header class="stack" style="gap:6px">
      <div class="repo-title"><h1 class="mono">${esc(r.name)}</h1>${r.private ? '<span class="tag">Privado</span>' : ''}${r.archived ? '<span class="tag">Archivado</span>' : ''}
        <button type="button" class="icon-btn sm" data-act="repo-reload" data-repo="${esc(full)}" aria-label="Volver a leer de GitHub" ${entry?.busy ? 'disabled' : ''}>${icons.refresh}</button></div>
      ${r.desc ? `<p class="muted" style="margin:0">${esc(r.desc)}</p>` : ''}
      <div class="tags">${(r.topics || []).map((t) => `<span class="tag topic">${esc(t)}</span>`).join('')}<a class="tag link-tag" href="https://github.com/${esc(r.full)}" target="_blank" rel="noopener">${icons.external}Abrir en GitHub</a></div>
    </header>
    ${projBox}
    ${langBar}
    ${body}
  </main>
  ${nav('repos')}`;
}

function maybeRepoDetail() {
  if (route() !== 'repo' || !navigator.onLine) return;
  const full = repoFromRoute();
  const e = ui.repoDetail?.[full.toLowerCase()];
  if (!e || (!e.busy && !e.error && Date.now() - Date.parse(e.at) > 30 * 60e3)) runRepoDetail(full);
}

async function runRepoDetail(full) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(full)) return;
  const key = full.toLowerCase();
  ui.repoDetail ||= {};
  const old = ui.repoDetail[key];
  if (old?.busy) return;
  ui.repoDetail[key] = { ...old, busy: true, error: null };
  try {
    await ensureGithub();
    const data = await fetchRepoDetail(full, { token: gh.token });
    ui.repoDetail[key] = { at: new Date().toISOString(), data, busy: false };
    // GitHub devuelve 202 la primera vez que se piden las estadísticas: se reintenta una vez.
    if (!data.weeks && !old?.retried) setTimeout(() => { if (route() === 'repo' && repoFromRoute().toLowerCase() === key) { ui.repoDetail[key].at = new Date(0).toISOString(); ui.repoDetail[key].retried = true; maybeRepoDetail(); } }, 4000);
  } catch (err) {
    ui.repoDetail[key] = { ...old, busy: false, error: err.message || 'No se pudo hablar con GitHub.' };
  }
  if (route() === 'repo' && repoFromRoute().toLowerCase() === key) render();
}

// ——— Hoja «Llevar a un proyecto» ———
function sheetRepoAdd({ repos, where = 'new', busy }) {
  const many = repos.length > 1;
  const active = (state.projects || []).filter((p) => !p.archived);
  const has = active.length > 0;
  const w = has ? where : 'new';
  const opt = (k, t, m) => `<label class="setting"><span><span style="display:block">${t}</span><span class="hint">${m}</span></span><input type="checkbox" name="o_${k}" ${IMPORT_DEFAULTS[k] ? 'checked' : ''}></label>`;
  const sinceOpts = [{ value: 'all', label: 'El principio' }, { value: 'year', label: 'Hace un año' }, { value: '90', label: 'Hace 3 meses' }];
  return `
  <h2 id="sheet-title">${many ? `Llevar ${repos.length} repos a proyectos` : 'Llevar a un proyecto'}</h2>
  <form data-form="repo-add" class="stack ra-form">
    <p class="small muted mono" style="margin:0">${repos.map(esc).join(' · ')}</p>
    <fieldset class="ra-where">
      <legend class="label">Dónde</legend>
      <label class="ra-opt"><input type="radio" name="where" value="new" ${w === 'new' ? 'checked' : ''}><span><b>${many ? `Crear ${repos.length} proyectos` : `Crear proyecto «${esc(repos[0].split('/')[1])}»`}</b><span class="hint">${many ? 'Uno por repo, con su nombre.' : 'Con el nombre del repo; lo puedes cambiar.'}</span></span></label>
      <div class="ra-new stack">
        ${many ? '' : `<div class="field"><label for="ra-name">Nombre</label><input id="ra-name" name="name" class="input" maxlength="60" value="${esc(repos[0].split('/')[1])}" autocomplete="off"></div>`}
        <div class="field"><div class="label">Objetivo</div>${goalSelect('ra-goal', null)}</div>
      </div>
      ${has ? `<label class="ra-opt"><input type="radio" name="where" value="existing" ${w === 'existing' ? 'checked' : ''}><span><b>Añadir a un proyecto que ya tienes</b><span class="hint">Un proyecto puede tener varios repos.</span></span></label>
      <div class="ra-existing field">${projectSelect('ra-project', '', 'Elige un proyecto')}</div>` : ''}
    </fieldset>
    <div class="field"><div class="label">Qué traer</div>
      <div class="card list">
        ${opt('commits', 'Commits por día', 'Pintan el mapa (modo Actividad) y el carril de GitHub del proyecto')}
        ${opt('prs', 'PR fusionadas como logros', 'Una por PR, con su título')}
        ${opt('releases', 'Releases como logros', '«v1.0 publicada»; las nuevas llegan solas')}
        ${opt('milestones', 'Milestones como hitos', 'Con su fecha; se cierran solos en GitHub')}
      </div>
    </div>
    <div class="field"><div class="label">Desde</div>${cselect({ id: 'ra-since', name: 'since', value: 'all', options: sinceOpts, label: 'Desde cuándo' })}</div>
    <p class="hint">${gh.token ? `Solo tus commits y tus PR${gh.login ? ` (${esc(gh.login)})` : ''}.` : 'Sin token solo se leen repos públicos.'} Repos grandes pueden tardar un poco.</p>
    <div class="actions"><button type="submit" class="btn primary block" ${busy ? 'disabled' : ''}>${busy ? esc(busy) : w === 'existing' ? 'Añadir y traer historial' : many ? `Crear ${repos.length} proyectos y traer historial` : 'Crear proyecto y traer historial'}</button></div>
  </form>`;
}

async function submitRepoAdd(f) {
  const sh = ui.sheet;
  if (!sh || sh.busy) return;
  const repos = sh.repos;
  const where = f.querySelector('input[name=where]:checked')?.value || 'new';
  const opts = Object.fromEntries(Object.keys(IMPORT_DEFAULTS).map((k) => [k, !!f.elements[`o_${k}`]?.checked]));
  const sinceSel = f.elements.since?.value || 'all';
  const since = sinceSel === 'year' ? addDays(today, -365) : sinceSel === '90' ? addDays(today, -90) : null;
  const targets = [];
  let s = state;
  if (where === 'existing') {
    const pid = f.elements.project?.value;
    if (!projectById(pid)) { toast('Elige un proyecto.'); return; }
    for (const r of repos) targets.push([r, pid]);
  } else {
    const goalId = f.elements.goal?.value || null;
    for (const r of repos) {
      const name = (repos.length === 1 && f.elements.name?.value.trim()) || r.split('/')[1] || r;
      const id = uid();
      s = upsertProject(s, { id, name: name.slice(0, 60), goalId, repos: [], archived: false, created: today });
      targets.push([r, id]);
    }
  }
  for (const [r, pid] of targets) s = linkRepo(s, pid, r, opts);
  commit(s);
  const errors = [];
  const tot = { commits: 0, wins: 0, milestones: 0 };
  await ensureGithub();
  let login = gh.login;
  if (gh.token && !login) { try { login = await whoAmI(gh.token); gh = { ...gh, login }; saveGithub(gh); } catch { /* sigue sin filtrar */ } }
  if (!gh.token) login = ghWho();
  const any = opts.commits || opts.prs || opts.releases || opts.milestones;
  for (const [i, [r, pid]] of targets.entries()) {
    if (!any || !navigator.onLine) break;
    if (ui.sheet?.type === 'repo-add') { ui.sheet = { ...ui.sheet, busy: `Trayendo ${r.split('/')[1]}${targets.length > 1 ? ` (${i + 1} de ${targets.length})` : ''}…` }; renderSheet(); }
    try {
      const out = await importRepo(state, r, pid, opts, { since, token: gh.token, login, today });
      commit(out.state);
      tot.commits += out.commits; tot.wins += out.wins; tot.milestones += out.milestones;
    } catch (err) {
      errors.push(`${r.split('/')[1]}: ${err.message || 'error'}`);
    }
  }
  ui.repoSel = null;
  if (ui.sheet?.type === 'repo-add') closeSheet();
  render();
  const what = [tot.commits && plural(tot.commits, 'commit', 'commits'), tot.wins && plural(tot.wins, 'logro', 'logros'), tot.milestones && plural(tot.milestones, 'hito', 'hitos')].filter(Boolean).join(', ');
  const head = where === 'existing' ? `${repos.length === 1 ? 'Repo añadido' : 'Repos añadidos'} a ${projectById(targets[0][1])?.name || 'tu proyecto'}` : targets.length === 1 ? `Proyecto «${projectById(targets[0][1])?.name}» creado` : `${targets.length} proyectos creados`;
  toast(`${head}${what ? `: ${what}` : ''}.${errors.length ? ` No se pudo traer ${errors.join('; ')}.` : !navigator.onLine && any ? ' Sin conexión: el historial llegará en la próxima sincronización.' : ''}`);
}

// ——— Servidor de Entropía (remoto) ———
let remote = loadRemote();
// Las sesiones de Claude Code y Codex también van al registro (sesiones por proyecto y día).
{ const s2 = withSessions(state, remote.sessions); if (s2 !== state) { state = s2; save(state); } }

async function runRemoteSync({ quiet = true } = {}) {
  if (!remoteOn(remote) || !state.settings.onboarded || ui.remoteBusy) return;
  if (!navigator.onLine) { if (!quiet) toast('Sin conexión.'); return; }
  ui.remoteBusy = true;
  if (ui.sheet?.type === 'settings') renderSheet();
  let note = null;
  try {
    const r = await syncRemote(state, remote, { changedAt: changedAt() });
    remote = r.remote;
    saveRemote(remote);
    if (r.state !== state) { state = r.state; winCache = new Map(); save(state); }
    { const s2 = withSessions(state, remote.sessions); if (s2 !== state) { state = s2; save(state); } }
    if (r.applied.length) note = `${r.applied.length} ${r.applied.length === 1 ? 'cambio' : 'cambios'} de agentes externos aplicados.`;
    if (r.failed.length) note = `${note ? `${note} ` : ''}${r.failed.length} no se pudieron aplicar.`;
    if (r.pulled === 'bajado' && !quiet) note = 'Traídos los cambios de tus otros dispositivos.';
    if (!note && !quiet) note = 'Sincronizado con el servidor.';
  } catch (err) {
    remote = { ...remote, error: err.message };
    saveRemote(remote);
    if (!quiet) note = err.message;
  } finally {
    ui.remoteBusy = false;
    const typing = document.activeElement?.matches?.('textarea, input');
    if (!typing && route() !== 'ia') render();
    if (ui.sheet && ['settings', 'sessions'].includes(ui.sheet.type) && !typing) renderSheet();
    if (note) toast(note);
  }
}

function relTime(iso) {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const min = Math.round(ms / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return timeAgo(iso);
}

function lastSessionLine(p) {
  if (!remoteOn(remote)) return '';
  const s = lastSessionByProject(remote.sessions)[p.id];
  if (!s) return '';
  return `<button type="button" class="small muted session-line" data-act="open-sessions">${s.ended ? 'Última sesión' : 'Sesión abierta'}: ${esc(TOOL_NAMES[s.tool] || s.tool)} · ${esc(relTime(s.updated))}</button>`;
}

function sessionCard(s) {
  const mins = sessionMinutes(s);
  const where = s.projectName || s.repo || (s.cwd ? s.cwd.split(/[\\/]/).pop() : 'Sin proyecto');
  const meta = [relTime(s.updated), mins ? `${mins} min` : null, s.turns ? `${s.turns} ${s.turns === 1 ? 'turno' : 'turnos'}` : null,
    s.branch ? `rama ${s.branch}` : null, s.ended ? null : 'abierta'].filter(Boolean).join(' · ');
  return `
    <article class="session">
      <div class="row-between"><strong>${esc(TOOL_NAMES[s.tool] || s.tool)} · ${esc(where)}</strong></div>
      <div class="small muted">${esc(meta)}</div>
      ${s.title ? `<div class="s-title">«${esc(s.title)}»</div>` : ''}
      ${s.last ? `<div class="s-last">${esc(s.last.length > 240 ? `${s.last.slice(0, 239)}…` : s.last)}</div>` : ''}
    </article>`;
}

function sheetSessions() {
  const msgs = remote.messages.slice(0, 10).map((m) => `
    <div class="key-row">
      <div class="body"><div class="name">${esc(m.text)}</div>
        <div class="meta">${esc(projectById(m.projectId)?.name || 'Cualquier proyecto')} · ${m.delivered ? `entregado ${esc(relTime(m.delivered))}` : 'esperando a la próxima sesión'}</div></div>
      ${m.delivered ? '' : `<button type="button" class="icon-btn sm" data-act="msg-delete" data-id="${esc(m.id)}" aria-label="Borrar mensaje">${icons.trash}</button>`}
    </div>`).join('');
  return `
  <h2 id="sheet-title">Sesiones</h2>
  <p class="hint">${ui.remoteBusy ? 'Actualizando…' : remote.at ? `Actualizado ${esc(relTime(remote.at))}.` : ''}${remote.error ? ` ${esc(remote.error)}` : ''}</p>
  <div class="stack">${remote.sessions.length ? remote.sessions.slice(0, 20).map(sessionCard).join('') : '<p class="hint">Aún no ha llegado ninguna sesión. Instala el hook en Claude Code o Codex (Ajustes → Servidor de Entropía).</p>'}</div>
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">Mensaje para la próxima sesión</h3>
    <p class="hint">Claude Code lo recibe al empezar la próxima sesión de ese proyecto (o con el siguiente mensaje que le escribas).</p>
    <form data-form="session-msg" class="stack">
      ${projectSelect('msg-project', '', 'Cualquier proyecto')}
      <textarea name="text" class="input" rows="3" maxlength="4000" placeholder="Por ejemplo: antes de seguir, revisa los tests del servidor" aria-label="Mensaje"></textarea>
      <button type="submit" class="btn primary block">Dejar mensaje</button>
    </form>
    ${msgs ? `<div>${msgs}</div>` : ''}
  </div>`;
}

function remoteSection() {
  if (signedIn()) {
    return `
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">Servidor de Entropía</h3>
    <p class="hint">Conectado con tu cuenta en <span class="mono">${esc((() => { try { return new URL(remote.url).host; } catch { return remote.url; } })())}</span>. Las claves para Claude Code, Codex y otros agentes se crean en tu cuenta.</p>
    <div class="row">
      <button type="button" class="btn" data-act="remote-sync" ${ui.remoteBusy ? 'disabled' : ''}>Sincronizar ahora</button>
      <button type="button" class="btn" data-act="account-open">Tu cuenta</button>
    </div>
  </div>`;
  }
  const on = remoteOn(remote);
  const status = ui.remoteBusy ? 'Sincronizando…'
    : remote.error ? `Último intento con error: ${remote.error}`
      : remote.at ? `Sincronizado ${relTime(remote.at)}.` : on ? 'Aún sin sincronizar.' : '';
  const base = remote.url || 'https://TU-SERVIDOR.workers.dev';
  const mcpCmd = `claude mcp add --transport http entropia ${base}/mcp --header "Authorization: Bearer TU_TOKEN"`;
  const form = `
    <form data-form="remote" class="stack">
      <input name="url" type="url" class="input" placeholder="https://entropia-servidor.….workers.dev" value="${esc(remote.url)}" aria-label="Dirección del servidor" autocomplete="off">
      <input name="token" type="password" class="input" placeholder="Token del servidor" value="${esc(remote.token)}" aria-label="Token del servidor" autocomplete="off">
      <button type="submit" class="btn ${on ? '' : 'primary'} block">${on ? 'Guardar cambios' : 'Conectar'}</button>
    </form>`;
  return `
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title">Servidor de Entropía</h3>
    <p class="hint">Tu propio servidor en internet (Cloudflare). Los agentes (Claude, Codex, ChatGPT) leen tus proyectos y apuntan logros sin que el portátil esté encendido, y ves aquí sus sesiones. Una copia de todos tus datos (también Finanzas) se guarda en ese servidor, protegida con tu token.</p>
    ${status ? `<p class="hint">${esc(status)}</p>` : ''}
    ${form}
    ${on ? `<div class="row">
      <button type="button" class="btn" data-act="remote-sync" ${ui.remoteBusy ? 'disabled' : ''}>Sincronizar ahora</button>
      <button type="button" class="btn ghost" data-act="remote-forget">Desconectar</button>
    </div>` : ''}
    <details class="usage"><summary>Cómo conectar Claude Code, Codex y otros</summary>
      <p class="hint">Agente (MCP por HTTP). En Claude Code:</p>
      <pre class="code">${esc(mcpCmd)}</pre>
      <p class="hint">En clientes que solo aceptan una dirección: <span class="mono">${esc(base)}/mcp?key=TU_TOKEN</span></p>
      <p class="hint">Sesiones y mensajes: el hook <span class="mono">server/hooks/entropia-hook.mjs</span> del repositorio. Los pasos están en server/README.md.</p>
    </details>
  </div>`;
}

// ——— Cuenta de Entropía ———
// Entrar con Google, GitHub o un código por correo. La sesión va en `remote` (url + token +
// user), así que la sincronización de siempre trabaja con la cuenta.
const CHANGE_KEY = 'entropia:cambio';
const CARD_KEY = 'entropia:tarjeta-cuenta';
const markChanged = () => { try { localStorage.setItem(CHANGE_KEY, new Date().toISOString()); } catch { /* nada */ } };
const changedAt = () => { try { return localStorage.getItem(CHANGE_KEY); } catch { return null; } };
const serverUrl = () => cleanUrl(SERVER_URL) || (remote.url || '');
const signedIn = () => !!(remote.user && remote.token);
const appBack = () => `${location.origin}${location.pathname}`;
ui.auth = { step: 'inicio', email: '', busy: false, error: '', config: null, sentAt: 0, ts: '' };
ui.acct = null; // respuesta de /auth/me
ui.acctBusy = false;
ui.newKey = null; // clave recién creada: se enseña una vez

function avatarHtml(user, size = '') {
  const st = ui.remoteBusy ? 'busy' : !navigator.onLine ? 'off' : remote.error ? (/sesión/.test(remote.error) ? 'bad' : 'off') : 'ok';
  const img = user?.avatar && /^https:\/\//.test(user.avatar) ? `<img src="${esc(user.avatar)}" alt="" referrerpolicy="no-referrer">` : esc(initialOf(user));
  return `<span class="avatar ${size}">${img}<i class="adot ${st}"></i></span>`;
}

function syncLine() {
  if (ui.remoteBusy) return 'Sincronizando…';
  if (!navigator.onLine) return 'Sin conexión: los cambios se guardan aquí y se suben al volver.';
  if (remote.error) return remote.error;
  return remote.at ? `Guardado en tu cuenta ${relTime(remote.at)}` : 'Aún sin sincronizar';
}

/** Tarjeta al final de Hoy para quien no tiene cuenta. Vuelve a los 30 días si se cierra. */
function accountCard() {
  if (signedIn() || remoteOn(remote) || !serverUrl() || ui.hoyDay !== today) return '';
  let off = 0; try { off = Number(localStorage.getItem(CARD_KEY)) || 0; } catch { /* nada */ }
  if (Date.now() - off < 30 * 864e5) return '';
  const days = markedDays(state);
  return `
    <section class="card acct-card">
      <div class="acct-card-top">
        <span class="acct-ico" aria-hidden="true">${icons.cloud}</span>
        <div><h3>Tu progreso solo está en este dispositivo</h3>
        <p class="hint">${days ? `${days} ${days === 1 ? 'día guardado' : 'días guardados'} aquí. ` : ''}Con una cuenta no se pierde si cambias de móvil y lo ves en todos tus dispositivos.</p></div>
      </div>
      <div class="row">
        <button type="button" class="btn primary sm" data-act="account-open">Crear cuenta</button>
        <button type="button" class="btn sm" data-act="account-card-off" style="flex:0 0 auto">Ahora no</button>
      </div>
    </section>`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
}

/** Primera fila de Ajustes: la cuenta, o la invitación a entrar. */
function accountSettingsRow() {
  if (signedIn()) {
    return `<button type="button" class="card acct-row" data-act="account-open">${avatarHtml(remote.user)}
      <span class="grow"><span class="block strong">${esc(remote.user.name)}</span><span class="hint">${esc(remote.user.email)} · ${esc(syncLine())}</span></span>${icons.chev}</button>`;
  }
  if (!serverUrl()) return '';
  return `<button type="button" class="card acct-row" data-act="account-open"><span class="acct-ico" aria-hidden="true">${icons.cloud}</span>
    <span class="grow"><span class="block strong">Entrar o crear cuenta</span><span class="hint">Guarda tu progreso y llévalo a todos tus dispositivos.</span></span>${icons.chev}</button>`;
}

async function loadAuthConfig() {
  const server = serverUrl();
  if (!server) { ui.auth.config = { methods: {}, error: 'No hay servidor de cuentas configurado.' }; return; }
  try { ui.auth.config = await authConfig(server); } catch (err) { ui.auth.config = { methods: {}, error: err.message }; }
  if (ui.sheet?.type === 'entrar') { renderSheet(); mountTurnstile(); }
}

let turnstileLoading = null;
function mountTurnstile() {
  const key = ui.auth.config?.turnstile;
  const box = document.getElementById('ts-box');
  if (!key || !box || box.dataset.done) return;
  box.dataset.done = '1';
  turnstileLoading ||= new Promise((ok, ko) => {
    const s = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true });
    s.onload = ok; s.onerror = ko; document.head.append(s);
  });
  turnstileLoading.then(() => window.turnstile?.render(box, { sitekey: key, theme: state.settings.theme === 'light' ? 'light' : 'dark', size: 'flexible', callback: (t) => { ui.auth.ts = t; } }))
    .catch(() => { ui.auth.error = 'No se ha podido cargar la comprobación anti-robots.'; });
}

function openSignIn() {
  ui.auth = { ...ui.auth, step: 'inicio', error: '', busy: false };
  openSheet({ type: 'entrar' });
  if (!ui.auth.config || ui.auth.config.error) loadAuthConfig(); else mountTurnstile();
}

function sheetEntrar() {
  const a = ui.auth;
  const m = a.config?.methods || {};
  const err = a.error ? `<p class="form-error" role="alert">${esc(a.error)}</p>` : '';
  if (a.step === 'codigo') {
    const wait = Math.max(0, 60 - Math.round((Date.now() - a.sentAt) / 1000));
    return `
    <h2 id="sheet-title">Mira tu correo</h2>
    <form data-form="auth-code" class="stack">
      <p class="hint big">Te hemos enviado un código de 6 cifras a <strong>${esc(a.email)}</strong>. También puedes pulsar el botón del correo.</p>
      <label for="auth-code" class="section-title">Código</label>
      <input id="auth-code" name="code" class="input code-input num" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" maxlength="7" placeholder="000000" required>
      <p class="hint">Caduca en 10 minutos. Tienes 5 intentos. ¿No llega? Mira en spam o promociones.</p>
      ${err}
      <button type="submit" class="btn primary block" ${a.busy ? 'disabled' : ''}>${a.busy ? 'Entrando…' : 'Entrar'}</button>
      <div class="row-between">
        <button type="button" class="link-btn" data-act="auth-resend" ${wait ? 'disabled' : ''}>${wait ? `Reenviar en ${wait} s` : 'Reenviar el código'}</button>
        <button type="button" class="link-btn" data-act="auth-back">Cambiar correo</button>
      </div>
    </form>`;
  }
  const loading = !a.config;
  const none = a.config && !m.email && !m.google && !m.github;
  return `
  <h2 id="sheet-title">Entrar en Entropía</h2>
  <div class="stack">
    <p class="hint big">Guarda tu progreso en tu cuenta y llévalo a todos tus dispositivos. Si es la primera vez, la cuenta se crea al entrar.</p>
    ${loading ? '<p class="hint">Cargando…</p>' : ''}
    ${a.config?.error ? `<p class="form-error" role="alert">${esc(a.config.error)}</p>` : none ? '<p class="hint">El servidor aún no tiene configurado ningún método de entrada. Se hace en server/README.md → Cuentas de usuario.</p>' : ''}
    ${m.google ? `<button type="button" class="btn block prov-btn google" data-act="auth-oauth" data-p="google" ${a.busy ? 'disabled' : ''}><span class="g" aria-hidden="true">G</span>Continuar con Google</button>` : ''}
    ${m.github ? `<button type="button" class="btn block prov-btn" data-act="auth-oauth" data-p="github" ${a.busy ? 'disabled' : ''}>${icons.github}Continuar con GitHub</button>` : ''}
    ${m.email ? `
    ${m.google || m.github ? '<div class="or"><span>o con tu correo</span></div>' : ''}
    <form data-form="auth-email" class="stack">
      <label for="auth-email" class="section-title">Correo electrónico</label>
      <input id="auth-email" name="email" type="email" class="input" autocomplete="email" inputmode="email" placeholder="tu@correo.com" value="${esc(a.email)}" required>
      <div id="ts-box"></div>
      <button type="submit" class="btn primary block" ${a.busy ? 'disabled' : ''}>${a.busy ? 'Enviando…' : 'Enviarme un código'}</button>
      <p class="hint">Sin contraseñas: te mandamos un código de 6 cifras cada vez que entras en un dispositivo nuevo.</p>
    </form>` : ''}
    ${err}
    <button type="button" class="btn ghost block" data-act="close-sheet">Seguir sin cuenta</button>
  </div>`;
}

/** Al entrar: guarda la sesión y decide qué hacer con los datos de este dispositivo. */
async function afterLogin(r, server) {
  remote = { ...remote, url: server, token: r.token, user: r.user, error: null, seen: [], at: null, baseAt: null };
  saveRemote(remote);
  ui.acct = null;
  let acc = null;
  try { acc = await accountState(remote); } catch (err) { toast(err.message); }
  const plan = firstSyncPlan(state, acc, state.settings.onboarded);
  if (plan === 'preguntar') { openSheet({ type: 'datos', account: acc, pick: 'juntar' }); render(); return; }
  closeSheet();
  if (plan === 'bajar') {
    applyState({ ...acc.state, settings: { ...acc.state.settings, onboarded: true } });
    remote = { ...remote, at: new Date().toISOString(), baseAt: acc.exportedAt };
    saveRemote(remote);
    toast(`Hola, ${r.user.name}. Tus datos ya están aquí.`);
  } else {
    toast(r.nuevo ? `Cuenta creada. Hola, ${r.user.name}.` : `Hola, ${r.user.name}.`);
  }
  render();
  if (state.settings.onboarded) runRemoteSync();
}

function sheetDatos(sh) {
  const here = markedDays(state);
  const there = markedDays(sh.account.state);
  const when = (iso) => (iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '—');
  const opt = (v, t, d) => `
    <label class="choice ${sh.pick === v ? 'on' : ''}"><input type="radio" name="pick" value="${v}" ${sh.pick === v ? 'checked' : ''} data-act="datos-pick">
      <span><strong>${t}</strong><span class="hint">${d}</span></span></label>`;
  return `
  <h2 id="sheet-title">Este dispositivo ya tiene datos</h2>
  <div class="stack">
    <p class="hint big">Tu cuenta también tiene progreso guardado. Elige con qué te quedas.</p>
    <div class="row">
      <div class="card mini"><div class="section-title">Este dispositivo</div><div class="v num">${here} ${here === 1 ? 'día' : 'días'}</div><div class="hint">Último cambio: ${esc(when(changedAt()))}</div></div>
      <div class="card mini"><div class="section-title">Tu cuenta</div><div class="v num">${there} ${there === 1 ? 'día' : 'días'}</div><div class="hint">Último cambio: ${esc(when(sh.account.exportedAt))}</div></div>
    </div>
    <div class="stack" role="radiogroup" aria-label="Qué hacer">
      ${opt('juntar', 'Juntar ambos', 'Se suman días, tareas, proyectos y notas. Si algo está en los dos, se queda lo de este dispositivo.')}
      ${opt('cuenta', 'Usar los de la cuenta', 'Lo de este dispositivo se sustituye.')}
      ${opt('dispositivo', 'Subir los de este dispositivo', 'Lo de la cuenta se sustituye.')}
    </div>
    <p class="hint">Antes guardamos una copia de este dispositivo. Puedes deshacerlo desde Ajustes → Tus datos.</p>
    <button type="button" class="btn primary block" data-act="datos-ok">Continuar</button>
  </div>`;
}

async function refreshAccount() {
  if (!signedIn() || ui.acctBusy) return;
  ui.acctBusy = true;
  try { ui.acct = await getMe(remote); remote = { ...remote, user: ui.acct.user }; saveRemote(remote); } catch (err) {
    if (err.status === 401) { remote = { ...remote, error: 'Tu sesión ha caducado. Vuelve a entrar.' }; saveRemote(remote); }
    else toast(err.message);
  } finally {
    ui.acctBusy = false;
    if (ui.sheet?.type === 'cuenta') renderSheet();
  }
}

function sheetCuenta(sh) {
  const u = remote.user;
  const me = ui.acct;
  const m = me?.methods || ui.auth.config?.methods || {};
  const linked = new Set((me?.accounts || []).map((a) => a.provider));
  const mail = (me?.accounts || []).find((a) => a.provider === 'email');
  const when = (iso) => (iso ? relTime(iso) : '—');
  const provRow = (p, label) => {
    const on = linked.has(p);
    if (!on && !m[p]) return '';
    return `<div class="setting"><span>${label}</span>${on
      ? `<button type="button" class="btn sm ghost" data-act="acct-unlink" data-p="${p}">Desvincular</button>`
      : `<button type="button" class="btn sm" data-act="acct-link" data-p="${p}">Vincular</button>`}</div>`;
  };
  const expired = /sesión/.test(remote.error || '');
  return `
  <div class="acct-head">
    ${avatarHtml(u, 'lg')}
    <div class="grow"><h2 id="sheet-title">${esc(u.name)}</h2><div class="hint">${esc(u.email)}</div></div>
  </div>
  <div class="stack">
    <div class="card sync-row"><i class="adot ${ui.remoteBusy ? 'busy' : remote.error ? 'bad' : 'ok'}" aria-hidden="true"></i><span class="grow">${esc(syncLine())}</span>
      ${expired ? '<button type="button" class="btn sm primary" data-act="account-relogin">Entrar</button>' : `<button type="button" class="btn sm" data-act="remote-sync" ${ui.remoteBusy ? 'disabled' : ''}>Sincronizar</button>`}</div>

    <form data-form="acct-name" class="row">
      <input name="name" class="input" maxlength="60" value="${esc(u.name)}" aria-label="Tu nombre">
      <button type="submit" class="btn" style="flex:0 0 auto">Guardar</button>
    </form>

    <h3 class="section-title">Formas de entrar</h3>
    <div class="card list">
      <div class="setting"><span>Correo con código</span><span class="hint">${esc(mail?.email || u.email)}</span></div>
      ${provRow('google', 'Google')}${provRow('github', 'GitHub')}
    </div>

    <h3 class="section-title">Dispositivos</h3>
    <div class="card list">${me ? me.sessions.map((s) => `
      <div class="setting"><span><span class="block">${esc(s.device)}</span><span class="hint">${s.current ? 'Este dispositivo' : `Usado ${esc(when(s.lastUsed))}`}</span></span>
        ${s.current ? '' : `<button type="button" class="btn sm ghost" data-act="acct-close-session" data-id="${esc(s.id)}">Cerrar</button>`}</div>`).join('') : '<p class="hint">Cargando…</p>'}</div>

    <h3 class="section-title">Claves para agentes</h3>
    <p class="hint">Para Claude Code, Codex u otros clientes MCP: una clave por herramienta, que puedes revocar cuando quieras.</p>
    ${ui.newKey ? `<div class="card new-key"><p class="hint">Copia la clave de «${esc(ui.newKey.name)}» ahora: no se vuelve a enseñar.</p><pre class="code">${esc(ui.newKey.key)}</pre>
      <div class="row"><button type="button" class="btn sm" data-act="acct-copy-key">Copiar</button><button type="button" class="btn sm ghost" data-act="acct-key-done">Listo</button></div>
      <p class="hint">Claude Code: <span class="mono">claude mcp add --transport http entropia ${esc(remote.url)}/mcp --header "Authorization: Bearer ${esc(ui.newKey.key)}"</span></p></div>` : ''}
    <div class="card list">${me ? me.keys.map((k) => `
      <div class="setting"><span><span class="block">${esc(k.name)}</span><span class="hint">${k.lastUsed ? `Usada ${esc(when(k.lastUsed))}` : 'Sin usar todavía'}</span></span>
        <button type="button" class="btn sm ghost" data-act="acct-drop-key" data-id="${esc(k.id)}">Revocar</button></div>`).join('') : ''}
      <form data-form="acct-key" class="row" style="padding:8px 0">
        <input name="name" class="input" maxlength="60" placeholder="Claude Code · portátil" aria-label="Nombre de la clave">
        <button type="submit" class="btn" style="flex:0 0 auto">Nueva clave</button>
      </form>
    </div>

    <div class="stack">
      <button type="button" class="btn block" data-act="settings">Ajustes</button>
      ${sh.out ? `
      <div class="card stack"><p class="hint big">¿Qué hacemos con los datos de este dispositivo?</p>
        <button type="button" class="btn block" data-act="acct-logout" data-keep="1">Dejarlos aquí</button>
        <button type="button" class="btn danger block" data-act="acct-logout" data-keep="0">Borrarlos de este dispositivo</button>
        <p class="hint">Siguen guardados en tu cuenta.</p></div>`
      : '<button type="button" class="btn block" data-act="acct-logout-ask">Cerrar sesión</button>'}
    </div>
    <div class="row-between">
      <button type="button" class="link-btn" data-act="export-json">Exportar mis datos</button>
      <button type="button" class="link-btn danger-text" data-act="acct-delete-ask">Borrar cuenta</button>
    </div>
    ${sh.del ? `
    <form data-form="acct-delete" class="card stack">
      <p class="hint big">Se borran tu cuenta y todo lo guardado en el servidor: datos, sesiones de agentes, mensajes y claves. Este dispositivo conserva su copia. Escribe tu correo para confirmar.</p>
      <input name="confirm" type="email" class="input" placeholder="${esc(u.email)}" aria-label="Tu correo" autocomplete="off">
      <button type="submit" class="btn danger block">Borrar mi cuenta</button>
    </form>` : ''}
  </div>`;
}

/** Vuelta del correo o de Google/GitHub: ?acceso=…, ?acceso_error=… o ?vinculado=… */
async function handleAuthReturn() {
  const ret = readReturn(location.href);
  if (!ret) return;
  history.replaceState(null, '', ret.clean);
  if (ret.error) { toast(ret.error); return; }
  if (ret.linked) { toast(`${PROVIDER_LABELS[ret.linked] || ret.linked} vinculado a tu cuenta.`); if (signedIn()) { openSheet({ type: 'cuenta' }); refreshAccount(); } return; }
  const server = serverUrl();
  if (!server) { toast('No hay servidor de cuentas configurado.'); return; }
  toast('Entrando…');
  try { await afterLogin(await redeemTicket(server, { ticket: ret.ticket, device: deviceLabel() }), server); } catch (err) { toast(err.message); }
}

const accountActions = {
  'account-open': () => (signedIn() ? (openSheet({ type: 'cuenta' }), refreshAccount()) : openSignIn()),
  'account-relogin': () => openSignIn(),
  'account-card-off': () => { try { localStorage.setItem(CARD_KEY, String(Date.now())); } catch { /* nada */ } render(); },
  'auth-back': () => { ui.auth = { ...ui.auth, step: 'inicio', error: '' }; renderSheet(); mountTurnstile(); },
  'auth-resend': async () => {
    ui.auth = { ...ui.auth, busy: true, error: '' }; renderSheet();
    try { await startEmail(serverUrl(), { email: ui.auth.email, back: appBack(), turnstile: ui.auth.ts }); ui.auth.sentAt = Date.now(); toast('Código reenviado.'); } catch (err) { ui.auth.error = err.message; }
    ui.auth.busy = false; renderSheet();
  },
  'auth-oauth': async (el) => {
    ui.auth = { ...ui.auth, busy: true, error: '' }; renderSheet();
    try { location.href = (await oauthStart(serverUrl(), { provider: el.dataset.p, back: appBack() })).url; } catch (err) { ui.auth = { ...ui.auth, busy: false, error: err.message }; renderSheet(); }
  },
  'datos-pick': (el) => { ui.sheet = { ...ui.sheet, pick: el.value }; renderSheet(); },
  'datos-ok': () => {
    const sh = ui.sheet;
    try { localStorage.setItem(UNDO_KEY, JSON.stringify(state)); } catch { /* sin espacio */ }
    const acc = sh.account.state;
    const next = sh.pick === 'cuenta' ? { ...acc, settings: { ...acc.settings, onboarded: true } } : sh.pick === 'juntar' ? mergeStates(state, acc) : state;
    closeSheet();
    if (next !== state) applyState(next);
    // A partir de aquí manda este dispositivo: la siguiente sincronización sube lo elegido.
    remote = { ...remote, at: new Date().toISOString(), baseAt: new Date().toISOString() };
    saveRemote(remote);
    markChanged();
    toast(sh.pick === 'cuenta' ? 'Listo: usas los datos de tu cuenta.' : sh.pick === 'juntar' ? 'Listo: datos juntados.' : 'Listo: se suben los de este dispositivo.');
    runRemoteSync();
  },
  'acct-link': async (el) => {
    try { location.href = (await oauthStart(remote.url, { provider: el.dataset.p, back: appBack(), token: remote.token })).url; } catch (err) { toast(err.message); }
  },
  'acct-unlink': async (el) => { try { await unlink(remote, el.dataset.p); toast('Desvinculado.'); refreshAccount(); } catch (err) { toast(err.message); } },
  'acct-close-session': async (el) => { try { await closeSession(remote, el.dataset.id); refreshAccount(); } catch (err) { toast(err.message); } },
  'acct-drop-key': async (el) => { try { await dropKey(remote, el.dataset.id); toast('Clave revocada.'); refreshAccount(); } catch (err) { toast(err.message); } },
  'acct-copy-key': async () => { try { await navigator.clipboard.writeText(ui.newKey.key); toast('Copiada.'); } catch { toast('No se ha podido copiar: selecciónala a mano.'); } },
  'acct-key-done': () => { ui.newKey = null; renderSheet(); },
  'acct-logout-ask': () => { ui.sheet = { ...ui.sheet, out: true }; renderSheet(); },
  'acct-delete-ask': () => { ui.sheet = { ...ui.sheet, del: !ui.sheet.del }; renderSheet(); },
  'acct-logout': async (el) => {
    try { await logout(remote); } catch { /* la sesión se olvida igual en este dispositivo */ }
    const keep = el.dataset.keep === '1';
    remote = { ...loadRemote({ getItem: () => null }) };
    saveRemote(remote);
    ui.acct = null;
    closeSheet();
    if (!keep) { clear(); state = emptyState(); ui.onb.step = 0; }
    render();
    toast(keep ? 'Sesión cerrada. Tus datos siguen en este dispositivo.' : 'Sesión cerrada y datos borrados de este dispositivo.');
  },
};

const accountForms = {
  'auth-email': async (f) => {
    const email = f.elements.email.value.trim();
    if (ui.auth.config?.turnstile && !ui.auth.ts) { ui.auth.error = 'Espera a que termine la comprobación anti-robots.'; renderSheet(); mountTurnstile(); return; }
    ui.auth = { ...ui.auth, email, busy: true, error: '' }; renderSheet();
    try {
      await startEmail(serverUrl(), { email, back: appBack(), turnstile: ui.auth.ts });
      ui.auth = { ...ui.auth, step: 'codigo', sentAt: Date.now(), busy: false };
      renderSheet();
      setTimeout(() => { if (ui.sheet?.type === 'entrar' && ui.auth.step === 'codigo') renderSheet(); }, 61e3);
    } catch (err) {
      ui.auth = { ...ui.auth, busy: false, error: err.message, ts: '' }; renderSheet(); mountTurnstile();
    }
  },
  'auth-code': async (f) => {
    const code = f.elements.code.value.replace(/\D/g, '');
    if (code.length !== 6) { ui.auth.error = 'Escribe las 6 cifras.'; renderSheet(); return; }
    ui.auth = { ...ui.auth, busy: true, error: '' }; renderSheet();
    const server = serverUrl();
    try { await afterLogin(await verifyEmail(server, { email: ui.auth.email, code, device: deviceLabel() }), server); ui.auth.busy = false; } catch (err) {
      ui.auth = { ...ui.auth, busy: false, error: err.message }; renderSheet();
      document.getElementById('auth-code')?.focus();
    }
  },
  'acct-name': async (f) => {
    try { const r = await renameMe(remote, f.elements.name.value); remote = { ...remote, user: r.user }; saveRemote(remote); toast('Nombre guardado.'); renderSheet(); render(); } catch (err) { toast(err.message); }
  },
  'acct-key': async (f) => {
    try { ui.newKey = await newKey(remote, f.elements.name.value.trim() || deviceLabel()); refreshAccount(); } catch (err) { toast(err.message); }
  },
  'acct-delete': async (f) => {
    try {
      await deleteAccount(remote, f.elements.confirm.value);
      remote = { ...loadRemote({ getItem: () => null }) };
      saveRemote(remote);
      closeSheet(); render();
      toast('Cuenta borrada. Este dispositivo conserva sus datos.');
    } catch (err) { toast(err.message); }
  },
};

// ——— Panel ———
// Tarjetas con lo que pasa fuera de la app; al pulsar una se abre su dashboard (#panel/<id>).
let panelCache = loadPanelCache();

const panelSec = () => {
  const m = location.hash.match(/^#\/?panel\/([a-z]+)/);
  return m && CARDS.includes(m[1]) ? m[1] : null;
};

function ghWho() { return gh.login || panelCache.ghUser || ''; }
const ghReady = () => !!(gh.token || ghWho());

async function runPanelGithub({ quiet = true } = {}) {
  if (ui.panelGhBusy || !ghReady()) return;
  if (!navigator.onLine) { if (!quiet) toast('Sin conexión.'); return; }
  ui.panelGhBusy = true;
  if (!quiet) render();
  try {
    await ensureGithub();
    if (gh.token && !gh.login) {
      try { gh = { ...gh, login: await whoAmI(gh.token) }; saveGithub(gh); } catch { /* lo dirá la consulta */ }
    }
    const repos = await fetchRecentRepos({ token: gh.token, login: gh.login, user: panelCache.ghUser });
    panelCache = { ...panelCache, github: { at: new Date().toISOString(), error: null, repos, who: ghWho() } };
  } catch (err) {
    panelCache = { ...panelCache, github: { ...panelCache.github, at: new Date().toISOString(), error: err.message || 'No se pudo hablar con GitHub.' } };
    if (!quiet) toast(panelCache.github.error);
  } finally {
    ui.panelGhBusy = false;
    savePanelCache(panelCache);
    if (route() === 'panel' && !document.activeElement?.matches?.('input, textarea')) render();
  }
}

async function runPanelNews({ quiet = true } = {}) {
  const cfg = panelConfig(state.settings).news;
  if (ui.panelNewsBusy || !cfg.topics.length || !Object.values(cfg.sources).some(Boolean)) return;
  if (!navigator.onLine) { if (!quiet) toast('Sin conexión.'); return; }
  ui.panelNewsBusy = true;
  if (!quiet) render();
  try {
    const items = await fetchNews(cfg);
    panelCache = { ...panelCache, news: { at: new Date().toISOString(), error: null, items, key: newsKey(cfg) } };
  } catch (err) {
    panelCache = { ...panelCache, news: { ...panelCache.news, at: new Date().toISOString(), error: err.message } };
    if (!quiet) toast(err.message);
  } finally {
    ui.panelNewsBusy = false;
    savePanelCache(panelCache);
    if (route() === 'panel' && !document.activeElement?.matches?.('input, textarea')) render();
  }
}

/** Al abrir el panel se refresca lo que haya caducado (GitHub cada hora, noticias cada 3 h). */
function maybePanel() {
  if (route() !== 'panel' || !navigator.onLine) return;
  const old = (at, h) => !at || Date.now() - Date.parse(at) > h * 3600e3;
  const g = panelCache.github;
  if (ghReady() && (old(g.at, 1) || g.who !== ghWho())) runPanelGithub();
  const cfg = panelConfig(state.settings).news;
  if (old(panelCache.news.at, 3) || panelCache.news.key !== newsKey(cfg)) runPanelNews();
  if (remoteOn(remote) && old(remote.at, 0.1)) runRemoteSync();
}

const kpi = (v, label, accent = false) => `<div class="kpi"><div class="v ${accent ? 'amber' : ''}">${v}</div><div class="k">${label}</div></div>`;
const statusDotP = (st) => `<span class="cdot ${st}" aria-hidden="true"></span>`;
const ST_LABEL = { ok: 'Activa', warn: 'Revisar', off: 'Apagada' };

/** Conexiones de la app con su estado y su configuración. */
function connections() {
  const host = (u) => { try { return new URL(u).host; } catch { return u; } };
  const memo = bridgeMemo();
  const cfg = panelConfig(state.settings).news;
  const srcOn = Object.keys(NEWS_SOURCES).filter((k) => cfg.sources[k]);
  const pending = remote.messages.filter((m) => !m.delivered).length;
  const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  const list = [
    {
      id: 'servidor', name: 'Servidor de Entropía', st: remoteOn(remote) ? (remote.error ? 'warn' : 'ok') : 'off',
      sub: !remoteOn(remote) ? 'MCP remoto y sesiones de agentes' : remote.error ? remote.error : remote.at ? `Sincronizado ${relTime(remote.at)}` : 'Aún sin sincronizar',
      rows: remoteOn(remote) ? [['Dirección', host(remote.url)], ['Sesiones recibidas', String(remote.sessions.length)], ['Mensajes pendientes', String(pending)]] : [],
      actions: remoteOn(remote) ? [['remote-sync', 'Sincronizar'], ['settings', 'Configurar']] : [['settings', 'Conectar']],
    },
    {
      id: 'github', name: 'GitHub', st: ghReady() || githubProjects(state).length ? (gh.error || panelCache.github.error ? 'warn' : 'ok') : 'off',
      sub: gh.error || panelCache.github.error || (ghReady() ? `${ghWho() ? `@${ghWho()}` : 'Con token'}${panelCache.github.at ? ` · ${relTime(panelCache.github.at)}` : ''}` : 'Sin cuenta'),
      rows: [['Cuenta', ghWho() ? `@${ghWho()}` : '—'], ['Token', gh.token ? 'Guardado (privados incluidos)' : 'Sin token (solo públicos)'],
        ['Repos en proyectos', String(githubProjects(state).length)], ['Logros traídos', gh.at ? timeAgo(gh.at) : 'Nunca']],
      actions: [['gh-sync', 'Traer logros'], ['settings', 'Configurar']],
    },
    {
      id: 'puente', name: 'Carpeta del vault (MCP local)', st: state.settings.mcp ? (memo.error || ui.bridgeAsk ? 'warn' : 'ok') : 'off',
      sub: !state.settings.mcp ? 'Agentes en este ordenador' : ui.bridgeAsk ? 'Falta dar permiso a la carpeta' : memo.error || (memo.at ? `Sincronizado ${timeAgo(memo.at)}` : 'Sin carpeta'),
      rows: state.settings.mcp ? [['Carpeta', memo.root ? `${memo.root}/Entropía` : 'Sin elegir']] : [],
      actions: state.settings.mcp ? [['mcp-sync', 'Sincronizar'], ['settings', 'Configurar']] : [['settings', 'Activar']],
    },
    {
      id: 'ia', name: 'Modelos de IA', st: state.settings.ai && ai.keys.length ? 'ok' : 'off',
      sub: ai.keys.length ? [...new Set(ai.keys.map((k) => providerName(k.provider, true)))].join(', ') : 'Sin claves',
      rows: ai.keys.length ? [['Claves', String(ai.keys.length)], ['Modelo', currentPick(ai)?.model || '—'], ['Pestaña IA', state.settings.ai ? 'Visible' : 'Oculta']] : [],
      actions: [['settings', 'Configurar']],
    },
    {
      id: 'noticias', name: 'Noticias', st: srcOn.length && cfg.topics.length ? (panelCache.news.error ? 'warn' : 'ok') : 'off',
      sub: panelCache.news.error || (srcOn.length ? srcOn.map((k) => NEWS_SOURCES[k]).join(' y ') : 'Sin fuentes'),
      rows: [['Temas', cfg.topics.join(', ') || '—'], ['Titulares', String(cfg.count)], ['Actualizado', panelCache.news.at ? relTime(panelCache.news.at) : 'Nunca']],
      actions: [['panel-news-cfg', 'Configurar']],
    },
    {
      id: 'avisos', name: 'Avisos', st: state.settings.reminder || state.settings.closeReminder ? (perm === 'denied' ? 'warn' : 'ok') : 'off',
      sub: perm === 'denied' ? 'Bloqueados en el navegador' : state.settings.reminder ? `Recordatorio a las ${state.settings.reminder}` : 'Sin recordatorio',
      rows: [['Recordatorio', state.settings.reminder || '—'], ['Cierre del día', state.settings.closeReminder || '—'], ['Permiso', { granted: 'Concedido', denied: 'Bloqueado', default: 'Sin pedir', unsupported: 'No disponible' }[perm]]],
      actions: [['settings', 'Configurar']],
    },
  ];
  return list;
}

function heatGrid(heat, weeks, cls = '') {
  const start = addDays(mondayOf(today), -(weeks - 1) * 7);
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    cells += d > today ? '<i class="future"></i>' : `<i class="h${heatLevel(heat[d] || 0)}" title="${esc(shortDate(d))}: ${heat[d] || 0}"></i>`;
  }
  return `<div class="pheat ${cls}" style="--w:${weeks}" role="img" aria-label="Commits por día de las últimas ${weeks} semanas">${cells}</div>`;
}

function spark(values) {
  const max = Math.max(1, ...values);
  return `<span class="spark" aria-hidden="true">${values.map((v, i) => `<i style="height:${v ? Math.max(3, Math.round((v / max) * 28)) : 2}px" class="${i >= values.length - 4 ? 'now' : ''}${v ? '' : ' zero'}"></i>`).join('')}</span>`;
}

function panelCardHtml(id) {
  const href = `#panel/${id}`;
  if (id === 'github') {
    const g = panelCache.github;
    const s = repoStats(g.repos || [], today);
    const top = s.repos[0];
    const body = !ghReady() ? '<span class="pc-empty">Pon tu usuario o un token para ver tus repos.</span>'
      : !g.repos ? `<span class="pc-empty">${ui.panelGhBusy ? 'Trayendo repos…' : esc(g.error || 'Aún sin datos.')}</span>`
        : `<span class="pc-big"><b class="amber num">${s.week}</b><span>${s.week === 1 ? 'commit' : 'commits'} esta semana${s.active ? ` en ${s.active} ${s.active === 1 ? 'repo' : 'repos'}` : ''}</span></span>
          ${heatGrid(s.heat, 4, 'strip')}
          ${top ? `<span class="pc-line">${esc(top.name)} <span class="muted">· ${top.week} commits · ${esc(relTime(top.pushedAt))}</span></span>` : ''}`;
    return `<a class="pcard wide" href="${href}"><span class="pc-k"><span>GitHub</span><span>7 días</span></span>${body}</a>`;
  }
  if (id === 'agentes') {
    if (!remoteOn(remote)) return `<a class="pcard" href="${href}"><span class="pc-k"><span>Agentes</span></span><span class="pc-empty">Conecta el servidor para ver Claude Code y Codex.</span></a>`;
    const a = agentStats(remote.sessions, { today });
    const act = a.active;
    return `<a class="pcard ${act ? 'live' : ''}" href="${href}">
      <span class="pc-k"><span>${act ? '<span class="pulse" aria-hidden="true"></span>' : ''}Agentes</span></span>
      <span class="pc-num num">${shortTokens(a.tokens)}</span>
      <span class="pc-sub">tokens hoy · ${a.count} ${a.count === 1 ? 'sesión' : 'sesiones'}</span>
      <span class="pc-line">${act ? `${esc(TOOL_NAMES[act.tool] || act.tool)} en ${esc(sessionWhere(act))}, ${sessionMins(act)} min` : a.count ? `${shortMinutes(a.minutes)} de trabajo` : 'Sin sesiones hoy'}</span>
    </a>`;
  }
  if (id === 'conexiones') {
    const list = connections();
    const on = list.filter((c) => c.st !== 'off').length;
    const warn = list.find((c) => c.st === 'warn');
    return `<a class="pcard" href="${href}">
      <span class="pc-k"><span>Conexiones</span></span>
      <span class="pc-num num">${on}<small>/${list.length}</small></span>
      <span class="pc-dots">${list.map((c) => statusDotP(c.st)).join('')}</span>
      <span class="pc-line ${warn ? 'amber' : ''}">${warn ? `${esc(warn.name)}: revisar` : 'Todo en orden'}</span>
    </a>`;
  }
  if (id === 'noticias') {
    const cfg = panelConfig(state.settings).news;
    const items = panelCache.news.items || [];
    return `<a class="pcard wide" href="${href}">
      <span class="pc-k"><span>Noticias · ${esc(cfg.topics.join(', ') || 'sin temas')}</span><span>${items.length || ''}</span></span>
      ${items.length ? items.slice(0, 2).map((n, i) => `<span class="pc-news ${i ? 'second' : ''}">${esc(n.title)}</span>`).join('')
        : `<span class="pc-empty">${ui.panelNewsBusy ? 'Buscando titulares…' : esc(panelCache.news.error || 'Elige temas y fuentes.')}</span>`}
    </a>`;
  }
  if (id === 'finanzas') {
    const sum = periodSummary(state, `${today.slice(0, 7)}-01`, today);
    return `<a class="pcard wide" href="#finanzas">
      <span class="pc-k"><span>Finanzas · ${esc(MONTHS[Number(today.slice(5, 7)) - 1])}</span></span>
      <span class="pc-big"><b class="num ${sum.balance < 0 ? 'neg' : ''}">${esc(fmtMoney(sum.balance))}</b><span>de balance</span></span>
      <span class="pc-line muted">Ingresos ${esc(fmtMoney(sum.ingresos))} · Gastos ${esc(fmtMoney(sum.gastos))}</span>
    </a>`;
  }
  return '';
}

function sessionWhere(s) {
  return projectById(s.projectId)?.name || s.projectName || (s.repo ? s.repo.split('/').pop() : null) || (s.cwd ? s.cwd.split(/[\\/]/).pop() : 'sesión libre');
}

function panelGithub() {
  const g = panelCache.github;
  const s = repoStats(g.repos || [], today);
  if (!ghReady()) {
    return `
    <section class="card stack">
      <p>Pon tu usuario de GitHub para ver tus repos públicos con más actividad. Para los privados, guarda un token de solo lectura en Ajustes → GitHub.</p>
      <form data-form="panel-gh-user" class="stack">
        <input name="user" class="input" placeholder="Tu usuario de GitHub" aria-label="Usuario de GitHub" autocomplete="off" autocapitalize="off" spellcheck="false" required>
        <button type="submit" class="btn primary block">Ver mis repos</button>
      </form>
      <button type="button" class="link-btn" data-act="settings">Poner un token</button>
    </section>`;
  }
  const head = `<p class="small muted p-meta">${ghWho() ? `@${esc(ghWho())} · ` : ''}${ui.panelGhBusy ? 'Actualizando…' : g.at ? `Actualizado ${esc(relTime(g.at))}` : ''}${g.error ? ` · ${esc(g.error)}` : ''}</p>`;
  if (!g.repos) return `${head}<p class="hint">${ui.panelGhBusy ? 'Trayendo tus repos…' : 'Aún sin datos.'}</p>`;
  return `
    ${head}
    <div class="kpis">${kpi(s.week, 'commits en 7 días', true)}${kpi(s.active, s.active === 1 ? 'repo activo' : 'repos activos')}${kpi(s.total, 'en 12 semanas')}</div>
    <section class="card">${heatGrid(s.heat, 12)}</section>
    <div class="row-between"><h2 class="section-title">Repos recientes</h2><span class="small muted">por commits de la semana</span></div>
    <div class="stack tight">${s.repos.length ? s.repos.map((r) => `
      <a class="card prow" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
        <span class="pr-main"><span class="pr-name">${esc(r.name)}</span>
          <span class="small muted">${[r.private ? 'Privado' : 'Público', r.language, relTime(r.pushedAt)].filter(Boolean).map(esc).join(' · ')}</span></span>
        ${spark(r.spark)}
        <span class="pr-n"><b class="num">${r.week}</b><span class="small muted">${r.week === 1 ? 'commit' : 'commits'}</span></span>
      </a>`).join('') : '<p class="hint">Ningún repo con commits tuyos en las últimas 12 semanas.</p>'}</div>
    ${!gh.token ? '<p class="hint">Sin token solo se ven los repos públicos.</p>' : ''}`;
}

function panelAgentes() {
  if (!remoteOn(remote)) {
    return `<section class="card stack"><p>Las sesiones de Claude Code y Codex llegan a través del servidor de Entropía: proyecto, duración, tokens y lo último que hicieron.</p>
      <button type="button" class="btn primary" data-act="settings">Conectar el servidor</button></section>`;
  }
  const days = ui.panelAgentDays;
  const a = agentStats(remote.sessions, { today, days });
  const f = ui.panelAgentFilter;
  const list = a.list.filter((s) => f === 'todas' || (f === 'libres' ? !s.projectId : !!s.projectId));
  const act = a.active;
  const tools = Object.entries(a.byTool).sort((x, y) => y[1] - x[1]);
  const chip = (attr, v, label, cur) => `<button type="button" class="chip" data-act="${attr}" data-v="${v}" aria-pressed="${cur === v}">${label}</button>`;
  return `
    <p class="small muted p-meta">${ui.remoteBusy ? 'Actualizando…' : remote.at ? `Actualizado ${esc(relTime(remote.at))}` : ''}${remote.error ? ` · ${esc(remote.error)}` : ''}</p>
    <div class="chips">${chip('panel-agent-days', '1', 'Hoy', String(days))}${chip('panel-agent-days', '7', '7 días', String(days))}</div>
    <div class="kpis">${kpi(a.count, a.count === 1 ? 'sesión' : 'sesiones')}${kpi(shortTokens(a.tokens), 'tokens', true)}${kpi(shortMinutes(a.minutes), 'de trabajo')}</div>
    ${act ? `
    <section class="card live-card">
      <div class="live-k"><span class="pulse" aria-hidden="true"></span>En curso</div>
      <div class="live-t">${esc(TOOL_NAMES[act.tool] || act.tool)} · ${esc(sessionWhere(act))}</div>
      ${act.branch || act.model ? `<div class="small live-s">${[act.branch ? `Rama ${act.branch}` : null, act.model].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
      <div class="live-n"><span><b>${sessionMins(act)} min</b> duración</span><span><b>${shortTokens(tokensOf(act))}</b> tokens</span>${act.turns ? `<span><b>${act.turns}</b> turnos</span>` : ''}</div>
      ${act.title ? `<div class="small live-s">«${esc(act.title)}»</div>` : ''}
    </section>` : ''}
    ${tools.length > 0 && a.tokens ? `
    <section class="card">
      <div class="row-between small muted"><span>Tokens por agente</span><span>${shortTokens(a.tokens)}</span></div>
      <div class="tbar" aria-hidden="true">${tools.map(([t, n], i) => `<i class="t${i}" style="width:${((n / a.tokens) * 100).toFixed(1)}%"></i>`).join('')}</div>
      <div class="tlegend small muted">${tools.map(([t, n], i) => `<span><i class="t${i}"></i>${esc(TOOL_NAMES[t] || t)} ${shortTokens(n)}</span>`).join('')}</div>
    </section>` : ''}
    <div class="chips">${chip('panel-agent-filter', 'todas', 'Todas', f)}${chip('panel-agent-filter', 'proyecto', 'De proyecto', f)}${chip('panel-agent-filter', 'libres', 'Libres', f)}</div>
    <div class="stack tight">${list.length ? list.map((s) => `
      <div class="card srow">
        <span class="tool ${s.tool === 'codex' ? 'cx' : 'cc'}" aria-hidden="true">${s.tool === 'codex' ? 'CX' : 'CC'}</span>
        <span class="pr-main"><span class="pr-name">${s.projectId ? esc(sessionWhere(s)) : 'Sesión libre'}</span>
          <span class="small muted">${[TOOL_NAMES[s.tool] || s.tool, s.projectId ? 'Proyecto' : sessionWhere(s), relTime(s.started)].filter(Boolean).map(esc).join(' · ')}${isActive(s) ? ' · <span class="amber">abierta</span>' : ''}</span></span>
        <span class="pr-n"><b class="num">${shortTokens(tokensOf(s))}</b><span class="small muted">${sessionMins(s) ? shortMinutes(sessionMins(s)) : ''}</span></span>
      </div>`).join('') : `<p class="hint">${days === 1 ? 'Hoy no hay sesiones' : 'No hay sesiones en estos días'}${f !== 'todas' ? ' de este tipo' : ''}.</p>`}</div>
    <button type="button" class="btn block" data-act="open-sessions">Mensajes para la próxima sesión</button>`;
}

function panelConexiones() {
  const list = connections();
  const n = (st) => list.filter((c) => c.st === st).length;
  return `
    <div class="kpis">${kpi(n('ok'), n('ok') === 1 ? 'activa' : 'activas', true)}${kpi(n('warn'), 'con aviso')}${kpi(n('off'), n('off') === 1 ? 'apagada' : 'apagadas')}</div>
    <div class="stack tight">${list.map((c) => `
      <details class="card conn ${c.st}" ${ui.panelConnOpen === c.id ? 'open' : ''} data-conn="${c.id}">
        <summary>${statusDotP(c.st)}<span class="pr-main"><span class="pr-name">${esc(c.name)}</span><span class="small muted">${esc(c.sub)}</span></span>
          <span class="cstate ${c.st}">${ST_LABEL[c.st]}</span>${icons.chev}</summary>
        <div class="conn-body">
          ${c.rows.map(([k, v]) => `<div class="kv"><span class="muted">${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}
          <div class="row">${c.actions.map(([act, label], i) => `<button type="button" class="btn ${i ? 'ghost' : ''} sm" data-act="${act}">${esc(label)}</button>`).join('')}</div>
        </div>
      </details>`).join('')}</div>`;
}

function panelNoticias() {
  const cfg = panelConfig(state.settings).news;
  const n = panelCache.news;
  const items = (n.items || []).filter((it) => !ui.panelTopic || it.topic === ui.panelTopic);
  const src = (it) => NEWS_SOURCES[it.source] || it.source;
  return `
    <div class="row-between">
      <p class="small muted p-meta">${ui.panelNewsBusy ? 'Buscando…' : n.at ? `Actualizado ${esc(relTime(n.at))}` : ''}${n.error ? ` · ${esc(n.error)}` : ''}</p>
      <button type="button" class="btn sm ghost" data-act="panel-news-cfg">${icons.gear}Configurar</button>
    </div>
    ${cfg.topics.length > 1 ? `<div class="chips">
      <button type="button" class="chip" data-act="panel-topic" data-v="" aria-pressed="${!ui.panelTopic}">Todos</button>
      ${cfg.topics.map((t) => `<button type="button" class="chip" data-act="panel-topic" data-v="${esc(t)}" aria-pressed="${ui.panelTopic === t}">${esc(t)}</button>`).join('')}
    </div>` : ''}
    <div class="stack tight">${items.length ? items.map((it) => `
      <a class="card nrow" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
        <span class="small"><span class="amber">${esc(it.topic)}</span> <span class="muted">${esc(src(it))} · ${esc(relTime(it.at))}${it.score ? ` · ${it.score} ${it.source === 'hn' ? 'puntos' : 'reacciones'}` : ''}</span></span>
        <span class="n-t">${esc(it.title)}</span>
        ${it.desc ? `<span class="small muted">${esc(it.desc)}</span>` : ''}
      </a>`).join('') : `<p class="hint">${ui.panelNewsBusy ? 'Buscando titulares…' : n.error ? 'No se han podido traer noticias. Prueba con «Actualizar» en un rato.' : cfg.topics.length ? 'Nada nuevo en estos temas en los últimos 3 días.' : 'Añade algún tema en Configurar.'}</p>`}</div>
    <button type="button" class="btn block ghost" data-act="panel-news-refresh" ${ui.panelNewsBusy ? 'disabled' : ''}>${icons.refresh}Actualizar</button>`;
}

function viewPanel() {
  const sec = panelSec();
  const cfg = panelConfig(state.settings);
  const from = ui.panelShown;
  ui.panelShown = sec || 'home';
  if (sec) {
    const body = { github: panelGithub, agentes: panelAgentes, conexiones: panelConexiones, noticias: panelNoticias }[sec];
    if (!body) { location.hash = '#finanzas'; return ''; }
    const refresh = { github: ghReady() && 'panel-gh-refresh', agentes: remoteOn(remote) && 'remote-sync', noticias: 'panel-news-refresh' }[sec];
    return `
    <main class="screen panel">
      <header class="head p-head">
        <a href="#panel" class="icon-btn" aria-label="Volver al panel">${icons.left}</a>
        <h1>${CARD_NAMES[sec]}</h1>
        ${refresh ? `<button type="button" class="icon-btn" data-act="${refresh}" aria-label="Actualizar">${icons.refresh}</button>` : '<span></span>'}
      </header>
      <div class="stack ${from === sec ? '' : 'p-zoom'}">${body()}</div>
    </main>
    ${nav('panel')}`;
  }
  const cards = cfg.order.filter((c) => !cfg.hidden.includes(c));
  return `
  <main class="screen panel">
    <header class="head">
      <div>
        <div class="kicker">${esc(capitalize(longDate(today)))}</div>
        <h1>Panel</h1>
      </div>
      <div class="head-actions">
        <button type="button" class="icon-btn" data-act="settings" aria-label="Ajustes">${icons.gear}</button>
      </div>
    </header>
    <div class="pgrid ${from && from !== 'home' ? 'p-back' : ''}">${cards.map(panelCardHtml).join('')}</div>
    ${cards.length ? '' : '<p class="hint">No hay tarjetas a la vista.</p>'}
    <button type="button" class="link-btn p-order" data-act="panel-cards">Ordenar y elegir tarjetas</button>
  </main>
  ${nav('panel')}`;
}

function setPanel(patch) {
  const cur = panelConfig(state.settings);
  commit({ ...state, settings: { ...state.settings, panel: { order: cur.order, hidden: cur.hidden, news: cur.news, ...patch } } });
}

function sheetPanelCards() {
  const cfg = panelConfig(state.settings);
  return `
  <h2 id="sheet-title">Tarjetas del panel</h2>
  <p class="hint">Elige cuáles ves y en qué orden.</p>
  <div class="stack tight">${cfg.order.map((c, i) => `
    <div class="setting">
      <div style="font-weight:600">${CARD_NAMES[c]}</div>
      <div class="row">
        <button type="button" class="icon-btn sm" data-act="panel-card-move" data-id="${c}" data-d="-1" aria-label="Subir ${CARD_NAMES[c]}" ${i ? '' : 'disabled'}>${icons.up}</button>
        <button type="button" class="icon-btn sm" data-act="panel-card-move" data-id="${c}" data-d="1" aria-label="Bajar ${CARD_NAMES[c]}" ${i < cfg.order.length - 1 ? '' : 'disabled'}>${icons.down}</button>
        <button type="button" class="switch" role="switch" aria-checked="${!cfg.hidden.includes(c)}" aria-label="Mostrar ${CARD_NAMES[c]}" data-act="panel-card-toggle" data-id="${c}"><span></span></button>
      </div>
    </div>`).join('')}</div>
  <button type="button" class="btn block" data-act="close-sheet">Listo</button>`;
}

function sheetPanelNews() {
  const cfg = panelConfig(state.settings).news;
  return `
  <h2 id="sheet-title">Noticias</h2>
  <h3 class="section-title">Temas</h3>
  <div class="chips">${cfg.topics.map((t) => `<button type="button" class="chip" data-act="panel-topic-del" data-v="${esc(t)}" aria-label="Quitar ${esc(t)}">${esc(t)} ${icons.close}</button>`).join('') || '<span class="hint">Ningún tema.</span>'}</div>
  ${cfg.topics.length < TOPIC_MAX ? `<form data-form="panel-topic" class="stack" style="margin-top:12px">
    <input name="topic" class="input" maxlength="40" placeholder="Por ejemplo: Rust, startups, LLM" aria-label="Nuevo tema" autocomplete="off" required>
    <button type="submit" class="btn block">Añadir tema</button>
  </form>` : ''}
  <p class="hint">Las fuentes están en inglés, así que los temas en inglés encuentran más.</p>
  <h3 class="section-title" style="margin-top:20px">Fuentes</h3>
  ${Object.entries(NEWS_SOURCES).map(([k, name]) => `
    <div class="setting"><div style="font-weight:600">${name}</div>
      <button type="button" class="switch" role="switch" aria-checked="${!!cfg.sources[k]}" aria-label="${name}" data-act="panel-src" data-id="${k}"><span></span></button></div>`).join('')}
  <h3 class="section-title" style="margin-top:20px">Titulares</h3>
  <div class="chips">${[4, 8, 12, 20].map((n) => `<button type="button" class="chip" data-act="panel-news-count" data-v="${n}" aria-pressed="${cfg.count === n}">${n}</button>`).join('')}</div>
  <button type="button" class="btn primary block" style="margin-top:20px" data-act="close-sheet">Listo</button>`;
}

const panelActions = {
  'panel-gh-refresh': () => runPanelGithub({ quiet: false }),
  'panel-news-refresh': () => runPanelNews({ quiet: false }),
  'panel-news-cfg': () => openSheet({ type: 'panel-news' }),
  'panel-cards': () => openSheet({ type: 'panel-cards' }),
  'panel-agent-days': (el) => { ui.panelAgentDays = Number(el.dataset.v) || 1; render(); },
  'panel-agent-filter': (el) => { ui.panelAgentFilter = el.dataset.v; render(); },
  'panel-topic': (el) => { ui.panelTopic = el.dataset.v || null; render(); },
  'panel-card-toggle': (el) => {
    const cfg = panelConfig(state.settings);
    const id = el.dataset.id;
    setPanel({ hidden: cfg.hidden.includes(id) ? cfg.hidden.filter((c) => c !== id) : [...cfg.hidden, id] });
    renderSheet();
  },
  'panel-card-move': (el) => {
    const order = [...panelConfig(state.settings).order];
    const i = order.indexOf(el.dataset.id);
    const j = i + Number(el.dataset.d);
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    setPanel({ order });
    renderSheet();
  },
  'panel-topic-del': (el) => {
    const news = panelConfig(state.settings).news;
    if (ui.panelTopic === el.dataset.v) ui.panelTopic = null;
    setPanel({ news: { ...news, topics: news.topics.filter((t) => t !== el.dataset.v) } });
    renderSheet();
    runPanelNews();
  },
  'panel-src': (el) => {
    const news = panelConfig(state.settings).news;
    setPanel({ news: { ...news, sources: { ...news.sources, [el.dataset.id]: !news.sources[el.dataset.id] } } });
    renderSheet();
    runPanelNews();
  },
  'panel-news-count': (el) => {
    const news = panelConfig(state.settings).news;
    setPanel({ news: { ...news, count: Number(el.dataset.v) } });
    renderSheet();
    runPanelNews();
  },
};

const panelForms = {
  'panel-gh-user': (f) => {
    const user = cleanGhUser(f.elements.user.value);
    if (!user) { toast('Ese usuario de GitHub no parece válido.'); return; }
    panelCache = { ...panelCache, ghUser: user, github: {} };
    savePanelCache(panelCache);
    render();
    runPanelGithub({ quiet: false });
  },
  'panel-topic': (f) => {
    const t = f.elements.topic.value.trim().slice(0, 40);
    if (!t) return;
    const news = panelConfig(state.settings).news;
    if (news.topics.some((x) => x.toLowerCase() === t.toLowerCase())) { toast('Ese tema ya está.'); return; }
    setPanel({ news: { ...news, topics: [...news.topics, t].slice(0, TOPIC_MAX) } });
    renderSheet();
    runPanelNews();
  },
};

// ——— Render principal ———
function render() {
  document.documentElement.dataset.theme = state.settings.theme === 'light' ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', state.settings.theme === 'light' ? '#F7F4EF' : '#0E0D0C');
  if (!state.settings.onboarded) {
    app.innerHTML = viewOnboarding();
    return;
  }
  const r = route();
  const chatFocused = document.activeElement?.id === 'ai-input';
  const y = window.scrollY;
  const views = { repos: viewRepos, repo: viewRepo, mapa: viewMapa, proyectos: viewProyectos, semana: viewSemana, finanzas: viewFinanzas, ia: viewIa, hoy: viewHoy, panel: viewPanel };
  if (r === 'hoy' && ui.hoyDay === today) document.documentElement.dataset.mode = hoyMode();
  else delete document.documentElement.dataset.mode;
  app.innerHTML = views[r]();
  // El selector de modo se desliza desde el modo anterior.
  const modes = app.querySelector('.modes[data-to]');
  if (modes && modes.style.getPropertyValue('--i') !== modes.dataset.to) requestAnimationFrame(() => requestAnimationFrame(() => modes.style.setProperty('--i', modes.dataset.to)));
  const titles = { repos: 'Repositorios', repo: repoFromRoute().split('/')[1] || 'Repositorio', hoy: 'Hoy', mapa: 'Mapa', proyectos: 'Proyectos', semana: 'Semana', finanzas: 'Finanzas', ia: 'IA', panel: 'Panel' };
  document.title = `${titles[r]} · Entropía`;
  if (r === 'ia') ui.aiUnread = false;
  updateAiDock();
  persistDraft();
  if (r === 'ia') { afterIaRender(chatFocused, y); if (!ui.aiMaintaining && ai.keys.length && Date.now() - ui.aiMaintainedAt > 10 * 60e3) { ui.aiMaintainedAt = Date.now(); setTimeout(maintainModels, 400); } }
  if (ui.sheet) renderSheet();
  if (r === 'panel') setTimeout(maybePanel, 0);
  if (r === 'repos') { filterRepoRows(); setTimeout(maybeRepos, 0); }
  if (r === 'repo') setTimeout(maybeRepoDetail, 0);
}

// ——— Acciones ———
function markWithCelebration(key, mutate) {
  const before = dayStats(state, key, today).pct;
  const next = mutate(state);
  const after = dayStats(next, key, today);
  if (before < 1 && after.pct >= 1) {
    celebrateKey = key;
    toast(key === today ? 'Día completo. Tu casilla brilla.' : 'Ayer queda completo.');
  }
  commit(next);
}

/** En móvil abre el menú de compartir (Drive, iCloud, WhatsApp, correo…); si no, descarga. */
async function shareOrDownload(name, text, type) {
  const file = typeof File === 'function' ? new File([text], name, { type }) : null;
  if (file && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Copia de Entropía' });
      return true;
    } catch (err) {
      if (err?.name === 'AbortError') return false;
    }
  }
  download(name, text, type);
  return true;
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const actions = {
  ...accountActions,
  'hoy-day': (el) => { ui.hoyDay = el.dataset.day; render(); window.scrollTo(0, 0); },
  'hoy-mode': (el) => setHoyMode(el.dataset.mode),
  'hoy-sec': (el) => {
    const k = el.dataset.k;
    ui.hoyOpen = { ...ui.hoyOpen, [k]: el.getAttribute('aria-expanded') !== 'true' };
    render();
  },
  'hoy-focus': (el) => {
    const id = focusId() === el.dataset.id ? null : el.dataset.id;
    commit({ ...state, settings: { ...state.settings, focus: id ? { date: today, id } : null } });
  },
  modes: () => openSheet({ type: 'modes' }),
  'modes-reset': () => { ui.hoyManual = null; closeSheet(); render(); },
  toggle: (el) => {
    const { id, day } = el.dataset;
    const cur = state.logs[day]?.[id];
    markWithCelebration(day, (s) => setLog(s, day, id, cur ? null : true));
  },
  inc: (el) => {
    const { id, day } = el.dataset;
    const it = state.items.find((i) => i.id === id);
    const v = state.logs[day]?.[id] || 0;
    // Al llegar a la meta, un toque más vuelve a cero para poder corregir rápido.
    markWithCelebration(day, (s) => setLog(s, day, id, v >= it.target ? null : v + 1));
  },
  settings: () => openSheet({ type: 'settings' }),
  'new-item': (el) => openSheet({ type: 'item', goalId: el.dataset.goal || (route() === 'mapa' && goalById(ui.mapGoal) ? ui.mapGoal : null), projectId: el.dataset.project || null }),
  'edit-item': (el) => openSheet({ type: 'item', id: el.dataset.id }),
  'new-goal': () => openSheet({ type: 'goal' }),
  'edit-goal': (el) => openSheet({ type: 'goal', id: el.dataset.id }),
  'close-sheet': (el, e) => { if (e.target === el) closeSheet(); },
  kind: (el) => {
    const form = el.closest('form');
    const k = el.dataset.kind;
    form.elements.kind.value = k;
    form.querySelectorAll('[data-act=kind]').forEach((b) => b.setAttribute('aria-pressed', b === el));
    form.querySelectorAll('[data-only]').forEach((f) => { f.hidden = f.dataset.only !== k; });
    if (form.elements.name) form.elements.name.placeholder = k === 'habit' ? 'Leer 20 páginas' : 'Inscribirme en la carrera';
  },
  day: (el) => {
    el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');
    el.closest('form').querySelector('[data-days-error]').hidden = true;
  },
  'auto-mode': (el) => {
    const form = el.closest('form');
    const a = el.dataset.auto;
    form.elements.auto.value = a;
    form.querySelectorAll('[data-act=auto-mode]').forEach((b) => b.setAttribute('aria-pressed', b === el));
    form.querySelector('[data-auto-hint]').innerHTML = autoHint(a);
    if (a && form.elements.unit && (!form.elements.unit.value || form.elements.unit.value === 'vasos')) form.elements.unit.value = AUTO_SOURCES[a].unit[1];
  },
  'qty-mode': (el) => {
    const form = el.closest('form');
    form.elements.qty.value = el.dataset.q;
    form.querySelectorAll('[data-act=qty-mode]').forEach((b) => b.setAttribute('aria-pressed', b === el));
    form.querySelector('[data-qty-fields]').hidden = el.dataset.q !== '1';
  },
  swatch: (el) => {
    const form = el.closest('form');
    form.elements.color.value = el.dataset.c;
    form.querySelectorAll('.swatch').forEach((b) => b.setAttribute('aria-pressed', b === el));
  },
  pause: (el) => {
    const it = state.items.find((i) => i.id === el.dataset.id);
    const wasPaused = isPausedNow(it, today);
    const until = el.closest('.sheet')?.querySelector('#f-pause-until')?.value || null;
    commit(togglePause(state, it.id, today, until));
    toast(wasPaused ? 'Tarea reanudada.' : until ? `En pausa hasta el ${shortDate(until)}. Luego vuelve solo.` : 'Tarea en pausa. Su historial se queda.');
    closeSheet();
  },
  'end-break': (el) => {
    const b = (state.breaks || []).find((x) => x.id === el.dataset.id);
    if (!b) return;
    const upcoming = b.from > today;
    commit(endBreak(state, b.id, today));
    toast(upcoming ? 'Vacaciones canceladas.' : 'De vuelta. Tus hábitos cuentan desde hoy.');
    if (ui.sheet) renderSheet();
  },
  'delete-item': (el) => {
    const id = el.dataset.id;
    if (ui.confirmWipe !== id) { ui.confirmWipe = id; renderSheet(); return; }
    commit(removeItem(state, id, today));
    closeSheet();
    toast('Eliminado. Los días pasados conservan su color.');
  },
  'delete-goal': (el) => {
    const id = el.dataset.id;
    if (ui.confirmWipe !== id) { ui.confirmWipe = id; renderSheet(); return; }
    if (ui.mapGoal === id) ui.mapGoal = null;
    commit(deleteGoal(state, id));
    closeSheet();
  },
  'new-project': (el) => openSheet({ type: 'project', goalId: el.dataset.goal || null }),
  'edit-project': (el) => openSheet({ type: 'project', id: el.dataset.id }),
  'archive-project': (el) => {
    const p = projectById(el.dataset.id);
    if (!p) return;
    commit(upsertProject(state, { ...p, archived: !p.archived }));
    closeSheet();
    toast(p.archived ? 'Proyecto reactivado.' : 'Proyecto archivado. Su historial se queda.');
  },
  'delete-project': (el) => {
    const id = el.dataset.id;
    if (ui.confirmWipe !== id) { ui.confirmWipe = id; renderSheet(); return; }
    commit(deleteProject(state, id));
    closeSheet();
    toast('Proyecto eliminado. Sus tareas y logros se quedan sin proyecto.');
  },
  'new-ms': (el) => openSheet({ type: 'milestone', projectId: el.dataset.project }),
  'edit-ms': (el) => openSheet({ type: 'milestone', id: el.dataset.id }),
  'toggle-ms': (el) => {
    const m = (state.milestones || []).find((x) => x.id === el.dataset.id);
    if (!m) return;
    commit(toggleMilestone(state, m.id, today));
    if (!m.done) toast(`Hito cerrado: ${m.name}.`);
  },
  'delete-ms': (el) => {
    const id = el.dataset.id;
    if (ui.confirmWipe !== id) { ui.confirmWipe = id; renderSheet(); return; }
    commit(deleteMilestone(state, id));
    closeSheet();
  },
  'new-win': (el) => openSheet({ type: 'win', day: el.dataset.day || today, projectId: el.dataset.project || null }),
  'delete-win': (el) => { commit(deleteWin(state, el.dataset.id)); toast('Logro borrado.'); },
  'new-money': (el) => openSheet({ type: 'money', kind: el.dataset.kind || null }),
  'edit-money': (el) => openSheet({ type: 'money', id: el.dataset.id }),
  'delete-money': (el) => {
    const id = el.dataset.id;
    if (ui.confirmWipe !== id) { ui.confirmWipe = id; renderSheet(); return; }
    commit(deleteMoney(state, id));
    closeSheet();
  },
  'fin-period': (el) => { ui.finPeriod = el.dataset.p; render(); },
  'fin-step': (el) => {
    const d = Number(el.dataset.delta);
    if (ui.finPeriod === 'año') ui.finYear += d;
    else ui.finMonth = addMonths(ui.finMonth, d);
    render();
  },
  'fin-kind': (el) => { ui.finKind = el.dataset.kind; ui.finSel = null; render(); },
  'fin-seg': (el) => {
    const { chart, kind, name, amount } = el.dataset;
    const same = ui.finSel && ui.finSel.chart === chart && ui.finSel.kind === kind && ui.finSel.name === name;
    ui.finSel = same ? null : { chart, kind, name, amount };
    ui.finKind = kind;
    render();
  },
  'new-asset': () => openSheet({ type: 'asset' }),
  'edit-asset': (el) => openSheet({ type: 'asset', id: el.dataset.id }),
  'delete-asset': (el) => {
    const id = el.dataset.id;
    if (ui.confirmWipe !== id) { ui.confirmWipe = id; renderSheet(); return; }
    commit(deleteAsset(state, id));
    closeSheet();
  },
  'edit-cats': () => { ui.catKind = ui.finKind; openSheet({ type: 'cats' }); },
  'cat-kind': (el) => { ui.catKind = el.dataset.kind; renderSheet(); },
  'cat-color': (el) => {
    const row = el.closest('[data-cat-row]');
    const input = row.querySelector('[data-cat-color]');
    const next = CAT_COLORS[(CAT_COLORS.indexOf(input.value) + 1) % CAT_COLORS.length];
    input.value = next;
    el.style.background = next;
  },
  'cat-del': (el) => el.closest('[data-cat-row]').remove(),
  'cat-add': (el) => {
    const list = el.closest('form').querySelector('[data-cat-list]');
    const n = list.querySelectorAll('[data-cat-row]').length;
    if (n > CAT_MAX) { toast(`Como mucho ${CAT_MAX} categorías.`); return; }
    const used = [...list.querySelectorAll('[data-cat-color]')].map((i) => i.value);
    const color = CAT_COLORS.find((c) => !used.includes(c)) || CAT_COLORS[n % CAT_COLORS.length];
    list.querySelector('[data-cat-row]:last-child').insertAdjacentHTML('beforebegin', catRow({ name: '', color, old: '' }, n));
    list.querySelectorAll('[data-cat-name]')[n - 1].focus();
  },
  week: (el) => { ui.week = addDays(ui.week || mondayOf(today), 7 * Number(el.dataset.delta)); render(); },
  'md-week': () => {
    const monday = ui.week || mondayOf(today);
    download(`${weekId(monday)}.md`, weekMarkdown(state, monday, today), 'text/markdown');
  },
  'md-day': () => download(`${today}.md`, dayMarkdown(state, today, today), 'text/markdown'),
  'vault-week': async () => {
    const monday = ui.week || mondayOf(today);
    try {
      const path = await writeToVault('Semanas', `${weekId(monday)}.md`, weekMarkdown(state, monday, today));
      await writeToVault('Días', `${today}.md`, dayMarkdown(state, today, today));
      toast(`Guardado en ${path.split('/').slice(0, -2).join('/')}.`);
    } catch (err) {
      if (err?.name !== 'AbortError') toast('No se pudo guardar en esa carpeta.');
    }
  },
  'map-goal': (el) => { ui.mapGoal = el.dataset.id || null; render(); },
  'map-sel': (el) => { ui.mapSel = el.dataset.day; render(); },
  'map-mode': (el) => { ui.mapMode = el.dataset.mode === 'act' ? 'act' : 'cump'; render(); },
  'map-lane': (el) => { ui.mapLane = el.dataset.id || 'todo'; render(); },
  'map-year': (el) => { ui.mapYear += Number(el.dataset.delta); render(); },
  'export-json': async () => {
    const withDate = { ...state, settings: { ...state.settings, lastBackup: today } };
    const text = JSON.stringify(makeBackup(withDate), null, 2);
    if (!(await shareOrDownload(backupFileName(today), text, 'application/json'))) return;
    commit(withDate);
    toast('Copia guardada. Guárdala fuera de este dispositivo.');
  },
  'restore-cancel': () => { if (state.settings.onboarded) openSheet({ type: 'settings' }); else closeSheet(); },
  'restore-confirm': () => {
    const sh = ui.sheet;
    if (sh?.type !== 'restore') return;
    if (!isEmpty(state)) {
      try { localStorage.setItem(UNDO_KEY, JSON.stringify(state)); } catch { /* sin espacio: se restaura igual */ }
    }
    applyState(sh.pending);
    closeSheet();
    toast('Copia restaurada. Todo sigue donde lo dejaste.');
  },
  'undo-restore': () => {
    let prev = null;
    try { prev = JSON.parse(localStorage.getItem(UNDO_KEY)); localStorage.removeItem(UNDO_KEY); } catch { /* nada */ }
    if (!prev) { renderSheet(); return; }
    applyState(normalize(prev));
    closeSheet();
    toast('Has vuelto a los datos de antes.');
  },
  'export-csv': () => download(`entropia-${today}.csv`, toCSV(state), 'text/csv'),
  install: async () => { await ui.installEvent?.prompt(); ui.installEvent = null; renderSheet(); },
  wipe: () => {
    if (ui.confirmWipe !== 'all') { ui.confirmWipe = 'all'; renderSheet(); return; }
    clear();
    clearAi();
    ui.aiAbort?.abort();
    ai = loadAi();
    try { localStorage.removeItem(UNDO_KEY); } catch { /* nada */ }
    state = emptyState();
    ui.onb.step = 0;
    closeSheet();
    render();
  },
  'onb-next': () => { ui.onb.step++; render(); },
  'onb-skip-goal': () => { ui.onb.goal = ''; ui.onb.step = 2; render(); },
  'onb-pick': (el) => {
    const id = el.dataset.id;
    const picks = ui.onb.picks;
    ui.onb.custom = document.getElementById('onb-custom')?.value || ui.onb.custom;
    if (picks.has(id)) picks.delete(id);
    else if (picks.size < 3) picks.add(id);
    else toast('Mejor empezar con 3 como mucho.');
    render();
  },
  'onb-finish': () => finishOnboarding(null),
  ...aiActions,
  ...panelActions,
};

const forms = {
  ...accountForms,
  ...panelForms,
  remote: (f) => {
    const url = cleanUrl(f.elements.url.value);
    const token = f.elements.token.value.trim();
    if (!url) { toast('La dirección debe empezar por https://'); return; }
    if (!token) { toast('Falta el token.'); return; }
    remote = { ...remote, url, token, error: null, seen: [] };
    saveRemote(remote);
    runRemoteSync({ quiet: false });
  },
  'session-msg': async (f) => {
    const texto = f.elements.text.value.trim();
    if (!texto) return;
    const btn = f.querySelector('button[type=submit]');
    if (btn) btn.disabled = true;
    try {
      const r = await sendMessage(remote, f.elements.project.value || null, texto);
      remote = { ...remote, messages: [r.mensaje, ...remote.messages] };
      saveRemote(remote);
      toast('Mensaje guardado: lo recibirá la próxima sesión.');
      renderSheet();
    } catch (err) {
      toast(err.message);
      if (btn) btn.disabled = false;
    }
  },
  'gh-token': (f) => {
    const t = f.elements.token.value.trim();
    if (!t) return;
    gh = { ...gh, token: t, login: '' };
    saveGithub(gh);
    renderSheet();
    runGithubSync({ quiet: false });
  },
  break: (f) => {
    const from = f.elements.from.value;
    const to = f.elements.to.value || null;
    const res = startBreak(state, from, to, today);
    if (res.error) { toast(res.error); return; }
    commit(res.state);
    renderSheet();
    toast(from > today ? `Vacaciones programadas desde el ${shortDate(from)}.` : 'Disfruta. Tus hábitos descansan contigo.');
  },
  'onb-goal': (f) => { ui.onb.goal = f.elements.goal.value; ui.onb.step = 2; render(); },
  'onb-habits': (f) => {
    ui.onb.custom = f.elements.custom.value;
    if (!ui.onb.picks.size && !ui.onb.custom.trim()) { toast('Elige al menos un hábito.'); return; }
    ui.onb.step = 3;
    render();
  },
  'onb-reminder': async (f) => {
    const time = f.elements.time.value || null;
    if (time) await reminders.askPermission();
    finishOnboarding(time);
  },
  item: (f) => {
    const id = f.dataset.id;
    const old = id ? state.items.find((i) => i.id === id) : null;
    const kind = f.elements.kind.value;
    const days = [...f.querySelectorAll('[data-act=day][aria-pressed=true]')].map((b) => Number(b.dataset.d));
    if (kind === 'habit' && !days.length) { f.querySelector('[data-days-error]').hidden = false; return; }
    if (kind === 'event' && !f.elements.date.value) { f.elements.date.focus(); return; }
    const qty = f.elements.qty.value === '1';
    const target = qty ? Math.max(1, Math.round(Number(f.elements.target.value) || 1)) : null;
    let schedule = old?.schedule || (kind === 'habit' ? [{ from: today, days }] : undefined);
    if (old && kind === 'habit' && days.join() !== daysOn(old, today).join()) {
      // Los días nuevos cuentan desde hoy; el pasado queda como estaba.
      schedule = [...(old.schedule || [{ from: old.start, days: old.days }]).filter((s) => s.from < today), { from: today, days }];
    }
    const projectId = f.elements.project?.value || null;
    const proj = projectById(projectId);
    const item = {
      ...(old || { id: uid(), start: today, end: null, pauses: [] }),
      kind,
      name: f.elements.name.value.trim(),
      projectId,
      goalId: proj ? proj.goalId : f.elements.goal.value || null,
      days: kind === 'habit' ? days : [],
      schedule,
      date: kind === 'event' ? f.elements.date.value : undefined,
      time: f.elements.time.value || null,
      target,
      unit: qty ? f.elements.unit.value.trim() : '',
      auto: AUTO_SOURCES[f.elements.auto?.value] ? f.elements.auto.value : null,
    };
    if (!item.name) { f.elements.name.focus(); return; }
    commit(upsertItem(state, item));
    closeSheet();
    toast(old ? 'Guardado.' : item.auto ? `Tarea creada. Se marca sola con ${AUTO_SOURCES[item.auto].name}.` : kind === 'habit' ? 'Tarea creada. Empieza a contar hoy.' : 'Tarea creada.');
  },
  modes: (f) => {
    const v = { auto: f.elements.auto.checked, planear: f.elements.planear.value, hacer: f.elements.hacer.value, cerrar: f.elements.cerrar.value };
    const [a, b, c] = DAY_MODES.map((m) => toMin(v[m]));
    if (a == null || b == null || c == null || !(a < b && b < c)) { f.querySelector('[data-modes-error]').hidden = false; return; }
    ui.hoyManual = null;
    ui.hoyDir = 'r';
    commit({ ...state, settings: { ...state.settings, dayModes: v } });
    closeSheet();
    toast(v.auto ? 'Hoy cambiará de modo con la hora.' : 'Hoy solo cambia de modo cuando tú lo eliges.');
  },
  goal: (f) => {
    const id = f.dataset.id;
    const name = f.elements.name.value.trim();
    if (!name) { f.elements.name.focus(); return; }
    commit(upsertGoal(state, { id: id || uid(), name, color: f.elements.color.value, deadline: f.elements.deadline.value || null }));
    closeSheet();
  },
  project: (f) => {
    const id = f.dataset.id;
    const old = projectById(id);
    const name = f.elements.name.value.trim();
    if (!name) { f.elements.name.focus(); return; }
    const links = {};
    for (const k of ['obsidian', 'claude']) {
      const v = f.elements[k].value.trim();
      if (v) links[k] = v;
    }
    const raw = f.elements.repos.value.split(/[\s,]+/).filter(Boolean);
    const bad = raw.filter((v) => !cleanRepo(v));
    if (bad.length) { toast(`No entiendo «${bad[0]}». Escribe dueño/repo o el enlace de GitHub.`); f.elements.repos.focus(); return; }
    const repos = reposOf({ repos: raw });
    commit(upsertProject(state, { ...(old || { id: uid(), created: today }), name, goalId: f.elements.goal.value || null, links, repos }));
    closeSheet();
    toast(old ? 'Guardado.' : 'Proyecto creado. Añádele hitos y tareas.');
  },
  'repo-add': (f) => submitRepoAdd(f),
  milestone: (f) => {
    const id = f.dataset.id;
    const old = (state.milestones || []).find((m) => m.id === id);
    const name = f.elements.name.value.trim();
    if (!name) { f.elements.name.focus(); return; }
    commit(upsertMilestone(state, { ...(old || { id: uid(), projectId: f.dataset.project, done: null }), name, date: f.elements.date.value || null }));
    closeSheet();
  },
  win: (f) => {
    const text = f.elements.text.value.trim();
    if (!text) { f.elements.text.focus(); return; }
    commit(addWin(state, { date: f.dataset.day, text, projectId: f.elements.project?.value || null, source: 'manual' }));
    closeSheet();
    toast('Logro apuntado.');
  },
  money: (f) => {
    const id = f.dataset.id;
    const old = (state.money || []).find((m) => m.id === id);
    const kind = f.elements.kind.value;
    const amount = parseAmount(f.elements.amount.value);
    if (!amount) { f.elements.amount.focus(); toast('Escribe un importe, por ejemplo 2,40.'); return; }
    const date = f.elements.date.value || today;
    commit(upsertMoney(state, {
      ...(old || { id: uid(), at: new Date().toISOString(), via: 'manual' }),
      kind, amount, date,
      category: f.elements[`cat_${kind}`].value,
      note: f.elements.note.value.trim().slice(0, 80),
      projectId: f.elements.project?.value || null,
    }));
    ui.finMonth = monthOf(date);
    ui.finYear = Number(date.slice(0, 4));
    ui.finKind = kind;
    closeSheet();
    toast(old ? 'Guardado.' : `${kind === 'gasto' ? 'Gasto' : 'Ingreso'} apuntado: ${fmtMoney(amount, kind)}.`);
  },
  asset: (f) => {
    const id = f.dataset.id;
    const old = (state.assets || []).find((a) => a.id === id);
    const name = f.elements.aname.value.trim();
    if (!name) { f.elements.aname.focus(); return; }
    const raw = f.elements.value.value.trim();
    const value = /^0+([,.]0*)?$/.test(raw) ? 0 : parseAmount(raw);
    if (value === null) { f.elements.value.focus(); toast('Escribe el valor, por ejemplo 12.000.'); return; }
    const kind = f.elements.kind.value;
    commit(upsertAsset(state, {
      ...(old || { id: uid() }), name, kind, value, updated: today,
      category: kind === 'deuda' ? 'Deudas' : f.elements.cat_patrimonio.value,
    }));
    ui.finKind = 'patrimonio';
    closeSheet();
    toast(old ? 'Guardado.' : 'Añadido al patrimonio.');
  },
  cats: (f) => {
    const rows = [...f.querySelectorAll('[data-cat-row]')].map((r) => ({
      name: r.querySelector('[data-cat-name]').value,
      old: r.querySelector('[data-cat-name]').dataset.old || null,
      color: r.querySelector('[data-cat-color]').value,
    }));
    commit(setCategories(state, f.dataset.kind, rows));
    renderSheet();
    toast('Categorías guardadas.');
  },
  qty: (f) => {
    const { id, day } = f.dataset;
    const v = Math.max(0, Math.round(Number(f.elements.v.value) || 0));
    closeSheet();
    markWithCelebration(day, (s) => setLog(s, day, id, v || null));
  },
  'ai-key': (f) => addKey(f),
  'ai-key-edit': (f) => saveKeyEdit(f),
  'ai-chat': (f) => sendAi(f.elements.msg.value),
  'ai-session-rename': (f) => {
    ai = renameSession(ai, f.dataset.id, f.elements.title.value);
    ui.aiSessEdit = null;
    saveAi(ai);
    renderSheet();
  },
  'ai-mem-edit': (f) => {
    ai = editMemory(ai, f.dataset.id, f.elements.text.value);
    ui.aiMemEdit = null;
    saveAi(ai);
    renderSheet();
  },
  'ai-mem-add': (f) => {
    const r = addMemory(ai, f.elements.text.value, 'persona');
    if (r.error) { f.elements.text.focus(); return; }
    ai = r.ai;
    saveAi(ai);
    renderSheet();
    toast(r.duplicate ? 'Ya lo recordaba.' : 'Guardado en la memoria.');
  },
  settings: async (f) => {
    const reminder = f.elements.reminder.value || null;
    const closeReminder = f.elements.closeReminder.value || null;
    if (reminder || closeReminder) await reminders.askPermission();
    commit({ ...state, settings: { ...state.settings, theme: f.elements.light.checked ? 'light' : 'dark', reminder, closeReminder } });
    closeSheet();
    toast('Ajustes guardados.');
  },
};

document.addEventListener('click', (e) => {
  if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
  if (Date.now() - swipedAt < 350) { e.preventDefault(); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) fn(el, e);
});

/** Señalar una sección de un círculo de Finanzas muestra su nombre e importe en el centro. */
function finPreview(arc, chartEl) {
  const box = chartEl || arc?.closest('.fchart');
  if (!box) return;
  const k = box.querySelector('.fc-k'); const v = box.querySelector('.fc-v');
  const pinned = box.querySelector('.arc.on');
  const src = arc || pinned;
  box.classList.toggle('hovering', !!arc);
  box.querySelectorAll('.arc').forEach((a) => a.classList.toggle('hl', a === arc));
  if (src) { k.textContent = src.dataset.name; v.textContent = src.dataset.amount; v.classList.remove('neg'); }
  else { k.textContent = box.dataset.label; v.textContent = box.dataset.value; v.classList.toggle('neg', !!box.dataset.neg); }
}
document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const a = e.target.closest?.('.arc'); if (a) finPreview(a); } });
document.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'mouse') return;
  const a = e.target.closest?.('.arc');
  if (a && !a.contains(e.relatedTarget)) finPreview(null, a.closest('.fchart'));
});
document.addEventListener('focusin', (e) => { const a = e.target.closest?.('.arc'); if (a) finPreview(a); });
document.addEventListener('focusout', (e) => { const a = e.target.closest?.('.arc'); if (a) finPreview(null, a.closest('.fchart')); });
document.addEventListener('keydown', (e) => {
  const a = e.target.closest?.('.arc');
  if (a && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); actions['fin-seg'](a); }
});

document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  forms[f.dataset.form]?.(f);
});

document.addEventListener('change', (e) => {
  // El interruptor del tema se aplica al momento.
  if (e.target.id === 's-theme') {
    commit({ ...state, settings: { ...state.settings, theme: e.target.checked ? 'light' : 'dark' } });
  }
});

document.addEventListener('change', async (e) => {
  if (!e.target.matches('[data-import]')) return;
  const input = e.target;
  const file = input.files[0];
  input.value = ''; // permite volver a elegir el mismo archivo
  if (!file) return;
  if (file.size > 20e6) { toast('Ese archivo es demasiado grande para ser una copia.'); return; }
  const res = readBackup(await file.text());
  if (!res.ok) { toast(res.error); return; }
  openSheet({ type: 'restore', pending: res.state, exportedAt: res.exportedAt });
});

/** Sustituye todo el estado y deja la interfaz como recién abierta. */
function applyState(next) {
  ui.mapGoal = null;
  ui.hoyDay = today;
  ui.mapSel = today;
  ui.mapYear = fromKey(today).getFullYear();
  ui.onb.step = 0;
  commit(next);
  location.hash = '#hoy';
}

let noteTimer = null;
function saveNote(el) {
  clearTimeout(noteTimer);
  const key = el.dataset.note;
  if (!canEdit(key, today) || (state.notes?.[key] || '') === el.value.trim()) return;
  state = setNote(state, key, el.value);
  save(state);
}
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-note]');
  if (!el) return;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => saveNote(el), 300);
});
document.addEventListener('focusout', (e) => {
  const el = e.target.closest?.('[data-note]');
  if (el) saveNote(el);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.sheet) closeSheet();
});

// Mantener pulsada una tarea de cantidad abre el campo para escribir el número.
let pressTimer = null;
let suppressClick = false;
document.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('[data-press]');
  if (!row) return;
  pressTimer = setTimeout(() => {
    pressTimer = null;
    suppressClick = true;
    navigator.vibrate?.(10);
    openSheet({ type: 'qty', id: row.dataset.press, day: row.dataset.day });
  }, 450);
});
['pointerup', 'pointercancel', 'pointerleave', 'pointermove'].forEach((t) =>
  document.addEventListener(t, (e) => {
    if (t === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return;
    clearTimeout(pressTimer);
    pressTimer = null;
  }, true));
document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-press]')) e.preventDefault(); });

// Cambiar de pantalla no corta la grabación ni la respuesta: siguen en la barra flotante.
window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });
document.addEventListener('toggle', (e) => {
  if (e.target.matches?.('[data-usage]')) ui.aiUsageOpen = e.target.open;
  if (e.target.matches?.('[data-conn]')) { if (e.target.open) ui.panelConnOpen = e.target.dataset.conn; else if (ui.panelConnOpen === e.target.dataset.conn) ui.panelConnOpen = null; }
}, true);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installEvent = e; });
window.addEventListener('storage', (e) => {
  if (e.key === 'entropia:v1') { state = load(); render(); }
  if (e.key === 'entropia:ia' && !ui.aiBusy) { ai = loadAi(); render(); }
});

// Deslizar a los lados en Hoy pasa al modo anterior o al siguiente.
let swipe = null;
let swipedAt = 0;
document.addEventListener('pointerdown', (e) => {
  swipe = e.isPrimary && e.target.closest('.hoy-swipe') && !e.target.closest('textarea, input, .strip-wrap') && ui.hoyDay === today
    ? { x: e.clientX, y: e.clientY } : null;
});
document.addEventListener('pointercancel', () => { swipe = null; });
document.addEventListener('pointerup', (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
  const n = DAY_MODES.indexOf(hoyMode()) + (dx < 0 ? 1 : -1);
  if (n < 0 || n >= DAY_MODES.length) return;
  swipedAt = Date.now();
  clearTimeout(pressTimer);
  pressTimer = null;
  setHoyMode(DAY_MODES[n]);
});

// A medianoche el día se cierra y la app pasa al siguiente; a sus horas, Hoy cambia de modo.
function tick() {
  const typing = document.activeElement?.matches?.('textarea, input');
  if (route() === 'hoy' && ui.hoyDay === todayKey() && ui.hoyShown && !ui.sheet && !typing && hoyMode() !== ui.hoyShown) {
    ui.hoyDir = 'r';
    render();
  }
  const now = todayKey();
  if (now !== today) {
    today = now;
    ui.hoyDay = today;
    ui.mapSel = today;
    ui.mapYear = fromKey(today).getFullYear();
    render();
    reminders.schedule(state.settings, () => dayStats(state, today, today));
  }
}
setInterval(tick, 30e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); syncBridge(); runRemoteSync(); maybeGithub(); maybePanel(); } });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo offline */ });
}

render();
reminders.schedule(state.settings, () => dayStats(state, today, today));
handleAuthReturn();
handleGithubReturn();
setTimeout(() => { syncBridge(); runRemoteSync(); maybeGithub(); }, 1500);
