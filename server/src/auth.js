// Cuentas de Entropía: alta y entrada con código por correo, Google y GitHub, sesiones de la app
// y claves para agentes. Sin dependencias y sin nada de Cloudflare: `store` es una interfaz
// (d1.js en producción, memoria en las pruebas) y el correo y fetch se pueden cambiar en `env`.
//
// Todo se configura con variables y secretos del Worker; un método sin configurar no aparece en
// la app. Ver server/README.md → «Cuentas de usuario».
//   RESEND_API_KEY + EMAIL_FROM       código por correo (Resend)
//   GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET
//   GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET   entrar con GitHub y botón «Conectar con GitHub» (mejor una GitHub App)
//   GH_APP_SLUG                        (opcional) nombre corto de la GitHub App, para el enlace «Elegir repos»
//   TURNSTILE_SITE_KEY + TURNSTILE_SECRET   (opcional) freno a bots en el formulario del correo
//   OWNER_EMAIL                        quien entre con este correo hereda los datos del token único
//   APP_URL                            dirección de la app para el enlace del correo

export const OWNER_ID = 'owner';
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
export const LIMITS = {
  codeTtl: 10 * MIN, codeAttempts: 5, resendAfter: 60_000, perEmailHour: 5, perIpHour: 20, verifyPerIpHour: 60,
  ticketTtl: 10 * MIN, stateTtl: 15 * MIN, sessionTtl: 60 * DAY, touchEvery: DAY, maxKeys: 20,
};

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(String(s))));
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const randomToken = (prefix, n = 32) => `${prefix}${b64url(crypto.getRandomValues(new Uint8Array(n)))}`;

/** Código de 6 cifras sin sesgo. */
export function randomCode() {
  const max = 4_294_000_000; // múltiplo de 1.000.000 por debajo de 2^32
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1));
    if (n < max) return String(n % 1_000_000).padStart(6, '0');
  }
}

