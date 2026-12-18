# Servidor de Entropía

Un Cloudflare Worker con base de datos D1, el plan gratuito basta. Hace tres cosas:

1. **MCP remoto** (`POST /mcp`): Claude Code, Codex, claude.ai, ChatGPT u otro cliente MCP leen tus proyectos y apuntan logros e hitos sin que el portátil esté encendido. Usa las mismas herramientas que el servidor local (`mcp/server.js`), más `sesiones`.
2. **Sincronización con la app**: la app sube una foto de tus datos y recoge lo que han apuntado los agentes. Se configura en Ajustes → Servidor de Entropía.
3. **Sesiones y mensajes**: un hook en Claude Code y en Codex avisa de cada sesión (proyecto, rama, turnos, tokens y última respuesta). Al empezar una sesión de Claude Code, el hook le pasa los mensajes que le hayas dejado desde la app.

Los datos se guardan en tu cuenta de Cloudflare. Todo va protegido con un token que solo conoces tú.

## Desplegarlo desde GitHub (sin ordenador)

El workflow `.github/workflows/servidor.yml` lo despliega solo cada vez que cambian `server/`, `js/` o `mcp/` en main (y a mano, desde Actions → Servidor → Run workflow). La primera vez crea la base de datos. Necesita tres secretos en el repositorio (Settings → Secrets and variables → Actions):

| Secreto | De dónde sale |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Token → Custom token, con permisos Account · Workers Scripts · Edit y Account · D1 · Edit |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers & Pages: aparece como Account ID en la columna derecha |
| `ENTROPIA_TOKEN` | Una contraseña larga inventada por ti (24 caracteres o más). Es la que pondrás en la app y en los agentes |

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

La app servida con `npm start` (http://localhost:5173) puede conectarse a `http://localhost:8787` con el token `token-local`.

## API

Todas las rutas, salvo `GET /`, piden `Authorization: Bearer <token>` (o `?key=`).

| Ruta | Para qué |
| --- | --- |
| `POST /mcp` | MCP por HTTP (respuestas JSON, sin sesión) |
| `PUT /api/estado` · `GET /api/estado` | Foto de los datos (formato de la copia de seguridad) |
| `GET /api/bandeja` · `POST /api/bandeja/hecho` | Cambios de los agentes; la app confirma los aplicados (`{ ids }`) |
| `POST /api/eventos` | Evento de sesión desde un hook; devuelve los mensajes pendientes del proyecto |
| `GET /api/sesiones` | Sesiones recientes |
| `GET/POST /api/mensajes` · `DELETE /api/mensajes/:id` | Mensajes para la próxima sesión |
