export type SeerrMediaType = "movie" | "tv";

export enum SeerrRequestStatus {
  Pending = 1,
  Approved = 2,
  Declined = 3,
  Failed = 4,
}

export enum SeerrMediaStatus {
  Unknown = 1,
  Pending = 2,
  Processing = 3,
  PartiallyAvailable = 4,
  Available = 5,
}

export interface SeerrUser {
  id: number;
  displayName?: string;
  email?: string;
  avatar?: string;
  plexUsername?: string;
  username?: string;
}

export interface SeerrMedia {
  id: number;
  tmdbId: number;
  tvdbId?: number | null;
  status: number;
  status4k?: number;
  mediaType: SeerrMediaType;
  plexUrl?: string;
  serviceUrl?: string;
  requests?: SeerrRequest[];
}

export interface SeerrSeasonRequest {
  id: number;
  seasonNumber: number;
  status: number;
}

export interface SeerrRequest {
  id: number;
  status: number;
  createdAt: string;
  updatedAt: string;
  type: SeerrMediaType;
  is4k: boolean;
  seasons?: SeerrSeasonRequest[];
  media: SeerrMedia;
  requestedBy: SeerrUser;
  modifiedBy?: SeerrUser | null;
  /** Quality profile chosen for the request; null when the server default was used. */
  profileId?: number | null;
  profileName?: string | null;
  rootFolder?: string | null;
  serverId?: number | null;
}

export interface SeerrPageInfo {
  pages: number;
  pageSize: number;
  results: number;
  page: number;
}

/** TMDB-style paging used by /search and /discover/*. */
export interface SeerrTmdbPage<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  results: T[];
}

export interface SeerrPage<T> {
  pageInfo: SeerrPageInfo;
  results: T[];
}

export interface SeerrRequestCount {
  total: number;
  movie: number;
  tv: number;
  pending: number;
  approved: number;
  declined: number;
  processing: number;
  available: number;
}

export interface SeerrSearchResult {
  id: number;
  mediaType: "movie" | "tv" | "person";
  title?: string;
  name?: string;
  releaseDate?: string;
  firstAirDate?: string;
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  profilePath?: string | null;
  voteAverage?: number;
  mediaInfo?: SeerrMedia;
}

export interface SeerrGenre {
  id: number;
  name: string;
}

export interface SeerrCast {
  id: number;
  name: string;
  character?: string;
  profilePath?: string | null;
}

export interface SeerrSeason {
  id: number;
  seasonNumber: number;
  name?: string;
  episodeCount?: number;
  airDate?: string | null;
}

/** TMDB release date types. */
export enum TmdbReleaseType {
  Premiere = 1,
  TheatricalLimited = 2,
  Theatrical = 3,
  Digital = 4,
  Physical = 5,
  TV = 6,
}

export interface SeerrReleaseDate {
  type: number;
  release_date: string;
  certification?: string;
  note?: string;
}

export interface SeerrReleases {
  results?: Array<{ iso_3166_1: string; release_dates: SeerrReleaseDate[] }>;
}

export interface SeerrPublicSettings {
  region?: string;
  locale?: string;
  originalLanguage?: string;
}

export interface SeerrCrew {
  id: number;
  name: string;
  job?: string;
  department?: string;
  profilePath?: string | null;
}

export interface SeerrCompany {
  id: number;
  name: string;
  logoPath?: string | null;
}

export interface SeerrCollectionRef {
  id: number;
  name: string;
  posterPath?: string | null;
  backdropPath?: string | null;
}

/** GET /collection/:id */
export interface SeerrCollection extends SeerrCollectionRef {
  overview?: string;
  parts: SeerrSearchResult[];
}

/** GET /movie/:id/ratingscombined (Jellyseerr) or /movie/:id/ratings (Rotten Tomatoes only). */
export interface SeerrRatings {
  imdb?: number;
  rtCritics?: number;
  rtAudience?: number;
  rtUrl?: string;
}

export interface SeerrVideo {
  site?: string;
  key?: string;
  name?: string;
  type?: string;
  url?: string;
}

