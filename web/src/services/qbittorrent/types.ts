export type QBState =
  | "error"
  | "missingFiles"
  | "uploading"
  | "pausedUP"
  | "stoppedUP"
  | "queuedUP"
  | "stalledUP"
  | "checkingUP"
  | "forcedUP"
  | "allocating"
  | "downloading"
  | "metaDL"
  | "forcedMetaDL"
  | "pausedDL"
  | "stoppedDL"
  | "queuedDL"
  | "stalledDL"
  | "checkingDL"
  | "forcedDL"
  | "checkingResumeData"
  | "moving"
  | "unknown";

export interface QBTorrent {
  hash: string;
  name: string;
  size: number;
  total_size: number;
  progress: number;
  dlspeed: number;
  upspeed: number;
  eta: number;
  state: QBState;
  category: string;
  tags: string;
  ratio: number;
  num_seeds: number;
  num_leechs: number;
  num_complete: number;
  num_incomplete: number;
  added_on: number;
  completion_on: number;
  save_path: string;
  content_path: string;
  downloaded: number;
  uploaded: number;
  amount_left: number;
  time_active: number;
  seeding_time: number;
  tracker: string;
  priority: number;
  availability: number;
  dl_limit: number;
  up_limit: number;
}

export interface QBTransferInfo {
  dl_info_speed: number;
  up_info_speed: number;
  dl_info_data: number;
  up_info_data: number;
  dht_nodes: number;
  connection_status: string;
}

export interface QBCategory {
  name: string;
  savePath: string;
}

export interface QBProperties {
  save_path: string;
  creation_date: number;
  piece_size: number;
  comment: string;
  total_wasted: number;
  total_uploaded: number;
  total_downloaded: number;
  up_limit: number;
  dl_limit: number;
  time_elapsed: number;
  seeding_time: number;
  nb_connections: number;
  share_ratio: number;
  eta: number;
  total_size: number;
  addition_date: number;
  completion_date: number;
  created_by: string;
  dl_speed_avg: number;
  up_speed_avg: number;
  dl_speed: number;
  up_speed: number;
  seeds: number;
  seeds_total: number;
  peers: number;
  peers_total: number;
}

export interface QBFile {
  index: number;
  name: string;
  size: number;
  progress: number;
  priority: number;
  availability: number;
  is_seed?: boolean;
}

export interface QBTracker {
  url: string;
  status: number;
  tier: number;
  num_peers: number;
  num_seeds: number;
  num_leeches: number;
  num_downloaded: number;
  msg: string;
}

export interface QBPreferences {
  dl_limit: number;
  up_limit: number;
  alt_dl_limit: number;
  alt_up_limit: number;
  save_path: string;
}

export type QBFilter = "all" | "downloading" | "seeding" | "completed" | "paused" | "error";

const DOWNLOADING: QBState[] = ["downloading", "metaDL", "forcedMetaDL", "forcedDL", "stalledDL", "queuedDL", "checkingDL", "allocating"];
const SEEDING: QBState[] = ["uploading", "stalledUP", "queuedUP", "forcedUP", "checkingUP"];
const PAUSED: QBState[] = ["pausedDL", "stoppedDL", "pausedUP", "stoppedUP"];

export function isDownloading(state: QBState): boolean {
  return DOWNLOADING.includes(state);
}
export function isSeeding(state: QBState): boolean {
  return SEEDING.includes(state);
}
export function isPaused(state: QBState): boolean {
  return PAUSED.includes(state);
}
export function isCompleted(t: QBTorrent): boolean {
  return t.progress >= 1 || ["uploading", "stalledUP", "queuedUP", "forcedUP", "pausedUP", "stoppedUP", "checkingUP"].includes(t.state);
}
export function isError(state: QBState): boolean {
  return state === "error" || state === "missingFiles";
}

export function stateLabel(state: QBState): string {
  switch (state) {
    case "error":
      return "Error";
    case "missingFiles":
      return "Missing files";
    case "uploading":
      return "Seeding";
    case "pausedUP":
    case "stoppedUP":
      return "Completed";
    case "queuedUP":
      return "Queued (seed)";
    case "stalledUP":
      return "Seeding (stalled)";
    case "checkingUP":
    case "checkingDL":
      return "Checking";
    case "forcedUP":
      return "Seeding (forced)";
    case "allocating":
      return "Allocating";
    case "downloading":
      return "Downloading";
    case "metaDL":
    case "forcedMetaDL":
      return "Fetching metadata";
    case "pausedDL":
    case "stoppedDL":
      return "Paused";
    case "queuedDL":
      return "Queued";
    case "stalledDL":
      return "Stalled";
    case "forcedDL":
      return "Downloading (forced)";
    case "checkingResumeData":
      return "Checking resume data";
    case "moving":
      return "Moving";
    default:
      return "Unknown";
  }
}

export function stateColor(state: QBState): string {
  if (isError(state)) return "bazarr";
  if (state === "downloading" || state === "forcedDL" || state === "metaDL" || state === "forcedMetaDL") return "qbittorrent";
  if (isSeeding(state) || state === "pausedUP" || state === "stoppedUP") return "nzbget";
  if (isPaused(state) || state === "stalledDL" || state === "queuedDL") return "radarr";
  return "muted";
}

export function etaText(eta: number): string {
  if (!Number.isFinite(eta) || eta < 0 || eta >= 8640000) return "∞";
  if (eta < 60) return `${eta}s`;
  const d = Math.floor(eta / 86400);
  const h = Math.floor((eta % 86400) / 3600);
  const m = Math.floor((eta % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function matchesFilter(t: QBTorrent, filter: QBFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "downloading":
      return isDownloading(t.state);
    case "seeding":
      return isSeeding(t.state);
    case "completed":
      return isCompleted(t);
    case "paused":
      return isPaused(t.state);
    case "error":
      return isError(t.state);
  }
}

export function trackerStatusLabel(status: number): string {
  switch (status) {
    case 0:
      return "Disabled";
    case 1:
      return "Not contacted";
    case 2:
      return "Working";
    case 3:
      return "Updating";
    case 4:
      return "Not working";
    default:
      return "Unknown";
  }
}
