import { ApiError, svc, svcUrl, type Query } from "@/lib/api";
import { onServiceChanged } from "@/lib/services";
import type { ServiceHealth } from "@/lib/kinds";
import type { JellyfinItem, JellyfinItemsResult, JellyfinSession, JellyfinSort, JellyfinSystemInfo, JellyfinUser } from "./types";

export * from "./types";

/** Extra fields for list endpoints (Jellyfin leaves these out unless asked). GET /Items/{id} returns every field. */
const LIST_FIELDS = "PrimaryImageAspectRatio,ChildCount,RecursiveItemCount";

// ---------------------------------------------------------------- User context

/**
 * A server API key (Dashboard → API Keys) has no owner, but libraries, "continue watching", played state and
 * single-item lookups are all per user in Jellyfin. We act as the first enabled administrator from GET /Users,
 * falling back to the first enabled user; the Jellyfin view shows which one ("Viewing as …").
 *
 * The pick is cached per service. It is dropped when the service is saved or deleted in Settings (the URL or key
 * may now point elsewhere), and when a per-user call answers 401/404 (the user was deleted), after which the call
 * is retried once with a fresh pick. A failed lookup is not cached.
 */
const actingUsers = new Map<string, Promise<JellyfinUser>>();
onServiceChanged((id) => actingUsers.delete(id));

export function getUsers(serviceId: string): Promise<JellyfinUser[]> {
  return svc<JellyfinUser[]>(serviceId, "/Users");
}

/** The user Arrmada acts as, from a /Users list: first enabled admin, else first enabled user. */
export function pickActingUser(users: JellyfinUser[]): JellyfinUser | undefined {
  const enabled = users.filter((u) => !u.Policy?.IsDisabled);
  return enabled.find((u) => u.Policy?.IsAdministrator) ?? enabled[0];
}

export function actingUser(serviceId: string): Promise<JellyfinUser> {
  let p = actingUsers.get(serviceId);
  if (!p) {
    p = getUsers(serviceId).then((users) => {
      const pick = pickActingUser(users);
      if (!pick) throw new Error("No enabled Jellyfin user found.");
      return pick;
    });
    p.catch(() => actingUsers.delete(serviceId));
    actingUsers.set(serviceId, p);
  }
  return p;
}

/** Runs a per-user call as the acting user; on 401/404 re-picks the user and retries once. */
async function asUser<T>(serviceId: string, call: (userId: string) => Promise<T>): Promise<T> {
  const first = await actingUser(serviceId);
  try {
    return await call(first.Id);
  } catch (err) {
    if (!(err instanceof ApiError) || (err.status !== 401 && err.status !== 404)) throw err;
    actingUsers.delete(serviceId);
    return call((await actingUser(serviceId)).Id);
  }
}

async function items(serviceId: string, query: Query): Promise<JellyfinItemsResult> {
  const res = await asUser(serviceId, (userId) => svc<JellyfinItemsResult>(serviceId, "/Items", { query: { userId, ...query } }));
  return { Items: res?.Items ?? [], TotalRecordCount: res?.TotalRecordCount ?? res?.Items?.length ?? 0, StartIndex: res?.StartIndex };
}

// ---------------------------------------------------------------- Images & helpers

/** Image URL through the proxy, like every other service request (the browser never talks to Jellyfin directly). */
export function imageUrl(serviceId: string, itemId?: string, type: "Primary" | "Backdrop" | "Thumb" = "Primary", tag?: string, width = 300): string | undefined {
  if (!itemId) return undefined;
  return svcUrl(serviceId, `/Items/${itemId}/Images/${type}`, { fillWidth: width, quality: 90, tag });
}

/** Poster for any item: episodes use their series' poster. */
export function posterUrl(serviceId: string, item: JellyfinItem, width = 300): string | undefined {
  if (item.Type === "Episode" && item.SeriesId && item.SeriesPrimaryImageTag) return imageUrl(serviceId, item.SeriesId, "Primary", item.SeriesPrimaryImageTag, width);
  const tag = item.ImageTags?.Primary;
  return tag ? imageUrl(serviceId, item.Id, "Primary", tag, width) : undefined;
}

