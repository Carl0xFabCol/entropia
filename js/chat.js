// Kelvin: el chat, las claves de IA, la elección de modelo, la voz, el historial y la memoria.
// app.js le pasa las piezas comunes con initChat() y reparte sus acciones y formularios.
import { toKey, todayKey, addDays } from './dates.js';
import { uid } from './store.js';
import { icons } from './icons.js';
import { providerIcons } from './provider-icons.js';
import { kelvin } from './learn/kelvin.js';
import { esc, plural } from './learn/text.js';
import { PROVIDERS, providerName, detectProvider, maskKey, loadAi, saveAi, currentPick, preferredModel, addUsage, usageSummary } from './ai-keys.js';
import { listModels, isFree, toolOnly } from './ai-providers.js';
import { MAX_SECONDS, canRecord, pickTranscriber, voiceAvailable, startRecording, transcribeBlob, startDictation } from './ai-voice.js';
import { runAgent } from './ai-agent.js';
import { specialties, dueForCheck, checkModel, healthKey } from './ai-models.js';
import { archiveCurrent, resumeSession, renameSession, deleteSession, sessionList, matchesSession, addMemory, removeMemory, editMemory, memoryBlock, MEMORY_LEN } from './ai-sessions.js';

let host = null; // { render, renderSheet, openSheet, closeSheet, sheet, route, nav, toast, busy, progress, courses }
export const initChat = (h) => { host = h; };
const render = () => host.render();
const renderSheet = () => host.renderSheet();
const openSheet = (s) => host.openSheet(s);
const closeSheet = () => host.closeSheet();
const route = () => host.route();
const toast = (t) => host.toast(t);
const sheetRoot = document.getElementById('sheet');

// Claves, conversación y memoria: van en `entropia:ia`, aparte de lo aprendido.
let ai = loadAi();
const ui = {
  aiDraft: loadDraft(), aiBusy: false, aiUnread: false, aiAbort: null, aiKeyEdit: null, aiKeyDel: null, aiScroll: false, aiRec: null, aiTranscribing: false,
  aiProv: '', aiOnlyFree: false, aiOnlyActive: false, aiMaintaining: false, aiMaintainedAt: 0,
};

/** Lo que necesita el tutor de las lecciones para usar la misma clave. */
export const chatAi = {
  ready: () => !!currentPick(ai),
  pick: () => { const p = currentPick(ai); return p && { ...keyById(p.keyId), model: p.model }; },
  used: (k, usage) => { ai = addUsage(ai, { provider: k.provider, model: k.model, ...usage }); saveAi(ai); },
};

/** Otra pestaña ha cambiado lo guardado: se vuelve a leer, salvo que haya una respuesta en camino. */
export function reloadChat() {
  if (!ui.aiBusy) ai = loadAi();
}

