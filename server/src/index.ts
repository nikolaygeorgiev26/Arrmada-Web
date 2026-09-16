import Fastify, { type FastifyServerOptions } from "fastify";
import fastifyStatic from "@fastify/static";
import fastifyCookie from "@fastify/cookie";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { registerAuthRoutes, requireAuth, authActive, needsSetup, authConfigError, initAuth } from "./auth.js";
import { registerProxyRoutes } from "./proxy.js";
import { loadConfig, saveConfig, mergeService, toPublic, DATA_DIR, type ServiceConfig } from "./config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "0.0.0.0";

/**
 * Whether to trust X-Forwarded-* headers. Only a real upstream proxy should be trusted with these; a directly
 * exposed instance must not, or any client could spoof its apparent protocol (affecting the Secure cookie flag)
 * and source IP (affecting login throttling and logs). Defaults to false (fail closed): a directly exposed
 * container must not honour a client-supplied X-Forwarded-For, or an attacker could rotate it to sidestep the
 * per-IP login lockout, and spoof X-Forwarded-Proto to weaken the Secure cookie flag. Set TRUST_PROXY when a
 * real upstream proxy sits in front (required there for correct HTTPS Secure cookies and client IPs):
 *   "true"/"1"   → trust the immediate upstream (use only if nothing untrusted can reach the port directly)
 *   an IP/CIDR list (comma-separated) → trust only those upstreams (preferred)
 *   "false"/"0"  → trust nothing (the default; correct for a directly published container port)
 */
function parseTrustProxy(v: string | undefined): boolean | string[] {
  if (v === undefined || v.trim() === "") return false;
  const t = v.trim();
  if (/^(false|0|no|off)$/i.test(t)) return false;
  if (/^(true|1|yes|on)$/i.test(t)) return true;
  return t.split(",").map((s) => s.trim()).filter(Boolean);
}

const serverOptions: FastifyServerOptions = {
  logger: { level: process.env.LOG_LEVEL ?? "info" },
  bodyLimit: 50 * 1024 * 1024,
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
};

const app = Fastify(serverOptions);

await app.register(fastifyCookie);
await initAuth();

// ---- Security headers ------------------------------------------------------------
// Content Security Policy for the app shell. Scripts/styles are served from our own origin (hashed Vite bundles
// plus the service worker); images may come from the proxy, TMDB, YouTube thumbnails and arbitrary avatar URLs;
// trailer embeds are YouTube iframes. frame-ancestors 'none' blocks clickjacking of the authenticated UI.
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com",
].join("; ");

app.addHook("onSend", async (req, reply) => {
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("X-Frame-Options", "DENY");
  reply.header("Referrer-Policy", "no-referrer");
  reply.header("Permissions-Policy", "geolocation=(), camera=(), microphone=(), payment=()");
  // Only constrain our own app shell with a CSP; proxied service responses are consumed by fetch/<img> and a CSP
  // on them serves no purpose while risking breakage.
  if (!req.url.startsWith("/api/")) reply.header("Content-Security-Policy", CSP);
});

// JSON for our own routes; the proxy registers its own raw parsers.
registerProxyRoutes(app);
app.addHook("preHandler", requireAuth);
registerAuthRoutes(app);

function parseJson<T>(body: unknown): T {
  if (Buffer.isBuffer(body)) return JSON.parse(body.toString("utf8") || "{}") as T;
  if (typeof body === "string") return JSON.parse(body || "{}") as T;
  return (body ?? {}) as T;
}

// ---- Service configuration API -------------------------------------------------

app.get("/api/services", async () => {
  const config = await loadConfig();
  return config.services.map(toPublic);
});

app.post("/api/services", async (req, reply) => {
  const input = parseJson<Partial<ServiceConfig>>(req.body);
  const config = await loadConfig();
  try {
    const svc = mergeService(undefined, input);
    config.services.push(svc);
    await saveConfig(config);
    return toPublic(svc);
  } catch (e) {
    return reply.code(400).send({ error: (e as Error).message });
  }
});

