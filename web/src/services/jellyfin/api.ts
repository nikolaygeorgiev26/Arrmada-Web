import { svc, svcUrl, type Query } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import type { JellyfinItem, JellyfinItemsResult, JellyfinSession, JellyfinSort, JellyfinSystemInfo, JellyfinUser } from "./types";

export * from "./types";

/** Extra fields for list endpoints (Jellyfin leaves these out unless asked). GET /Items/{id} returns every field. */
const LIST_FIELDS = "PrimaryImageAspectRatio,ChildCount,RecursiveItemCount";

// ---------------------------------------------------------------- User context

/**
 * A server API key (Dashboard → API Keys) is not tied to a user, but libraries, "continue watching", played
 * state and single-item lookups are all per user in Jellyfin. We act as the first enabled administrator from
 * GET /Users (the API key may list users), falling back to the first enabled user. That is the same account the
 * person who created the key normally uses, so watched/resume state matches what they see in Jellyfin. Cached
 * per service for the page's lifetime; a failed lookup is not cached so it retries.
 */
const userIds = new Map<string, Promise<string>>();

export function getUsers(serviceId: string): Promise<JellyfinUser[]> {
  return svc<JellyfinUser[]>(serviceId, "/Users");
}

export function userId(serviceId: string): Promise<string> {
  let p = userIds.get(serviceId);
  if (!p) {
    p = getUsers(serviceId).then((users) => {
      const enabled = users.filter((u) => !u.Policy?.IsDisabled);
      const pick = enabled.find((u) => u.Policy?.IsAdministrator) ?? enabled[0];
      if (!pick) throw new Error("No enabled Jellyfin user found.");
      return pick.Id;
    });
    p.catch(() => userIds.delete(serviceId));
    userIds.set(serviceId, p);
  }
  return p;
}

async function items(serviceId: string, query: Query): Promise<JellyfinItemsResult> {
  const res = await svc<JellyfinItemsResult>(serviceId, "/Items", { query: { userId: await userId(serviceId), ...query } });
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

export async function health(serviceId: string): Promise<ServiceHealth> {
  const info = await getSystemInfo(serviceId);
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
  const res = await svc<JellyfinItemsResult>(serviceId, "/UserViews", { query: { userId: await userId(serviceId) } });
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
  const res = await svc<JellyfinItem[]>(serviceId, "/Items/Latest", { query: { userId: await userId(serviceId), Limit: limit, Fields: LIST_FIELDS } });
  return res ?? [];
}

export async function getResume(serviceId: string, limit = 20): Promise<JellyfinItem[]> {
  const res = await svc<JellyfinItemsResult>(serviceId, "/UserItems/Resume", { query: { userId: await userId(serviceId), Limit: limit, Fields: LIST_FIELDS, MediaTypes: "Video" } });
  return res?.Items ?? [];
}

export async function getItem(serviceId: string, itemId: string): Promise<JellyfinItem> {
  return svc<JellyfinItem>(serviceId, `/Items/${itemId}`, { query: { userId: await userId(serviceId) } });
}

/** Seasons of a series, or episodes of a season. */
export async function getChildren(serviceId: string, item: JellyfinItem): Promise<JellyfinItem[]> {
  const uid = await userId(serviceId);
  if (item.Type === "Series") {
    const res = await svc<JellyfinItemsResult>(serviceId, `/Shows/${item.Id}/Seasons`, { query: { userId: uid, Fields: LIST_FIELDS } });
    return res?.Items ?? [];
  }
  if (item.Type === "Season" && item.SeriesId) {
    const res = await svc<JellyfinItemsResult>(serviceId, `/Shows/${item.SeriesId}/Episodes`, { query: { userId: uid, seasonId: item.Id, Fields: `${LIST_FIELDS},Overview` } });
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
  await svc(serviceId, `/UserPlayedItems/${itemId}`, { method: "POST", query: { userId: await userId(serviceId) }, text: true });
}

export async function markUnwatched(serviceId: string, itemId: string): Promise<void> {
  await svc(serviceId, `/UserPlayedItems/${itemId}`, { method: "DELETE", query: { userId: await userId(serviceId) }, text: true });
}
