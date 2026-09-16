import { svc, svcUrl } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import type {
  BazarrEpisode,
  BazarrHealthIssue,
  BazarrHistoryItem,
  BazarrHistoryKind,
  BazarrLanguage,
  BazarrList,
  BazarrMovie,
  BazarrProvider,
  BazarrSeries,
  BazarrSystemStatus,
  BazarrTask,
  BazarrWantedEpisode,
  BazarrWantedMovie,
} from "./types";

interface Paging {
  start?: number;
  length?: number;
}

function listTotal<T>(list: BazarrList<T>): number {
  return typeof list.total === "number" ? list.total : list.data?.length ?? 0;
}

export async function health(serviceId: string): Promise<ServiceHealth> {
  const status = await svc<{ data: BazarrSystemStatus }>(serviceId, "/api/system/status");
  let summary: string | undefined;
  try {
    const [eps, movies] = await Promise.all([
      svc<BazarrList<BazarrWantedEpisode>>(serviceId, "/api/episodes/wanted", { query: { start: 0, length: 1 } }),
      svc<BazarrList<BazarrWantedMovie>>(serviceId, "/api/movies/wanted", { query: { start: 0, length: 1 } }),
    ]);
    summary = `${listTotal(eps)} episodes · ${listTotal(movies)} movies wanted`;
  } catch {
    summary = undefined;
  }
  let update: ServiceHealth["update"];
  try {
    const rel = await svc<{ data?: Array<{ name?: string; prerelease?: boolean; current?: boolean }> }>(serviceId, "/api/system/releases");
    const newest = rel.data?.find((r) => !r.prerelease);
    if (newest && newest.current === false) update = { version: newest.name?.replace(/^v/i, "") };
  } catch {
    // optional
  }
  return { version: status.data?.bazarr_version, summary, healthy: true, update };
}

export function posterUrl(serviceId: string, poster?: string | null): string | undefined {
  return poster ? svcUrl(serviceId, poster) : undefined;
}

// ---- System

export async function getSystemStatus(serviceId: string): Promise<BazarrSystemStatus> {
  const res = await svc<{ data: BazarrSystemStatus }>(serviceId, "/api/system/status");
  return res.data ?? {};
}

export async function getSystemHealth(serviceId: string): Promise<BazarrHealthIssue[]> {
  const res = await svc<BazarrList<BazarrHealthIssue>>(serviceId, "/api/system/health");
  return res.data ?? [];
}

export async function getProviders(serviceId: string): Promise<BazarrProvider[]> {
  const res = await svc<BazarrList<BazarrProvider>>(serviceId, "/api/providers");
  return res.data ?? [];
}

export function resetProviders(serviceId: string): Promise<void> {
  return svc(serviceId, "/api/providers", { method: "POST", query: { action: "reset" } });
}

export async function getLanguages(serviceId: string): Promise<BazarrLanguage[]> {
  const res = await svc<BazarrLanguage[] | BazarrList<BazarrLanguage>>(serviceId, "/api/languages", { query: { history: "false" } });
  return Array.isArray(res) ? res : res.data ?? [];
}

export async function getTasks(serviceId: string): Promise<BazarrTask[]> {
  const res = await svc<BazarrList<BazarrTask>>(serviceId, "/api/system/tasks");
  return res.data ?? [];
}

export function runTask(serviceId: string, taskId: string): Promise<void> {
  return svc(serviceId, "/api/system/tasks", { method: "POST", query: { taskid: taskId } });
}

export function restart(serviceId: string): Promise<void> {
  return svc(serviceId, "/api/system/restart", { method: "POST" });
}

// ---- Library

export function getSeries(serviceId: string, { start = 0, length = 100 }: Paging = {}): Promise<BazarrList<BazarrSeries>> {
  return svc(serviceId, "/api/series", { query: { start, length } });
}

export async function getEpisodes(serviceId: string, seriesId: number): Promise<BazarrEpisode[]> {
  const res = await svc<BazarrList<BazarrEpisode>>(serviceId, "/api/episodes", { query: { "seriesid[]": seriesId } });
  return res.data ?? [];
}

export function getMovies(serviceId: string, { start = 0, length = 100 }: Paging = {}): Promise<BazarrList<BazarrMovie>> {
  return svc(serviceId, "/api/movies", { query: { start, length } });
}

