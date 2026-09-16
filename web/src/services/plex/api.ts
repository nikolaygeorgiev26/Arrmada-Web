import { svc, svcUrl, type Query } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import type { PlexContainer, PlexItem, PlexLibrary, PlexServerInfo, PlexSession, PlexSort, PlexActivity, PlexStream, PlexHistoryEntry, PlexAccount } from "./types";

export * from "./types";

// ---------------------------------------------------------------- Transport

export async function plexGet(serviceId: string, path: string, query?: Query, method: "GET" | "PUT" | "DELETE" = "GET"): Promise<PlexContainer> {
  const res = await svc<{ MediaContainer?: PlexContainer } | string>(serviceId, path, { query, method });
  if (typeof res === "string" || !res) return {};
  return res.MediaContainer ?? {};
}

// ---------------------------------------------------------------- Images & helpers

export function imageUrl(serviceId: string, path?: string | null, width = 300, height = 450): string | undefined {
  if (!path) return undefined;
  return svcUrl(serviceId, "/photo/:/transcode", { width, height, minSize: 1, upscale: 1, url: path });
}

export function posterPath(item: PlexItem): string | undefined {
  if (item.type === "episode") return item.grandparentThumb ?? item.parentThumb ?? item.thumb;
  if (item.type === "season") return item.thumb ?? item.parentThumb;
  return item.thumb;
}

export function backdropPath(item: PlexItem): string | undefined {
  return item.art ?? item.thumb;
}

function pad(n?: number): string {
  return String(n ?? 0).padStart(2, "0");
}

export function displayTitle(item: PlexItem): string {
  if (item.type === "episode") {
    return [item.grandparentTitle, `S${pad(item.parentIndex)}E${pad(item.index)}`, item.title].filter(Boolean).join(" · ");
  }
  if (item.type === "season") return [item.parentTitle, item.title].filter(Boolean).join(" · ");
  if (item.type === "track") return [item.grandparentTitle, item.title].filter(Boolean).join(" · ");
  return item.title;
}

export function itemSubtitle(item: PlexItem): string {
  const parts: string[] = [];
  if (item.type === "episode") {
    if (item.originallyAvailableAt) parts.push(item.originallyAvailableAt);
  } else {
    if (item.year) parts.push(String(item.year));
    if (item.type === "show" && item.childCount) parts.push(`${item.childCount} season${item.childCount === 1 ? "" : "s"}`);
    if (item.type === "season" && item.leafCount) parts.push(`${item.leafCount} episode${item.leafCount === 1 ? "" : "s"}`);
    if (item.studio && item.type === "movie") parts.push(item.studio);
  }
  return parts.join(" · ");
}

export function progressFraction(item: PlexItem): number {
  if (!item.duration || !item.viewOffset) return 0;
  return Math.max(0, Math.min(1, item.viewOffset / item.duration));
}

export function isWatched(item: PlexItem): boolean {
  if (item.type === "show" || item.type === "season") return !!item.leafCount && item.viewedLeafCount === item.leafCount;
  return (item.viewCount ?? 0) > 0;
}

export function isTranscoding(session: PlexSession): boolean {
  const t = session.TranscodeSession;
  if (t) return t.videoDecision === "transcode" || t.audioDecision === "transcode";
  const decision = session.Media?.[0]?.Part?.[0]?.decision;
  return decision === "transcode";
}

export function decisionLabel(session: PlexSession): string {
  const t = session.TranscodeSession;
  if (!t) return "Direct Play";
  if (t.videoDecision === "transcode") return "Transcode";
  if (t.videoDecision === "copy" || t.audioDecision === "transcode") return "Direct Stream";
  return "Direct Play";
}

/** kbps → "4.2 Mbps" / "640 kbps". */
export function bitrateLabel(kbps?: number | null): string | undefined {
  if (!kbps) return undefined;
  return kbps >= 1000 ? `${(kbps / 1000).toFixed(kbps >= 10_000 ? 0 : 1)} Mbps` : `${Math.round(kbps)} kbps`;
}

