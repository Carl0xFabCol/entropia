// Pantallas de aprendizaje: inicio, cursos, tablero de un curso, juegos, liga, perfil y bienvenida.
// app.js le pasa el estado y las piezas comunes; aquí se decide qué se ve y cómo se abre cada sesión.
import { AREAS, COURSES, PATHS, LEVELS, areaOf, courseById, findLesson, stepByKey, practiceSteps, checkSteps, gameStep, dailyPuzzle } from './catalog.js';
import {
  TIERS, learnOf, streakInfo, streakTarget, leagueInfo, leagueTable, totalXp, xpOn, dueReviews, courseProgress, courseLessons, nextLesson,
  lessonState, recommend, finishSession, skipLessons, arcadeResult, addProblems, activeDay, mondayOf, weakLessons, STREAK_PROBLEMS, CHARGE_MAX,
} from './engine.js';
import { GAMES, GAME_IDS } from './games.js';
import { openPlayer, savedSession } from './player.js';
import { askTutor, createLesson, safeSteps } from './tutor.js';
import { isGraded } from './checks.js';
import { mount } from './widgets.js';
import { kelvin, kelvinSays, makeSfx } from './kelvin.js';
import { homeAdvice, courseAdvice, chatIdeas } from './coach.js';
import { reduced } from './motion.js';
import { li, GAME_ICON } from './icons.js';
import { rng } from './rng.js';
import { esc, inline, plural } from './text.js';
import { addDays, shortDate, weekday, WEEKDAY_INITIALS, WEEKDAYS, capitalize } from '../dates.js';
import { icons } from '../icons.js';

const PLAY = ['leccion', 'practica', 'prueba', 'repaso', 'puzle', 'juego', 'mia'];
const MOTIVES = [['curiosidad', 'Curiosidad: me gusta entender cosas', 'spark'], ['mente', 'Mantener la cabeza en forma', 'brain'], ['estudios', 'Me ayuda con los estudios', 'book'], ['trabajo', 'Lo necesito para trabajar', 'code'], ['ensenar', 'Quiero enseñárselo a alguien', 'user']];
const MATH = [['Contar y repartir', '3/4 de 20'], ['Ecuaciones sencillas', '2x + 3 = 11'], ['Funciones y gráficas', 'y = 2x + 1'], ['Cálculo', 'la derivada de x²']];
const GOALS = [[1, 'Tranquilo', '1 concepto al día · 5 min'], [2, 'Constante', '2 conceptos al día · 10 min'], [3, 'Intenso', '3 conceptos al día · 15 min']];
const vars = (a) => `--c:${a.c};--c2:${a.c2};--deep:${a.deep}`;