/** Locates a movie by TMDB id, IMDb id, or title + year (Bazarr often leaves tmdbId empty). */
export async function findMovie(serviceId: string, ids: { tmdbId?: number; imdbId?: string; title: string; year?: string | number }): Promise<BazarrMovie | undefined> {
  const list = await getMovies(serviceId, { start: 0, length: 1000 });
  const all = list.data ?? [];
  const norm = (t?: string) => (t ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return (
    (ids.tmdbId && all.find((m) => m.tmdbId === ids.tmdbId)) ||
    (ids.imdbId && all.find((m) => m.imdbId === ids.imdbId)) ||
    all.find((m) => norm(m.title) === norm(ids.title) && (!ids.year || !m.year || String(m.year) === String(ids.year))) ||
    undefined
  );
}

export async function getMovie(serviceId: string, radarrId: number): Promise<BazarrMovie | undefined> {
  const res = await svc<BazarrList<BazarrMovie>>(serviceId, "/api/movies", { query: { "radarrid[]": radarrId } });
  return res.data?.[0];
}

export async function getSeriesOne(serviceId: string, seriesId: number): Promise<BazarrSeries | undefined> {
  const res = await svc<BazarrList<BazarrSeries>>(serviceId, "/api/series", { query: { "seriesid[]": seriesId } });
  return res.data?.[0];
}

// ---- Wanted

export function getWantedEpisodes(serviceId: string, { start = 0, length = 50 }: Paging = {}): Promise<BazarrList<BazarrWantedEpisode>> {
  return svc(serviceId, "/api/episodes/wanted", { query: { start, length } });
}

export function getWantedMovies(serviceId: string, { start = 0, length = 50 }: Paging = {}): Promise<BazarrList<BazarrWantedMovie>> {
  return svc(serviceId, "/api/movies/wanted", { query: { start, length } });
}

export function searchWantedEpisodes(serviceId: string): Promise<void> {
  return svc(serviceId, "/api/episodes/wanted", { method: "POST" });
}

export function searchWantedMovies(serviceId: string): Promise<void> {
  return svc(serviceId, "/api/movies/wanted", { method: "POST" });
}

// ---- History

export function getHistory(serviceId: string, kind: BazarrHistoryKind, { start = 0, length = 50 }: Paging = {}): Promise<BazarrList<BazarrHistoryItem>> {
  return svc(serviceId, `/api/${kind}/history`, { query: { start, length } });
}

// ---- Per-title actions (the buttons on Bazarr's own movie / series pages)

export type BazarrTitleAction = "scan-disk" | "search-missing" | "sync";

export function movieAction(serviceId: string, radarrId: number, action: BazarrTitleAction): Promise<void> {
  return svc(serviceId, "/api/movies", { method: "PATCH", query: { action, radarrid: radarrId } });
}

export function seriesAction(serviceId: string, seriesId: number, action: BazarrTitleAction): Promise<void> {
  return svc(serviceId, "/api/series", { method: "PATCH", query: { action, seriesid: seriesId } });
}

// ---- Subtitle actions

export function searchEpisode(serviceId: string, seriesId: number, episodeId: number): Promise<void> {
  return svc(serviceId, "/api/episodes/subtitles", { method: "PATCH", query: { seriesid: seriesId, episodeid: episodeId } });
}

export function searchMovie(serviceId: string, radarrId: number): Promise<void> {
  return svc(serviceId, "/api/movies/subtitles", { method: "PATCH", query: { radarrid: radarrId } });
}

export function deleteEpisodeSubtitle(
  serviceId: string,
  args: { seriesId: number; episodeId: number; language: string; path: string; forced: boolean; hi: boolean },
): Promise<void> {
  return svc(serviceId, "/api/episodes/subtitles", {
    method: "DELETE",
    query: {
      seriesid: args.seriesId,
      episodeid: args.episodeId,
      language: args.language,
      path: args.path,
      forced: args.forced ? "true" : "false",
      hi: args.hi ? "true" : "false",
    },
  });
}

export function deleteMovieSubtitle(
  serviceId: string,
  args: { radarrId: number; language: string; path: string; forced: boolean; hi: boolean },
): Promise<void> {
  return svc(serviceId, "/api/movies/subtitles", {
    method: "DELETE",
    query: {
      radarrid: args.radarrId,
      language: args.language,
      path: args.path,
      forced: args.forced ? "true" : "false",
      hi: args.hi ? "true" : "false",
    },
  });
}