/** Video/audio/subtitle streams of the part currently being played. */
export function sessionStreams(session: PlexSession): { video?: PlexStream; audio?: PlexStream; subtitle?: PlexStream } {
  const media = session.Media?.find((m) => m.selected) ?? session.Media?.[0];
  const streams = media?.Part?.[0]?.Stream ?? [];
  const pick = (type: number) => streams.find((s) => s.streamType === type && s.selected) ?? streams.find((s) => s.streamType === type);
  return { video: pick(1), audio: pick(2), subtitle: streams.find((s) => s.streamType === 3 && s.selected) };
}

export function resolutionLabel(item: PlexItem): string | undefined {
  const r = item.Media?.[0]?.videoResolution;
  if (!r) return undefined;
  return /^\d+$/.test(r) ? `${r}p` : r.toUpperCase();
}

export function mediaInfoLine(item: PlexItem): string {
  const m = item.Media?.[0];
  if (!m) return "";
  return [resolutionLabel(item), m.videoCodec?.toUpperCase(), m.audioCodec?.toUpperCase(), m.audioChannels ? `${m.audioChannels}ch` : null, m.container?.toUpperCase()]
    .filter(Boolean)
    .join(" · ");
}

// ---------------------------------------------------------------- Health

export async function health(serviceId: string): Promise<ServiceHealth> {
  const root = await plexGet(serviceId, "/");
  let summary: string | undefined;
  try {
    const [sessions, libs] = await Promise.all([getSessions(serviceId), getLibraries(serviceId)]);
    summary = `${sessions.length} stream${sessions.length === 1 ? "" : "s"} · ${libs.length} librar${libs.length === 1 ? "y" : "ies"}`;
    if (root.friendlyName) summary = `${root.friendlyName} · ${summary}`;
  } catch {
    summary = root.friendlyName;
  }
  let update: ServiceHealth["update"];
  try {
    const c = await plexGet(serviceId, "/updater/status");
    const release = c.Release?.[0];
    if (release?.version && release.version !== root.version) update = { version: release.version };
  } catch {
    // optional
  }
  return { version: root.version, summary, healthy: true, update };
}

// ---------------------------------------------------------------- Server / sessions

export async function getServerInfo(serviceId: string): Promise<PlexServerInfo> {
  const c = await plexGet(serviceId, "/");
  return {
    friendlyName: c.friendlyName,
    version: c.version,
    platform: c.platform,
    machineIdentifier: c.machineIdentifier,
    myPlexUsername: c.myPlexUsername,
    transcoderActiveVideoSessions: c.transcoderActiveVideoSessions,
  };
}

export async function getSessions(serviceId: string): Promise<PlexSession[]> {
  const c = await plexGet(serviceId, "/status/sessions");
  return (c.Metadata ?? []) as PlexSession[];
}

export function sessionId(session: PlexSession): string {
  return session.Session?.id ?? session.sessionKey ?? session.ratingKey;
}

export async function terminateSession(serviceId: string, id: string, reason = "Stopped from Arrmada"): Promise<void> {
  await svc(serviceId, "/status/sessions/terminate", { query: { sessionId: id, reason }, text: true });
}

export async function getActivities(serviceId: string): Promise<PlexActivity[]> {
  const c = await plexGet(serviceId, "/activities");
  return c.Activity ?? [];
}

// ---------------------------------------------------------------- Libraries

export async function getLibraries(serviceId: string): Promise<PlexLibrary[]> {
  const c = await plexGet(serviceId, "/library/sections");
  return c.Directory ?? [];
}

export async function getLibraryItems(
  serviceId: string,
  sectionKey: string,
  { sort = "titleSort", start = 0, size = 48, type }: { sort?: PlexSort | string; start?: number; size?: number; type?: number } = {},
): Promise<{ items: PlexItem[]; totalSize: number }> {
  const c = await plexGet(serviceId, `/library/sections/${sectionKey}/all`, {
    sort,
    type,
    "X-Plex-Container-Start": start,
    "X-Plex-Container-Size": size,
  });
  return { items: c.Metadata ?? [], totalSize: c.totalSize ?? c.size ?? (c.Metadata?.length ?? 0) };
}