/** Tras borrar los datos del dispositivo: para lo que esté en marcha y vacía el chat. */
export function resetChat() {
  if (ui.aiRec) cancelRecording();
  ui.aiAbort?.abort();
  Object.assign(ui, { aiAbort: null, aiBusy: false, aiUnread: false, aiDraft: '' });
  ai = loadAi();
}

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
        if (host.sheet() === 'ai-models') renderSheet();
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
        <p class="hint">Entrada / salida. Cada mensaje envía también la conversación, por eso la entrada pesa más. ${sum.all.hasCost ? 'El coste solo lo informa OpenRouter.' : ''}</p>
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
  // En conversaciones de versiones anteriores hay respuestas que solo eran tarjetas de cambios.
  if (!m.text && !m.memories?.length) return '';
  return `
    <div class="msg bot">
      ${m.text ? md(m.text) : ''}
      ${(m.memories || []).map(memoryNote).join('')}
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
  const today = todayKey();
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
      <span class="body"><span class="name">Lo que recuerda Kelvin</span><span class="meta">${n ? plural(n, 'recuerdo', 'recuerdos') : 'Nada todavía'}</span></span>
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
        <span class="body">${esc(m.text)}<span class="meta">${m.source === 'persona' ? 'Añadido por ti' : 'Lo guardó Kelvin'} · ${esc(whenShort(m.at))}</span></span>
        <button type="button" class="icon-btn sm" data-act="ai-mem-edit" data-id="${m.id}" aria-label="Editar recuerdo">${icons.pencil}</button>
        <button type="button" class="icon-btn sm" data-act="ai-mem-del" data-id="${m.id}" aria-label="Borrar recuerdo">${icons.trash}</button>
      </div>`)).join('');
  return `
  <h2 id="sheet-title">${s.back ? `<button type="button" class="icon-btn sm back" data-act="ai-sheet-back" data-back="${s.back}" aria-label="Volver">${icons.left}</button>` : ''}Lo que recuerda Kelvin</h2>
  <div class="stack">
    <p class="hint">Kelvin guarda aquí lo que le cuentas y conviene recordar (qué estudias, qué te cuesta, cómo prefieres las explicaciones) y lo tiene en cuenta en todas las conversaciones. También puedes pedirle en el chat que olvide algo.</p>
    ${list.length ? `<div class="memlist">${rows}</div>` : '<p class="hint"><em>Todavía no recuerda nada.</em></p>'}
    <form data-form="ai-mem-add" class="key-row mem-add" autocomplete="off">
      <input name="text" class="input" maxlength="${MEMORY_LEN}" placeholder="Añadir algo que deba saber" aria-label="Añadir recuerdo">
      <button type="submit" class="btn sm">Añadir</button>
    </form>
    ${list.length ? `<button type="button" class="btn ghost sm" data-act="ai-mem-clear">${ui.aiMemClear ? 'Toca otra vez para borrar toda la memoria' : 'Borrar toda la memoria'}</button>` : ''}
  </div>`;
}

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
  if (route() === 'ia' || host.busy()) return '';
  if (ui.aiRec) {
    return `<div class="ai-dock rec" role="group" aria-label="Grabando mensaje de voz">
      <span class="rec-dot" aria-hidden="true"></span>
      <span class="dock-text">${ui.aiRec.dictation ? 'Dictando' : 'Grabando'} <span class="mono" data-rec-time>${recTime()}</span></span>
      <button type="button" class="icon-btn sm" data-act="ai-rec-cancel" aria-label="Descartar audio">${icons.trash}</button>
      <button type="button" class="btn primary sm" data-act="ai-rec-stop">Parar</button>
    </div>`;
  }
  if (ui.aiTranscribing) return `<a class="ai-dock" href="#ia"><span class="spinner" aria-hidden="true"></span><span class="dock-text">Transcribiendo tu audio…</span></a>`;
  if (ui.aiBusy) return `<a class="ai-dock" href="#ia"><span class="spinner" aria-hidden="true"></span><span class="dock-text">Kelvin está respondiendo…</span><span class="dock-go">Ver</span></a>`;
  if (ui.aiUnread) {
    return `<div class="ai-dock">
      <a class="dock-text" href="#ia">Kelvin ha respondido</a>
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

/** Apartado de Ajustes: claves, memoria y consumo. */
export function aiSection() {
  const rows = ai.keys.map((k) => {
    if (ui.aiKeyEdit === k.id) return keyEditRow(k);
    const free = (k.models || []).filter((m) => isFree(k.provider, m)).length;
    const name = esc(providerName(k.provider));
    return `
    <div class="key-row">
      ${pIcon(k.provider)}
      <div class="body">
        <div class="name">${name}</div>
        <div class="meta"><span class="mono">${esc(maskKey(k.key))}</span> · ${plural(k.models?.length || 0, 'modelo', 'modelos')}${free ? `, ${free} gratis` : ''}</div>
      </div>
      <button type="button" class="icon-btn sm" data-act="ai-key-edit" data-id="${k.id}" aria-label="Editar clave de ${name}">${icons.pencil}</button>
      ${ui.aiKeyDel === k.id
    ? `<button type="button" class="btn danger sm" data-act="ai-key-del" data-id="${k.id}">¿Eliminar?</button>`
    : `<button type="button" class="icon-btn sm" data-act="ai-key-del" data-id="${k.id}" aria-label="Eliminar clave de ${name}">${icons.trash}</button>`}
    </div>`;
  }).join('');
  return `
  <div class="stack" style="margin-top:24px">
    <h3 class="section-title" id="ajustes-ia">Kelvin, tu tutor con IA</h3>
    <p class="hint">Te acompaña en las lecciones, crea otras a medida y responde en el chat. Usa tu propia clave.</p>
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
      <span class="body"><span class="name">Lo que recuerda Kelvin</span><span class="meta">${ai.memory?.length ? plural(ai.memory.length, 'recuerdo', 'recuerdos') : 'Nada todavía'}</span></span>
    </button></div>
    ${usageSection()}
    <p class="hint">Las claves, las conversaciones y la memoria se guardan solo en este dispositivo. Al hablar con Kelvin, la conversación, su memoria y un resumen de tu progreso se envían al proveedor que elijas; nada pasa por servidores de Entropía. Cada proveedor cobra el uso en tu cuenta.</p>
  </div>`;
}

const SUGGESTIONS = [
  'Explícame qué es una derivada con un ejemplo',
  '¿Qué curso me recomiendas ahora?',
  'Ponme un acertijo de lógica',
  '¿Por qué el cielo es azul?',
];

export function viewIa() {
  const pick = currentPick(ai);
  const k = pick && keyById(pick.keyId);
  let body;
  if (!pick) {
    body = `<div class="card empty"><p>Para hablar con Kelvin, añade en Ajustes una clave de OpenRouter, Claude, OpenAI o Google AI Studio. Verás cuáles tienen modelos gratis. Mientras tanto, en las lecciones ya te doy pistas.</p>
      <button type="button" class="btn primary" data-act="settings-ai">Añadir una clave</button></div>`;
  } else {
    const intro = ai.chat.length ? '' : `
      <div class="card stack ai-intro">
        <p style="margin:0">Pregúntale lo que quieras entender: te hará pensar antes de contártelo. Sabe cómo vas en los cursos y recuerda lo importante de una conversación a otra.</p>
        <p class="hint">Lo que escribes, su memoria y un resumen de tu progreso se envían a ${esc(providerName(k.provider))} con tu clave.</p>
        <div class="chips">${SUGGESTIONS.map((t) => `<button type="button" class="chip" data-act="ai-suggest" data-text="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </div>`;
    body = `
      ${intro}
      <section class="msgs" aria-label="Conversación" aria-live="polite">
        ${ai.chat.map(messageHtml).join('')}
        ${ui.aiBusy ? '<div class="msg bot typing" aria-label="Pensando"><span></span><span></span><span></span></div>' : ''}
      </section>`;
  }
  return `
  <main class="screen chat-screen">
    <header class="chat-top">
      <div class="chat-title">
        ${kelvin(ui.aiBusy ? 'piensa' : 'hola', 38)}<h1>Kelvin</h1>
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
  ${pick ? composer() : ''}
  ${host.nav('ia')}`;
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
      provider: k.provider, key: k.key, model: pick.model, today: todayKey(), chat: ai.chat, signal: controller.signal,
      progress: host.progress(), courses: host.courses(),
      memory: {
        block: memoryBlock(ai.memory),
        remember: (t) => { const r = addMemory(ai, t); ai = r.ai; return r; },
        forget: (id) => { const r = removeMemory(ai, id); ai = r.ai; return r; },
      },
    });
    ai = addUsage(ai, { provider: k.provider, model: pick.model, ...out.usage });
    setHealth(k, pick.model, { ok: true, why: 'ha respondido en el chat' });
    if (controller.signal.aborted) return;
    ai.chat.push({ id: uid(), role: 'assistant', model: pick.model, at: new Date().toISOString(), text: out.text, ...(out.memories.length ? { memories: out.memories } : {}) });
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

