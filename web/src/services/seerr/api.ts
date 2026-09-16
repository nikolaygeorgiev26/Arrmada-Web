import { svc, errorMessage } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import { year as fmtYear } from "@/lib/format";
import type {
  SeerrMediaDetails,
  SeerrMediaType,
  SeerrMovieDetails,
  SeerrPage,
  SeerrPublicSettings,
  SeerrRequest,
  SeerrRequestCount,
  SeerrRequestFilter,
  SeerrSearchResult,
  SeerrServiceServer,
  SeerrServiceServerDetails,
  SeerrTmdbPage,
  SeerrTvDetails,
  SeerrUser,
  SeerrCrew,
  SeerrRatings,
  SeerrCollection,
  SeerrVideo,
  SeerrWatchProviderRegion,
} from "./types";
import { SeerrMediaStatus, SeerrRequestStatus, TmdbReleaseType } from "./types";

export * from "./types";

const API = "/api/v1";

// ---------------------------------------------------------------- Images

/** TMDB logo for a watch provider (square). */
export function providerLogo(logoPath?: string): string | undefined {
  return logoPath ? `https://image.tmdb.org/t/p/w92${logoPath}` : undefined;
}

/** The viewer's country (ISO 3166-1 alpha-2) for watch-provider lookups, from the browser locale. */
export function viewerRegion(): string {
  try {
    const loc = new Intl.Locale(navigator.language);
    const r = loc.region ?? navigator.language.split("-")[1];
    return r ? r.toUpperCase() : "US";
  } catch {
    return "US";
  }
}

/** Pick the provider list for a region, falling back to US, then whatever is available. */
export function pickWatchProviders(list: SeerrWatchProviderRegion[] | undefined, region: string): SeerrWatchProviderRegion | undefined {
  if (!list?.length) return undefined;
  return list.find((r) => r.iso_3166_1 === region) ?? list.find((r) => r.iso_3166_1 === "US") ?? list[0];
}

export function tmdbImage(path?: string | null, size = "w300"): string | undefined {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;
}

// ---------------------------------------------------------------- Status helpers

export function requestStatusLabel(status: number): string {
  switch (status) {
    case SeerrRequestStatus.Pending:
      return "Pending";
    case SeerrRequestStatus.Approved:
      return "Approved";
    case SeerrRequestStatus.Declined:
      return "Declined";
    case SeerrRequestStatus.Failed:
      return "Failed";
    default:
      return "Unknown";
  }
}

export function requestStatusColor(status: number): string {
  switch (status) {
    case SeerrRequestStatus.Pending:
      return "radarr";
    case SeerrRequestStatus.Approved:
      return "nzbget";
    case SeerrRequestStatus.Declined:
      return "bazarr";
    case SeerrRequestStatus.Failed:
      return "bazarr";
    default:
      return "muted";
  }
}

export function mediaStatusLabel(status?: number): string {
  switch (status) {
    case SeerrMediaStatus.Pending:
      return "Requested";
    case SeerrMediaStatus.Processing:
      return "Processing";
    case SeerrMediaStatus.PartiallyAvailable:
      return "Partial";
    case SeerrMediaStatus.Available:
      return "Available";
    default:
      return "Not requested";
  }
}

export function mediaStatusColor(status?: number): string {
  switch (status) {
    case SeerrMediaStatus.Pending:
      return "radarr";
    case SeerrMediaStatus.Processing:
      return "seerr";
    case SeerrMediaStatus.PartiallyAvailable:
      return "sonarr";
    case SeerrMediaStatus.Available:
      return "nzbget";
    default:
      return "muted";
  }
}

export function resultTitle(r: SeerrSearchResult): string {
  return r.title ?? r.name ?? "Untitled";
}

export function resultYear(r: SeerrSearchResult): string {
  return fmtYear(r.releaseDate ?? r.firstAirDate);
}

// ---------------------------------------------------------------- Health

export async function health(serviceId: string): Promise<ServiceHealth> {
  // /status is public in Overseerr/Jellyseerr, so on its own it would pass with a wrong API key.
  // /auth/me requires a valid key (Overseerr answers 403 "You do not have permission…" otherwise).
  const [status] = await Promise.all([
    svc<{ version?: string; commitTag?: string; updateAvailable?: boolean; commitsBehind?: number }>(serviceId, `${API}/status`),
    svc<SeerrUser>(serviceId, `${API}/auth/me`).catch((e) => {
      throw new Error(`API key rejected (${errorMessage(e)}). Copy it from Seerr → Settings → General → API Key.`);
    }),
  ]);
  let summary: string | undefined;
  try {
    const c = await getRequestCount(serviceId);
    summary = `${c.pending} pending · ${c.processing} processing`;
  } catch {
    summary = undefined;
  }
  return { version: status.version, summary, healthy: true, update: status.updateAvailable ? {} : undefined };
}

