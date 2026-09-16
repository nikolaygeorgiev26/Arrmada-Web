# Arrmada (web)

A mobile-first web app that puts your whole *arr stack in one place. Runs as a single Docker container next to your other services; open it on your phone and **Add to Home Screen** for a full-screen, app-like experience (PWA).

| Tab | Services |
|-----|----------|
| Home | Health of every service, active downloads, now playing on Plex, this week's calendar, pending requests |
| Library | Sonarr (series), Radarr (movies), Seerr (requests + discover) |
| Downloads | qBittorrent, NZBGet |
| Services | Status of every connected service, plus Plex, Bazarr and Prowlarr views |
| Settings | Add / edit services, test connections |

**How it works:** the browser never talks to Sonarr & co. directly. A small Node backend stores your API keys in a data volume and proxies every request, injecting the credentials. That means no CORS problems, no keys in the browser, and one URL to remember.

## Run it with Docker

```sh
git clone <this repo> arrmada && cd arrmada
docker compose up -d --build
```

Then open `http://<server-ip>:3000`. On first launch a one-time setup screen asks you to create a password (stored hashed in the data volume) — no config needed. Then add your services in **Settings**. Service URLs are whatever you use today (`http://192.168.1.10:8989`, `http://sonarr:8989` if they share a Docker network, or a Tailscale IP).

### Deploy on Proxmox / Portainer

Portainer stacks work best from a **prebuilt image** or a **Git repo**. Two ready-made stack files live in [`deploy/`](deploy/); pick one. Either way, credentials and login live in a named `arrmada_data` volume that survives redeploys and updates.

**Option A — build on the host from Git (no registry, architecture always matches).** Best when your Docker host isn't the same CPU architecture as your laptop (a Proxmox x86/`amd64` LXC vs. an Apple-Silicon `arm64` Mac). Portainer clones the repo onto the LXC and builds the image there, so the architecture is always right and there is no image to push. This is the recommended setup — the exact steps are below.

**Option B — prebuilt image from a registry.** Build once and push (from a machine with `docker buildx`), targeting your host's architecture — Proxmox on x86 is `linux/amd64`:

```sh
IMAGE=ghcr.io/OWNER/arrmada:latest ./scripts/build-and-push.sh
```

Then in Portainer: **Stacks → Add stack → Web editor**, paste [`deploy/portainer-stack.yml`](deploy/portainer-stack.yml), set `ARRMADA_IMAGE` (and optionally `ARRMADA_PORT`, `TZ`) in **Environment variables**, and **Deploy**. Updates are a re-pull and redeploy.

#### Git method — step by step (the setup this repo uses)

1. **Push this project to GitHub** (a private repo is fine):

   ```sh
   git remote add origin https://github.com/<you>/Arrmada-Web.git
   git push -u origin main
   ```

2. In Portainer: **Stacks → Add stack**, name it `arrmada`, choose **Build method: Repository**, and fill in:

   | Field | Value |
   |-------|-------|
   | Repository URL | `https://github.com/<you>/Arrmada-Web` |
   | Repository reference | `refs/heads/main` |
   | Compose path | `deploy/portainer-git-stack.yml` |

3. **Private repo?** Turn on **Authentication** and enter your GitHub username plus a Personal Access Token. A fine-grained token scoped to just this repo with **Contents: Read-only** is enough (or a classic token with the `repo` scope). Portainer stores it for future pulls.

4. Optionally add **Environment variables** — `TZ` (e.g. `Europe/Sofia`), `ARRMADA_PORT` to change the published port, or `ARRMADA_PASSWORD` to pin the login instead of using the setup screen — then **Deploy**. The first build takes a couple of minutes.

5. Open `http://<lxc-ip>:3000`, complete the one-time setup screen to create your password, and add your services in **Settings**.

**Updating a Portainer deployment.** Push your changes here (`git push`), then open the stack in Portainer and click **Pull and redeploy** (Option A rebuilds on the LXC; Option B re-pulls the image). Installed/open apps show a **"A new version is ready – Update"** pill within the hour that reloads them into the new build. Your data — service credentials and the hashed password — lives in the named volume `arrmada_data` and is untouched by redeploys, rebuilds, and image updates. For hands-off updates, enable Portainer's automatic stack updates (polling or webhook) on the stack.

If your *arr services run in Docker on the same host, put Arrmada on the same Docker network and reach them by container name (`http://sonarr:8989`); otherwise use the LXC's LAN IP. Behind a reverse proxy, set `TRUST_PROXY=true`.

### On the phone

Open the URL in Safari → Share → **Add to Home Screen** (the app also shows an install card on the dashboard and a **Settings → App → Add to Home Screen** entry with step-by-step instructions). On Android/Chrome the same card triggers the native install prompt. Once installed the app launches full-screen with its own icon and splash screen, works over Tailscale like everything else on your server, and caches its shell so it opens instantly.

When you deploy a new build, open apps show a small **"A new version is ready – Update"** pill; tapping it reloads into the new version. The app also re-checks for updates every hour and whenever it returns to the foreground. **Settings → App** shows install/update status and has a manual *Check for updates* row.

