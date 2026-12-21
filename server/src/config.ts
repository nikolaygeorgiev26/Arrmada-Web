import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export const SERVICE_KINDS = [
  "sonarr",
  "radarr",
  "seerr",
  "qbittorrent",
  "bazarr",
  "plex",
  "prowlarr",
  "nzbget",
  "jellyfin",
] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

export interface ServiceConfig {
  id: string;
  kind: ServiceKind;
  name: string;
  url: string;
  apiKey?: string;
  username?: string;
  password?: string;
  enabled: boolean;
  /** Accept self-signed TLS certificates. */
  insecure?: boolean;
}

/** What the browser is allowed to see (no secrets). */
export interface PublicServiceConfig {
  id: string;
  kind: ServiceKind;
  name: string;
  url: string;
  enabled: boolean;
  insecure: boolean;
  hasApiKey: boolean;
  hasCredentials: boolean;
  username?: string;
}

export interface AppConfig {
  services: ServiceConfig[];
}

export const DATA_DIR = process.env.DATA_DIR ?? path.resolve(process.cwd(), "data");
const CONFIG_PATH = path.join(DATA_DIR, "config.json");

let cached: AppConfig | null = null;

export async function loadConfig(): Promise<AppConfig> {
  if (cached) return cached;
  try {
    const raw = await fs.readFile(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as AppConfig;
    cached = { services: Array.isArray(parsed.services) ? parsed.services : [] };
  } catch {
    cached = { services: [] };
  }
  return cached;
}

export async function saveConfig(config: AppConfig): Promise<void> {
  cached = config;
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = CONFIG_PATH + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(config, null, 2), { mode: 0o600 });
  await fs.rename(tmp, CONFIG_PATH);
}

export function normalizeUrl(raw: string): string {
  let url = raw.trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) url = "http://" + url;
  while (url.endsWith("/")) url = url.slice(0, -1);
  return url;
}

export function toPublic(s: ServiceConfig): PublicServiceConfig {
  return {
    id: s.id,
    kind: s.kind,
    name: s.name,
    url: s.url,
    enabled: s.enabled,
    insecure: !!s.insecure,
    hasApiKey: !!s.apiKey,
    hasCredentials: !!(s.username || s.password),
    username: s.username,
  };
}

/** Validates a create/update payload from the UI. Secrets left undefined keep their previous value. */
export function mergeService(existing: ServiceConfig | undefined, input: Partial<ServiceConfig>): ServiceConfig {
  const kind = (input.kind ?? existing?.kind) as ServiceKind;
  if (!SERVICE_KINDS.includes(kind)) throw new Error("Unknown service kind");
  const url = normalizeUrl(input.url ?? existing?.url ?? "");
  if (!url) throw new Error("URL is required");
  try {
    new URL(url);
  } catch {
    throw new Error("URL is invalid");
  }
  const pick = (field: "apiKey" | "username" | "password") =>
    input[field] === undefined ? existing?.[field] : input[field] || undefined;
  return {
    id: existing?.id ?? input.id ?? randomUUID(),
    kind,
    name: (input.name ?? existing?.name ?? kind).trim() || kind,
    url,
    apiKey: pick("apiKey"),
    username: pick("username"),
    password: pick("password"),
    enabled: input.enabled ?? existing?.enabled ?? true,
    insecure: input.insecure ?? existing?.insecure ?? false,
  };
}
