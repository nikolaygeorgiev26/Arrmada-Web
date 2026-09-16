import { svc, svcUrl } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import { isoDate } from "@/lib/format";
import type {
  ArrCommandResponse,
  ArrDiskSpace,
  ArrHealthItem,
  ArrHistoryRecord,
  ArrManualImportItem,
  ArrRelease,
  ArrPage,
  ArrQualityProfile,
  ArrQueueItem,
  ArrRootFolder,
  ArrSystemStatus,
  ArrTag,
} from "../arr/types";
import type { RadarrAddMoviePayload, RadarrMovie } from "./types";
import { arrIssues, arrUpdate } from "../arr/health";

const V3 = "/api/v3";

export async function health(serviceId: string): Promise<ServiceHealth> {
  const status = await svc<ArrSystemStatus>(serviceId, `${V3}/system/status`);
  const [queue, healthItems, update] = await Promise.all([
    svc<ArrPage<ArrQueueItem>>(serviceId, `${V3}/queue`, { query: { pageSize: 1 } }).catch(() => undefined),
    svc<ArrHealthItem[]>(serviceId, `${V3}/health`).catch(() => [] as ArrHealthItem[]),
    arrUpdate(serviceId, V3),
  ]);
  const issues = arrIssues(healthItems);
  return { version: status.version, summary: queue ? `${queue.totalRecords} in queue` : undefined, healthy: !issues.some((i) => i.level === "error"), issues, update };
}

// ---- Movies --------------------------------------------------------------

export const getMovies = (serviceId: string) => svc<RadarrMovie[]>(serviceId, `${V3}/movie`);
export const getMovie = (serviceId: string, id: number) => svc<RadarrMovie>(serviceId, `${V3}/movie/${id}`);
/** TMDB lookup; works for movies that are not in the library (used for the trailer id). */
export const lookupByTmdb = (serviceId: string, tmdbId: number) => svc<RadarrMovie>(serviceId, `${V3}/movie/lookup/tmdb`, { query: { tmdbId } });
export const lookupMovies = (serviceId: string, term: string) => svc<RadarrMovie[]>(serviceId, `${V3}/movie/lookup`, { query: { term } });
export const addMovie = (serviceId: string, payload: RadarrAddMoviePayload) => svc<RadarrMovie>(serviceId, `${V3}/movie`, { method: "POST", body: payload });
export const updateMovie = (serviceId: string, movie: RadarrMovie) => svc<RadarrMovie>(serviceId, `${V3}/movie/${movie.id}`, { method: "PUT", body: movie });
export const deleteMovie = (serviceId: string, id: number, opts: { deleteFiles: boolean; addImportExclusion?: boolean }) =>
  svc<void>(serviceId, `${V3}/movie/${id}`, { method: "DELETE", query: { deleteFiles: opts.deleteFiles, addImportExclusion: opts.addImportExclusion ?? false } });

// ---- Queue / calendar / wanted / history ---------------------------------

export const getQueue = async (serviceId: string) =>
  (await svc<ArrPage<ArrQueueItem>>(serviceId, `${V3}/queue`, { query: { pageSize: 200, includeMovie: true } })).records;
export const removeQueueItem = (serviceId: string, id: number, opts: { removeFromClient: boolean; blocklist: boolean }) =>
  svc<void>(serviceId, `${V3}/queue/${id}`, { method: "DELETE", query: { removeFromClient: opts.removeFromClient, blocklist: opts.blocklist, skipRedownload: false } });
export const getCalendar = (serviceId: string, start: Date, end: Date) =>
  svc<RadarrMovie[]>(serviceId, `${V3}/calendar`, { query: { start: isoDate(start), end: isoDate(end), unmonitored: false } });
export const getWantedMissing = (serviceId: string, page = 1) =>
  svc<ArrPage<RadarrMovie>>(serviceId, `${V3}/wanted/missing`, { query: { page, pageSize: 50, sortKey: "movieMetadata.sortTitle", sortDirection: "ascending", monitored: true } });