export function createLearn(d) {
  const L = () => learnOf(d.state());
  const today = () => d.today();
  const set = (l) => d.commit({ ...d.state(), learn: l });
  const streak = (l = L()) => streakInfo(l, today());
  const sfx = makeSfx(() => L().prefs.sound !== false);
  const ui = { area: null, q: '', onb: { step: 0, solved: false, motive: null, areas: [], level: 1, goal: 1, reminder: '' }, making: null, makeErr: '', topic: '', del: null };
  let player = null; let playing = null; let demo = null;

  // ——— Piezas ———
  const tile = (icon, a, cls = '') => `<span class="c-tile ${cls}" style="${vars(a)}">${li[icon] || li.spark}</span>`;
  const cellsBar = (done, total) => `<span class="c-cells" role="img" aria-label="${done} de ${total} conceptos">${total <= 14 ? Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('') : ''}</span>`;
  const back = (href, label) => `<a href="${href}" class="icon-btn" aria-label="${label}">${icons.left}</a>`;

  /** Kelvin con un consejo: { mood, text, act } de coach.js. */
  const advice = (a, opts = {}) => kelvinSays(a.mood, inline(a.text), { ...opts, extra: `${a.act ? `<a class="btn sm primary" href="${a.act.go}">${esc(a.act.label)}</a>` : ''}${opts.extra || ''}` });
  const due = (l, t) => dueReviews(l, t).filter(stepByKey).length;

  function weekCells(l = L()) {
    const s = streak(l); const mon = mondayOf(today());
    return Array.from({ length: 7 }, (_, i) => {
      const k = addDays(mon, i); const on = activeDay(l, k);
      return { label: WEEKDAY_INITIALS[i], cls: k === today() ? 'today' : '', cell: on ? 'l4' : s.saved.has(k) ? 'brk' : k > today() ? 'future' : k === today() ? 'wait' : 'none', title: `${WEEKDAYS[i]}: ${on ? 'aprendiste' : s.saved.has(k) ? 'protegido' : k > today() ? 'por venir' : 'sin aprender'}` };
    });
  }

  function chips() {
    const s = streak(); const lg = leagueInfo(L(), today()); const t = TIERS[lg.tier];
    return `<div class="l-chips">
      <a href="#tu" class="l-chip ${s.todayDone ? 'lit' : ''}" aria-label="Racha de ${plural(s.count, 'día', 'días')}">${li.flame}<b>${s.count}</b></a>
      <a href="#tu" class="l-chip" aria-label="${plural(s.charges, 'carga', 'cargas')} para proteger la racha">${li.bolt}<b>${s.charges}</b></a>
      <a href="#liga" class="l-chip" style="--t:${t.color}" aria-label="Liga ${t.name}: ${lg.xp} XP esta semana"><i class="t-dot"></i><b>${lg.xp}</b> XP</a></div>`;
  }

  function courseCard(c, l = L()) {
    const a = areaOf(c.area); const p = courseProgress(l, c);
    return `<a href="#curso/${c.id}" class="course" style="${vars(a)}">${tile(c.icon, a)}<span class="grow"><span class="c-name">${esc(c.name)}</span><span class="c-desc">${esc(c.desc)}</span>
      <span class="c-meta">${p.done ? cellsBar(p.done, p.total) : `<span>${plural(p.total, 'concepto', 'conceptos')}</span><span>${LEVELS[c.level]}</span>`}</span></span></a>`;
  }

  function continueCard(c, l) {
    const a = areaOf(c.area); const n = nextLesson(l, c); const p = courseProgress(l, c); const half = n && savedSession(n.id);
    return `<section class="go-card" style="${vars(a)}">
      <div class="go-top">${tile(c.icon, a, 'xl')}<div class="grow"><a href="#curso/${c.id}" class="go-course">${esc(c.name)}</a><div class="go-lesson">${n ? esc(n.name) : 'Curso completo'}</div>${n ? `<div class="go-sub">${esc(n.sub)}</div>` : ''}</div></div>
      ${cellsBar(p.done, p.total)}
      ${n ? `<a class="btn big primary" href="#leccion/${n.id}">${half ? 'Seguir donde lo dejaste' : p.done ? 'Continuar' : 'Empezar'}</a>` : `<a class="btn big" href="#curso/${c.id}">Practicar lo aprendido</a>`}
</section>`;
  }

  // ——— Inicio ———
  function viewHome() {
    const l = L(); const t = today();
    const s = streak(l); const day = l.days[t] || { p: 0, c: 0, s: 0 }; const goal = l.prefs.goal || 1; const left = due(l, t); const pz = dailyPuzzle(t);
    const active = Object.keys(l.enrolled).map(courseById).filter((c) => c && courseProgress(l, c).pct < 1).sort((a, b) => (b.id === l.cur) - (a.id === l.cur) || (l.enrolled[b.id] > l.enrolled[a.id] ? 1 : -1)).slice(0, 4);
    const rec = recommend(l, COURSES.filter((c) => !l.enrolled[c.id]), 4); const main = active.length ? active : rec.slice(0, 1);
    const lg = leagueInfo(l, t);
    const nx = main[0] && nextLesson(l, main[0]);
    const tip = homeAdvice({ l, today: t, course: main[0], half: !!(nx && savedSession(nx.id)), courses: COURSES, puzzle: pz });
    const plan = [
      { on: day.c >= goal, t: goal > 1 ? `${goal} conceptos` : 'Un concepto', m: `${Math.min(day.c, goal)} de ${goal}`, h: nx ? `#leccion/${nx.id}` : '#cursos', i: 'book' },
      ...(left || day.s ? [{ on: !left || day.s > 0, t: 'Repasar', m: left ? plural(Math.min(left, 8), 'problema', 'problemas') : 'Al día', h: left ? '#repaso' : null, i: 'repeat' }] : []),
      { on: !!l.puzzles[t], t: `Puzle del día: ${pz.name}`, m: l.puzzles[t] ? 'Resuelto' : `Nivel ${pz.level} · +40 XP`, h: '#puzle', i: GAME_ICON[pz.id] },
    ];
    return `<main class="screen learn">
      <header class="head"><div><div class="kicker">${esc(d.hello())}</div><h1>Aprender</h1></div><div class="head-actions">${d.gear()}</div></header>
      ${advice(tip, { size: 92, cls: 'hero', extra: '<a class="btn sm" href="#ia">Preguntarme algo</a>' })}
      <section class="lit"><div class="lit-week" aria-label="Esta semana">${weekCells(l).map((w) => `<span class="${w.cls}" title="${esc(w.title)}"><i class="cell ${w.cell}"></i>${w.label}</span>`).join('')}</div>
        ${chips()}</section>
      <div class="go-row ${main.length > 1 ? 'many' : ''}">${main.map((c) => continueCard(c, l)).join('')}</div>
      <section><h2 class="l-h">Hoy</h2><div class="plan">${plan.map((p) => `<${p.h ? `a href="${p.h}"` : 'div'} class="plan-row ${p.on ? 'on' : ''}"><span class="p-ico">${li[p.i] || li.spark}</span><span class="grow"><b>${esc(p.t)}</b><small>${esc(p.m)}</small></span><i class="cell ${p.on ? 'l4' : 'none'}"></i></${p.h ? 'a' : 'div'}>`).join('')}</div>${s.todayDone ? '' : `<p class="hint plan-hint">Un concepto o ${STREAK_PROBLEMS} problemas encienden la casilla de hoy.</p>`}</section>
      ${makeCard()}
      <section><div class="l-hrow"><h2 class="l-h">Juegos</h2><a href="#juegos">Ver los ${GAME_IDS.length}</a></div><div class="rail">${pickGames(l).map((id) => gameCard(id, l)).join('')}</div></section>
      ${rec.length ? `<section><div class="l-hrow"><h2 class="l-h">Para ti</h2><a href="#cursos">Todos los cursos</a></div><div class="courses">${(active.length ? rec : rec.slice(1)).slice(0, 3).map((c) => courseCard(c, l)).join('')}</div></section>` : ''}
      <a href="#liga" class="lg-mini" style="--t:${TIERS[lg.tier].color}">${badge(lg.tier, 44)}<span class="grow"><b>Liga ${TIERS[lg.tier].name}</b><small>${lg.xp >= lg.goal ? 'Meta alcanzada: subes el lunes' : `${lg.goal - lg.xp} XP para subir · ${plural(lg.daysLeft, 'día', 'días')}`}</small><span class="lg-bar"><i style="width:${Math.min(100, (lg.xp / lg.goal) * 100)}%"></i></span></span></a>
    </main>${d.nav('aprender')}`;
  }
  const pickGames = (l) => [...GAME_IDS].sort((a, b) => ((l.arcade[b]?.at || '') > (l.arcade[a]?.at || '') ? 1 : -1)).slice(0, 6);

  function makeCard() {
    const l = L(); const mine = l.custom.length;
    return `<section class="make"><div class="make-top">${kelvin(ui.making ? 'piensa' : 'hola', 64, !!ui.making)}<div class="grow"><h2 class="l-h">Pídele una lección a Kelvin</h2><p>De lo que quieras: volcanes, ajedrez, la Revolución francesa…</p></div></div>
      ${d.ai.ready() ? `<form data-form="learn-make" class="make-form"><input class="input" name="topic" maxlength="200" placeholder="Quiero entender…" aria-label="Tema de la lección" value="${esc(ui.topic)}" ${ui.making ? 'disabled' : ''} required><button type="submit" class="btn primary" ${ui.making ? 'disabled' : ''}>${ui.making ? '<span class="spinner"></span>' : 'Crear'}</button></form>${ui.making ? '<p class="hint" role="status">Preparando problemas. Puedes seguir usando la app.</p>' : ''}${ui.makeErr ? `<p class="hint bad" role="alert">${esc(ui.makeErr)}</p>` : ''}`
    : '<button type="button" class="btn" data-act="learn-connect">Conectar una IA</button>'}
      ${mine ? `<div class="mine">${[...l.custom].reverse().slice(0, 5).map((x) => `<div class="mine-row"><a href="#mia/${encodeURIComponent(x.id)}"><i class="cell ${l.done[x.id] ? 'l4' : 'none'}"></i><span class="grow">${esc(x.name)}</span></a>${ui.del === x.id ? `<button type="button" class="btn danger sm" data-act="learn-custom-del" data-id="${esc(x.id)}">¿Borrar?</button>` : `<button type="button" class="icon-btn sm" data-act="learn-custom-del" data-id="${esc(x.id)}" aria-label="Borrar ${esc(x.name)}">${icons.close}</button>`}</div>`).join('')}</div><p class="hint">Las escribe una IA: pueden tener errores.</p>` : ''}</section>`;
  }

  // ——— Cursos ———
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  /** Texto en el que se busca cada curso: se prepara una vez, no en cada letra. */
  const haystack = new Map();
  const textOf = (c) => { if (!haystack.has(c)) haystack.set(c, norm(`${c.name} ${c.desc} ${areaOf(c.area).name} ${courseLessons(c).map((x) => `${x.name} ${x.sub}`).join(' ')}`)); return haystack.get(c); };
  function courseResults() {
    const l = L(); const q = norm(ui.q.trim());
    const hit = (c) => !q || textOf(c).includes(q);
    const groups = AREAS.filter((a) => !ui.area || a.id === ui.area).map((a) => ({ a, cs: COURSES.filter((c) => c.area === a.id && hit(c)) })).filter((g) => g.cs.length);
    return groups.map((g) => `<section><h2 class="l-h area" style="${vars(g.a)}"><i></i>${esc(g.a.name)}</h2><div class="courses">${g.cs.map((c) => courseCard(c, l)).join('')}</div></section>`).join('') || `<div class="card empty"><p>No hay ningún curso sobre «${esc(ui.q)}».</p>${d.ai.ready() ? '<a class="btn" href="#aprender" data-act="learn-ask-topic">Pedírselo a Kelvin</a>' : ''}</div>`;
  }
  function viewCourses() {
    const l = L();
    return `<main class="screen learn wide"><header class="head"><h1>Cursos</h1><div class="head-actions">${d.gear()}</div></header>
      <input class="input" type="search" id="course-q" placeholder="Buscar un tema" aria-label="Buscar un tema" value="${esc(ui.q)}" autocomplete="off">
      <div class="chips scroll"><button type="button" class="chip" data-act="learn-area" data-v="" aria-pressed="${!ui.area}">Todo</button>${AREAS.map((a) => `<button type="button" class="chip" data-act="learn-area" data-v="${a.id}" aria-pressed="${ui.area === a.id}"><span class="dot" style="background:${a.c}"></span>${esc(a.name)}</button>`).join('')}</div>
      ${ui.area || ui.q ? '' : `<section><h2 class="l-h">Rutas</h2><div class="rail">${PATHS.map((p) => { const cs = p.courses.map(courseById); const done = cs.reduce((n, c) => n + courseProgress(l, c).done, 0); const tot = cs.reduce((n, c) => n + courseProgress(l, c).total, 0); return `<button type="button" class="path-card" data-act="learn-path" data-id="${p.id}"><span class="p-stack">${cs.slice(0, 4).map((c) => tile(c.icon, areaOf(c.area), 'sm')).join('')}</span><b>${esc(p.name)}</b><small>${esc(p.desc)}</small><span class="lg-bar"><i style="width:${(done / tot) * 100}%"></i></span></button>`; }).join('')}</div></section>`}
      <div id="course-results">${courseResults()}</div></main>${d.nav('cursos')}`;
  }
  function sheetPath({ id }) {
    const p = PATHS.find((x) => x.id === id); const l = L();
    return `<h2 id="sheet-title">${esc(p.name)}</h2><p class="hint" style="margin-bottom:14px">${esc(p.desc)}</p><div class="courses">${p.courses.map((c) => courseCard(courseById(c), l)).join('')}</div>`;
  }

  /** Tablero del curso: cada concepto es una casilla que se enciende. */
  function viewCourse(id) {
    const c = courseById(id); if (!c) { location.replace('#cursos'); return ''; }
    const l = L(); const a = areaOf(c.area); const p = courseProgress(l, c); const n = nextLesson(l, c); const tip = courseAdvice(l, c); let k = 0;
    const units = c.units.map((u, ui2) => {
      const done = u.lessons.filter((x) => l.done[x.id]).length; const all = done === u.lessons.length; const ck = l.checks[`${c.id}:${ui2}`];
      return `<section class="unit"><header><div><small>Nivel ${ui2 + 1}</small><h2>${esc(u.name)}</h2></div><span class="num">${done}/${u.lessons.length}</span></header>
        <ol class="board">${u.lessons.map((x) => { const st = lessonState(l, c, x.id); const off = [0, 1, 2, 1][k++ % 4]; const r = l.done[x.id]; return `<li style="--o:${off}"><button type="button" class="node ${st}" data-act="learn-lesson" data-id="${x.id}" aria-label="${esc(x.name)}: ${st === 'done' ? `hecho, ${r.best} %` : st === 'next' ? 'siguiente' : 'aún no'}"><span class="n-cell" style="--g:${st === 'done' ? 35 + (r.best * 0.65) : 0}%">${st === 'done' ? icons.checkThin : st === 'next' ? icons.play : li.lock}</span><span class="n-txt"><b>${esc(x.name)}</b><small>${esc(x.sub)}</small>${l.prac[x.id] ? `<small class="n-prac">${li.repeat}Práctica ${l.prac[x.id].best} %</small>` : ''}</span></button></li>`; }).join('')}
        <li style="--o:${[0, 1, 2, 1][k++ % 4]}"><a class="node test ${ck?.best >= 80 ? 'done' : ''}" href="#prueba/${c.id}/${ui2}"><span class="n-cell" style="--g:100%">${li.crown}</span><span class="n-txt"><b>Prueba de nivel</b><small>${ck ? `Mejor resultado: ${ck.best} %` : all ? 'Demuestra lo que sabes' : '¿Ya te lo sabes? Sáltate el nivel'}</small></span></a></li></ol></section>`;
    }).join('');
    return `<main class="screen learn course-page" style="${vars(a)}"><header class="c-head">${back('#cursos', 'Volver a cursos')}<div class="c-hero">${tile(c.icon, a, 'xl')}<div><small>${esc(a.name)} · ${LEVELS[c.level]}</small><h1>${esc(c.name)}</h1></div></div><p>${esc(c.desc)}</p>
      ${cellsBar(p.done, p.total)}${n ? `<a class="btn big primary" href="#leccion/${n.id}">${p.done ? 'Continuar' : 'Empezar'}: ${esc(n.name)}</a>` : ''}${tip ? advice(tip, { size: 60 }) : ''}</header>${units}</main>${d.nav('cursos')}`;
  }
  function sheetLesson({ id }) {
    const hit = findLesson(id); if (!hit) return ''; const { course: c, ui: u, lesson: x } = hit; const l = L(); const a = areaOf(c.area); const st = lessonState(l, c, id); const r = l.done[id]; const nx = nextLesson(l, c);
    return `<div style="${vars(a)}"><h2 id="sheet-title">${esc(x.name)}</h2><p class="hint">${esc(x.sub)} · ${plural(x.steps.filter(isGraded).length, 'problema', 'problemas')} · unos ${Math.max(3, Math.round(x.steps.length * 0.8))} min${r ? ` · mejor resultado ${r.best} %` : ''}</p>
      <div class="stack" style="margin-top:18px">${st === 'locked' ? `<p class="hint">Va después de «${esc(nx.name)}». Puedes seguir el orden, saltarte el nivel con la prueba o abrirlo igualmente.</p><a class="btn primary big" href="#leccion/${nx.id}">Ir a «${esc(nx.name)}»</a><a class="btn big" href="#prueba/${c.id}/${u}">Hacer la prueba del nivel</a><a class="btn ghost big" href="#leccion/${id}">Abrirlo igualmente</a>`
    : st === 'done' ? `<a class="btn primary big" href="#practica/${id}">Practicar</a><a class="btn big" href="#leccion/${id}">Repetir el concepto</a>` : `<a class="btn primary big" href="#leccion/${id}">${savedSession(id) ? 'Seguir donde lo dejaste' : 'Empezar'}</a>`}</div></div>`;
  }

  // ——— Juegos ———
  function gameCard(id, l) {
    const g = GAMES[id]; const a = areaOf(g.area); const r = l.arcade[id];
    return `<a class="game" href="#juego/${id}" style="${vars(a)}">${tile(GAME_ICON[id], a)}<b>${esc(g.name)}</b><small>${r?.best ? `Nivel ${r.best} superado` : esc(g.skill)}</small></a>`;
  }
  function viewGames() {
    const l = L(); const t = today(); const pz = dailyPuzzle(t);
    return `<main class="screen learn wide"><header class="head p-head">${back('#aprender', 'Volver a Aprender')}<h1>Juegos</h1><span></span></header>
      <a class="go-card puzzle" href="#puzle" style="${vars(areaOf(GAMES[pz.id].area))}"><div class="go-top">${tile(GAME_ICON[pz.id], areaOf(GAMES[pz.id].area), 'xl')}<div class="grow"><span class="go-course">Puzle del día · ${capitalize(WEEKDAYS[weekday(t)])}</span><div class="go-lesson">${esc(pz.name)}</div><div class="go-sub">${l.puzzles[t] ? 'Resuelto. Mañana, otro.' : `Nivel ${pz.level} de 7 · +40 XP`}</div></div></div></a>
      ${AREAS.map((a) => { const gs = GAME_IDS.filter((id) => GAMES[id].area === a.id); return gs.length ? `<section><h2 class="l-h area" style="${vars(a)}"><i></i>${esc(a.name)}</h2><div class="games">${gs.map((id) => gameCard(id, l)).join('')}</div></section>` : ''; }).join('')}</main>${d.nav('aprender')}`;
  }

  // ——— Liga ———
  function badge(tier, size = 96) {
    const t = TIERS[tier]; const h = 8 + (tier / (TIERS.length - 1)) * 40;
    return `<svg class="tier" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="4" width="56" height="56" rx="15" fill="color-mix(in srgb, ${t.color} 20%, var(--surface))" stroke="${t.color}" stroke-width="3"/><rect x="26" y="9" width="12" height="42" rx="6" fill="var(--bg)"/><rect x="28.5" y="${49 - h}" width="7" height="${h}" rx="3.5" fill="${t.color}"/><circle cx="32" cy="48" r="8" fill="${t.color}"/></svg>`;
  }
  function viewLeague() {
    const l = L(); const t = today(); const lg = leagueInfo(l, t); const T = TIERS[lg.tier]; const up = TIERS[Math.min(9, lg.tier + 1)]; const rows = leagueTable(l, t);
    return `<main class="screen learn"><header class="head p-head">${back('#aprender', 'Volver a Aprender')}<h1>Liga</h1><span></span></header>
      <section class="lg-hero" style="--t:${T.color}">${badge(lg.tier, 112)}<h2>${T.name}</h2><p class="num">${T.k.toLocaleString('es-ES')} K</p>
        <div class="lg-bar big"><i style="width:${Math.min(100, (lg.xp / lg.goal) * 100)}%"></i></div><p><b class="num">${lg.xp}</b> de ${lg.goal} XP · ${lg.daysLeft === 1 ? 'último día' : `quedan ${lg.daysLeft} días`}</p>
        <p class="hint">${lg.xp >= lg.goal ? (lg.tier === 9 ? 'Estás en lo más alto. A mantenerlo.' : `Subes a ${up.name} el lunes.`) : lg.tier && lg.xp < lg.floor ? `Con ${lg.floor} XP mantienes la liga; con ${lg.goal} subes a ${up.name}.` : `Con ${lg.goal} XP subes a ${up.name}.`}</p></section>
      <section><h2 class="l-h">Tú contra tus semanas</h2><ol class="lg-table">${rows.map((r, i) => `<li class="${r.now ? 'now' : ''}"><span class="num">${i + 1}</span><span class="grow">${r.now ? 'Esta semana' : `Semana del ${esc(shortDate(r.monday))}`}</span><b class="num">${r.xp} XP</b></li>`).join('')}</ol>${rows.length < 2 ? '<p class="hint">La semana que viene ya tendrás a quién ganar: a ti.</p>' : ''}</section>
      <section><h2 class="l-h">De más frío a más caliente</h2><ol class="ladder">${TIERS.map((x, i) => `<li class="${i === lg.tier ? 'now' : i < lg.tier ? 'past' : ''}" style="--t:${x.color}"><i></i><span class="grow">${x.name}</span><span class="num">${x.k.toLocaleString('es-ES')} K</span></li>`).join('')}</ol></section></main>${d.nav('tu')}`;
  }

  // ——— Perfil ———
  function medals(l) {
    const s = streak(l); const n = Object.values(l.done).filter((r) => !r.test).length; const cs = COURSES.filter((c) => courseProgress(l, c).pct === 1).length; const pz = Object.keys(l.puzzles).length; const areas = new Set(Object.keys(l.done).map((id) => findLesson(id)?.course.area).filter(Boolean)).size; const perfect = Object.values(l.done).filter((r) => r.best === 100).length; const gm = Object.values(l.arcade).filter((g) => g.best > 0).length;
    return [['Primera chispa', 'Termina un concepto', n, 1, 'spark'], ['Tres seguidos', 'Racha de 3 días', s.best, 3, 'flame'], ['Semana encendida', 'Racha de 7 días', s.best, 7, 'flame'], ['Mes encendido', 'Racha de 30 días', s.best, 30, 'flame'], ['Curso completo', 'Acaba un curso', cs, 1, 'crown'], ['Todoterreno', 'Aprende de 4 áreas', areas, 4, 'globe'], ['Sin un fallo', '5 conceptos perfectos', perfect, 5, 'trophy'], ['Cabeza de puzle', '10 puzles del día', pz, 10, 'puzzle'], ['Recreativa', 'Gana a 8 juegos', gm, 8, 'pad'], ['Cincuenta', '50 conceptos', n, 50, 'book']];
  }
  function viewMe() {
    const l = L(); const t = today(); const s = streak(l); const lg = leagueInfo(l, t); const T = TIERS[lg.tier]; const W = 16; const start = addDays(mondayOf(t), -7 * (W - 1));
    const lv = (x) => (x <= 0 ? 0 : x < 40 ? 1 : x < 90 ? 2 : x < 160 ? 3 : 4);
    const cells = Array.from({ length: W * 7 }, (_, i) => { const k = addDays(start, i); const x = xpOn(l, k); return `<span class="cell ${k > t ? 'none' : x ? `l${lv(x)}` : s.saved.has(k) ? 'brk' : 'l0'} ${k === t ? 'today' : ''}" title="${esc(shortDate(k))}: ${x} XP"></span>`; }).join('');
    const ms = medals(l); const got = ms.filter((m) => m[2] >= m[3]).length;
    return `<main class="screen learn"><header class="head"><h1>Tú</h1><div class="head-actions">${d.gear()}</div></header>
      <section class="me-streak">${kelvin(s.todayDone ? 'genial' : s.count ? 'hola' : 'duerme', 92, true)}<div><b class="num">${s.count}</b><span>${s.count === 1 ? 'día de racha' : 'días de racha'}</span><small>Siguiente meta: ${streakTarget(s.count)} · mejor: ${s.best}</small></div></section>
      <div class="me-charge">${Array.from({ length: CHARGE_MAX }, (_, i) => `<span class="${i < s.charges ? 'on' : ''}">${li.bolt}</span>`).join('')}<p>${s.charges ? `<b>${plural(s.charges, 'carga', 'cargas')}.</b> Si un día no puedes, ${s.charges === 1 ? 'protege' : 'cada una protege'} tu racha sola.` : '<b>Sin cargas.</b> Hoy la racha no tiene red.'} ${s.charges < CHARGE_MAX ? `Ganas otra en ${plural(s.next, 'día', 'días')} de aprender.` : ''}</p></div>
      <div class="stats"><div class="stat"><div class="v num">${totalXp(l).toLocaleString('es-ES')}</div><div class="k">XP en total</div></div><div class="stat"><div class="v num">${Object.values(l.done).filter((r) => !r.test).length}</div><div class="k">conceptos</div></div><a class="stat" href="#liga" style="--t:${T.color}"><div class="v tcol">${T.name}</div><div class="k">tu liga</div></a></div>
      <section class="card"><h2 class="l-h">Cuatro meses de aprender</h2><div class="strip-wrap"><div class="strip-days"><div>L</div><div></div><div>X</div><div></div><div>V</div><div></div><div>D</div></div><div class="strip" role="img" aria-label="Mapa de XP de las últimas 16 semanas">${cells}</div></div></section>
      <section><div class="l-hrow"><h2 class="l-h">Medallas</h2><span class="muted small">${got} de ${ms.length}</span></div><div class="medals">${ms.map(([n, desc, v, goal, i]) => `<div class="medal ${v >= goal ? 'on' : ''}"><span>${li[i]}</span><b>${n}</b><small>${v >= goal ? desc : `${desc} · ${Math.min(v, goal)}/${goal}`}</small></div>`).join('')}</div></section>
      <section class="card"><h2 class="l-h">Preferencias</h2><div class="setting"><span>Meta diaria</span><div class="seg">${GOALS.map(([n]) => `<button type="button" data-act="learn-goal" data-v="${n}" aria-pressed="${(l.prefs.goal || 1) === n}">${n}</button>`).join('')}</div></div>
        <div class="setting"><span>Sonidos y vibración</span><button type="button" class="switch" role="switch" aria-checked="${l.prefs.sound !== false}" aria-label="Sonidos y vibración" data-act="learn-sound"><span></span></button></div>
        <div class="setting"><span>Intereses y nivel</span><a class="btn sm" href="#empezar">Cambiar</a></div></section></main>${d.nav('tu')}`;
  }

  // ——— Bienvenida ———
  const onbSteps = () => ['demo', 'motive', 'areas', 'level', 'goal', 'pick'];
  function viewStart() {
    const o = ui.onb; const isNew = !L().start; const steps = onbSteps(); const at = steps[Math.max(0, o.step - 1)];
    if (isNew && o.step === 0) {
      return `<main class="onb learn-onb"><div class="onb-hero">${kelvin('hola', 168, true)}<h1>Soy Kelvin, tu tutor</h1><p class="lead">Matemáticas, lógica, código, ciencia e IA. Sin vídeos: tú resuelves, yo pregunto y lo entiendes.</p></div>
        <div class="stack"><button type="button" class="btn primary big" data-act="learn-onb" data-v="next">Empezar</button></div></main>`;
    }
    const opt = (on, act, v, inner, role = 'aria-pressed') => `<button type="button" class="w-opt" data-act="learn-onb-set" data-k="${act}" data-v="${v}" ${role}="${on}">${inner}</button>`;
    const body = {
      demo: () => `<h1>Prueba con esto</h1><p class="lead">¿Cuánto pesa la caja? Quita lo mismo de los dos platos hasta dejarla sola.</p><div class="onb-demo" data-demo style="${vars(AREAS[0])}"></div>${o.solved ? `<div class="pl-say good"><p><b>Acabas de resolver x + 2 = 7.</b><br>Así son todas las lecciones.</p></div>` : ''}`,
      motive: () => `<h1>¿Qué te trae por aquí?</h1><div class="w-opts">${MOTIVES.map(([k, t, i]) => opt(o.motive === k, 'motive', k, `${li[i]}<span>${t}</span>`)).join('')}</div>`,
      areas: () => `<h1>¿Qué te apetece aprender?</h1><p class="lead">Elige las que quieras.</p><div class="w-opts onb-areas">${AREAS.map((a) => `<button type="button" class="w-opt" style="${vars(a)}" data-act="learn-onb-set" data-k="areas" data-v="${a.id}" aria-pressed="${o.areas.includes(a.id)}"><i class="cell"></i><span>${a.name}</span></button>`).join('')}</div>`,
      level: () => `<h1>¿Hasta dónde llegas con las mates?</h1><p class="lead">Para no aburrirte ni agobiarte. Nadie te examina.</p><div class="w-opts">${MATH.map(([t, e], i) => opt(o.level === i, 'level', i, `<span><b>${t}</b><small class="mono">${e}</small></span>`)).join('')}</div>`,
      goal: () => `<h1>Tu ritmo</h1><p class="lead">Mejor poco y a menudo.</p><div class="w-opts">${GOALS.map(([n, t, s]) => opt(o.goal === n, 'goal', n, `<span><b>${t}</b><small>${s}</small></span>`)).join('')}</div><div class="setting"><label for="onb-rem">Recordármelo a las</label><input id="onb-rem" type="time" class="input" value="${esc(o.reminder)}" data-onb-time></div>`,
      pick: () => { const l = { ...L(), prof: { areas: o.areas, level: o.level } }; return `<h1>Elige por dónde empezar</h1><p class="lead">Podrás seguir varios a la vez.</p><div class="courses">${recommend(l, COURSES, 5).map((c) => `<button type="button" class="course" style="${vars(areaOf(c.area))}" data-act="learn-onb-go" data-id="${c.id}">${tile(c.icon, areaOf(c.area))}<span class="grow"><span class="c-name">${esc(c.name)}</span><span class="c-desc">${esc(c.desc)}</span></span>${icons.chev}</button>`).join('')}</div>`; },
    }[at]();
    const can = { demo: o.solved, motive: !!o.motive, areas: o.areas.length > 0, level: true, goal: true, pick: false }[at];
    const idx = steps.indexOf(at);
    return `<main class="onb learn-onb"><header class="onb-top"><button type="button" class="icon-btn" data-act="learn-onb" data-v="back" aria-label="Atrás">${icons.left}</button><div class="pl-bar" aria-label="Paso ${idx + 1} de ${steps.length}">${steps.map((_, i) => `<i class="${i < idx ? 'on' : i === idx ? 'now' : ''}"></i>`).join('')}</div></header>
      <div class="onb-body">${kelvin({ demo: o.solved ? 'genial' : 'hola', motive: 'hola', areas: 'piensa', level: 'piensa', goal: 'bien', pick: 'genial' }[at], 72, true)}${body}</div>${at === 'pick' ? '' : `<div class="actions"><button type="button" class="btn primary big" data-act="learn-onb" data-v="next" ${can ? '' : 'disabled'}>Continuar</button>${at === 'demo' && !o.solved ? '<button type="button" class="btn ghost big" data-act="learn-onb" data-v="next">Saltar</button>' : ''}</div>`}</main>`;
  }
  /** Después de pintar: monta el problema de prueba de la bienvenida. */
  function afterRender() {
    const host = document.querySelector('[data-demo]');
    if (!host) { demo = null; return; }
    const step = { t: 'balance', q: '', l: { x: 1, n: 2 }, r: { x: 0, n: 7 } }; const w = mount(host, step, { rand: rng(1), sfx, submit() {}, change: () => { const v = w.get(); if (!ui.onb.solved && v.l.x === 1 && !v.l.n) { ui.onb.solved = true; demo = v; sfx('ok'); d.render(); } } });
    if (ui.onb.solved) { w.set(demo || { l: { x: 1, n: 0 }, r: { x: 0, n: 5 } }); w.lock(true); }
  }
  async function finishOnb(courseId) {
    const o = ui.onb; const t = today(); const l = L();
    const next = { ...l, start: l.start || t, prof: { motive: o.motive, areas: o.areas, level: o.level }, prefs: { ...l.prefs, goal: o.goal }, cur: courseId, enrolled: { ...l.enrolled, [courseId]: l.enrolled[courseId] || t } };
    await d.finishOnboarding({ learn: next, reminder: o.reminder || null });
    ui.onb = { ...ui.onb, step: 0 };
    location.hash = `#leccion/${nextLesson(next, courseById(courseId))?.id || courseLessons(courseById(courseId))[0].id}`;
  }

  // ——— Sesiones ———
  function sessionFor(hash) {
    const [kind, ...rest] = hash.split('/'); const l = L(); const t = today(); let id; try { id = decodeURIComponent(rest.join('/')); } catch { return null; } const fresh = `${id}:${t}:${Date.now()}`;
    if (kind === 'leccion') { const h = findLesson(id); return h && { kind: 'lesson', id, title: h.lesson.name, sub: h.course.name, course: h.course, area: areaOf(h.course.area), steps: h.lesson.steps.map((step, i) => ({ step, key: `${id}#${i}` })), exit: `#curso/${h.course.id}`, seed: `${id}:${t}`, lesson: h.lesson, first: !Object.keys(l.done).length, repeat: !!l.done[id] && !l.done[id].test }; }
    if (kind === 'practica') { const h = findLesson(id); return h && { kind: 'practice', id, title: `Práctica: ${h.lesson.name}`, sub: h.course.name, course: h.course, area: areaOf(h.course.area), steps: practiceSteps(h.lesson, rng(fresh)), exit: `#curso/${h.course.id}`, seed: fresh }; }
    if (kind === 'prueba') { const c = courseById(rest[0]); const u = Number(rest[1]); return c?.units[u] && { kind: 'check', id: `${c.id}:${u}`, title: `Prueba: ${c.units[u].name}`, sub: c.name, course: c, unit: u, area: areaOf(c.area), steps: checkSteps(c, u, rng(fresh)), exit: `#curso/${c.id}`, seed: fresh }; }
    if (kind === 'repaso') { const steps = dueReviews(l, t).map((key) => ({ key, hit: stepByKey(key) })).filter((x) => x.hit).slice(0, 8).map((x) => ({ key: x.key, step: x.hit.step })); return steps.length ? { kind: 'review', id: 'repaso', title: 'Repaso', sub: 'Lo que toca recordar hoy', area: AREAS[0], steps, exit: '#aprender', seed: fresh } : null; }
    if (kind === 'puzle') { const p = dailyPuzzle(t); return { kind: 'puzzle', id: t, title: `Puzle del día: ${p.name}`, sub: 'Puzle del día', area: areaOf(GAMES[p.id].area), steps: [{ step: gameStep(p.id, p.level, rng(p.seed)), key: null }], exit: '#aprender', seed: p.seed }; }
    if (kind === 'juego') { const g = GAMES[id]; if (!g) return null; const level = (l.arcade[id]?.best || 0) + 1; return { kind: 'arcade', id, level, title: `${g.name}, nivel ${level}`, sub: g.name, area: areaOf(g.area), steps: [{ step: { ...gameStep(id, level, rng(fresh)), q: `${g.name} · nivel ${level}`, body: g.desc }, key: null }], exit: '#juegos', seed: fresh }; }
    if (kind === 'mia') { const x = l.custom.find((y) => y.id === id); const st = safeSteps(x?.steps); return st.length ? { kind: 'custom', id: x.id, title: x.name, sub: 'Lección a medida', area: AREAS[5], steps: st.map((step) => ({ step, key: null })), exit: '#aprender', seed: fresh, repeat: !!l.done[x.id] } : null; }
    return null;
  }

  function summary(s, results, keys) {
    const before = L(); const t = today(); const s0 = streak(s.from || before); const lg0 = leagueInfo(s.from || before, t); let r;
    if (s.kind === 'arcade') r = { ...arcadeResult(before, s.id, s.level, t), passed: true };
    else r = finishSession(before, { kind: s.kind, id: s.id, results, keys, day: t, course: s.course?.id || null });
    let l = r.learn; let skipped = 0;
    if (s.kind === 'check' && r.passed) { const ids = s.course.units.slice(0, s.unit + 1).flatMap((u) => u.lessons.map((x) => x.id)); skipped = ids.filter((x) => !l.done[x]).length; l = skipLessons(l, ids, t); }
    set(l);
    const s1 = streak(l); const lg = leagueInfo(l, t); const notes = [];
    if (!s0.todayDone && s1.todayDone) notes.push({ icon: li.flame, text: s1.count > 1 ? `Hoy queda encendido. Próxima meta: **${streakTarget(s1.count)} días**.` : 'Racha empezada. Próxima meta: **3 días**.' });
    if (s1.charges > s0.charges) notes.push({ icon: li.bolt, text: 'Has ganado una **carga**: protegerá tu racha un día que no puedas.' });
    if (lg0.xp < lg0.goal && lg.xp >= lg.goal) notes.push({ icon: li.trophy, text: `Meta de la liga cumplida: el lunes subes a **${TIERS[Math.min(9, lg.tier + 1)].name}**.` });
    if (skipped) notes.push({ icon: li.crown, text: `**${plural(skipped, 'concepto desbloqueado', 'conceptos desbloqueados')}**.` });
    const c = s.course; const nx = c && nextLesson(l, c); const home = { label: 'Volver al inicio', go: '#aprender' }; const toCourse = c && { label: 'Ver el tablero', go: `#curso/${c.id}` };
    const out = {
      lesson: () => ({ title: nx || !c ? 'Concepto completado' : '¡Curso completo!', actions: [{ label: 'Practicarlo', go: `#practica/${s.id}` }, ...(nx ? [{ label: `Siguiente: ${nx.name}`, go: `#leccion/${nx.id}` }] : []), toCourse] }),
      practice: () => ({ title: r.score >= 80 ? 'Práctica dominada' : 'Práctica hecha', actions: [nx ? { label: `Siguiente: ${nx.name}`, go: `#leccion/${nx.id}` } : home, toCourse] }),
      check: () => (r.passed ? { title: 'Nivel superado', text: `${r.score} % de aciertos.`, actions: [nx ? { label: `Siguiente: ${nx.name}`, go: `#leccion/${nx.id}` } : home, toCourse] } : { title: 'Aún no', text: `${r.score} % de aciertos y hacen falta 80 %.`, actions: [nx ? { label: `Aprender: ${nx.name}`, go: `#leccion/${nx.id}` } : toCourse, home] }),
      review: () => { const left = due(l, t); return { title: 'Repaso hecho', text: left ? `Quedan ${left} para otro rato.` : 'Estás al día.', actions: left ? [{ label: 'Seguir repasando', go: '#repaso' }, home] : [home] }; },
      puzzle: () => ({ title: 'Puzle resuelto', text: 'Mañana habrá otro distinto.', actions: [{ label: 'Más juegos', go: '#juegos' }, home] }),
      arcade: () => ({ title: `Nivel ${s.level} superado`, text: GAMES[s.id].how, actions: [{ label: `Jugar el nivel ${s.level + 1}`, go: `#juego/${s.id}` }, { label: 'Otros juegos', go: '#juegos' }] }),
      custom: () => ({ title: 'Lección terminada', actions: [home] }),
    }[s.kind]();
    return { ...out, xp: r.xp, passed: r.passed !== false, streak: s1, week: weekCells(l), notes };
  }

  function go(hash) {
    if (location.hash === hash) { closePlayer(); sync(); d.render(); } else location.hash = hash;
  }
  function closePlayer() { player?.close(); player = null; playing = null; }
  const isPlay = (hash) => PLAY.includes(hash.split('/')[0]);
  /** Abre, deja como está o cierra el reproductor según la dirección. Devuelve true si está jugando. */
  function sync() {
    const hash = location.hash.replace(/^#\/?/, '');
    if (!L().start || !isPlay(hash)) { if (player) closePlayer(); return false; }
    if (playing === hash) { player.refresh(); return true; }
    closePlayer(); const s = sessionFor(hash);
    if (!s) { d.toast(hash === 'repaso' ? 'No tienes nada que repasar. ¡Al día!' : 'Esa lección no existe.'); location.replace('#aprender'); return false; }
    playing = hash; document.title = `${s.title} · Entropía`;
    let root = document.getElementById('player'); if (!root) { root = document.createElement('div'); root.id = 'player'; document.body.append(root); }
    s.from = L(); // para contar al final qué ha cambiado desde que se abrió
    player = openPlayer(root, s, { sfx, reduced, go, covered: d.covered,
      // Los minijuegos sueltos ya cuentan su problema al terminar.
      solved: (n) => { if (s.kind !== 'arcade') set(addProblems(L(), today(), n)); },
      panel: { get: () => L().prefs.panel !== false, set: (v) => { if ((L().prefs.panel !== false) !== v) set({ ...L(), prefs: { ...L().prefs, panel: v } }); } },
       finish: (res, keys) => summary(s, res, keys), connect: () => { d.openSettings(); }, ai: { ready: () => d.ai.ready(), ask: async (history, ctx, signal) => { const k = d.ai.pick(); try { const r = await askTutor({ k, model: k.model, history, ctx: { ...ctx, level: MATH[L().prof.level]?.[0], memory: d.ai.memory(), progress: hard() }, signal }); d.ai.used(k, r.usage); return r.text; } catch (err) { if (err?.usage) d.ai.used(k, err.usage); throw err; } } } });
    return true;
  }

  /** Lo que ha costado antes, para que Kelvin lo tenga en cuenta al ayudar. */
  const hard = () => { const w = weakLessons(L(), COURSES); return w.length ? `Conceptos que le han costado: ${w.map((x) => x.lesson.name).join(', ')}.` : ''; };

  async function make(topic) {
    if (ui.making || !d.ai.ready()) return; const k = d.ai.pick(); ui.topic = topic; ui.makeErr = ''; ui.making = true; d.render();
    try {
      const r = await createLesson({ k, model: k.model, topic, level: LEVELS[L().prof.level] || '' }); d.ai.used(k, r.usage);
      const id = `mia/${Date.now().toString(36)}`; set({ ...L(), custom: [...L().custom, { id, name: r.name, topic: r.topic, steps: r.steps, at: today() }].slice(-30) }); ui.topic = '';
      ui.making = null; d.toast(`Lección lista: ${r.name}`); d.render(); return;
    } catch (err) { if (err?.usage) d.ai.used(k, err.usage); ui.makeErr = err?.message || 'No se ha podido crear la lección.'; }
    ui.making = null; d.render();
  }

  const actions = {
    'learn-area': (el) => { ui.area = el.dataset.v || null; d.render(); },
    'learn-lesson': (el) => d.openSheet({ type: 'learn-lesson', id: el.dataset.id }),
    'learn-path': (el) => d.openSheet({ type: 'learn-path', id: el.dataset.id }),
    'learn-goal': (el) => set({ ...L(), prefs: { ...L().prefs, goal: Number(el.dataset.v) } }),
    'learn-sound': () => { const on = L().prefs.sound === false; set({ ...L(), prefs: { ...L().prefs, sound: on } }); if (on) sfx('ok'); },
    'learn-connect': () => d.openSettings(),
    'learn-ask-topic': () => { ui.topic = ui.q; ui.q = ''; },
    'learn-custom-del': (el) => { if (ui.del !== el.dataset.id) { ui.del = el.dataset.id; d.render(); return; } ui.del = null; set({ ...L(), custom: L().custom.filter((x) => x.id !== el.dataset.id) }); d.toast('Lección borrada.'); },
    'learn-onb': (el) => { const o = ui.onb; const isNew = !L().start; if (el.dataset.v === 'back') { if (o.step <= (isNew ? 0 : 2)) { if (!isNew) { o.step = 0; location.hash = '#aprender'; } return; } o.step--; } else o.step = Math.min(onbSteps().length, o.step + 1); d.render(); window.scrollTo(0, 0); },
    'learn-onb-set': (el) => { const o = ui.onb; const { k, v } = el.dataset; if (k === 'areas') o.areas = o.areas.includes(v) ? o.areas.filter((x) => x !== v) : [...o.areas, v]; else o[k] = k === 'motive' ? v : Number(v); d.render(); },
    'learn-onb-go': (el) => finishOnb(el.dataset.id),
  };
  const forms = { 'learn-make': (f) => make(f.elements.topic.value.trim()) };
  document.addEventListener('input', (e) => {
    if (e.target.id === 'course-q') { ui.q = e.target.value; const r = document.getElementById('course-results'); if (r) r.innerHTML = courseResults(); }
    if (e.target.matches?.('[data-onb-time]')) ui.onb.reminder = e.target.value;
  });

  return {
    actions, forms, sync, isPlay, afterRender, closePlayer, busy: () => !!player,
    sheets: { 'learn-lesson': sheetLesson, 'learn-path': sheetPath },
    views: { aprender: viewHome, cursos: viewCourses, curso: () => viewCourse(location.hash.split('/')[1]), juegos: viewGames, liga: viewLeague, tu: viewMe, empezar: () => { const l = L(); const o = ui.onb; if (!o.step) { o.step = l.start ? 2 : 1; if (l.start) Object.assign(o, { motive: l.prof.motive || null, areas: l.prof.areas || [], level: l.prof.level ?? 1, goal: l.prefs.goal || 1 }); } return viewStart(); }, welcome: viewStart },
    titles: { aprender: 'Aprender', cursos: 'Cursos', curso: 'Curso', juegos: 'Juegos', liga: 'Liga', tu: 'Tú', empezar: 'Empezar' },
    courses: COURSES,
    ideas: () => chatIdeas(L(), COURSES, today()),
    step: () => ui.onb.step,
    making: () => !!ui.making,
  };
}
