/**
 * Jellyfin API shapes (10.9+). Only the fields Arrmada reads are typed. Times are .NET ticks (100 ns), so
 * divide by 10 000 for milliseconds.
 */

export type JellyfinItemType = "Movie" | "Series" | "Season" | "Episode" | "BoxSet" | "MusicAlbum" | "Audio" | "Folder" | "CollectionFolder" | "UserView" | string;

export interface JellyfinUserData {
  Played?: boolean;
  PlayCount?: number;
  PlaybackPositionTicks?: number;
  PlayedPercentage?: number;
  UnplayedItemCount?: number;
  LastPlayedDate?: string;
  IsFavorite?: boolean;
}

export interface JellyfinPerson {
  Id: string;
  Name: string;
  Role?: string;
  Type?: string;
  PrimaryImageTag?: string;
}

export interface JellyfinMediaStream {
  Type?: "Video" | "Audio" | "Subtitle" | string;
  Codec?: string;
  Language?: string;
  DisplayTitle?: string;
  Height?: number;
  Width?: number;
  Channels?: number;
  IsDefault?: boolean;
}

export interface JellyfinMediaSource {
  Container?: string;
  Size?: number;
  Bitrate?: number;
  MediaStreams?: JellyfinMediaStream[];
}

export interface JellyfinItem {
  Id: string;
  Name: string;
  Type: JellyfinItemType;
  /** On views/libraries: "movies", "tvshows", "music", "boxsets", … */
  CollectionType?: string;
  Overview?: string;
  Taglines?: string[];
  ProductionYear?: number;
  PremiereDate?: string;
  DateCreated?: string;
  RunTimeTicks?: number;
  OfficialRating?: string;
  CommunityRating?: number;
  CriticRating?: number;
  Genres?: string[];
  Studios?: Array<{ Name: string }>;
  People?: JellyfinPerson[];
  /** External ids, e.g. { Tmdb: "10378", Imdb: "tt1254207", Tvdb: "…" }. Key casing varies by provider. */
  ProviderIds?: Record<string, string>;
  ChildCount?: number;
  RecursiveItemCount?: number;
  IndexNumber?: number;
  ParentIndexNumber?: number;
  SeriesId?: string;
  SeriesName?: string;
  SeasonId?: string;
  SeasonName?: string;
  ParentId?: string;
  ImageTags?: Record<string, string>;
  BackdropImageTags?: string[];
  SeriesPrimaryImageTag?: string;
  ParentBackdropItemId?: string;
  ParentBackdropImageTags?: string[];
  UserData?: JellyfinUserData;
  MediaSources?: JellyfinMediaSource[];
  MediaStreams?: JellyfinMediaStream[];
}

export interface JellyfinItemsResult {
  Items: JellyfinItem[];
  TotalRecordCount: number;
  StartIndex?: number;
}

export interface JellyfinUser {
  Id: string;
  Name: string;
  Policy?: { IsAdministrator?: boolean; IsDisabled?: boolean };
}

export interface JellyfinSystemInfo {
  ServerName?: string;
  Version?: string;
  Id?: string;
  OperatingSystemDisplayName?: string;
}

export interface JellyfinPlayState {
  PositionTicks?: number;
  IsPaused?: boolean;
  IsMuted?: boolean;
  /** "DirectPlay" | "DirectStream" | "Transcode" */
  PlayMethod?: string;
}

export interface JellyfinTranscodingInfo {
  VideoCodec?: string;
  AudioCodec?: string;
  Container?: string;
  Bitrate?: number;
  Width?: number;
  Height?: number;
  IsVideoDirect?: boolean;
  IsAudioDirect?: boolean;
  CompletionPercentage?: number;
  TranscodeReasons?: string[];
}

export interface JellyfinSession {
  Id: string;
  UserId?: string;
  UserName?: string;
  Client?: string;
  DeviceName?: string;
  DeviceId?: string;
  ApplicationVersion?: string;
  RemoteEndPoint?: string;
  LastActivityDate?: string;
  SupportsRemoteControl?: boolean;
  NowPlayingItem?: JellyfinItem;
  PlayState?: JellyfinPlayState;
  TranscodingInfo?: JellyfinTranscodingInfo;
}

export type JellyfinSort = "SortName" | "DateCreated" | "DatePlayed" | "ProductionYear" | "CommunityRating";