// ---------------------------------------------------------------- Requests

export function getRequestCount(serviceId: string): Promise<SeerrRequestCount> {
  return svc<SeerrRequestCount>(serviceId, `${API}/request/count`);
}

export function getRequests(
  serviceId: string,
  { filter = "all", sort = "added", take = 20, skip = 0 }: { filter?: SeerrRequestFilter; sort?: "added" | "modified"; take?: number; skip?: number } = {},
): Promise<SeerrPage<SeerrRequest>> {
  return svc<SeerrPage<SeerrRequest>>(serviceId, `${API}/request`, { query: { filter, sort, take, skip } });
}

export function approve(serviceId: string, id: number): Promise<SeerrRequest> {
  return svc<SeerrRequest>(serviceId, `${API}/request/${id}/approve`, { method: "POST" });
}

export function decline(serviceId: string, id: number): Promise<SeerrRequest> {
  return svc<SeerrRequest>(serviceId, `${API}/request/${id}/decline`, { method: "POST" });
}

export function retry(serviceId: string, id: number): Promise<SeerrRequest> {
  return svc<SeerrRequest>(serviceId, `${API}/request/${id}/retry`, { method: "POST" });
}

export function deleteRequest(serviceId: string, id: number): Promise<void> {
  return svc<void>(serviceId, `${API}/request/${id}`, { method: "DELETE" });
}

export interface CreateRequestInput {
  mediaType: SeerrMediaType;
  mediaId: number;
  seasons?: number[] | "all";
  is4k?: boolean;
  /** Advanced options (need the "advanced request" permission, which the API key has). */
  serverId?: number;
  profileId?: number;
  rootFolder?: string;
  languageProfileId?: number;
  tags?: number[];
}

export function createRequest(serviceId: string, { mediaType, mediaId, seasons, is4k = false, serverId, profileId, rootFolder, languageProfileId, tags }: CreateRequestInput): Promise<SeerrRequest> {
  const body: Record<string, unknown> = { mediaType, mediaId, is4k };
  if (mediaType === "tv") body.seasons = seasons ?? "all";
  if (serverId !== undefined) body.serverId = serverId;
  if (profileId !== undefined) body.profileId = profileId;
  if (rootFolder) body.rootFolder = rootFolder;
  if (languageProfileId !== undefined) body.languageProfileId = languageProfileId;
  if (tags?.length) body.tags = tags;
  return svc<SeerrRequest>(serviceId, `${API}/request`, { method: "POST", body });
}

// ---------------------------------------------------------------- Radarr / Sonarr servers known to Seerr

export type SeerrServiceKind = "radarr" | "sonarr";

export function getServers(serviceId: string, kind: SeerrServiceKind): Promise<SeerrServiceServer[]> {
  return svc<SeerrServiceServer[]>(serviceId, `${API}/service/${kind}`);
}

export function getServer(serviceId: string, kind: SeerrServiceKind, serverId: number): Promise<SeerrServiceServerDetails> {
  return svc<SeerrServiceServerDetails>(serviceId, `${API}/service/${kind}/${serverId}`);
}

/**
 * Name of the profile a request will use when it did not pick one: the default (or 4K default) server's
 * active profile. Cached by callers; two small requests.
 */
export async function getDefaultProfileName(serviceId: string, kind: SeerrServiceKind, is4k: boolean): Promise<string | undefined> {
  const servers = await getServers(serviceId, kind);
  const server = servers.find((x) => x.is4k === is4k && x.isDefault) ?? servers.find((x) => x.is4k === is4k) ?? servers[0];
  if (!server) return undefined;
  if (server.activeProfileName) return server.activeProfileName;
  const details = await getServer(serviceId, kind, server.id);
  return details.profiles.find((p) => p.id === (details.server.activeProfileId ?? server.activeProfileId))?.name;
}

// ---------------------------------------------------------------- Search & discover

export function search(serviceId: string, query: string, page = 1): Promise<SeerrTmdbPage<SeerrSearchResult>> {
  return svc<SeerrTmdbPage<SeerrSearchResult>>(serviceId, `${API}/search`, { query: { query, page } });
}

export function discoverTrending(serviceId: string, page = 1): Promise<SeerrTmdbPage<SeerrSearchResult>> {
  return svc<SeerrTmdbPage<SeerrSearchResult>>(serviceId, `${API}/discover/trending`, { query: { page } });
}