/** The item's own primary image (an episode's still, a season's poster), without falling back to the series. */
export function ownImageUrl(serviceId: string, item: JellyfinItem, width = 300): string | undefined {
  const tag = item.ImageTags?.Primary;
  return tag ? imageUrl(serviceId, item.Id, "Primary", tag, width) : posterUrl(serviceId, item, width);
}

export function backdropUrl(serviceId: string, item: JellyfinItem, width = 900): string | undefined {
  if (item.BackdropImageTags?.length) return imageUrl(serviceId, item.Id, "Backdrop", item.BackdropImageTags[0], width);
  if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.length) return imageUrl(serviceId, item.ParentBackdropItemId, "Backdrop", item.ParentBackdropImageTags[0], width);
  return posterUrl(serviceId, item, width);
}

/** Ticks (100 ns) → milliseconds. */
export function ticksToMs(ticks?: number | null): number | undefined {
  return ticks == null ? undefined : ticks / 10_000;
}

function pad(n?: number): string {
  return String(n ?? 0).padStart(2, "0");
}

export function episodeCode(item: JellyfinItem): string {
  return `S${pad(item.ParentIndexNumber)}E${pad(item.IndexNumber)}`;
}

export function displayTitle(item: JellyfinItem): string {
  if (item.Type === "Episode") return [item.SeriesName, episodeCode(item), item.Name].filter(Boolean).join(" · ");
  if (item.Type === "Season") return [item.SeriesName, item.Name].filter(Boolean).join(" · ");
  return item.Name;
}

