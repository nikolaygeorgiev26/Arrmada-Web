export type ProwlarrProtocol = "usenet" | "torrent";
export type ProwlarrPrivacy = "public" | "private" | "semiPrivate";

export interface ProwlarrCategory {
  id: number;
  name: string;
  subCategories?: ProwlarrCategory[];
}

export interface ProwlarrIndexer {
  id: number;
  name: string;
  implementation?: string;
  protocol: ProwlarrProtocol;
  privacy?: ProwlarrPrivacy;
  enable: boolean;
  priority?: number;
  added?: string;
  appProfileId?: number;
  tags?: number[];
  capabilities?: { categories?: ProwlarrCategory[] };
  indexerUrls?: string[];
  fields?: unknown[];
}

/** Raw indexer object as returned by GET /api/v1/indexer/{id}; round-tripped for PUT/test. */
export type ProwlarrRawIndexer = Record<string, unknown> & { id: number; enable?: boolean };

export interface ProwlarrIndexerStatus {
  indexerId: number;
  disabledTill?: string;
  mostRecentFailure?: string;
  initialFailure?: string;
}

export interface ProwlarrIndexerStat {
  indexerId: number;
  indexerName: string;
  averageResponseTime?: number;
  averageGrabResponseTime?: number;
  numberOfQueries?: number;
  numberOfGrabs?: number;
  numberOfRssQueries?: number;
  numberOfAuthQueries?: number;
  numberOfFailedQueries?: number;
  numberOfFailedGrabs?: number;
  numberOfFailedRssQueries?: number;
  numberOfFailedAuthQueries?: number;
}

export interface ProwlarrStats {
  indexers?: ProwlarrIndexerStat[];
  userAgents?: Array<{ userAgent?: string; numberOfQueries?: number; numberOfGrabs?: number }>;
  hosts?: Array<{ host?: string; numberOfQueries?: number; numberOfGrabs?: number }>;
}

export interface ProwlarrApplication {
  id: number;
  name: string;
  implementation?: string;
  syncLevel?: string;
  tags?: number[];
}

export interface ProwlarrDownloadClient {
  id: number;
  name: string;
  implementation?: string;
  enable?: boolean;
  protocol?: ProwlarrProtocol;
  priority?: number;
}

export type ProwlarrEventType = "indexerQuery" | "indexerRss" | "releaseGrabbed" | "indexerAuth" | string;

export interface ProwlarrHistoryRecord {
  id: number;
  indexerId?: number;
  date?: string;
  successful?: boolean;
  eventType?: ProwlarrEventType;
  data?: {
    query?: string;
    queryResults?: string;
    source?: string;
    host?: string;
    elapsedTime?: string;
    title?: string;
    grabTitle?: string;
    url?: string;
    [key: string]: unknown;
  };
}

export interface ProwlarrHistoryPage {
  page: number;
  pageSize: number;
  totalRecords: number;
  records: ProwlarrHistoryRecord[];
}

export interface ProwlarrRelease {
  guid: string;
  age?: number;
  ageHours?: number;
  ageMinutes?: number;
  size?: number;
  indexerId: number;
  indexer?: string;
  title: string;
  sortTitle?: string;
  infoUrl?: string;
  downloadUrl?: string;
  magnetUrl?: string;
  categories?: Array<{ id: number; name?: string }>;
  protocol?: ProwlarrProtocol;
  seeders?: number;
  leechers?: number;
  grabs?: number;
  publishDate?: string;
  infoHash?: string;
  indexerFlags?: string[];
}

export interface ProwlarrSystemStatus {
  version?: string;
  appName?: string;
  osName?: string;
  branch?: string;
  startTime?: string;
  runtimeVersion?: string;
}

export interface ProwlarrHealthItem {
  source?: string;
  type?: "ok" | "notice" | "warning" | "error" | string;
  message?: string;
  wikiUrl?: string;
}

export interface ProwlarrTag {
  id: number;
  label: string;
}

export interface ProwlarrSearchParams {
  query: string;
  indexerIds?: number[];
  categories?: number[];
  type?: "search" | "tvsearch" | "movie" | "music" | "book";
  limit?: number;
}

export const CATEGORY_PRESETS: Array<{ value: string; label: string; ids: number[] }> = [
  { value: "all", label: "All", ids: [] },
  { value: "movies", label: "Movies", ids: [2000] },
  { value: "tv", label: "TV", ids: [5000] },
  { value: "audio", label: "Audio", ids: [3000] },
  { value: "books", label: "Books", ids: [7000] },
  { value: "pc", label: "PC", ids: [4000] },
];

export const EVENT_LABELS: Record<string, { label: string; color: string }> = {
  indexerQuery: { label: "Query", color: "sonarr" },
  indexerRss: { label: "RSS", color: "seerr" },
  releaseGrabbed: { label: "Grab", color: "nzbget" },
  indexerAuth: { label: "Auth", color: "radarr" },
};

export function eventLabel(type?: string): { label: string; color: string } {
  if (!type) return { label: "—", color: "muted" };
  return EVENT_LABELS[type] ?? { label: type, color: "muted" };
}

export function releaseAge(r: ProwlarrRelease): string {
  if (typeof r.ageMinutes === "number" && r.ageMinutes < 60) return `${Math.max(0, Math.round(r.ageMinutes))}m`;
  if (typeof r.ageHours === "number" && r.ageHours < 48) return `${Math.max(0, Math.round(r.ageHours))}h`;
  if (typeof r.age === "number") return `${Math.max(0, Math.round(r.age))}d`;
  return "—";
}