export const chatActions = {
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
    renderSheet();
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
};

document.addEventListener('input', (e) => {
  if (e.target.matches?.('[data-key-input]')) onKeyInput(e.target);
  if (e.target.id === 'ai-input') { ui.aiDraft = e.target.value; growInput(e.target); syncComposerButtons(e.target); persistDraft(); }
});
document.addEventListener('cs-change', (e) => {
  const cs = e.target;
  if (cs.dataset.cs === 'key-provider') {
    cs.dataset.manual = e.detail ? '1' : '';
    const input = cs.closest('form').querySelector('[data-key-input]');
    if (input) onKeyInput(input);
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

export const chatForms = {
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
};

export const chatSheets = { 'ai-models': sheetModels, 'ai-prov': sheetProviders, 'ai-history': sheetHistory, 'ai-memory': sheetMemory };

/** Después de pintar cualquier pantalla: aviso flotante, borrador y, en el chat, foco y scroll. */
export function afterChatRender(inChat, focused, y) {
  if (inChat) ui.aiUnread = false;
  updateAiDock();
  persistDraft();
  if (!inChat) return;
  afterIaRender(focused, y);
  if (!ui.aiMaintaining && ai.keys.length && Date.now() - ui.aiMaintainedAt > 10 * 60e3) {
    ui.aiMaintainedAt = Date.now();
    setTimeout(maintainModels, 400);
  }
}

document.addEventListener('toggle', (e) => { if (e.target.matches?.('[data-usage]')) ui.aiUsageOpen = e.target.open; }, true);