**HTTPS matters.** Safari's Add to Home Screen works on plain `http://`, but the service worker (offline shell, instant launch, update prompt) only runs on HTTPS or `localhost`, and Chrome only offers "Install app" on HTTPS. The easiest way to get HTTPS on a Tailscale network is `tailscale serve`, which fronts the container with a certificate for your `<machine>.<tailnet>.ts.net` name:

```sh
tailscale serve --bg 3000          # https://<machine>.<tailnet>.ts.net → http://localhost:3000
```

### Environment variables

On first launch the app shows a one-time **setup screen** where you create a password. It's stored hashed (scrypt) in the `/data` volume, along with the session secret, so logins and sessions survive restarts. Change it later under **Settings → Change password**. No environment variable is needed for auth.

| Variable | Default | Purpose |
|----------|---------|---------|
| `ARRMADA_PASSWORD` | *(none)* | Optional override for headless/declarative deploys. When set (min 8 chars; common placeholders are rejected) it pins the password and takes precedence over the one created in setup, which is then hidden. |
| `ARRMADA_ALLOW_NO_AUTH` | `false` | Set to `true` to run with **no login** (skips setup entirely). Only on a fully trusted, isolated network — anyone who reaches the port can drive every connected service. |
| `ARRMADA_SECRET` | stored/random | HMAC secret for session cookies. Auto-generated and persisted on first setup; set it explicitly (`openssl rand -hex 32`) only if you want to control it. |
| `TRUST_PROXY` | `false` | Trust `X-Forwarded-*` from an upstream proxy (sets the `Secure` cookie flag and client IP). Defaults to `false` (fail closed) so a directly published port can't be fooled by a spoofed `X-Forwarded-For` into bypassing the login lockout. Set `true` behind a reverse proxy (required there for HTTPS `Secure` cookies and correct client IPs), or a comma-separated IP/CIDR list to trust only specific upstreams. |
| `PORT` | `3000` | Listen port inside the container. |
| `DATA_DIR` | `/data` | Where `config.json` (service URLs + keys) is stored. Mount it. |
| `TZ` | UTC | Timezone for dates. |

### Reverse proxy / HTTPS

Arrmada works fine behind Nginx Proxy Manager, Traefik, Caddy or `tailscale serve`. Session cookies get the `Secure` flag automatically when served over HTTPS, provided you set `TRUST_PROXY=true` (or your proxy's IP/CIDR) so the server honours `X-Forwarded-Proto`. The server sends `Cache-Control: no-cache` for `index.html`, `sw.js` and the manifest and marks hashed bundles under `/assets/` immutable, so don't override caching for those paths in your proxy.

## Configuring services

| Service | Credential |
|---------|-----------|
| Sonarr / Radarr / Prowlarr / Bazarr | API key from *Settings → General → Security* |
| Seerr (Overseerr / Jellyseerr) | API key from *Settings → General* |
| qBittorrent | WebUI username + password (leave empty if auth is bypassed for your subnet) |
| NZBGet | ControlUsername / ControlPassword (default `nzbget` / `tegbzn6789`) |
| Plex | `X-Plex-Token` ([how to find it](https://support.plex.tv/articles/204059436-finding-an-authentication-token-x-plex-token/)) |

Tap **Test** before saving. Multiple instances of one service (e.g. a 4K Radarr) are supported.

## Development

```sh
npm install
npm run dev        # backend on :3000 (tsx watch) + Vite on :5173 with /api proxied
npm run build      # typecheck + build: web → web/dist, server → server/dist
npm start          # serve the built app on :3000
npm run typecheck  # types only, no build
```

### Development cycle

1. **Hack** with `npm run dev`. The Vite dev server on `:5173` proxies `/api` to the backend on `:3000`, so the full app (proxy, auth, live *arr data) works while the UI hot-reloads.
2. **Build** with `npm run build`. This runs the TypeScript typecheck for both `web` and `server` and fails on any type error — treat a red build as a blocker, not a warning.
3. **Smoke-test the real container** (optional, on this machine): `docker compose up -d --build`, open `http://localhost:3000`. Note that a Mac on Apple Silicon builds an `arm64` image; that is fine for local testing but is not what runs on an `amd64` LXC (the Portainer Git method rebuilds there — see above).
4. **Commit and push**: `git add -A && git commit -m "…" && git push`.
5. **Deploy**: in Portainer open the `arrmada` stack → **Pull and redeploy**. Open apps pick up the new build via the update pill within the hour (or on next launch).

Data (`config.json` with service credentials, `auth.json` with the hashed password + session secret) lives in the mounted `/data` volume and is gitignored — it never enters the image or the repo.

Layout:

```
server/src/index.ts    Fastify app: config API, static hosting, SPA fallback
server/src/proxy.ts    /api/svc/:id/* → service, injects auth per kind (qBittorrent cookie login, NZBGet basic auth, Plex token…)
server/src/auth.ts     first-run setup + login (scrypt-hashed password), signed session cookie, CSRF + rate limiting
web/src/lib            fetch helper, service metadata, formatters, pwa.tsx (install / update / online state)
web/src/components     UI kit (cards, sheets, badges, toasts…), pwa.tsx (install card, update pill, offline bar)
web/src/pages          Dashboard, Library, Downloads, Services, Settings
web/src/services/<x>   one folder per backend: api.ts (typed calls) + views
```