export const getHistory = (serviceId: string, page = 1) =>
  svc<ArrPage<ArrHistoryRecord>>(serviceId, `${V3}/history`, { query: { page, pageSize: 50, sortKey: "date", sortDirection: "descending", includeMovie: true } });
export const getMovieHistory = (serviceId: string, movieId: number) => svc<ArrHistoryRecord[]>(serviceId, `${V3}/history/movie`, { query: { movieId } });

// ---- Files / releases / manual import ------------------------------------

export const deleteMovieFile = (serviceId: string, movieFileId: number) => svc<void>(serviceId, `${V3}/moviefile/${movieFileId}`, { method: "DELETE" });
/** Interactive search: asks every indexer, so this can take a while. */
export const getReleases = (serviceId: string, movieId: number) => svc<ArrRelease[]>(serviceId, `${V3}/release`, { query: { movieId } });
export const grabRelease = (serviceId: string, release: ArrRelease, movieId: number) =>
  svc<ArrRelease>(serviceId, `${V3}/release`, { method: "POST", body: { guid: release.guid, indexerId: release.indexerId, movieId } });
export const getManualImport = (serviceId: string, movieId: number, folder: string) =>
  svc<ArrManualImportItem[]>(serviceId, `${V3}/manualimport`, { query: { movieId, folder, filterExistingFiles: true } });
export const manualImport = (serviceId: string, movieId: number, files: ArrManualImportItem[]) =>
  command(serviceId, {
    name: "ManualImport",
    importMode: "auto",
    files: files.map((f) => ({ path: f.path, folderName: f.folderName, movieId, quality: f.quality, languages: f.languages ?? [], releaseGroup: f.releaseGroup, indexerFlags: f.indexerFlags ?? 0, downloadId: f.downloadId })),
  });

// ---- Config / system -----------------------------------------------------

export const getQualityProfiles = (serviceId: string) => svc<ArrQualityProfile[]>(serviceId, `${V3}/qualityprofile`);
export const getRootFolders = (serviceId: string) => svc<ArrRootFolder[]>(serviceId, `${V3}/rootfolder`);
export const getTags = (serviceId: string) => svc<ArrTag[]>(serviceId, `${V3}/tag`);
export const getSystemStatus = (serviceId: string) => svc<ArrSystemStatus>(serviceId, `${V3}/system/status`);
export const getHealth = (serviceId: string) => svc<ArrHealthItem[]>(serviceId, `${V3}/health`);
export const getDiskSpace = (serviceId: string) => svc<ArrDiskSpace[]>(serviceId, `${V3}/diskspace`);

// ---- Commands ------------------------------------------------------------

const command = (serviceId: string, body: Record<string, unknown>) => svc<ArrCommandResponse>(serviceId, `${V3}/command`, { method: "POST", body });
export const searchMovies = (serviceId: string, movieIds: number[]) => command(serviceId, { name: "MoviesSearch", movieIds });
export const refreshMovie = (serviceId: string, movieId: number) => command(serviceId, { name: "RefreshMovie", movieIds: [movieId] });
export const rssSync = (serviceId: string) => command(serviceId, { name: "RssSync" });
export const searchMissing = (serviceId: string) => command(serviceId, { name: "MissingMoviesSearch" });

// ---- Images --------------------------------------------------------------

/** Poster for lists and rows. Radarr serves resized copies (poster-250/500) that are a fraction of the size of the original. */
export function posterUrl(serviceId: string, movie: RadarrMovie | undefined, size: 250 | 500 = 250): string | undefined {
  if (!movie) return undefined;
  if (movie.id) return svcUrl(serviceId, `${V3}/mediacover/${movie.id}/poster-${size}.jpg`);
  return movie.images?.find((i) => i.coverType === "poster")?.remoteUrl;
}

export function fanartUrl(serviceId: string, movie: RadarrMovie | undefined): string | undefined {
  if (!movie) return undefined;
  if (movie.id) return svcUrl(serviceId, `${V3}/mediacover/${movie.id}/fanart.jpg`);
  return movie.images?.find((i) => i.coverType === "fanart")?.remoteUrl;
}
