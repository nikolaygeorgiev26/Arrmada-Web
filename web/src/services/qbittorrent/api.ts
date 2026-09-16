import { svc, ApiError } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import { speed } from "@/lib/format";
import type { QBCategory, QBFile, QBPreferences, QBProperties, QBTorrent, QBTracker, QBTransferInfo } from "./types";

export type { QBTorrent, QBTransferInfo, QBCategory, QBProperties, QBFile, QBTracker, QBPreferences } from "./types";

const V2 = "/api/v2";

function form(fields: Record<string, string | number | boolean | undefined>): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) p.set(k, String(v));
  return p;
}

async function post(serviceId: string, path: string, fields: Record<string, string | number | boolean | undefined>): Promise<void> {
  await svc(serviceId, `${V2}${path}`, { method: "POST", body: form(fields), text: true });
}

/** POST to `primary`, falling back to `fallback` when the server doesn't know the endpoint (qBit < 5 vs ≥ 5). */
async function postWithFallback(serviceId: string, primary: string, fallback: string, fields: Record<string, string | number | boolean | undefined>) {
  try {
    await post(serviceId, primary, fields);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 405)) {
      await post(serviceId, fallback, fields);
      return;
    }
    throw e;
  }
}

export function getVersion(serviceId: string): Promise<string> {
  return svc<string>(serviceId, `${V2}/app/version`, { text: true });
}

export function getWebApiVersion(serviceId: string): Promise<string> {
  return svc<string>(serviceId, `${V2}/app/webapiVersion`, { text: true });
}

export interface TorrentQuery {
  filter?: string;
  category?: string;
  sort?: string;
  reverse?: boolean;
}

export function getTorrents(serviceId: string, query: TorrentQuery = {}): Promise<QBTorrent[]> {
  return svc<QBTorrent[]>(serviceId, `${V2}/torrents/info`, {
    query: { filter: query.filter, category: query.category, sort: query.sort, reverse: query.reverse },
  });
}

export function getTransferInfo(serviceId: string): Promise<QBTransferInfo> {
  return svc<QBTransferInfo>(serviceId, `${V2}/transfer/info`);
}

export function getCategories(serviceId: string): Promise<Record<string, QBCategory>> {
  return svc<Record<string, QBCategory>>(serviceId, `${V2}/torrents/categories`);
}

export function getProperties(serviceId: string, hash: string): Promise<QBProperties> {
  return svc<QBProperties>(serviceId, `${V2}/torrents/properties`, { query: { hash } });
}

export function getFiles(serviceId: string, hash: string): Promise<QBFile[]> {
  return svc<QBFile[]>(serviceId, `${V2}/torrents/files`, { query: { hash } });
}

export function getTrackers(serviceId: string, hash: string): Promise<QBTracker[]> {
  return svc<QBTracker[]>(serviceId, `${V2}/torrents/trackers`, { query: { hash } });
}

export function getPreferences(serviceId: string): Promise<QBPreferences> {
  return svc<QBPreferences>(serviceId, `${V2}/app/preferences`);
}

export async function getAltSpeedEnabled(serviceId: string): Promise<boolean> {
  const t = await svc<string>(serviceId, `${V2}/transfer/speedLimitsMode`, { text: true });
  return String(t).trim() === "1";
}

export async function health(serviceId: string): Promise<ServiceHealth> {
  const version = (await getVersion(serviceId)).trim().replace(/^v/i, "");
  const parts: string[] = [];
  try {
    const [info, torrents] = await Promise.all([getTransferInfo(serviceId), getTorrents(serviceId)]);
    parts.push(`↓ ${speed(info.dl_info_speed)}`, `↑ ${speed(info.up_info_speed)}`);
    const active = torrents.filter((t) => t.dlspeed > 0 || t.upspeed > 0).length;
    parts.push(`${active} active`);
  } catch {
    // version alone is enough to call it healthy
  }
  return { version, summary: parts.join(" · ") || undefined, healthy: true };
}

// ---- Actions --------------------------------------------------------------------

const joinHashes = (hashes: string[] | "all") => (hashes === "all" ? "all" : hashes.join("|"));

export function pause(serviceId: string, hashes: string[] | "all"): Promise<void> {
  return postWithFallback(serviceId, "/torrents/stop", "/torrents/pause", { hashes: joinHashes(hashes) });
}

export function resume(serviceId: string, hashes: string[] | "all"): Promise<void> {
  return postWithFallback(serviceId, "/torrents/start", "/torrents/resume", { hashes: joinHashes(hashes) });
}

export const pauseAll = (serviceId: string) => pause(serviceId, "all");
export const resumeAll = (serviceId: string) => resume(serviceId, "all");

export function deleteTorrents(serviceId: string, hashes: string[], deleteFiles: boolean): Promise<void> {
  return post(serviceId, "/torrents/delete", { hashes: joinHashes(hashes), deleteFiles: deleteFiles ? "true" : "false" });
}

export const recheck = (serviceId: string, hashes: string[]) => post(serviceId, "/torrents/recheck", { hashes: joinHashes(hashes) });
export const reannounce = (serviceId: string, hashes: string[]) => post(serviceId, "/torrents/reannounce", { hashes: joinHashes(hashes) });
export const topPrio = (serviceId: string, hashes: string[]) => post(serviceId, "/torrents/topPrio", { hashes: joinHashes(hashes) });
export const bottomPrio = (serviceId: string, hashes: string[]) => post(serviceId, "/torrents/bottomPrio", { hashes: joinHashes(hashes) });

export function setCategory(serviceId: string, hashes: string[], category: string): Promise<void> {
  return post(serviceId, "/torrents/setCategory", { hashes: joinHashes(hashes), category });
}

export function setFilePriority(serviceId: string, hash: string, ids: number[], priority: number): Promise<void> {
  return post(serviceId, "/torrents/filePrio", { hash, id: ids.join("|"), priority });
}

export interface AddTorrentInput {
  urls: string[];
  savepath?: string;
  category?: string;
  paused?: boolean;
}

export function addTorrent(serviceId: string, input: AddTorrentInput): Promise<void> {
  const paused = input.paused ? "true" : "false";
  return post(serviceId, "/torrents/add", {
    urls: input.urls.join("\n"),
    savepath: input.savepath || undefined,
    category: input.category || undefined,
    paused,
    stopped: paused,
  });
}

export async function setGlobalLimits(serviceId: string, limits: { dl?: number; up?: number }): Promise<void> {
  if (limits.dl !== undefined) await post(serviceId, "/transfer/setDownloadLimit", { limit: Math.max(0, Math.round(limits.dl)) });
  if (limits.up !== undefined) await post(serviceId, "/transfer/setUploadLimit", { limit: Math.max(0, Math.round(limits.up)) });
}

export function toggleAltSpeed(serviceId: string): Promise<void> {
  return post(serviceId, "/transfer/toggleSpeedLimitsMode", {});
}
