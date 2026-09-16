export interface PlexTag {
  tag: string;
  role?: string;
  thumb?: string;
}

/** A video (1), audio (2) or subtitle (3) stream inside a media part. Bitrates are kbps. */
export interface PlexStream {
  id?: number;
  streamType?: number;
  codec?: string;
  bitrate?: number;
  language?: string;
  languageCode?: string;
  displayTitle?: string;
  extendedDisplayTitle?: string;
  title?: string;
  selected?: boolean;
  /** Present on active sessions: "copy", "transcode" or "burn". */
  decision?: string;
  location?: string;
  channels?: number;
  audioChannelLayout?: string;
  samplingRate?: number;
  width?: number;
  height?: number;
  frameRate?: number;
  bitDepth?: number;
  profile?: string;
  colorPrimaries?: string;
  colorTrc?: string;
  DOVIPresent?: boolean;
  DOVIProfile?: number;
}

export interface PlexPart {
  decision?: string;
  container?: string;
  size?: number;
  file?: string;
  protocol?: string;
  Stream?: PlexStream[];
}

export interface PlexMedia {
  videoResolution?: string;
  bitrate?: number;
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  audioChannels?: number;
  audioProfile?: string;
  videoProfile?: string;
  videoFrameRate?: string;
  width?: number;
  height?: number;
  protocol?: string;
  /** Present on active sessions when the media is being transcoded/remuxed. */
  selected?: boolean;
  Part?: PlexPart[];
}

export interface PlexItem {
  ratingKey: string;
  key: string;
  type: string;
  title: string;
  grandparentTitle?: string;
  parentTitle?: string;
  index?: number;
  parentIndex?: number;
  year?: number;
  summary?: string;
  thumb?: string;
  art?: string;
  grandparentThumb?: string;
  parentThumb?: string;
  grandparentRatingKey?: string;
  parentRatingKey?: string;
  duration?: number;
  viewOffset?: number;
  viewCount?: number;
  addedAt?: number;
  updatedAt?: number;
  originallyAvailableAt?: string;
  rating?: number;
  audienceRating?: number;
  contentRating?: string;
  studio?: string;
  tagline?: string;
  leafCount?: number;
  viewedLeafCount?: number;
  childCount?: number;
  Genre?: PlexTag[];
  Role?: PlexTag[];
  Media?: PlexMedia[];
  /** External ids, e.g. { id: "tmdb://980489" }. */
  Guid?: Array<{ id: string }>;
  lastViewedAt?: number;
}

/** One row of GET /status/sessions/history/all. */
export interface PlexHistoryEntry {
  historyKey?: string;
  ratingKey?: string;
  title?: string;
  type?: string;
  viewedAt?: number;
  accountID?: number;
  deviceID?: number;
}

export interface PlexAccount {
  id: number;
  name?: string;
  thumb?: string;
}

export interface PlexUser {
  id?: number;
  title: string;
  thumb?: string;
}

export interface PlexPlayer {
  title?: string;
  platform?: string;
  platformVersion?: string;
  product?: string;
  version?: string;
  profile?: string;
  state?: string;
  address?: string;
  remotePublicAddress?: string;
  local?: boolean;
  relayed?: boolean;
  secure?: boolean;
  device?: string;
  model?: string;
  vendor?: string;
  machineIdentifier?: string;
}

export interface PlexSessionInfo {
  id: string;
  /** kbps reserved for this stream. */
  bandwidth?: number;
  location?: string;
}

export interface PlexTranscodeSession {
  key?: string;
  videoDecision?: string;
  audioDecision?: string;
  subtitleDecision?: string;
  /** 0–100. */
  progress?: number;
  /** Multiple of realtime. */
  speed?: number;
  throttled?: boolean;
  complete?: boolean;
  protocol?: string;
  container?: string;
  videoCodec?: string;
  audioCodec?: string;
  audioChannels?: number;
  sourceVideoCodec?: string;
  sourceAudioCodec?: string;
  width?: number;
  height?: number;
  transcodeHwRequested?: boolean;
  transcodeHwDecoding?: string;
  transcodeHwEncoding?: string;
  transcodeHwFullPipeline?: boolean;
  timeStamp?: number;
}

export interface PlexSession extends PlexItem {
  sessionKey?: string;
  User?: PlexUser;
  Player?: PlexPlayer;
  Session?: PlexSessionInfo;
  TranscodeSession?: PlexTranscodeSession;
}

export interface PlexLibrary {
  key: string;
  title: string;
  type: "movie" | "show" | "artist" | "photo" | string;
  agent?: string;
  scanner?: string;
  updatedAt?: number;
  count?: number;
  uuid?: string;
}

export interface PlexServerInfo {
  friendlyName?: string;
  version?: string;
  platform?: string;
  machineIdentifier?: string;
  myPlexUsername?: string;
  transcoderActiveVideoSessions?: number;
}

export interface PlexHub {
  type?: string;
  title?: string;
  hubIdentifier?: string;
  Metadata?: PlexItem[];
}

export interface PlexActivity {
  uuid: string;
  type?: string;
  title?: string;
  subtitle?: string;
  progress?: number;
}

/** Generic MediaContainer shape; most fields optional depending on endpoint. */
export interface PlexContainer {
  size?: number;
  totalSize?: number;
  offset?: number;
  friendlyName?: string;
  version?: string;
  platform?: string;
  machineIdentifier?: string;
  myPlexUsername?: string;
  transcoderActiveVideoSessions?: number;
  title1?: string;
  title2?: string;
  Metadata?: PlexItem[];
  Directory?: PlexLibrary[];
  Hub?: PlexHub[];
  Activity?: PlexActivity[];
  Account?: PlexAccount[];
  Release?: Array<{ version?: string; state?: string; added?: string }>;
}

export type PlexSort = "titleSort" | "addedAt:desc" | "lastViewedAt:desc" | "year:desc" | "rating:desc";
