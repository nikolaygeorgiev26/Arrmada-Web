import type { ArrImage, ArrQuality } from "../arr/types";

export interface RadarrMovieFile {
  id?: number;
  relativePath?: string;
  path?: string;
  size?: number;
  quality?: ArrQuality;
  dateAdded?: string;
  releaseGroup?: string;
  mediaInfo?: { resolution?: string; videoCodec?: string; audioCodec?: string; audioChannels?: number; runTime?: string };
}

export interface RadarrRatings {
  imdb?: { votes?: number; value?: number };
  tmdb?: { votes?: number; value?: number };
  rottenTomatoes?: { votes?: number; value?: number };
}

export interface RadarrMovie {
  id?: number;
  title: string;
  sortTitle?: string;
  originalTitle?: string;
  overview?: string;
  year?: number;
  images?: ArrImage[];
  hasFile?: boolean;
  monitored?: boolean;
  isAvailable?: boolean;
  status?: string;
  minimumAvailability?: string;
  runtime?: number;
  path?: string;
  folder?: string;
  qualityProfileId?: number;
  tmdbId?: number;
  imdbId?: string;
  titleSlug?: string;
  genres?: string[];
  tags?: number[];
  added?: string;
  inCinemas?: string;
  physicalRelease?: string;
  digitalRelease?: string;
  ratings?: RadarrRatings;
  studio?: string;
  certification?: string;
  sizeOnDisk?: number;
  movieFile?: RadarrMovieFile;
  collection?: { title?: string; tmdbId?: number };
  rootFolderPath?: string;
  youTubeTrailerId?: string;
}

export type RadarrAvailability = "announced" | "inCinemas" | "released";

export interface RadarrAddMoviePayload {
  tmdbId: number;
  title: string;
  titleSlug?: string;
  year?: number;
  images?: ArrImage[];
  qualityProfileId: number;
  rootFolderPath: string;
  monitored: boolean;
  minimumAvailability: RadarrAvailability;
  addOptions: { searchForMovie: boolean; monitor?: "movieOnly" | "movieAndCollection" | "none" };
}

export function movieStatusLabel(m: RadarrMovie): { label: string; color: string } {
  if (m.hasFile) return { label: "Downloaded", color: "nzbget" };
  if (m.isAvailable === false || m.status === "announced" || m.status === "inCinemas") return { label: "Unreleased", color: "qbittorrent" };
  if (m.monitored === false) return { label: "Unmonitored", color: "muted" };
  return { label: "Missing", color: "radarr" };
}

export function movieCalendarDate(m: RadarrMovie): string | undefined {
  return m.digitalRelease ?? m.physicalRelease ?? m.inCinemas;
}
