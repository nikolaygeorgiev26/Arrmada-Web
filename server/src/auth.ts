import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createHmac, randomBytes, timingSafeEqual, scryptSync } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

/**
 * Authentication with first-run setup (like the *arr apps): if no password is configured, the app enters "setup"
 * mode and the UI asks the user to create one, which is then stored — hashed — in the data volume. An
 * ARRMADA_PASSWORD env var still works as an override for headless/declarative deploys and takes precedence over
 * the stored password. ARRMADA_ALLOW_NO_AUTH=true disables authentication entirely (trusted networks only).
 */

const ENV_PASSWORD = process.env.ARRMADA_PASSWORD ?? "";
const ENV_SECRET = process.env.ARRMADA_SECRET ?? "";
const ALLOW_NO_AUTH = /^(1|true|yes|on)$/i.test(process.env.ARRMADA_ALLOW_NO_AUTH ?? "");
const COOKIE = "arrmada_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const AUTH_PATH = path.join(DATA_DIR, "auth.json");

// Reject obvious placeholders so nobody ships or sets a guessable login.
const PLACEHOLDER_PASSWORDS = new Set(["change-me", "changeme", "change_me", "password", "admin", "arrmada", "secret"]);
const MIN_PASSWORD_LENGTH = 8;

// ---- Persisted auth store (hashed password + session secret) --------------------------------

interface AuthStore {
  passwordHash?: string;
  secret?: string;
}

let store: AuthStore = {};
let loaded = false;

/** Load the persisted auth store. Call once at startup before serving requests. */
export async function initAuth(): Promise<void> {
  try {
    store = JSON.parse(await fs.readFile(AUTH_PATH, "utf8")) as AuthStore;
  } catch {
    store = {};
  }
  loaded = true;
}

async function saveStore(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = AUTH_PATH + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), { mode: 0o600 });
  await fs.rename(tmp, AUTH_PATH);
}

// ---- Password hashing (scrypt) ---------------------------------------------------------------

function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const dk = scryptSync(pw, salt, 32);
  return `scrypt$${salt.toString("hex")}$${dk.toString("hex")}`;
}

function verifyHash(pw: string, stored: string): boolean {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  let dk: Buffer;
  try {
    dk = scryptSync(pw, Buffer.from(saltHex, "hex"), expected.length);
  } catch {
    return false;
  }
  return dk.length === expected.length && timingSafeEqual(dk, expected);
}

// ---- Configuration state ---------------------------------------------------------------------

/** True once a password exists (from the env override or stored setup). */
export function isConfigured(): boolean {
  return ENV_PASSWORD.length > 0 || !!store.passwordHash;
}

/** True when the app should show first-run setup (auth wanted, but no password yet). */
export function needsSetup(): boolean {
  return !ALLOW_NO_AUTH && !isConfigured();
}

/** True when the auth gate applies at all (i.e. not explicitly disabled). */
export function authActive(): boolean {
  return !ALLOW_NO_AUTH;
}

/** The password can be changed in-app only when it's stored (not pinned by the env override). */
function canChangePassword(): boolean {
  return authActive() && !ENV_PASSWORD && !!store.passwordHash;
}

/**
 * Validate auth configuration at startup. Returns a fatal error message, or null if it's safe to run.
 * Only the env override is validated here; a missing password is no longer fatal — it drops into first-run setup.
 */