export function discoverMovies(serviceId: string, page = 1): Promise<SeerrTmdbPage<SeerrSearchResult>> {
  return svc<SeerrTmdbPage<SeerrSearchResult>>(serviceId, `${API}/discover/movies`, { query: { page } });
}

export function discoverTv(serviceId: string, page = 1): Promise<SeerrTmdbPage<SeerrSearchResult>> {
  return svc<SeerrTmdbPage<SeerrSearchResult>>(serviceId, `${API}/discover/tv`, { query: { page } });
}

export function upcomingMovies(serviceId: string, page = 1): Promise<SeerrTmdbPage<SeerrSearchResult>> {
  return svc<SeerrTmdbPage<SeerrSearchResult>>(serviceId, `${API}/discover/movies/upcoming`, { query: { page } });
}

// ---------------------------------------------------------------- Details

export function getMovie(serviceId: string, tmdbId: number): Promise<SeerrMovieDetails> {
  return svc<SeerrMovieDetails>(serviceId, `${API}/movie/${tmdbId}`);
}

export function getTv(serviceId: string, tmdbId: number): Promise<SeerrTvDetails> {
  return svc<SeerrTvDetails>(serviceId, `${API}/tv/${tmdbId}`);
}

export async function getDetails(serviceId: string, mediaType: SeerrMediaType, tmdbId: number): Promise<SeerrMediaDetails> {
  if (mediaType === "movie") {
    const m = await getMovie(serviceId, tmdbId);
    return {
      mediaType,
      tmdbId: m.id,
      title: m.title,
      year: fmtYear(m.releaseDate),
      overview: m.overview ?? "",
      tagline: m.tagline || undefined,
      posterUrl: tmdbImage(m.posterPath),
      backdropUrl: tmdbImage(m.backdropPath, "w780"),
      runtime: m.runtime || undefined,
      rating: m.voteAverage || undefined,
      genres: (m.genres ?? []).map((g) => g.name),
      seasons: [],
      cast: (m.credits?.cast ?? []).slice(0, 15),
      crew: keyCrew(m.credits?.crew ?? []),
      companies: m.productionCompanies ?? [],
      collection: m.collection ?? null,
      originalLanguage: m.originalLanguage,
      releaseDate: m.releaseDate,
      imdbId: m.imdbId,
      mediaInfo: m.mediaInfo,
      watchProviders: m.watchProviders,
      status: m.status,
      networks: [],
      trailerKey: pickTrailer(m.relatedVideos),
      releases: m.releases,
    };
  }
  const t = await getTv(serviceId, tmdbId);
  return {
    mediaType,
    tmdbId: t.id,
    title: t.name,
    year: fmtYear(t.firstAirDate),
    overview: t.overview ?? "",
    posterUrl: tmdbImage(t.posterPath),
    backdropUrl: tmdbImage(t.backdropPath, "w780"),
    runtime: t.episodeRunTime?.[0] || undefined,
    rating: t.voteAverage || undefined,
    genres: (t.genres ?? []).map((g) => g.name),
    seasons: (t.seasons ?? []).filter((s) => s.seasonNumber > 0),
    cast: (t.credits?.cast ?? []).slice(0, 15),
    crew: [
      ...(t.createdBy ?? []).map((c) => ({ id: c.id, name: c.name, job: "Creator", profilePath: c.profilePath })),
      ...keyCrew(t.credits?.crew ?? []),
    ],
    companies: t.productionCompanies ?? [],
    originalLanguage: t.originalLanguage,
    releaseDate: t.firstAirDate,
    mediaInfo: t.mediaInfo,
    watchProviders: t.watchProviders,
    status: t.status,
    networks: (t.networks ?? []).map((n) => n.name),
    numberOfSeasons: t.numberOfSeasons,
    numberOfEpisodes: t.numberOfEpisodes,
    tvdbId: t.externalIds?.tvdbId ?? t.mediaInfo?.tvdbId ?? undefined,
    imdbId: t.externalIds?.imdbId ?? undefined,
    trailerKey: pickTrailer(t.relatedVideos),
  };
}

/** Official trailer first, then any trailer, then a teaser. YouTube only. */
function pickTrailer(videos?: SeerrVideo[]): string | undefined {
  const yt = (videos ?? []).filter((v) => v.site === "YouTube" && v.key);
  return (
    yt.find((v) => v.type === "Trailer" && /official/i.test(v.name ?? ""))?.key ??
    yt.find((v) => v.type === "Trailer")?.key ??
    yt.find((v) => v.type === "Teaser")?.key
  );
}