export function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const clip = (s, n) => { const t = String(s ?? '').trim(); return t.length > n ? t.slice(0, n) : t; };
export function cleanEmail(raw) {
  const e = String(raw ?? '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}
const err = (message, status = 400) => Object.assign(new Error(message), { status });
const iso = (ms) => new Date(ms).toISOString();

export function methods(env) {
  return {
    email: !!((env.RESEND_API_KEY && env.EMAIL_FROM) || env.MAILER),
    google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    github: !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
  };
}

export const publicUser = (u) => u && ({ id: u.id, email: u.email, name: u.name || u.email.split('@')[0], avatar: u.avatar || null, created: u.created });

// --- Quién llama -------------------------------------------------------------------------

/**
 * Token de la cabecera Authorization (o ?key= para clientes MCP que solo aceptan una URL).
 * Devuelve { uid, kind: 'legacy'|'session'|'key', id? } o null.
 */
export async function whoIs(req, url, env, store, now = Date.now()) {
  const h = req.headers.get('Authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : url.searchParams.get('key');
  if (!token) return null;
  if (env.ENTROPIA_TOKEN && sameSecret(token, env.ENTROPIA_TOKEN)) return { uid: OWNER_ID, kind: 'legacy' };
  const hash = await sha256(token);
  if (token.startsWith('es_')) {
    const s = await store.getAuthSession(hash);
    if (!s || Date.parse(s.expires) < now) return null;
    if (now - Date.parse(s.lastUsed) > LIMITS.touchEvery) {
      await store.touchAuthSession(s.id, iso(now), iso(now + LIMITS.sessionTtl));
    }
    return { uid: s.uid, kind: 'session', id: s.id };
  }
  if (token.startsWith('ek_')) {
    const k = await store.getKey(hash);
    if (!k) return null;
    if (!k.lastUsed || now - Date.parse(k.lastUsed) > HOUR) await store.touchKey(k.id, iso(now));
    return { uid: k.uid, kind: 'key', id: k.id };
  }
  return null;
}

// --- Piezas ------------------------------------------------------------------------------

/** Cuenta máximo `limit` usos por `key` en la ventana; devuelve false si se pasa. */
async function allow(store, key, limit, windowMs, now) {
  const cur = await store.kvGet(`rate:${key}`);
  const fresh = !cur || Date.parse(cur.start) + windowMs < now;
  const next = fresh ? { start: iso(now), n: 1 } : { ...cur, n: cur.n + 1 };
  if (next.n > limit) return false;
  await store.kvPut(`rate:${key}`, next, iso(Date.parse(next.start) + windowMs));
  return true;
}

function ipOf(req) {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0].trim() || 'sin-ip';
}

/** Dirección a la que volver: solo orígenes permitidos (la app), y si no, APP_URL. */
export function safeReturn(raw, env, allowedOrigins) {
  const fallback = env.APP_URL || 'https://carl0xfabcol.github.io/entropia/';
  try {
    const u = new URL(String(raw || ''));
    if (!allowedOrigins.includes(u.origin)) return fallback;
    u.hash = ''; u.search = '';
    return u.toString();
  } catch { return fallback; }
}

const withParam = (base, k, v) => { const u = new URL(base); u.searchParams.set(k, v); return u.toString(); };

async function newSession(store, uid, device, now) {
  const token = randomToken('es_');
  const s = { id: crypto.randomUUID(), uid, hash: await sha256(token), device: clip(device, 60) || 'Dispositivo', created: iso(now), lastUsed: iso(now), expires: iso(now + LIMITS.sessionTtl) };
  await store.putAuthSession(s);
  return { token, session: s };
}

/** Busca o crea el usuario de un correo ya confirmado. */
async function userForEmail(store, env, email, extra = {}, now = Date.now()) {
  const found = await store.getUserByEmail(email);
  if (found) {
    const patch = {};
    if (!found.avatar && extra.avatar) patch.avatar = extra.avatar;
    if (!found.name && extra.name) patch.name = extra.name;
    if (Object.keys(patch).length) await store.updateUser(found.id, patch);
    return { user: { ...found, ...patch }, created: false };
  }
  const owner = env.OWNER_EMAIL && cleanEmail(env.OWNER_EMAIL) === email && !(await store.getUser(OWNER_ID));
  const user = { id: owner ? OWNER_ID : crypto.randomUUID(), email, name: clip(extra.name, 60) || null, avatar: extra.avatar || null, created: iso(now) };
  await store.createUser(user);
  return { user, created: true };
}

async function linkAccount(store, uid, provider, subject, email, now) {
  const a = await store.getAccount(provider, subject);
  if (a && a.uid !== uid) throw err('Esa cuenta ya está vinculada a otro usuario de Entropía.', 409);
  if (!a) await store.addAccount({ uid, provider, subject, email, created: iso(now) });
}

// --- Correo ------------------------------------------------------------------------------

export function codeEmail({ code, link, when }) {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const text = `Tu código para entrar en Entropía es ${spaced}.\n\nCaduca en 10 minutos y solo sirve una vez.\n\nSi lo lees en el mismo dispositivo, también puedes entrar con este enlace:\n${link}\n\nSi no has pedido este código, ignora este correo: nadie puede entrar sin él.\n${when}`;
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#E9E5DE;padding:24px;font-family:Inter,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;background:#0E0D0C;color:#F2EEE8;border-radius:12px;padding:36px">
<div style="font-size:20px;font-weight:700">Entropía</div>
<h1 style="margin:28px 0 0;font-size:20px;font-weight:600">Tu código para entrar</h1>
<p style="margin:8px 0 0;color:#A39C93;font-size:15px">Escríbelo en la app. Caduca en 10 minutos y solo sirve una vez.</p>
<div style="margin-top:20px;padding:18px;border-radius:12px;background:#1A1816;border:1px solid #2B2824;font-size:36px;font-weight:700;letter-spacing:8px;text-align:center;color:#FFC24A">${spaced}</div>
<p style="margin:22px 0 10px;color:#A39C93;font-size:15px">¿Lo estás leyendo en el mismo dispositivo?</p>
<a href="${link}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:#FFC24A;color:#1C1A17;font-weight:600;text-decoration:none">Entrar en Entropía</a>
<p style="margin:28px 0 0;padding-top:18px;border-top:1px solid #2B2824;color:#A39C93;font-size:13px">Si no has pedido este código, ignora este correo: nadie puede entrar sin él. ${when}</p>
</div></body></html>`;
  return { subject: `${spaced} es tu código de Entropía`, text, html };
}

async function sendMail(env, msg) {
  if (env.MAILER) return env.MAILER(msg);
  const res = await (env.FETCH || fetch)('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.log('Resend', res.status, body.slice(0, 300));
    throw err('No se ha podido enviar el correo. Inténtalo en un rato.', 502);
  }
}

async function checkTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!token) return false;
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: String(token), remoteip: ip });
  const res = await (env.FETCH || fetch)('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  return !!(await res.json().catch(() => null))?.success;
}

// --- OAuth -------------------------------------------------------------------------------

const PROVIDERS = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    params: (env) => ({ client_id: env.GOOGLE_CLIENT_ID, scope: 'openid email profile', prompt: 'select_account', access_type: 'online' }),
    async profile(env, code, redirectUri, f) {
      const t = await (await f('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
      })).json();
      if (!t.access_token) throw err('Google no ha aceptado el acceso.');
      const p = await (await f('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${t.access_token}` } })).json();
      return { subject: String(p.sub), email: p.email_verified ? cleanEmail(p.email) : null, name: p.name || p.given_name, avatar: p.picture };
    },
  },
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    params: (env) => ({ client_id: env.GITHUB_CLIENT_ID, scope: 'read:user user:email', allow_signup: 'true' }),
    async profile(env, code, redirectUri, f) {
      const t = await (await f('https://github.com/login/oauth/access_token', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: redirectUri }),
      })).json();
      if (!t.access_token) throw err('GitHub no ha aceptado el acceso.');
      const h = { Authorization: `Bearer ${t.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'entropia-servidor' };
      const u = await (await f('https://api.github.com/user', { headers: h })).json();
      const emails = await (await f('https://api.github.com/user/emails', { headers: h })).json().catch(() => []);
      const best = Array.isArray(emails) ? (emails.find((e) => e.primary && e.verified) || emails.find((e) => e.verified)) : null;
      return { subject: String(u.id), email: best ? cleanEmail(best.email) : null, name: u.name || u.login, avatar: u.avatar_url };
    },
  },
};
export const PROVIDER_NAMES = { email: 'Correo', google: 'Google', github: 'GitHub' };

/** Pide o renueva un token de GitHub (code o refresh_token). */
async function githubToken(env, f, params) {
  const res = await f('https://github.com/login/oauth/access_token', {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, ...params }),
  });
  return (await res.json().catch(() => null)) || {};
}

/** Lo que recibe la app: el token y, si caduca (GitHub App), cuándo y cómo renovarlo. */
function tokenOut(t, now) {
  const secs = Number(t.expires_in);
  return { token: t.access_token, refresh: t.refresh_token || null, expires: secs > 0 ? iso(now + secs * 1000) : null };
}

// --- Rutas /auth/* -----------------------------------------------------------------------

async function body(req, max = 20_000) {
  const t = await req.text();
  if (t.length > max) throw err('Demasiado grande', 413);
  try { return JSON.parse(t || '{}') || {}; } catch { throw err('JSON no válido'); }
}

/**
 * Atiende /auth/*. Devuelve una Response o null si la ruta no es suya.
 * `send(obj, status)` añade CORS; `allowedOrigins` son los orígenes de la app.
 */
export async function authRoutes(req, url, env, store, { send, allowedOrigins, now = Date.now() }) {
  const path = url.pathname.replace(/\/+$/, '');
  if (!path.startsWith('/auth')) return null;
  const f = env.FETCH || fetch;
  const m = req.method;
  const need = async () => {
    const who = await whoIs(req, url, env, store, now);
    if (!who || who.kind === 'key') throw err('Inicia sesión otra vez.', 401);
    return who;
  };
  const login = async (user, device, nuevo) => {
    const { token } = await newSession(store, user.id, device, now);
    return send({ token, user: publicUser(user), nuevo: !!nuevo });
  };

  if (path === '/auth/config' && m === 'GET') {
    return send({ methods: methods(env), turnstile: env.TURNSTILE_SITE_KEY || null, githubApp: env.GH_APP_SLUG || null });
  }

  // 1. Pedir el código.
  if (path === '/auth/email/start' && m === 'POST') {
    if (!methods(env).email) throw err('El correo aún no está configurado en el servidor.', 503);
    const b = await body(req);
    const email = cleanEmail(b.email);
    if (!email) throw err('Ese correo no parece válido.');
    const ip = ipOf(req);
    if (!(await checkTurnstile(env, b.turnstile, ip))) throw err('No hemos podido comprobar que no eres un robot. Vuelve a intentarlo.', 403);
    const old = await store.kvGet(`code:${email}`);
    if (old && now - Date.parse(old.sent) < LIMITS.resendAfter) throw err('Espera un minuto antes de pedir otro código.', 429);
    if (!(await allow(store, `ip:${ip}`, LIMITS.perIpHour, HOUR, now)) || !(await allow(store, `mail:${email}`, LIMITS.perEmailHour, HOUR, now))) {
      throw err('Demasiados códigos pedidos. Prueba dentro de una hora.', 429);
    }
    if (old?.ticket) await store.kvDel(`ticket:${old.ticket}`);
    const code = randomCode();
    const ticket = randomToken('t_', 24);
    const ticketHash = await sha256(ticket);
    const expires = iso(now + LIMITS.codeTtl);
    await store.kvPut(`code:${email}`, { hash: await sha256(`${email}:${code}`), sent: iso(now), attempts: 0, ticket: ticketHash }, expires);
    await store.kvPut(`ticket:${ticketHash}`, { email, kind: 'email' }, expires);
    const back = safeReturn(b.return, env, allowedOrigins);
    const when = `Pedido el ${new Intl.DateTimeFormat('es-ES', { timeZone: env.TIME_ZONE || 'Europe/Madrid', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(now))}.`;
    await sendMail(env, { to: email, ...codeEmail({ code, link: withParam(back, 'acceso', ticket), when }) });
    return send({ ok: true, caduca: expires });
  }

  // 2a. Escribir el código.
  if (path === '/auth/email/verify' && m === 'POST') {
    const b = await body(req);
    const email = cleanEmail(b.email);
    const code = String(b.code ?? '').replace(/\D/g, '');
    if (!email || code.length !== 6) throw err('Escribe las 6 cifras del código.');
    if (!(await allow(store, `verify:${ipOf(req)}`, LIMITS.verifyPerIpHour, HOUR, now))) throw err('Demasiados intentos. Prueba dentro de una hora.', 429);
    const rec = await store.kvGet(`code:${email}`);
    if (!rec) throw err('El código ha caducado. Pide otro.', 410);
    if (rec.attempts >= LIMITS.codeAttempts) throw err('Demasiados intentos con este código. Pide otro.', 429);
    if (!sameSecret(await sha256(`${email}:${code}`), rec.hash)) {
      const left = LIMITS.codeAttempts - rec.attempts - 1;
      await store.kvPut(`code:${email}`, { ...rec, attempts: rec.attempts + 1 }, iso(Date.parse(rec.sent) + LIMITS.codeTtl));
      throw err(left > 0 ? `Código incorrecto. Te quedan ${left} intentos.` : 'Código incorrecto. Pide otro.', 401);
    }
    await store.kvDel(`code:${email}`);
    if (rec.ticket) await store.kvDel(`ticket:${rec.ticket}`);
    const { user, created } = await userForEmail(store, env, email, {}, now);
    await linkAccount(store, user.id, 'email', email, email, now);
    return login(user, b.device, created);
  }

  // 2b. Canjear un pase de un solo uso (enlace del correo o vuelta de Google/GitHub).
  if (path === '/auth/ticket' && m === 'POST') {
    const b = await body(req);
    const hash = await sha256(String(b.ticket || ''));
    const t = await store.kvGet(`ticket:${hash}`);
    if (!t) throw err('El enlace ha caducado o ya se usó. Vuelve a entrar.', 410);
    await store.kvDel(`ticket:${hash}`);
    if (t.kind === 'email') {
      await store.kvDel(`code:${t.email}`);
      const { user, created } = await userForEmail(store, env, t.email, {}, now);
      await linkAccount(store, user.id, 'email', t.email, t.email, now);
      return login(user, b.device, created);
    }
    const user = await store.getUser(t.uid);
    if (!user) throw err('La cuenta ya no existe.', 410);
    return login(user, b.device, t.created);
  }

  // «Conectar con GitHub»: la app recibe un token de GitHub de solo lectura para sus repos, sin
  // pegarlo a mano. Usa la misma app de GitHub que la entrada y no necesita cuenta de Entropía.
  if (path === '/auth/github/connect' && m === 'POST') {
    if (!methods(env).github) throw err('GitHub aún no está configurado en el servidor.', 503);
    const b = await body(req);
    const state = randomToken('s_', 24);
    await store.kvPut(`oauth:${state}`, { provider: 'github', purpose: 'connect', back: safeReturn(b.return, env, allowedOrigins) }, iso(now + LIMITS.stateTtl));
    // Una GitHub App ignora `scope` (manda lo que elegiste al crearla); una OAuth App lo necesita.
    const q = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, scope: 'repo read:user', redirect_uri: `${url.origin}/auth/oauth/github/callback`, state });
    return send({ url: `${PROVIDERS.github.authorize}?${q}` });
  }
  if (path === '/auth/github/ticket' && m === 'POST') {
    const b = await body(req);
    const hash = await sha256(String(b.ticket || ''));
    const t = await store.kvGet(`ghticket:${hash}`);
    if (!t) throw err('La conexión con GitHub ha caducado. Vuelve a pulsar el botón.', 410);
    await store.kvDel(`ghticket:${hash}`);
    return send(t);
  }
  if (path === '/auth/github/refresh' && m === 'POST') {
    if (!methods(env).github) throw err('GitHub aún no está configurado en el servidor.', 503);
    const b = await body(req);
    if (!b.refresh) throw err('Falta el token de renovación.');
    if (!(await allow(store, `ghrefresh:${ipOf(req)}`, 60, HOUR, now))) throw err('Demasiadas renovaciones. Prueba dentro de una hora.', 429);
    const t = await githubToken(env, f, { grant_type: 'refresh_token', refresh_token: String(b.refresh) });
    if (!t.access_token) throw err('GitHub ya no acepta la conexión. Vuelve a conectar.', 401);
    return send(tokenOut(t, now));
  }

  // Google / GitHub: la app pide la dirección del proveedor y navega a ella.
  const start = path.match(/^\/auth\/oauth\/(google|github)\/start$/);
  if (start && m === 'POST') {
    const p = start[1];
    if (!methods(env)[p]) throw err(`${PROVIDER_NAMES[p]} aún no está configurado en el servidor.`, 503);
    const b = await body(req);
    const linkUid = b.link ? (await need()).uid : null;
    const state = randomToken('s_', 24);
    await store.kvPut(`oauth:${state}`, { provider: p, back: safeReturn(b.return, env, allowedOrigins), linkUid }, iso(now + LIMITS.stateTtl));
    const q = new URLSearchParams({ ...PROVIDERS[p].params(env), redirect_uri: `${url.origin}/auth/oauth/${p}/callback`, state, response_type: 'code' });
    return send({ url: `${PROVIDERS[p].authorize}?${q}` });
  }

  const cb = path.match(/^\/auth\/oauth\/(google|github)\/callback$/);
  if (cb && m === 'GET') {
    const p = cb[1];
    const st = await store.kvGet(`oauth:${url.searchParams.get('state') || '-'}`);
    const fallback = safeReturn('', env, allowedOrigins);
    const fail = (msg) => Response.redirect(withParam(st?.back || fallback, 'acceso_error', msg), 302);
    if (!st || st.provider !== p) return fail('La entrada ha caducado. Vuelve a intentarlo.');
    await store.kvDel(`oauth:${url.searchParams.get('state')}`);
    if (st.purpose === 'connect' && (url.searchParams.get('error') || !url.searchParams.get('code'))) {
      return Response.redirect(withParam(st.back, 'github_error', 'Has cancelado la conexión con GitHub.'), 302);
    }
    if (url.searchParams.get('error') || !url.searchParams.get('code')) return fail('Has cancelado la entrada.');
    if (st.purpose === 'connect') {
      const back = (k, v) => Response.redirect(withParam(st.back, k, v), 302);
      try {
        const t = await githubToken(env, f, { code: url.searchParams.get('code'), redirect_uri: `${url.origin}/auth/oauth/github/callback` });
        if (!t.access_token) return back('github_error', 'GitHub no ha aceptado la conexión.');
        const u = await (await f('https://api.github.com/user', { headers: { Authorization: `Bearer ${t.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'entropia-servidor' } })).json().catch(() => ({}));
        const ticket = randomToken('t_', 24);
        await store.kvPut(`ghticket:${await sha256(ticket)}`, { ...tokenOut(t, now), login: String(u?.login || '') }, iso(now + LIMITS.ticketTtl));
        return back('github', ticket);
      } catch {
        return back('github_error', 'No se ha podido conectar con GitHub.');
      }
    }
    try {
      const prof = await PROVIDERS[p].profile(env, url.searchParams.get('code'), `${url.origin}/auth/oauth/${p}/callback`, f);
      let user; let created = false;
      const acc = await store.getAccount(p, prof.subject);
      if (st.linkUid) {
        await linkAccount(store, st.linkUid, p, prof.subject, prof.email, now);
        user = await store.getUser(st.linkUid);
      } else if (acc) {
        user = await store.getUser(acc.uid);
      } else {
        if (!prof.email) return fail(`Tu cuenta de ${PROVIDER_NAMES[p]} no tiene un correo verificado. Entra con tu correo.`);
        ({ user, created } = await userForEmail(store, env, prof.email, { name: prof.name, avatar: prof.avatar }, now));
        await linkAccount(store, user.id, p, prof.subject, prof.email, now);
      }
      if (!user) return fail('La cuenta ya no existe.');
      const ticket = randomToken('t_', 24);
      await store.kvPut(`ticket:${await sha256(ticket)}`, { kind: 'user', uid: user.id, created }, iso(now + LIMITS.ticketTtl));
      return Response.redirect(withParam(st.back, st.linkUid ? 'vinculado' : 'acceso', st.linkUid ? p : ticket), 302);
    } catch (e) {
      return fail(e.status && e.status < 500 ? e.message : `No se ha podido entrar con ${PROVIDER_NAMES[p]}.`);
    }
  }

  // --- Con sesión iniciada ---
  if (path === '/auth/me' && m === 'GET') {
    const who = await need();
    const user = await store.getUser(who.uid);
    if (!user) throw err('La cuenta ya no existe.', 401);
    const [accounts, sessions, keys] = await Promise.all([store.listAccounts(who.uid), store.listAuthSessions(who.uid), store.listKeys(who.uid)]);
    return send({
      user: publicUser(user),
      accounts: accounts.map((a) => ({ provider: a.provider, email: a.email, created: a.created })),
      sessions: sessions.filter((s) => Date.parse(s.expires) > now).map((s) => ({ id: s.id, device: s.device, created: s.created, lastUsed: s.lastUsed, current: s.id === who.id })),
      keys: keys.map((k) => ({ id: k.id, name: k.name, created: k.created, lastUsed: k.lastUsed || null })),
      methods: methods(env),
    });
  }
  if (path === '/auth/me' && m === 'PATCH') {
    const who = await need();
    const b = await body(req);
    const name = clip(b.name, 60);
    if (!name) throw err('Escribe un nombre.');
    await store.updateUser(who.uid, { name });
    return send({ ok: true, user: publicUser(await store.getUser(who.uid)) });
  }
  if (path === '/auth/me' && m === 'DELETE') {
    const who = await need();
    const b = await body(req);
    const user = await store.getUser(who.uid);
    if (!user || cleanEmail(b.confirm) !== user.email) throw err('Escribe tu correo para confirmar.');
    await store.deleteUser(who.uid);
    return send({ ok: true });
  }
  if (path === '/auth/logout' && m === 'POST') {
    const who = await need();
    if (who.id) await store.deleteAuthSession(who.uid, who.id);
    return send({ ok: true });
  }
  const sess = path.match(/^\/auth\/sessions\/([\w-]+)$/);
  if (sess && m === 'DELETE') {
    const who = await need();
    await store.deleteAuthSession(who.uid, sess[1]);
    return send({ ok: true });
  }
  const acct = path.match(/^\/auth\/accounts\/(google|github)$/);
  if (acct && m === 'DELETE') {
    const who = await need();
    await store.removeAccount(who.uid, acct[1]);
    return send({ ok: true });
  }
  if (path === '/auth/keys' && m === 'POST') {
    const who = await need();
    const b = await body(req);
    if ((await store.listKeys(who.uid)).length >= LIMITS.maxKeys) throw err(`Como mucho ${LIMITS.maxKeys} claves. Revoca alguna.`);
    const key = randomToken('ek_');
    const k = { id: crypto.randomUUID(), uid: who.uid, name: clip(b.name, 60) || 'Agente', hash: await sha256(key), created: iso(now), lastUsed: null };
    await store.addKey(k);
    return send({ key, id: k.id, name: k.name });
  }
  const key = path.match(/^\/auth\/keys\/([\w-]+)$/);
  if (key && m === 'DELETE') {
    const who = await need();
    await store.deleteKey(who.uid, key[1]);
    return send({ ok: true });
  }
  return send({ error: 'No encontrado' }, 404);
}