export function itemSubtitle(item: JellyfinItem): string {
  const parts: string[] = [];
  if (item.Type === "Episode") {
    if (item.PremiereDate) parts.push(item.PremiereDate.slice(0, 10));
  } else {
    if (item.ProductionYear) parts.push(String(item.ProductionYear));
    if (item.Type === "Series" && item.ChildCount) parts.push(`${item.ChildCount} season${item.ChildCount === 1 ? "" : "s"}`);
    if (item.Type === "Season" && item.ChildCount) parts.push(`${item.ChildCount} episode${item.ChildCount === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}

export function progressFraction(item: JellyfinItem, positionTicks = item.UserData?.PlaybackPositionTicks): number {
  if (!item.RunTimeTicks || !positionTicks) return 0;
  return Math.max(0, Math.min(1, positionTicks / item.RunTimeTicks));
}

export function isWatched(item: JellyfinItem): boolean {
  return !!item.UserData?.Played;
}

export function resolutionLabel(item: JellyfinItem): string | undefined {
  const video = (item.MediaStreams ?? item.MediaSources?.[0]?.MediaStreams)?.find((s) => s.Type === "Video");
  const h = video?.Height;
  const w = video?.Width ?? 0;
  if (!h) return undefined;
  if (w >= 3800 || h >= 2100) return "4K";
  if (w >= 1900 || h >= 1000) return "1080p";
  if (w >= 1260 || h >= 700) return "720p";
  return `${h}p`;
}

export function mediaInfoLine(item: JellyfinItem): string {
  const source = item.MediaSources?.[0];
  const streams = item.MediaStreams ?? source?.MediaStreams ?? [];
  const video = streams.find((s) => s.Type === "Video");
  const audio = streams.find((s) => s.Type === "Audio" && s.IsDefault) ?? streams.find((s) => s.Type === "Audio");
  return [resolutionLabel(item), video?.Codec?.toUpperCase(), audio?.Codec?.toUpperCase(), audio?.Channels ? `${audio.Channels}ch` : null, source?.Container?.toUpperCase()]
    .filter(Boolean)
    .join(" · ");
}

export function playMethodLabel(session: JellyfinSession): string {
  const m = session.PlayState?.PlayMethod;
  if (m === "Transcode") return "Transcode";
  if (m === "DirectStream") return "Direct Stream";
  return "Direct Play";
}

export function isTranscoding(session: JellyfinSession): boolean {
  return session.PlayState?.PlayMethod === "Transcode";
}

// ---------------------------------------------------------------- Health

export function getSystemInfo(serviceId: string): Promise<JellyfinSystemInfo> {
  // /System/Info needs an authenticated caller (unlike /System/Info/Public), so a wrong key fails here with 401.
  return svc<JellyfinSystemInfo>(serviceId, "/System/Info");
}

/** The per-user routes used here (/UserViews, /UserItems/Resume, /UserPlayedItems, /Items/{id}?userId=) arrived in 10.9. */
const MIN_VERSION: [number, number] = [10, 9];

export function isSupportedVersion(version?: string): boolean {
  const m = /^(\d+)\.(\d+)/.exec(version ?? "");
  if (!m) return true; // unknown format: don't block, the calls will tell
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major > MIN_VERSION[0] || (major === MIN_VERSION[0] && minor >= MIN_VERSION[1]);
}

export async function health(serviceId: string): Promise<ServiceHealth> {
  const info = await getSystemInfo(serviceId);
  if (!isSupportedVersion(info.Version)) {
    const needed = `Jellyfin ${MIN_VERSION.join(".")} or newer`;
    return {
      version: info.Version,
      summary: `Needs ${needed}`,
      healthy: false,
      issues: [{ level: "error", message: `Arrmada needs ${needed}; this server runs ${info.Version}. Update Jellyfin to use it here.` }],
    };
  }
  let summary: string | undefined;
  try {
    const [sessions, libs] = await Promise.all([getSessions(serviceId), getLibraries(serviceId)]);
    summary = `${sessions.length} stream${sessions.length === 1 ? "" : "s"} · ${libs.length} librar${libs.length === 1 ? "y" : "ies"}`;
    if (info.ServerName) summary = `${info.ServerName} · ${summary}`;
  } catch {
    summary = info.ServerName;
  }
  return { version: info.Version, summary, healthy: true };
}

// ---------------------------------------------------------------- Sessions

/** Sessions that are playing something right now. */
export async function getSessions(serviceId: string): Promise<JellyfinSession[]> {
  const all = await svc<JellyfinSession[]>(serviceId, "/Sessions", { query: { activeWithinSeconds: 960 } });
  return (all ?? []).filter((s) => s.NowPlayingItem);
}

export async function stopSession(serviceId: string, sessionId: string): Promise<void> {
  await svc(serviceId, `/Sessions/${sessionId}/Playing/Stop`, { method: "POST", text: true });
}

// ---------------------------------------------------------------- Libraries

const HIDDEN_VIEWS = new Set(["playlists", "livetv", "books", "photos", "trailers"]);

/** The user's top-level libraries (Movies, Shows, …), without playlists, live TV, books and photos. */
export async function getLibraries(serviceId: string): Promise<JellyfinItem[]> {
  const res = await asUser(serviceId, (userId) => svc<JellyfinItemsResult>(serviceId, "/UserViews", { query: { userId } }));
  return (res?.Items ?? []).filter((v) => !v.CollectionType || !HIDDEN_VIEWS.has(v.CollectionType));
}

/** What to list inside a library: its main item type, recursively, so a Movies library isn't a folder tree. */
function typesFor(collectionType?: string): string | undefined {
  switch (collectionType) {
    case "movies":
      return "Movie";
    case "tvshows":
      return "Series";
    case "music":
      return "MusicAlbum";
    case "boxsets":
      return "BoxSet";
    case "musicvideos":
      return "MusicVideo";
    default:
      return undefined;
  }
}

export async function getLibraryItems(
  serviceId: string,
  library: Pick<JellyfinItem, "Id" | "CollectionType">,
  { sort = "SortName", start = 0, size = 48 }: { sort?: JellyfinSort; start?: number; size?: number } = {},
): Promise<{ items: JellyfinItem[]; totalSize: number }> {
  const type = typesFor(library.CollectionType);
  const res = await items(serviceId, {
    ParentId: library.Id,
    Recursive: !!type,
    IncludeItemTypes: type,
    SortBy: sort === "SortName" ? "SortName" : `${sort},SortName`,
    SortOrder: sort === "SortName" ? "Ascending" : "Descending",
    StartIndex: start,
    Limit: size,
    Fields: LIST_FIELDS,
    EnableTotalRecordCount: true,
  });
  return { items: res.Items, totalSize: res.TotalRecordCount };
}

export async function search(serviceId: string, term: string, limit = 30): Promise<JellyfinItem[]> {
  const res = await items(serviceId, { searchTerm: term, Recursive: true, IncludeItemTypes: "Movie,Series,Episode", Limit: limit, Fields: LIST_FIELDS });
  return res.Items;
}

export async function getLatest(serviceId: string, limit = 30): Promise<JellyfinItem[]> {
  const res = await asUser(serviceId, (userId) => svc<JellyfinItem[]>(serviceId, "/Items/Latest", { query: { userId, Limit: limit, Fields: LIST_FIELDS } }));
  return res ?? [];
}

export async function getResume(serviceId: string, limit = 20): Promise<JellyfinItem[]> {
  const res = await asUser(serviceId, (userId) => svc<JellyfinItemsResult>(serviceId, "/UserItems/Resume", { query: { userId, Limit: limit, Fields: LIST_FIELDS, MediaTypes: "Video" } }));
  return res?.Items ?? [];
}

export async function getItem(serviceId: string, itemId: string): Promise<JellyfinItem> {
  return asUser(serviceId, (userId) => svc<JellyfinItem>(serviceId, `/Items/${itemId}`, { query: { userId } }));
}

/** Seasons of a series, or episodes of a season. */
export async function getChildren(serviceId: string, item: JellyfinItem): Promise<JellyfinItem[]> {
  if (item.Type === "Series") {
    const res = await asUser(serviceId, (userId) => svc<JellyfinItemsResult>(serviceId, `/Shows/${item.Id}/Seasons`, { query: { userId, Fields: LIST_FIELDS } }));
    return res?.Items ?? [];
  }
  if (item.Type === "Season" && item.SeriesId) {
    const seriesId = item.SeriesId;
    const res = await asUser(serviceId, (userId) => svc<JellyfinItemsResult>(serviceId, `/Shows/${seriesId}/Episodes`, { query: { userId, seasonId: item.Id, Fields: `${LIST_FIELDS},Overview` } }));
    return res?.Items ?? [];
  }
  return (await items(serviceId, { ParentId: item.Id, SortBy: "SortName", Fields: LIST_FIELDS })).Items;
}

// ---------------------------------------------------------------- Actions

/** Refreshing a library folder in "Default" mode scans it for new and removed files (what Jellyfin's own "Scan library" does). */
export async function scanLibrary(serviceId: string, libraryId: string): Promise<void> {
  await svc(serviceId, `/Items/${libraryId}/Refresh`, { method: "POST", query: { metadataRefreshMode: "Default", imageRefreshMode: "Default" }, text: true });
}

export async function refreshMetadata(serviceId: string, itemId: string): Promise<void> {
  await svc(serviceId, `/Items/${itemId}/Refresh`, { method: "POST", query: { metadataRefreshMode: "FullRefresh", imageRefreshMode: "Default" }, text: true });
}

export async function markWatched(serviceId: string, itemId: string): Promise<void> {
  await asUser(serviceId, (userId) => svc(serviceId, `/UserPlayedItems/${itemId}`, { method: "POST", query: { userId }, text: true }));
}

export async function markUnwatched(serviceId: string, itemId: string): Promise<void> {
  await asUser(serviceId, (userId) => svc(serviceId, `/UserPlayedItems/${itemId}`, { method: "DELETE", query: { userId }, text: true }));
}

// ---------------------------------------------------------------- Matching & watch statistics

/** Plex-style external ids ("imdb://tt1", "tmdb://2", "tvdb://3") → Jellyfin ProviderIds pairs ("Imdb", "tt1"). */
function providerPairs(guids: string[]): Array<[string, string]> {
  const names: Record<string, string> = { imdb: "Imdb", tmdb: "Tmdb", tvdb: "Tvdb" };
  return guids.flatMap((g) => {
    const m = /^(imdb|tmdb|tvdb):\/\/(.+)$/i.exec(g.trim());
    return m ? [[names[m[1].toLowerCase()], m[2]] as [string, string]] : [];
  });
}

function matchesProviders(item: JellyfinItem, pairs: Array<[string, string]>): boolean {
  const ids = Object.fromEntries(Object.entries(item.ProviderIds ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).toLowerCase()]));
  return pairs.some(([k, v]) => ids[k.toLowerCase()] === v.toLowerCase());
}

/**
 * Finds the library movie/series with any of the given external ids. Jellyfin's /Items has no filter by provider
 * id, so (like Plex) we search by title and confirm through the item's ProviderIds. When the title differs (a
 * localized or renamed entry), the movies/series from the year before to the year after are checked the same way
 * (release years differ between databases). Only a matching provider id makes a hit.
 */
export async function findByGuids(serviceId: string, guids: string[], title: string, year?: string | number, type: "movie" | "show" = "movie"): Promise<JellyfinItem | undefined> {
  const pairs = providerPairs(guids);
  if (pairs.length === 0) return undefined;
  const base = { Recursive: true, IncludeItemTypes: type === "show" ? "Series" : "Movie", Fields: "ProviderIds", EnableImages: false, EnableUserData: false };
  if (title) {
    const byTitle = await items(serviceId, { ...base, searchTerm: title, Limit: 20 });
    const hit = byTitle.Items.find((i) => matchesProviders(i, pairs));
    if (hit) return hit;
  }
  if (!year || !/^\d{4}$/.test(String(year))) return undefined;
  const y = Number(year);
  const PAGE = 500;
  const MAX_PAGES = 10; // 5 000 titles over three years is far beyond any home library
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await items(serviceId, { ...base, Years: [y - 1, y, y + 1].join(","), SortBy: "SortName", StartIndex: page * PAGE, Limit: PAGE, EnableTotalRecordCount: true });
    const hit = res.Items.find((i) => matchesProviders(i, pairs));
    if (hit) return hit;
    if (res.Items.length < PAGE || (page + 1) * PAGE >= res.TotalRecordCount) break;
  }
  return undefined;
}

export interface JellyfinWatchStats {
  /** Sum of every user's play count (for a series: over all its episodes). */
  plays: number;
  /** Names of users who played it (or any of its episodes) at least once. */
  viewers: string[];
  lastPlayed?: string;
  /** Resume point of the acting user (see userId), 0–1. */
  inProgress: number;
}

/** Runs `fn` over `list` with at most `limit` calls in flight; results keep the input order. */
async function settleLimited<T, R>(list: T[], limit: number, fn: (x: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const out: PromiseSettledResult<R>[] = new Array(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      try {
        out[i] = { status: "fulfilled", value: await fn(list[i]) };
      } catch (reason) {
        out[i] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return out;
}

/**
 * Plays, viewers and last played from each user's own UserData (PlayCount / Played / LastPlayedDate), the data
 * Jellyfin keeps without any plugin. These are Jellyfin's per-user counters, not a play history (core Jellyfin has
 * none); an item marked played counts as at least one play.
 *
 * One request per enabled user, at most 4 at a time. For a series only played episodes are fetched. A user whose
 * request fails is left out; the whole call fails only when every user's request failed.
 */
export async function getWatchStats(serviceId: string, item: JellyfinItem): Promise<JellyfinWatchStats> {
  const users = (await getUsers(serviceId)).filter((u) => !u.Policy?.IsDisabled);
  const acting = pickActingUser(users)?.Id;
  const scope = item.Type === "Series" ? { ParentId: item.Id, Recursive: true, IncludeItemTypes: "Episode", IsPlayed: true } : { Ids: item.Id };
  const results = await settleLimited(users, 4, async (u) => {
    const res = await svc<JellyfinItemsResult>(serviceId, "/Items", {
      query: { userId: u.Id, ...scope, EnableUserData: true, EnableImages: false, EnableTotalRecordCount: false },
    });
    const rows = res?.Items ?? [];
    const plays = rows.reduce((n, r) => n + Math.max(r.UserData?.PlayCount ?? 0, r.UserData?.Played ? 1 : 0), 0);
    const last = rows.map((r) => r.UserData?.LastPlayedDate).filter((d): d is string => !!d).sort().pop();
    const inProgress = u.Id === acting && item.Type !== "Series" && rows[0] ? progressFraction(rows[0]) : 0;
    return { name: u.Name, plays, last, inProgress };
  });
  const perUser = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (users.length > 0 && perUser.length === 0) throw (results[0] as PromiseRejectedResult).reason;
  return {
    plays: perUser.reduce((n, u) => n + u.plays, 0),
    viewers: perUser.filter((u) => u.plays > 0).map((u) => u.name),
    lastPlayed: perUser.map((u) => u.last).filter((d): d is string => !!d).sort().pop(),
    inProgress: perUser.reduce((n, u) => Math.max(n, u.inProgress), 0),
  };
}
