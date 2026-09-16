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
import type { SonarrAddSeriesPayload, SonarrEpisode, SonarrSeries } from "./types";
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
  const summary = queue ? `${queue.totalRecords} in queue` : undefined;
  return { version: status.version, summary, healthy: !issues.some((i) => i.level === "error"), issues, update };
}

// ---- Series --------------------------------------------------------------

export const getSeries = (serviceId: string) => svc<SonarrSeries[]>(serviceId, `${V3}/series`);
export const getSeriesById = (serviceId: string, id: number) => svc<SonarrSeries>(serviceId, `${V3}/series/${id}`);
export const lookupSeries = (serviceId: string, term: string) => svc<SonarrSeries[]>(serviceId, `${V3}/series/lookup`, { query: { term } });
export const addSeries = (serviceId: string, payload: SonarrAddSeriesPayload) => svc<SonarrSeries>(serviceId, `${V3}/series`, { method: "POST", body: payload });
export const updateSeries = (serviceId: string, series: SonarrSeries) => svc<SonarrSeries>(serviceId, `${V3}/series/${series.id}`, { method: "PUT", body: series });
export const deleteSeries = (serviceId: string, id: number, deleteFiles: boolean) =>
  svc<void>(serviceId, `${V3}/series/${id}`, { method: "DELETE", query: { deleteFiles, addImportListExclusion: false } });

// ---- Episodes ------------------------------------------------------------

export const getEpisodes = (serviceId: string, seriesId: number) =>
  svc<SonarrEpisode[]>(serviceId, `${V3}/episode`, { query: { seriesId, includeEpisodeFile: true } });
export const setEpisodesMonitored = (serviceId: string, ids: number[], monitored: boolean) =>
  svc<void>(serviceId, `${V3}/episode/monitor`, { method: "PUT", body: { episodeIds: ids, monitored } });

// ---- Queue / calendar / wanted / history ---------------------------------

export const getQueue = async (serviceId: string) =>
  (await svc<ArrPage<ArrQueueItem>>(serviceId, `${V3}/queue`, { query: { pageSize: 200, includeSeries: true, includeEpisode: true } })).records;
export const removeQueueItem = (serviceId: string, id: number, opts: { removeFromClient: boolean; blocklist: boolean }) =>
  svc<void>(serviceId, `${V3}/queue/${id}`, { method: "DELETE", query: { removeFromClient: opts.removeFromClient, blocklist: opts.blocklist, skipRedownload: false } });
export const getCalendar = (serviceId: string, start: Date, end: Date) =>
  svc<SonarrEpisode[]>(serviceId, `${V3}/calendar`, { query: { start: isoDate(start), end: isoDate(end), includeSeries: true, unmonitored: false } });
export const getWantedMissing = (serviceId: string, page = 1) =>
  svc<ArrPage<SonarrEpisode>>(serviceId, `${V3}/wanted/missing`, {
    query: { page, pageSize: 50, includeSeries: true, sortKey: "airDateUtc", sortDirection: "descending" },
  });
export const getHistory = (serviceId: string, page = 1) =>
  svc<ArrPage<ArrHistoryRecord>>(serviceId, `${V3}/history`, {
    query: { page, pageSize: 50, sortKey: "date", sortDirection: "descending", includeSeries: true, includeEpisode: true },
  });
export const getSeriesHistory = (serviceId: string, seriesId: number) => svc<ArrHistoryRecord[]>(serviceId, `${V3}/history/series`, { query: { seriesId } });

// ---- Files / releases / manual import ------------------------------------

export const deleteEpisodeFiles = (serviceId: string, episodeFileIds: number[]) => svc<void>(serviceId, `${V3}/episodefile/bulk`, { method: "DELETE", body: { episodeFileIds } });
/** Interactive search for a season pack: asks every indexer, so this can take a while. */
export const getSeasonReleases = (serviceId: string, seriesId: number, seasonNumber: number) => svc<ArrRelease[]>(serviceId, `${V3}/release`, { query: { seriesId, seasonNumber } });
export const grabRelease = (serviceId: string, release: ArrRelease, seriesId: number) =>
  svc<ArrRelease>(serviceId, `${V3}/release`, { method: "POST", body: { guid: release.guid, indexerId: release.indexerId, seriesId } });
export const getManualImport = (serviceId: string, seriesId: number, folder: string) =>
  svc<ArrManualImportItem[]>(serviceId, `${V3}/manualimport`, { query: { seriesId, folder, filterExistingFiles: true } });
export const manualImport = (serviceId: string, seriesId: number, files: ArrManualImportItem[]) =>
  command(serviceId, {
    name: "ManualImport",
    importMode: "auto",
    files: files.map((f) => ({ path: f.path, folderName: f.folderName, seriesId, episodeIds: (f.episodes ?? []).map((e) => e.id), quality: f.quality, languages: f.languages ?? [], releaseGroup: f.releaseGroup, indexerFlags: f.indexerFlags ?? 0, downloadId: f.downloadId })),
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
export const searchSeries = (serviceId: string, seriesId: number) => command(serviceId, { name: "SeriesSearch", seriesId });
export const searchSeason = (serviceId: string, seriesId: number, seasonNumber: number) => command(serviceId, { name: "SeasonSearch", seriesId, seasonNumber });
export const searchEpisodes = (serviceId: string, episodeIds: number[]) => command(serviceId, { name: "EpisodeSearch", episodeIds });
export const refreshSeries = (serviceId: string, seriesId: number) => command(serviceId, { name: "RefreshSeries", seriesId });
export const rssSync = (serviceId: string) => command(serviceId, { name: "RssSync" });
export const searchMissing = (serviceId: string) => command(serviceId, { name: "MissingEpisodeSearch" });

// ---- Images --------------------------------------------------------------

/** Poster for lists and rows. Sonarr serves resized copies (poster-250/500) that are a fraction of the size of the original. */
export function posterUrl(serviceId: string, series: SonarrSeries | undefined, size: 250 | 500 = 250): string | undefined {
  if (!series) return undefined;
  if (series.id) return svcUrl(serviceId, `${V3}/mediacover/${series.id}/poster-${size}.jpg`);
  return series.images?.find((i) => i.coverType === "poster")?.remoteUrl;
}

export function fanartUrl(serviceId: string, series: SonarrSeries | undefined): string | undefined {
  if (!series) return undefined;
  if (series.id) return svcUrl(serviceId, `${V3}/mediacover/${series.id}/fanart.jpg`);
  return series.images?.find((i) => i.coverType === "fanart")?.remoteUrl;
}
