import type { ArrImage, ArrQuality, ArrRatings } from "../arr/types";

export interface SonarrSeasonStatistics {
  episodeFileCount?: number;
  episodeCount?: number;
  totalEpisodeCount?: number;
  sizeOnDisk?: number;
  percentOfEpisodes?: number;
  nextAiring?: string;
  previousAiring?: string;
}

export interface SonarrSeason {
  seasonNumber: number;
  monitored: boolean;
  statistics?: SonarrSeasonStatistics;
}

export interface SonarrSeriesStatistics {
  seasonCount?: number;
  episodeFileCount?: number;
  episodeCount?: number;
  totalEpisodeCount?: number;
  sizeOnDisk?: number;
  percentOfEpisodes?: number;
}

export interface SonarrSeries {
  id?: number;
  title: string;
  sortTitle?: string;
  status?: string;
  ended?: boolean;
  overview?: string;
  network?: string;
  airTime?: string;
  images?: ArrImage[];
  seasons?: SonarrSeason[];
  year?: number;
  path?: string;
  qualityProfileId?: number;
  seasonFolder?: boolean;
  monitored?: boolean;
  runtime?: number;
  tvdbId?: number;
  imdbId?: string;
  titleSlug?: string;
  genres?: string[];
  tags?: number[];
  added?: string;
  ratings?: ArrRatings;
  statistics?: SonarrSeriesStatistics;
  nextAiring?: string;
  previousAiring?: string;
  seriesType?: string;
  certification?: string;
  rootFolderPath?: string;
  languageProfileId?: number;
}

export interface SonarrEpisodeFile {
  id?: number;
  relativePath?: string;
  path?: string;
  size?: number;
  quality?: ArrQuality;
  dateAdded?: string;
  releaseGroup?: string;
}

export interface SonarrEpisode {
  id: number;
  seriesId: number;
  tvdbId?: number;
  episodeFileId?: number;
  seasonNumber: number;
  episodeNumber: number;
  title?: string;
  airDate?: string;
  airDateUtc?: string;
  overview?: string;
  hasFile?: boolean;
  monitored?: boolean;
  absoluteEpisodeNumber?: number;
  runtime?: number;
  series?: SonarrSeries;
  episodeFile?: SonarrEpisodeFile;
}

export type SonarrMonitorOption = "all" | "future" | "missing" | "existing" | "firstSeason" | "latestSeason" | "pilot" | "none";

export interface SonarrAddSeriesPayload {
  tvdbId: number;
  title: string;
  titleSlug?: string;
  images?: ArrImage[];
  seasons?: SonarrSeason[];
  year?: number;
  qualityProfileId: number;
  rootFolderPath: string;
  monitored: boolean;
  seasonFolder: boolean;
  seriesType?: string;
  addOptions: {
    monitor: SonarrMonitorOption;
    searchForMissingEpisodes: boolean;
    searchForCutoffUnmetEpisodes?: boolean;
  };
}

export function episodeCode(ep: { seasonNumber: number; episodeNumber: number }): string {
  return `S${String(ep.seasonNumber).padStart(2, "0")}E${String(ep.episodeNumber).padStart(2, "0")}`;
}

export function seriesStatusLabel(s: SonarrSeries): { label: string; color: string } {
  switch (s.status) {
    case "continuing":
      return { label: "Continuing", color: "nzbget" };
    case "ended":
      return { label: "Ended", color: "muted" };
    case "upcoming":
      return { label: "Upcoming", color: "qbittorrent" };
    case "deleted":
      return { label: "Deleted", color: "bazarr" };
    default:
      return { label: s.status ?? "Unknown", color: "muted" };
  }
}