/** TMDB "watch providers" (streaming/rent/buy), grouped per region, as Overseerr returns them. */
export interface SeerrWatchProvider {
  id: number;
  name: string;
  logoPath?: string;
}
export interface SeerrWatchProviderRegion {
  iso_3166_1: string;
  link?: string;
  flatrate?: SeerrWatchProvider[];
  rent?: SeerrWatchProvider[];
  buy?: SeerrWatchProvider[];
}

export interface SeerrMovieDetails {
  id: number;
  title: string;
  watchProviders?: SeerrWatchProviderRegion[];
  relatedVideos?: SeerrVideo[];
  releases?: SeerrReleases;
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  releaseDate?: string;
  runtime?: number;
  voteAverage?: number;
  voteCount?: number;
  genres?: SeerrGenre[];
  tagline?: string;
  status?: string;
  originalLanguage?: string;
  imdbId?: string;
  budget?: number;
  revenue?: number;
  productionCompanies?: SeerrCompany[];
  collection?: SeerrCollectionRef | null;
  mediaInfo?: SeerrMedia;
  credits?: { cast?: SeerrCast[]; crew?: SeerrCrew[] };
}

export interface SeerrTvDetails {
  id: number;
  name: string;
  watchProviders?: SeerrWatchProviderRegion[];
  relatedVideos?: SeerrVideo[];
  overview?: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  firstAirDate?: string;
  lastAirDate?: string;
  episodeRunTime?: number[];
  voteAverage?: number;
  genres?: SeerrGenre[];
  seasons?: SeerrSeason[];
  mediaInfo?: SeerrMedia;
  status?: string;
  networks?: { name: string }[];
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  originalLanguage?: string;
  externalIds?: { tvdbId?: number | null; imdbId?: string | null };
  productionCompanies?: SeerrCompany[];
  createdBy?: Array<{ id: number; name: string; profilePath?: string | null }>;
  credits?: { cast?: SeerrCast[]; crew?: SeerrCrew[] };
}

/** Normalised details shared by movie & tv. */
export interface SeerrMediaDetails {
  mediaType: SeerrMediaType;
  tmdbId: number;
  title: string;
  year: string;
  overview: string;
  tagline?: string;
  posterUrl?: string;
  backdropUrl?: string;
  runtime?: number;
  rating?: number;
  genres: string[];
  seasons: SeerrSeason[];
  cast: SeerrCast[];
  crew: SeerrCrew[];
  companies: SeerrCompany[];
  collection?: SeerrCollectionRef | null;
  originalLanguage?: string;
  releaseDate?: string;
  imdbId?: string;
  mediaInfo?: SeerrMedia;
  watchProviders?: SeerrWatchProviderRegion[];
  status?: string;
  networks: string[];
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
  /** TV only: TheTVDB id, which is what Sonarr keys series by. */
  tvdbId?: number;
  /** YouTube video id of the best trailer Seerr knows about. */
  trailerKey?: string;
  /** Movies only: raw TMDB release list, resolved per region by movieReleaseDates(). */
  releases?: SeerrReleases;
}

export type SeerrRequestFilter = "all" | "approved" | "available" | "pending" | "processing" | "unavailable" | "failed" | "declined";

/** A Radarr/Sonarr server as configured inside Seerr (GET /service/radarr). */
export interface SeerrServiceServer {
  id: number;
  name: string;
  is4k: boolean;
  isDefault: boolean;
  activeProfileId?: number;
  activeProfileName?: string;
  activeDirectory?: string;
  activeLanguageProfileId?: number;
  activeTags?: number[];
}

/** GET /service/radarr/:id – the server plus the choices Seerr fetched from it. */
export interface SeerrServiceServerDetails {
  server: SeerrServiceServer;
  profiles: Array<{ id: number; name: string }>;
  rootFolders: Array<{ id: number; path: string; freeSpace?: number }>;
  /** Sonarr v3 only; empty on v4. */
  languageProfiles?: Array<{ id: number; name: string }> | null;
  tags?: Array<{ id: number; label: string }>;
}
