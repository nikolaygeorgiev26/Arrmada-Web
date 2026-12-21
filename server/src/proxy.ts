import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { Agent, fetch as undiciFetch, type Dispatcher } from "undici";
import { loadConfig, type ServiceConfig } from "./config.js";

/**
 * Generic authenticated proxy: /api/svc/:id/<path> → <service url>/<path>
 * Injects the right auth for each service kind so secrets never reach the browser.
 */

const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });
const defaultAgent = new Agent({ connect: { timeout: 10_000 } });

/** qBittorrent session cookies keyed by service id. */
const qbSessions = new Map<string, string>();

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
  "cookie",
  "set-cookie",
  "accept-encoding",
]);

function dispatcherFor(svc: ServiceConfig): Dispatcher {
  return svc.insecure ? insecureAgent : defaultAgent;
}

function authHeaders(svc: ServiceConfig): Record<string, string> {
  switch (svc.kind) {
    case "sonarr":
    case "radarr":
    case "prowlarr":
    case "seerr":
      return svc.apiKey ? { "X-Api-Key": svc.apiKey } : {};
    case "bazarr":
      return svc.apiKey ? { "X-API-KEY": svc.apiKey } : {};
    case "plex":
      return {
        ...(svc.apiKey ? { "X-Plex-Token": svc.apiKey } : {}),
        "X-Plex-Client-Identifier": "arrmada-web",
        "X-Plex-Product": "Arrmada",
        "X-Plex-Platform": "Web",
        "X-Plex-Version": "1.0",
        Accept: "application/json",
      };
    case "jellyfin": {
      // Current Jellyfin reads the key from the MediaBrowser Authorization scheme; X-Emby-Token is the legacy
      // header that older servers still accept. Both carry the same key.
      if (!svc.apiKey) return {};
      const token = svc.apiKey.replace(/["\\]/g, "");
      return {
        Authorization: `MediaBrowser Token="${token}", Client="Arrmada", Device="Web", DeviceId="arrmada-web", Version="1.0"`,
        "X-Emby-Token": token,
      };
    }
    case "nzbget":
      return svc.username || svc.password
        ? { Authorization: "Basic " + Buffer.from(`${svc.username ?? ""}:${svc.password ?? ""}`).toString("base64") }
        : {};
    case "qbittorrent": {
      const sid = qbSessions.get(svc.id);
      return {
        Referer: svc.url,
        Origin: svc.url,
        ...(sid ? { Cookie: sid } : {}),
      };
    }
  }
}

async function qbLogin(svc: ServiceConfig): Promise<boolean> {
  if (!svc.username && !svc.password) return true; // localhost bypass configured server-side
  const body = new URLSearchParams({ username: svc.username ?? "", password: svc.password ?? "" });
  const res = await undiciFetch(`${svc.url}/api/v2/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: svc.url, Origin: svc.url },
    body: body.toString(),
    dispatcher: dispatcherFor(svc),
  });
  const setCookie = res.headers.get("set-cookie");
  await res.text().catch(() => {}); // drain the body
  // A successful WebUI login is signalled by qBittorrent issuing an SID cookie. Don't gate on the body text:
  // 5.2+ returns 204 No Content with an empty body, while older builds returned 200 "Ok." A wrong password is
  // 401/403 with no Set-Cookie, so the cookie is the reliable, version-independent success signal.
  if (res.ok && setCookie) {
    const sid = setCookie.split(";")[0];
    qbSessions.set(svc.id, sid);
    return true;
  }
  return false;
}

function buildTarget(svc: ServiceConfig, rest: string, query: string): string {
  const base = svc.url.replace(/\/+$/, "");
  const path = rest.startsWith("/") ? rest : "/" + rest;
  return base + path + (query ? "?" + query : "");
}

async function forward(svc: ServiceConfig, req: FastifyRequest, reply: FastifyReply, rest: string) {
  const query = req.raw.url?.split("?")[1] ?? "";
  const target = buildTarget(svc, rest, query);

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (HOP_BY_HOP.has(k.toLowerCase()) || v === undefined) continue;
    headers[k] = Array.isArray(v) ? v.join(", ") : v;
  }
  Object.assign(headers, authHeaders(svc));
  if (!headers["accept"]) headers["accept"] = "application/json";

  const method = req.method.toUpperCase();
  const hasBody = !["GET", "HEAD"].includes(method);
  const body = hasBody ? (req.body as Buffer | undefined) : undefined;

  const doFetch = () =>
    undiciFetch(target, {
      method,
      headers,
      body: body && body.length ? body : undefined,
      dispatcher: dispatcherFor(svc),
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
    });

  let res = await doFetch();

  // qBittorrent: login lazily and retry once on 403.
  if (svc.kind === "qbittorrent" && (res.status === 403 || (res.status === 401 && !qbSessions.has(svc.id)))) {
    if (await qbLogin(svc)) {
      Object.assign(headers, authHeaders(svc));
      res = await doFetch();
    } else {
      return reply.code(401).send({ error: "qBittorrent login failed. Check username/password." });
    }
  }

  reply.code(res.status);
  res.headers.forEach((value, key) => {
    const k = key.toLowerCase();
    if (HOP_BY_HOP.has(k) || k === "content-encoding" || k === "content-security-policy") return;
    reply.header(key, value);
  });
  // Defense in depth: proxied bytes are served from our own origin. A CSP that forbids all active content, plus a
  // download disposition for anything the browser would render as a document, stops a service that reflects
  // attacker HTML/SVG from running script on our origin or being used for on-origin phishing. Images (<img>) and
  // JSON/XML (fetch) are unaffected — the header only governs the proxied response's own document context.
  reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
  reply.header("X-Content-Type-Options", "nosniff");
  const proxiedType = res.headers.get("content-type") ?? "";
  if (/^\s*(text\/html|application\/xhtml\+xml|image\/svg\+xml)/i.test(proxiedType)) {
    reply.header("Content-Disposition", "attachment");
  }
  if (!res.body) return reply.send();
  return reply.send(res.body);
}

export function registerProxyRoutes(app: FastifyInstance) {
  // Accept raw bodies of any content type so we can forward them untouched.
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));
  app.addContentTypeParser("application/json", { parseAs: "buffer" }, (_req, body, done) => done(null, body));
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "buffer" }, (_req, body, done) =>
    done(null, body),
  );

  app.all<{ Params: { id: string; "*": string } }>("/api/svc/:id/*", async (req, reply) => {
    const config = await loadConfig();
    const svc = config.services.find((s) => s.id === req.params.id);
    if (!svc) return reply.code(404).send({ error: "Unknown service" });
    if (!svc.enabled) return reply.code(409).send({ error: "Service is disabled" });
    try {
      return await forward(svc, req, reply, req.params["*"]);
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } };
      const code = e.cause?.code ?? e.name;
      // Log the real error server-side; return only a safe, recognised message to the browser so internal
      // hostnames, ports and stack detail aren't leaked to the client.
      req.log.error({ err: e, service: svc.id, kind: svc.kind }, "proxy error");
      const msg =
        code === "ECONNREFUSED"
          ? "Connection refused. Is the service running and the URL/port correct?"
          : code === "ENOTFOUND"
            ? "Host not found. Check the URL."
            : code === "TimeoutError" || code === "UND_ERR_CONNECT_TIMEOUT"
              ? "Timed out connecting to the service."
              : code === "CERT_HAS_EXPIRED" || code === "DEPTH_ZERO_SELF_SIGNED_CERT" || code === "SELF_SIGNED_CERT_IN_CHAIN"
                ? "TLS certificate not trusted. Enable 'Allow self-signed certificates' for this service."
                : "Could not reach the service.";
      return reply.code(502).send({ error: msg });
    }
  });
}
