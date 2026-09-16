export interface BazarrList<T> {
  data: T[];
  total?: number;
}

export interface BazarrSystemStatus {
  bazarr_version?: string;
  sonarr_version?: string;
  radarr_version?: string;
  operating_system?: string;
  python_version?: string;
  bazarr_directory?: string;
  bazarr_config_directory?: string;
  start_time?: number | string;
  timezone?: string;
}

export interface BazarrHealthIssue {
  object?: string;
  issue?: string;
}

export interface BazarrProvider {
  name: string;
  status?: string;
  retry?: string;
}

export interface BazarrLanguage {
  code2: string;
  code3?: string;
  name: string;
  enabled?: boolean;
}

export interface BazarrTask {
  name: string;
  interval?: string;
  job_id: string;
  job_running?: boolean;
  next_run_in?: string;
}

export interface BazarrSubtitle {
  name?: string;
  code2?: string;
  code3?: string;
  path?: string | null;
  forced?: boolean;
  hi?: boolean;
}

export interface BazarrSeries {
  sonarrSeriesId: number;
  title: string;
  year?: string | number;
  poster?: string;
  episodeFileCount?: number;
  episodeMissingCount?: number;
  profileId?: number | null;
  monitored?: boolean;
  path?: string;
  imdbId?: string;
  tvdbId?: number;
  seriesType?: string;
  audio_language?: BazarrSubtitle[];
  tags?: string[];
}

export interface BazarrEpisode {
  sonarrEpisodeId: number;
  sonarrSeriesId: number;
  title?: string;
  season: number;
  episode: number;
  monitored?: boolean;
  path?: string;
  subtitles?: BazarrSubtitle[];
  missing_subtitles?: BazarrSubtitle[];
  audio_language?: BazarrSubtitle[];
  sceneName?: string | null;
}

export interface BazarrMovie {
  radarrId: number;
  title: string;
  year?: string | number;
  poster?: string;
  monitored?: boolean;
  profileId?: number | null;
  path?: string;
  imdbId?: string;
  tmdbId?: number;
  subtitles?: BazarrSubtitle[];
  missing_subtitles?: BazarrSubtitle[];
  audio_language?: BazarrSubtitle[];
  sceneName?: string | null;
  tags?: string[];
}

export interface BazarrWantedEpisode {
  sonarrSeriesId: number;
  sonarrEpisodeId: number;
  seriesTitle?: string;
  episodeTitle?: string;
  episode_number?: string;
  missing_subtitles?: BazarrSubtitle[];
  sceneName?: string | null;
  failedAttempts?: unknown;
}

export interface BazarrWantedMovie {
  radarrId: number;
  title?: string;
  missing_subtitles?: BazarrSubtitle[];
  sceneName?: string | null;
  failedAttempts?: unknown;
}

export interface BazarrHistoryItem {
  id?: number;
  action?: number;
  timestamp?: string;
  parsed_timestamp?: string;
  seriesTitle?: string;
  title?: string;
  episodeTitle?: string;
  episode_number?: string;
  language?: BazarrSubtitle | null;
  provider?: string;
  description?: string;
  score?: string | number;
  subtitles_path?: string;
  sonarrSeriesId?: number;
  sonarrEpisodeId?: number;
  radarrId?: number;
}

export type BazarrHistoryKind = "episodes" | "movies";

export const HISTORY_ACTIONS: Record<number, { label: string; color: string }> = {
  1: { label: "Downloaded", color: "nzbget" },
  2: { label: "Manual", color: "accent" },
  3: { label: "Upgraded", color: "sonarr" },
  4: { label: "Deleted", color: "bazarr" },
  5: { label: "Synced", color: "seerr" },
  6: { label: "Error", color: "bazarr" },
};

export function historyAction(action?: number): { label: string; color: string } {
  if (action === undefined || action === null) return { label: "—", color: "muted" };
  return HISTORY_ACTIONS[action] ?? { label: `Action ${action}`, color: "muted" };
}

export function subtitleLabel(s: BazarrSubtitle): string {
  const base = (s.code2 ?? s.name ?? "?").toUpperCase();
  const marks = [s.hi ? "HI" : "", s.forced ? "F" : ""].filter(Boolean).join("+");
  return marks ? `${base} ${marks}` : base;
}