const KEY_JOBS = ["Director", "Creator", "Producer", "Executive Producer", "Screenplay", "Writer", "Story", "Novel", "Director of Photography", "Original Music Composer", "Editor"];

/** Directors, writers, producers… in a sensible order, one entry per person. */
function keyCrew(crew: SeerrCrew[]): SeerrCrew[] {
  const seen = new Map<number, SeerrCrew>();
  for (const c of [...crew].sort((a, b) => rank(a.job) - rank(b.job))) {
    if (!c.job || rank(c.job) === KEY_JOBS.length) continue;
    const prev = seen.get(c.id);
    if (prev) prev.job = `${prev.job}, ${c.job}`;
    else seen.set(c.id, { ...c });
  }
  return [...seen.values()].slice(0, 12);
}
function rank(job?: string): number {
  const i = job ? KEY_JOBS.indexOf(job) : -1;
  return i === -1 ? KEY_JOBS.length : i;
}

/** IMDb / Rotten Tomatoes / TMDB scores. Jellyseerr exposes a combined endpoint; Overseerr only Rotten Tomatoes. */
export async function getRatings(serviceId: string, mediaType: SeerrMediaType, tmdbId: number): Promise<SeerrRatings> {
  if (mediaType === "movie") {
    try {
      const c = await svc<{ imdb?: { criticsScore?: number }; rt?: { criticsScore?: number; audienceScore?: number; url?: string } }>(serviceId, `${API}/movie/${tmdbId}/ratingscombined`);
      return { imdb: c.imdb?.criticsScore || undefined, rtCritics: c.rt?.criticsScore, rtAudience: c.rt?.audienceScore, rtUrl: c.rt?.url };
    } catch {
      // fall through to the RT-only endpoint
    }
  }
  try {
    const rt = await svc<{ criticsScore?: number; audienceScore?: number; url?: string }>(serviceId, `${API}/${mediaType}/${tmdbId}/ratings`);
    return { rtCritics: rt.criticsScore, rtAudience: rt.audienceScore, rtUrl: rt.url };
  } catch {
    return {};
  }
}

export async function getRecommendations(serviceId: string, mediaType: SeerrMediaType, tmdbId: number): Promise<SeerrSearchResult[]> {
  const r = await svc<{ results?: SeerrSearchResult[] }>(serviceId, `${API}/${mediaType}/${tmdbId}/recommendations`, { query: { page: 1 } });
  return (r.results ?? []).map((x) => ({ ...x, mediaType: x.mediaType ?? mediaType })).filter((x) => x.posterPath);
}

export function getCollection(serviceId: string, id: number): Promise<SeerrCollection> {
  return svc<SeerrCollection>(serviceId, `${API}/collection/${id}`);
}

// ---------------------------------------------------------------- Release dates

export function getPublicSettings(serviceId: string): Promise<SeerrPublicSettings> {
  return svc<SeerrPublicSettings>(serviceId, `${API}/settings/public`);
}

export interface MovieReleaseDates {
  cinema?: string;
  digital?: string;
  physical?: string;
}

/**
 * Picks cinema / digital / physical dates out of TMDB's per-country release list.
 * Prefers the Seerr region, then the US, then the earliest date anywhere.
 */
export function movieReleaseDates(m: SeerrMovieDetails, region?: string): MovieReleaseDates {
  const results = m.releases?.results ?? [];
  const pick = (types: number[]): string | undefined => {
    const inCountry = (code: string) => {
      const c = results.find((r) => r.iso_3166_1 === code);
      const hits = (c?.release_dates ?? []).filter((d) => types.includes(d.type) && d.release_date).sort((a, b) => a.release_date.localeCompare(b.release_date));
      return hits[0]?.release_date;
    };
    const preferred = (region && inCountry(region.toUpperCase())) || inCountry("US");
    if (preferred) return preferred;
    const all = results.flatMap((r) => r.release_dates ?? []).filter((d) => types.includes(d.type) && d.release_date).sort((a, b) => a.release_date.localeCompare(b.release_date));
    return all[0]?.release_date;
  };
  const cinema = pick([TmdbReleaseType.Theatrical]) ?? pick([TmdbReleaseType.TheatricalLimited]) ?? (results.length === 0 ? m.releaseDate : undefined);
  return { cinema, digital: pick([TmdbReleaseType.Digital]), physical: pick([TmdbReleaseType.Physical]) };
}

// ---------------------------------------------------------------- Users

export function getMe(serviceId: string): Promise<SeerrUser> {
  return svc<SeerrUser>(serviceId, `${API}/auth/me`);
}

export function userName(u?: SeerrUser | null): string {
  return u?.displayName || u?.plexUsername || u?.username || u?.email || "Unknown";
}
