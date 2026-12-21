/** Types shared by the Sonarr and Radarr v3 APIs. */

export interface ArrImage {
  coverType: string;
  url?: string;
  remoteUrl?: string;
}

export interface ArrQuality {
  quality?: { id?: number; name?: string; resolution?: number };
  revision?: { version?: number; real?: number; isRepack?: boolean };
}

export interface ArrRatings {
  votes?: number;
  value?: number;
  type?: string;
}

export interface ArrStatusMessage {
  title?: string;
  messages?: string[];
}

export interface ArrQueueItem {
  id: number;
  title?: string;
  status?: string;
  trackedDownloadStatus?: string;
  trackedDownloadState?: string;
  size?: number;
  sizeleft?: number;
  timeleft?: string;
  estimatedCompletionTime?: string;
  protocol?: string;
  downloadClient?: string;
  indexer?: string;
  statusMessages?: ArrStatusMessage[];
  errorMessage?: string;
  seriesId?: number;
  episodeId?: number;
  movieId?: number;
  downloadId?: string;
  quality?: ArrQuality;
  series?: { id?: number; title?: string };
  episode?: { id?: number; seasonNumber?: number; episodeNumber?: number; title?: string };
  movie?: { id?: number; title?: string; year?: number };
}

export interface ArrPage<T> {
  page: number;
  pageSize: number;
  totalRecords: number;
  records: T[];
}

export interface ArrQualityProfile {
  id: number;
  name: string;
}

export interface ArrRootFolder {
  id: number;
  path: string;
  freeSpace?: number;
  accessible?: boolean;
}

export interface ArrTag {
  id: number;
  label: string;
}

export interface ArrSystemStatus {
  appName?: string;
  version?: string;
  branch?: string;
  osName?: string;
  osVersion?: string;
  runtimeVersion?: string;
  startTime?: string;
  buildTime?: string;
  isDocker?: boolean;
  authentication?: string;
  urlBase?: string;
  appData?: string;
  startupPath?: string;
  databaseType?: string;
  databaseVersion?: string;
}

export interface ArrHealthItem {
  source?: string;
  type?: string;
  message?: string;
  wikiUrl?: string;
}

export interface ArrDiskSpace {
  path?: string;
  label?: string;
  freeSpace?: number;
  totalSpace?: number;
}

export interface ArrHistoryRecord {
  id: number;
  date?: string;
  eventType?: string;
  sourceTitle?: string;
  quality?: ArrQuality;
  downloadId?: string;
  seriesId?: number;
  episodeId?: number;
  movieId?: number;
  series?: { title?: string };
  episode?: { seasonNumber?: number; episodeNumber?: number; title?: string };
  movie?: { title?: string; year?: number };
  data?: Record<string, string | undefined>;
}

export interface ArrCommandResponse {
  id?: number;
  name?: string;
  status?: string;
}

export function queueProgress(item: ArrQueueItem): number {
  if (!item.size) return 0;
  const left = item.sizeleft ?? 0;
  return Math.max(0, Math.min(1, 1 - left / item.size));
}

export function healthLabel(type?: string): { color: string; label: string } {
  switch ((type ?? "").toLowerCase()) {
    case "error":
      return { color: "bazarr", label: "Error" };
    case "warning":
      return { color: "radarr", label: "Warning" };
    default:
      return { color: "muted", label: type ?? "Notice" };
  }
}

/** A release from an interactive search (GET /release). */
export interface ArrRelease {
  guid: string;
  title?: string;
  indexer?: string;
  indexerId?: number;
  size?: number;
  age?: number;
  ageHours?: number;
  ageMinutes?: number;
  seeders?: number | null;
  leechers?: number | null;
  protocol?: string;
  quality?: ArrQuality;
  languages?: Array<{ id: number; name: string }>;
  releaseGroup?: string;
  customFormatScore?: number;
  approved?: boolean;
  rejected?: boolean;
  rejections?: string[];
  fullSeason?: boolean;
  seasonNumber?: number;
}

/** A file Radarr / Sonarr found when asked to scan a folder for manual import (GET /manualimport). */
export interface ArrManualImportItem {
  id?: number;
  path: string;
  relativePath?: string;
  folderName?: string;
  name?: string;
  size?: number;
  quality?: ArrQuality;
  languages?: Array<{ id: number; name: string }>;
  releaseGroup?: string;
  downloadId?: string;
  indexerFlags?: number;
  movie?: { id?: number; title?: string };
  series?: { id?: number; title?: string };
  episodes?: Array<{ id: number; seasonNumber?: number; episodeNumber?: number; title?: string }>;
  rejections?: Array<{ reason?: string; type?: string }>;
}
