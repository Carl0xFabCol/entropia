# Servidor de Entropía

Un Cloudflare Worker con base de datos D1, el plan gratuito basta. Hace tres cosas:

1. **MCP remoto** (`POST /mcp`): Claude Code, Codex, claude.ai, ChatGPT u otro cliente MCP leen tus proyectos y apuntan logros e hitos sin que el portátil esté encendido. Usa las mismas herramientas que el servidor local (`mcp/server.js`), más `sesiones`.
2. **Sincronización con la app**: la app sube una foto de tus datos y recoge lo que han apuntado los agentes. Se configura en Ajustes → Servidor de Entropía.
3. **Sesiones y mensajes**: un hook en Claude Code y en Codex avisa de cada sesión (proyecto, rama, turnos, tokens y última respuesta). Al empezar una sesión de Claude Code, el hook le pasa los mensajes que le hayas dejado desde la app.

Los datos se guardan en tu cuenta de Cloudflare. Cada persona entra con su cuenta (Google, GitHub o un código por correo) y solo ve lo suyo. El token único de antes (`ENTROPIA_TOKEN`) sigue funcionando y lleva a los datos de `OWNER_EMAIL`.

## Desplegarlo desde GitHub (sin ordenador)

El workflow `.github/workflows/servidor.yml` lo despliega solo cada vez que cambian `server/`, `js/` o `mcp/` en main (y a mano, desde Actions → Servidor → Run workflow). La primera vez crea la base de datos. Necesita dos secretos en el repositorio (el tercero es opcional) (Settings → Secrets and variables → Actions):

| Secreto | De dónde sale |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → Custom token, con permisos Account · Workers Scripts · Edit y Account · D1 · Edit |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages: aparece como Account ID en la columna derecha |
| `ENTROPIA_TOKEN` | Opcional. El token único de antes (24 caracteres o más). Con cuentas, mejor crea una clave por agente en la app |

Antes del primer despliegue, entra una vez en Workers & Pages para que Cloudflare te asigne tu subdominio `<tu-cuenta>.workers.dev`. La dirección final aparece en el resumen de la ejecución del workflow.

## Desplegarlo desde tu ordenador (una vez, unos 10 minutos)

Necesitas Node y una cuenta gratuita de Cloudflare. En la carpeta `server/` del repositorio:

```bash
npx wrangler login                              # abre el navegador para entrar en Cloudflare
npx wrangler d1 create entropia                 # copia el database_id que devuelve…
#   …y pégalo en wrangler.toml, en lugar de PON-AQUI-EL-ID
npx wrangler d1 execute entropia --remote --file schema.sql
npx wrangler secret put ENTROPIA_TOKEN          # pega un token largo y aleatorio (ver abajo)
npx wrangler deploy                             # devuelve la dirección: https://entropia-servidor.<tu-cuenta>.workers.dev
```

Para generar un token: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

Después, en la app: **Ajustes → Servidor de Entropía**, pega la dirección y el token, y pulsa **Conectar**.

## Conectar los agentes (MCP)

Claude Code:

```bash
claude mcp add --transport http entropia https://entropia-servidor.<tu-cuenta>.workers.dev/mcp --header "Authorization: Bearer TU_TOKEN"
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.entropia]
url = "https://entropia-servidor.<tu-cuenta>.workers.dev/mcp"
http_headers = { Authorization = "Bearer TU_TOKEN" }
```

Para los clientes que solo aceptan una dirección, como los conectores personalizados de claude.ai o ChatGPT, usa `https://…/mcp?key=TU_TOKEN`. Ojo: esa dirección contiene el token, así que no la compartas.

## Sesiones y mensajes (hooks)

Crea `~/.entropia/servidor.json` (en Windows, `C:\Users\<tú>\.entropia\servidor.json`):

```json
{ "url": "https://entropia-servidor.<tu-cuenta>.workers.dev", "token": "TU_TOKEN" }
```

**Claude Code**: en `~/.claude/settings.json` (cambia la ruta por la de tu copia del repositorio):

```json
{
  "hooks": {
    "SessionStart":     [{ "hooks": [{ "type": "command", "command": "node /ruta/a/entropia/server/hooks/entropia-hook.mjs", "timeout": 10 }] }],
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node /ruta/a/entropia/server/hooks/entropia-hook.mjs", "timeout": 10 }] }],
    "Stop":             [{ "hooks": [{ "type": "command", "command": "node /ruta/a/entropia/server/hooks/entropia-hook.mjs", "timeout": 10 }] }],
    "SessionEnd":       [{ "hooks": [{ "type": "command", "command": "node /ruta/a/entropia/server/hooks/entropia-hook.mjs", "timeout": 10 }] }]
  }
}
```