app.put<{ Params: { id: string } }>("/api/services/:id", async (req, reply) => {
  const input = parseJson<Partial<ServiceConfig>>(req.body);
  const config = await loadConfig();
  const idx = config.services.findIndex((s) => s.id === req.params.id);
  if (idx < 0) return reply.code(404).send({ error: "Unknown service" });
  try {
    const svc = mergeService(config.services[idx], input);
    config.services[idx] = svc;
    await saveConfig(config);
    return toPublic(svc);
  } catch (e) {
    return reply.code(400).send({ error: (e as Error).message });
  }
});

app.delete<{ Params: { id: string } }>("/api/services/:id", async (req, reply) => {
  const config = await loadConfig();
  const before = config.services.length;
  config.services = config.services.filter((s) => s.id !== req.params.id);
  if (config.services.length === before) return reply.code(404).send({ error: "Unknown service" });
  await saveConfig(config);
  return { ok: true };
});

app.post("/api/services/reorder", async (req, reply) => {
  const { ids } = parseJson<{ ids: string[] }>(req.body);
  if (!Array.isArray(ids)) return reply.code(400).send({ error: "ids required" });
  const config = await loadConfig();
  const byId = new Map(config.services.map((s) => [s.id, s]));
  const ordered = ids.map((id) => byId.get(id)).filter((s): s is ServiceConfig => !!s);
  const rest = config.services.filter((s) => !ids.includes(s.id));
  config.services = [...ordered, ...rest];
  await saveConfig(config);
  return config.services.map(toPublic);
});

app.get("/api/info", async () => ({
  version: process.env.npm_package_version ?? "1.0.0",
  authRequired: authActive(),
}));

// ---- Static frontend (built by Vite) ---------------------------------------------

const webDist = [path.resolve(__dirname, "../../web/dist"), path.resolve(__dirname, "../web/dist")].find((p) =>
  existsSync(p),
);
if (webDist) {
  await app.register(fastifyStatic, {
    root: webDist,
    prefix: "/",
    wildcard: true,
    maxAge: "1h",
  });
  // Cache policy for the PWA: the shell, service worker and manifest must always be revalidated so an update
  // is picked up on the next launch; hashed bundles under /assets/ are immutable.
  app.addHook("onSend", async (req, reply) => {
    if (req.url.startsWith("/api/")) return;
    const p = req.url.split("?")[0];
    if (p === "/" || p.endsWith(".html") || p.endsWith("/sw.js") || p.endsWith("/registerSW.js") || p.endsWith(".webmanifest") || /\/workbox-[\w-]+\.js$/.test(p)) {
      reply.header("Cache-Control", "no-cache");
    } else if (p.startsWith("/assets/")) {
      reply.header("Cache-Control", "public, max-age=31536000, immutable");
    }
  });
  // SPA fallback
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith("/api/")) return reply.code(404).send({ error: "Not found" });
    // Never answer a missing asset with the SPA shell – browsers would cache HTML under a .js URL.
    if (req.url.startsWith("/assets/") || /\.(js|css|map|png|svg|ico|webmanifest|json)(\?|$)/.test(req.url)) {
      return reply.code(404).send("Not found");
    }
    reply.header("Cache-Control", "no-cache");
    return reply.sendFile("index.html");
  });
} else {
  app.log.warn("web/dist not found – run `npm run build` first (API only mode).");
}

const authErr = authConfigError();
if (authErr) {
  app.log.error(authErr);
  process.exit(1);
}
if (!authActive()) {
  app.log.warn("Running with NO authentication (ARRMADA_ALLOW_NO_AUTH). The service proxy is open to anyone who can reach this port.");
} else if (needsSetup()) {
  app.log.info("No password set yet — open the app to create one (first-run setup).");
}

await app.listen({ port: PORT, host: HOST });
const authState = !authActive() ? "disabled" : needsSetup() ? "setup" : "enabled";
app.log.info(`Arrmada listening on http://${HOST}:${PORT} (auth ${authState}, data in ${DATA_DIR})`);