export function authConfigError(): string | null {
  if (ENV_PASSWORD) {
    if (PLACEHOLDER_PASSWORDS.has(ENV_PASSWORD.toLowerCase())) {
      return `ARRMADA_PASSWORD is set to a well-known placeholder. Choose a unique password of at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (ENV_PASSWORD.length < MIN_PASSWORD_LENGTH) {
      return `ARRMADA_PASSWORD is too short (minimum ${MIN_PASSWORD_LENGTH} characters).`;
    }
  }
  return null;
}

function passwordError(pw: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (PLACEHOLDER_PASSWORDS.has(pw.toLowerCase())) return "Please choose a less guessable password.";
  return null;
}

// ---- Login throttle (per client IP, process-local) -------------------------------------------

const MAX_FAILURES = 5;
const BLOCK_MS = 15 * 60 * 1000; // lock out for 15 minutes after too many failures
const ATTEMPT_TTL_MS = 60 * 60 * 1000;
interface Attempt {
  failures: number;
  blockedUntil: number;
  seen: number;
}
const loginAttempts = new Map<string, Attempt>();

function pruneAttempts(now: number) {
  if (loginAttempts.size < 1000) return;
  for (const [ip, a] of loginAttempts) {
    if (now - a.seen > ATTEMPT_TTL_MS && a.blockedUntil < now) loginAttempts.delete(ip);
  }
}

// Global backstop, independent of client IP. The per-IP lockout above assumes a trustworthy source IP; if a
// misconfigured deployment ever trusts a spoofable X-Forwarded-For (see TRUST_PROXY), an attacker could present a
// fresh IP per request and never trip it. This counts total failures in a rolling window across all IPs and locks
// every login attempt for a short cool-off once they spike, capping the whole-instance guess rate.
const GLOBAL_WINDOW_MS = 60 * 1000;
const GLOBAL_MAX_FAILURES = 60;
const GLOBAL_BLOCK_MS = 60 * 1000;
let globalWindowStart = 0;
let globalFailures = 0;
let globalBlockedUntil = 0;

function noteGlobalFailure(now: number) {
  if (now - globalWindowStart > GLOBAL_WINDOW_MS) {
    globalWindowStart = now;
    globalFailures = 0;
  }
  globalFailures += 1;
  if (globalFailures >= GLOBAL_MAX_FAILURES) globalBlockedUntil = now + GLOBAL_BLOCK_MS;
}

// ---- Session tokens (HMAC-signed, persisted secret) ------------------------------------------

function secret(): string {
  if (ENV_SECRET) return ENV_SECRET;
  if (!store.secret) {
    // Generate and persist so sessions survive restarts. Only reached once a password is being set.
    store.secret = randomBytes(32).toString("hex");
    void saveStore();
  }
  return store.secret;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function makeToken(): string {
  const payload = `${Date.now() + MAX_AGE * 1000}.${randomBytes(12).toString("base64url")}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string | undefined): boolean {
  if (!token) return false;
  const idx = token.lastIndexOf(".");
  if (idx < 0) return false;
  const payload = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = sign(payload);
  if (sig.length !== expected.length) return false;
  if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  const expires = Number(payload.split(".")[0]);
  return Number.isFinite(expires) && expires > Date.now();
}

export function isAuthenticated(req: FastifyRequest): boolean {
  if (!authActive()) return true;
  return verifyToken(req.cookies[COOKIE]);
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Verify a supplied password against the env override or the stored hash. */
function checkPassword(given: string): boolean {
  if (ENV_PASSWORD) return safeEqual(given, ENV_PASSWORD);
  if (store.passwordHash) return verifyHash(given, store.passwordHash);
  return false;
}

function readField(body: unknown, field: string): string {
  try {
    const raw = Buffer.isBuffer(body) ? body.toString("utf8") : typeof body === "string" ? body : JSON.stringify(body ?? {});
    return String(JSON.parse(raw || "{}")[field] ?? "");
  } catch {
    return "";
  }
}

const cookieOptions = (req: FastifyRequest) => ({
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  maxAge: MAX_AGE,
  secure: req.protocol === "https",
});

export function registerAuthRoutes(app: FastifyInstance) {
  app.get("/api/auth/status", async (req) => ({
    required: authActive(),
    authenticated: isAuthenticated(req),
    needsSetup: needsSetup(),
    canChangePassword: canChangePassword(),
  }));

  // First-run registration: set the initial password. Only works while unconfigured, so it can't be used to
  // reset the password of an already-configured instance.
  app.post("/api/auth/setup", async (req, reply) => {
    if (!needsSetup()) return reply.code(409).send({ error: "Already configured" });
    const pw = readField(req.body, "password");
    const err = passwordError(pw);
    if (err) return reply.code(400).send({ error: err });
    store.passwordHash = hashPassword(pw);
    if (!store.secret) store.secret = randomBytes(32).toString("hex");
    await saveStore();
    reply.setCookie(COOKIE, makeToken(), cookieOptions(req));
    return { ok: true };
  });

  app.post("/api/auth/login", async (req, reply) => {
    if (!authActive()) return { ok: true };
    if (needsSetup()) return reply.code(409).send({ error: "Not set up yet" });

    const now = Date.now();
    const ip = req.ip || "unknown";
    if (globalBlockedUntil > now) {
      reply.header("Retry-After", String(Math.ceil((globalBlockedUntil - now) / 1000)));
      return reply.code(429).send({ error: "Too many attempts. Try again later." });
    }
    const attempt = loginAttempts.get(ip);
    if (attempt && attempt.blockedUntil > now) {
      const retryAfter = Math.ceil((attempt.blockedUntil - now) / 1000);
      reply.header("Retry-After", String(retryAfter));
      return reply.code(429).send({ error: "Too many attempts. Try again later." });
    }

    const given = readField(req.body, "password");
    // Small delay to slow brute force.
    await new Promise((r) => setTimeout(r, 300));
    if (!checkPassword(given)) {
      pruneAttempts(now);
      noteGlobalFailure(now);
      const a = loginAttempts.get(ip) ?? { failures: 0, blockedUntil: 0, seen: now };
      a.failures += 1;
      a.seen = now;
      if (a.failures >= MAX_FAILURES) {
        a.blockedUntil = now + BLOCK_MS;
        a.failures = 0;
      }
      loginAttempts.set(ip, a);
      return reply.code(401).send({ error: "Wrong password" });
    }
    loginAttempts.delete(ip);
    reply.setCookie(COOKIE, makeToken(), cookieOptions(req));
    return { ok: true };
  });

  // Change the stored password (must be signed in and know the current one).
  app.post("/api/auth/password", async (req, reply) => {
    if (!isAuthenticated(req)) return reply.code(401).send({ error: "Not authenticated" });
    if (ENV_PASSWORD) return reply.code(400).send({ error: "Password is set via ARRMADA_PASSWORD and can't be changed here." });
    if (!store.passwordHash) return reply.code(409).send({ error: "Not set up yet" });
    const current = readField(req.body, "currentPassword");
    const next = readField(req.body, "newPassword");
    if (!verifyHash(current, store.passwordHash)) return reply.code(401).send({ error: "Current password is wrong" });
    const err = passwordError(next);
    if (err) return reply.code(400).send({ error: err });
    store.passwordHash = hashPassword(next);
    await saveStore();
    // Rotate the secret so other existing sessions are invalidated, then re-issue this one.
    store.secret = randomBytes(32).toString("hex");
    await saveStore();
    reply.setCookie(COOKIE, makeToken(), cookieOptions(req));
    return { ok: true };
  });

  app.post("/api/auth/logout", async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: "/" });
    return { ok: true };
  });
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defense-in-depth. The session cookie is already SameSite=Lax, which blocks cross-site POSTs in a
 * compliant browser; this adds an explicit Origin check so a state-changing request whose Origin doesn't match
 * this host is rejected outright. Requests without an Origin header (non-browser clients like curl) are allowed —
 * they can't be driven by a cross-site page, and the SameSite cookie covers real browsers. Returns false and
 * sends a 403 when the request should be blocked.
 */
function passesCsrf(req: FastifyRequest, reply: FastifyReply): boolean {
  // Fetch-metadata backstop: modern browsers stamp every request with Sec-Fetch-Site. This applies to GET too,
  // so a forced top-level navigation to a service endpoint that mutates on GET (SameSite=Lax still sends the
  // cookie there) is rejected. same-origin/same-site/none are allowed; a genuine cross-site request is blocked.
  const fetchSite = req.headers["sec-fetch-site"];
  if (typeof fetchSite === "string" && fetchSite === "cross-site") {
    reply.code(403).send({ error: "Cross-site request blocked" });
    return false;
  }
  if (SAFE_METHODS.has(req.method)) return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const o = new URL(origin);
    const self = req.host || req.headers.host || "";
    if (o.host === self || o.hostname === self.split(":")[0]) return true;
  } catch {
    /* fall through to block */
  }
  reply.code(403).send({ error: "Cross-origin request blocked" });
  return false;
}

/** Fastify preHandler that blocks unauthenticated and cross-origin API calls. */
export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  if (!req.url.startsWith("/api/")) return;
  // In an async hook, when we answer the request ourselves we must return the reply so Fastify halts the
  // lifecycle and doesn't also invoke the route handler (which would double-send).
  if (!passesCsrf(req, reply)) return reply;
  if (req.url.startsWith("/api/auth/")) return;
  if (!isAuthenticated(req)) {
    return reply.code(401).send({ error: "Not authenticated" });
  }
}