**Codex**: en `~/.codex/config.toml`:

```toml
notify = ["node", "/ruta/a/entropia/server/hooks/entropia-hook.mjs", "--codex"]
```

El hook averigua el proyecto por el repositorio de GitHub de la carpeta (el enlace «Repositorio» del proyecto en Entropía) o, si no hay, por el nombre de la carpeta. Si el servidor no responde, el agente sigue como si nada.

## Probarlo en local

```bash
cd server
printf 'ENTROPIA_TOKEN=token-local\n' > .dev.vars
npx wrangler d1 execute entropia --local --file schema.sql
npx wrangler dev                                # http://localhost:8787
```

La app servida con `npm start` (http://localhost:5173) puede conectarse a `http://localhost:8787` con el token `token-local`. Para probar las cuentas sin correo real, añade `RESEND_API_KEY` y `EMAIL_FROM=onboarding@resend.dev` a `.dev.vars` y entra con el correo de tu cuenta de Resend.

## API

Las rutas `/api` y `/mcp` piden `Authorization: Bearer <token>` (o `?key=`): la sesión de la app (`es_…`), una clave de agente (`ek_…`) o el token antiguo.

| Ruta | Para qué |
| --- | --- |
| `POST /mcp` | MCP por HTTP (respuestas JSON, sin sesión) |
| `PUT /api/estado` · `GET /api/estado` | Foto de los datos (formato de la copia de seguridad) |
| `GET /api/bandeja` · `POST /api/bandeja/hecho` | Cambios de los agentes; la app confirma los aplicados (`{ ids }`) |
| `POST /api/eventos` | Evento de sesión desde un hook; devuelve los mensajes pendientes del proyecto |
| `GET /api/sesiones` | Sesiones recientes |
| `GET/POST /api/mensajes` · `DELETE /api/mensajes/:id` | Mensajes para la próxima sesión |
| `GET /auth/config` | Métodos de entrada configurados |
| `POST /auth/email/start` · `POST /auth/email/verify` | Pedir el código y entrar con él |
| `POST /auth/ticket` | Canjear el enlace del correo o la vuelta de Google/GitHub |
| `POST /auth/oauth/:google\|github/start` · `GET …/callback` | Entrar o vincular con Google o GitHub |
| `GET/PATCH/DELETE /auth/me` · `POST /auth/logout` | La cuenta: ver, cambiar el nombre, borrarla, cerrar sesión |
| `DELETE /auth/sessions/:id` · `DELETE /auth/accounts/:proveedor` | Cerrar otro dispositivo, desvincular un método |
| `POST /auth/keys` · `DELETE /auth/keys/:id` | Claves para agentes |


## Cuentas de usuario

Cualquiera puede darse de alta desde la app con Google, GitHub o un código de 6 cifras que le llega por correo. No hay contraseñas. Cada método se activa solo cuando tiene sus secretos; la app enseña únicamente los que funcionan. Todo se configura con secretos del repositorio (Settings → Secrets and variables → Actions) y el workflow los pasa al Worker en el siguiente despliegue.

### 1. Tú heredas los datos de ahora

| Secreto | Valor |
| --- | --- |
| `OWNER_EMAIL` | Tu correo. La primera vez que entres con él, la cuenta se queda con todo lo que el servidor ya tenía con el token único. Ponlo **antes** de entrar por primera vez |

### 2. Dirección del servidor en la app

En el repositorio: Settings → Secrets and variables → Actions → pestaña **Variables** → `ENTROPIA_SERVER_URL` = la dirección del Worker (por ejemplo `https://entropia-servidor.<tu-cuenta>.workers.dev`). La app publicada la usa para el botón «Entrar o crear cuenta». Sin ella, la app usa el servidor que hayas conectado a mano en Ajustes.

### 3. Código por correo (Resend)

1. Crea una cuenta gratuita en [Resend](https://resend.com) (3.000 correos al mes, 100 al día).
2. Para enviar a cualquiera necesitas un dominio tuyo: Resend → Domains → Add domain, y copia los registros DNS que te da en tu proveedor del dominio. Sin dominio, Resend solo deja enviar a tu propio correo con el remitente `onboarding@resend.dev`, útil para probar.
3. Resend → API Keys → Create API key (permiso «Sending access»).

| Secreto | Valor |
| --- | --- |
| `RESEND_API_KEY` | La clave `re_…` |
| `EMAIL_FROM` | El remitente, por ejemplo `Entropía <hola@tudominio.com>` (o `Entropía <onboarding@resend.dev>` para probar) |

### 4. Google

1. [Google Cloud Console](https://console.cloud.google.com/) → crea un proyecto → APIs y servicios → Pantalla de consentimiento de OAuth: tipo Externo, nombre «Entropía», tu correo de soporte; permisos solo `openid`, `email` y `profile`. Publica la app (no hace falta verificación para estos permisos).
2. Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web. En «URI de redireccionamiento autorizados» pon `https://<tu-servidor>/auth/oauth/google/callback`.

| Secreto | Valor |
| --- | --- |
| `GOOGLE_CLIENT_ID` | El ID de cliente |
| `GOOGLE_CLIENT_SECRET` | El secreto del cliente |

### 5. GitHub (entrar y «Conectar con GitHub»)

Una sola **GitHub App** sirve para las dos cosas: entrar en Entropía con GitHub y el botón «Conectar con GitHub» de Ajustes, que trae tus repos (también privados) sin pegar ningún token. Con una GitHub App eliges qué repos compartir y los permisos son de solo lectura. (Una OAuth App también funciona, pero pide acceso completo a todos tus repos.)

GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**:

| Campo | Valor |
| --- | --- |
| GitHub App name | `Entropía` (si está cogido, `Entropia-<tu usuario>`) |
| Homepage URL | la dirección de la app, p. ej. `https://carl0xfabcol.github.io/entropia/` |
| Callback URL | `https://<tu-servidor>/auth/oauth/github/callback` |
| Expire user authorization tokens | marcado (la app los renueva sola) |
| Request user authorization (OAuth) during installation | sin marcar |
| Setup URL | la dirección de la app, con «Redirect on update» marcado |
| Webhook → Active | sin marcar |
| Repository permissions | Contents, Pull requests, Issues, Actions: **Read-only** (Metadata se pone sola) |
| Account permissions | Email addresses: **Read-only** (para entrar con GitHub) |
| Where can this GitHub App be installed? | Only on this account (o Any account si otros usarán Entropía) |

Después: «Generate a new client secret» y apunta el Client ID (empieza por `Iv`). El nombre corto de la app es lo que sale en su dirección, `github.com/apps/<nombre-corto>`.

| Secreto | Valor |
| --- | --- |
| `GH_OAUTH_CLIENT_ID` | El Client ID (GitHub no deja secretos que empiecen por `GITHUB_`; el workflow lo pasa al Worker como `GITHUB_CLIENT_ID`) |
| `GH_OAUTH_CLIENT_SECRET` | El client secret |
| `GH_APP_SLUG` | El nombre corto de la app, para el enlace «Elegir qué repos ve Entropía» |

Al conectar por primera vez, la app te lleva a instalar la GitHub App en tu cuenta y elegir los repos; luego vuelve sola. Los cambios de repos se hacen con el mismo enlace.

### 6. Opcional

| Secreto | Para qué |
| --- | --- |
| `TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET` | Freno a bots en el formulario del correo, con [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) (gratis). Añade el dominio de la app al crear el widget |
| `APP_URL` | Dirección de la app para el enlace del correo, si no es `https://carl0xfabcol.github.io/entropia/` |

Si la app se publica en otro sitio, añade su origen a `ALLOWED_ORIGINS` en `wrangler.toml`: solo se vuelve a esas direcciones después de entrar.

### Cómo funciona

- **Código por correo**: 6 cifras, válido 10 minutos, 5 intentos, un minuto entre envíos, como mucho 5 correos por hora y dirección y 20 por hora y conexión. El correo lleva además un botón que entra directamente (enlace de un solo uso).
- **Una persona, una cuenta**: si entras con Google o GitHub y el correo verificado ya tiene cuenta, es la misma. Desde la hoja Cuenta se vinculan y desvinculan métodos.
- **Sesiones**: duran 60 días y se renuevan al usarlas. La hoja Cuenta lista los dispositivos y deja cerrar cualquiera.
- **Claves para agentes**: en la hoja Cuenta, una por herramienta (`ek_…`). Sirven para `/mcp` y los hooks igual que el token antiguo, pero solo con los datos de esa cuenta, y se revocan cuando quieras.
- **Borrar la cuenta** quita del servidor todo lo de esa persona.
- La sesión de la app va en el dispositivo (cabecera `Authorization`). Cuando la app y el servidor compartan dominio propio se puede pasar a una cookie `HttpOnly`.