export async function getRecentlyAdded(serviceId: string, limit = 30): Promise<PlexItem[]> {
  const c = await plexGet(serviceId, "/library/recentlyAdded", { "X-Plex-Container-Start": 0, "X-Plex-Container-Size": limit });
  return c.Metadata ?? [];
}

export async function getOnDeck(serviceId: string): Promise<PlexItem[]> {
  const c = await plexGet(serviceId, "/library/onDeck");
  return c.Metadata ?? [];
}

const SEARCH_TYPES = new Set(["movie", "show", "episode"]);

export async function search(serviceId: string, query: string, limit = 30): Promise<PlexItem[]> {
  const c = await plexGet(serviceId, "/hubs/search", { query, limit });
  return (c.Hub ?? []).filter((h) => h.type && SEARCH_TYPES.has(h.type)).flatMap((h) => h.Metadata ?? []);
}

/**
 * Finds the library item matching any of the given external ids ("tmdb://123", "tvdb://456", "imdb://tt1").
 * Plex cannot filter by external id, so we search by title and confirm through the item's Guid list
 * (falling back to the year when Plex has no guids).
 */
export async function findByGuids(serviceId: string, guids: string[], title: string, year?: string | number, type: "movie" | "show" = "movie"): Promise<PlexItem | undefined> {
  const hits = (await search(serviceId, title, 10)).filter((h) => h.type === type);
  if (hits.length === 0) return undefined;
  const wanted = new Set(guids);
  for (const hit of hits.slice(0, 4)) {
    const full = await getItem(serviceId, hit.ratingKey).catch(() => undefined);
    if (full?.Guid?.some((g) => wanted.has(g.id))) return full;
    if (full && !full.Guid?.length && year && String(full.year) === String(year) && full.title.toLowerCase() === title.toLowerCase()) return full;
  }
  return undefined;
}

export function findByTmdb(serviceId: string, tmdbId: number, title: string, year?: string | number, type: "movie" | "show" = "movie"): Promise<PlexItem | undefined> {
  return findByGuids(serviceId, [`tmdb://${tmdbId}`], title, year, type);
}

export async function getWatchHistory(serviceId: string, ratingKey: string): Promise<PlexHistoryEntry[]> {
  const c = await plexGet(serviceId, "/status/sessions/history/all", { metadataItemID: ratingKey, sort: "viewedAt:desc" });
  return (c.Metadata ?? []) as PlexHistoryEntry[];
}

export async function getAccounts(serviceId: string): Promise<PlexAccount[]> {
  const c = await plexGet(serviceId, "/accounts");
  return c.Account ?? [];
}

export async function getItem(serviceId: string, ratingKey: string): Promise<PlexItem> {
  const c = await plexGet(serviceId, `/library/metadata/${ratingKey}`);
  const item = c.Metadata?.[0];
  if (!item) throw new Error("Item not found");
  return item;
}

export async function getChildren(serviceId: string, ratingKey: string): Promise<PlexItem[]> {
  const c = await plexGet(serviceId, `/library/metadata/${ratingKey}/children`);
  return (c.Metadata ?? []).filter((m) => m.ratingKey);
}

// ---------------------------------------------------------------- Actions

export async function scanLibrary(serviceId: string, key: string): Promise<void> {
  await svc(serviceId, `/library/sections/${key}/refresh`, { text: true });
}

export async function refreshMetadata(serviceId: string, ratingKey: string): Promise<void> {
  await svc(serviceId, `/library/metadata/${ratingKey}/refresh`, { method: "PUT", text: true });
}

export async function markWatched(serviceId: string, ratingKey: string): Promise<void> {
  await svc(serviceId, "/:/scrobble", { query: { key: ratingKey, identifier: "com.plexapp.plugins.library" }, text: true });
}

export async function markUnwatched(serviceId: string, ratingKey: string): Promise<void> {
  await svc(serviceId, "/:/unscrobble", { query: { key: ratingKey, identifier: "com.plexapp.plugins.library" }, text: true });
}
