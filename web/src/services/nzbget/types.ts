export interface NZBNewsServer {
  ID: number;
  Active: boolean;
}

export interface NZBStatus {
  RemainingSizeMB: number;
  RemainingSizeLo: number;
  RemainingSizeHi: number;
  DownloadedSizeMB: number;
  DownloadRate: number;
  AverageDownloadRate: number;
  DownloadLimit: number;
  DownloadPaused: boolean;
  Download2Paused: boolean;
  PostPaused: boolean;
  ScanPaused: boolean;
  ServerStandBy: boolean;
  ThreadCount: number;
  FreeDiskSpaceMB: number;
  FreeDiskSpaceLo: number;
  FreeDiskSpaceHi: number;
  UpTimeSec: number;
  DownloadTimeSec: number;
  ServerTime: number;
  ArticleCacheMB: number;
  PostJobCount: number;
  UrlCount: number;
  NewsServers?: NZBNewsServer[];
}

export interface NZBParameter {
  Name: string;
  Value: string;
}

export interface NZBGroup {
  NZBID: number;
  NZBName: string;
  NZBNicename: string;
  Kind: string;
  Status: string;
  FileSizeMB: number;
  FileSizeLo: number;
  FileSizeHi: number;
  RemainingSizeMB: number;
  RemainingSizeLo: number;
  RemainingSizeHi: number;
  PausedSizeMB: number;
  DownloadedSizeMB: number;
  DownloadedSizeLo?: number;
  DownloadedSizeHi?: number;
  FileCount: number;
  RemainingFileCount: number;
  Category: string;
  Health: number;
  CriticalHealth: number;
  ActiveDownloads: number;
  MaxPriority: number;
  PostTotalTimeSec: number;
  PostStageProgress: number;
  PostInfoText: string;
  Parameters?: NZBParameter[];
  MinPostTime?: number;
  MaxPostTime?: number;
  DestDir?: string;
  FinalDir?: string;
}

export interface NZBHistoryItem {
  NZBID: number;
  Name: string;
  Kind: string;
  Status: string;
  FileSizeMB: number;
  FileSizeLo: number;
  FileSizeHi: number;
  Category: string;
  HistoryTime: number;
  DownloadTimeSec: number;
  PostTotalTimeSec: number;
  ParStatus: string;
  UnpackStatus: string;
  MoveStatus: string;
  ScriptStatus: string;
  DeleteStatus: string;
  MarkStatus: string;
  Health: number;
  DestDir: string;
  FinalDir: string;
  Parameters?: NZBParameter[];
}

export type NZBLogKind = "INFO" | "WARNING" | "ERROR" | "DEBUG" | "DETAIL";

export interface NZBLogEntry {
  ID: number;
  Kind: NZBLogKind;
  Time: number;
  Text: string;
}

const TWO_32 = 4294967296;

export function loHi(lo?: number, hi?: number, mb?: number): number {
  if (lo !== undefined && hi !== undefined) return hi * TWO_32 + lo;
  return (mb ?? 0) * 1024 * 1024;
}

export function groupSize(g: NZBGroup): number {
  return loHi(g.FileSizeLo, g.FileSizeHi, g.FileSizeMB);
}

export function groupRemaining(g: NZBGroup): number {
  return loHi(g.RemainingSizeLo, g.RemainingSizeHi, g.RemainingSizeMB);
}

export function groupDownloaded(g: NZBGroup): number {
  if (g.DownloadedSizeLo !== undefined && g.DownloadedSizeHi !== undefined) return loHi(g.DownloadedSizeLo, g.DownloadedSizeHi);
  return Math.max(0, groupSize(g) - groupRemaining(g));
}

export function groupProgress(g: NZBGroup): number {
  const size = groupSize(g);
  if (size <= 0) return 0;
  if (isPostProcessing(g)) return g.PostStageProgress > 0 ? Math.min(1, g.PostStageProgress / 1000) : 1;
  return Math.max(0, Math.min(1, (size - groupRemaining(g)) / size));
}

export function historySize(h: NZBHistoryItem): number {
  return loHi(h.FileSizeLo, h.FileSizeHi, h.FileSizeMB);
}

const PP_STATES = new Set(["PP_QUEUED", "LOADING_PARS", "VERIFYING_SOURCES", "REPAIRING", "VERIFYING_REPAIRED", "RENAMING", "UNPACKING", "MOVING", "EXECUTING_SCRIPT", "PP_FINISHED"]);

export function isPostProcessing(g: NZBGroup): boolean {
  return PP_STATES.has(g.Status);
}

export function isGroupPaused(g: NZBGroup): boolean {
  return g.Status === "PAUSED";
}

export function statusLabel(status: string): string {
  switch (status) {
    case "QUEUED":
      return "Queued";
    case "DOWNLOADING":
      return "Downloading";
    case "PAUSED":
      return "Paused";
    case "PP_QUEUED":
      return "Post-processing queued";
    case "LOADING_PARS":
      return "Loading pars";
    case "VERIFYING_SOURCES":
      return "Verifying";
    case "REPAIRING":
      return "Repairing";
    case "VERIFYING_REPAIRED":
      return "Verifying repair";
    case "RENAMING":
      return "Renaming";
    case "UNPACKING":
      return "Unpacking";
    case "MOVING":
      return "Moving";
    case "EXECUTING_SCRIPT":
      return "Running script";
    case "PP_FINISHED":
      return "Finished";
    case "FETCHING":
      return "Fetching";
    default:
      return status.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
  }
}

export function statusColor(status: string): string {
  switch (status) {
    case "DOWNLOADING":
      return "nzbget";
    case "PAUSED":
      return "radarr";
    case "QUEUED":
    case "FETCHING":
      return "muted";
    case "PP_FINISHED":
      return "nzbget";
    default:
      return PP_STATES.has(status) ? "seerr" : "muted";
  }
}

export function historyStatusColor(status: string): string {
  const head = status.split("/")[0];
  switch (head) {
    case "SUCCESS":
      return "nzbget";
    case "WARNING":
      return "radarr";
    case "FAILURE":
      return "bazarr";
    case "DELETED":
      return "muted";
    default:
      return "muted";
  }
}

export function historyStatusLabel(status: string): string {
  const [head, tail] = status.split("/");
  const h = head.charAt(0) + head.slice(1).toLowerCase();
  return tail && tail !== "ALL" ? `${h} (${tail.toLowerCase()})` : h;
}

export const PRIORITIES: Array<{ value: number; label: string }> = [
  { value: -100, label: "Very low" },
  { value: -50, label: "Low" },
  { value: 0, label: "Normal" },
  { value: 50, label: "High" },
  { value: 100, label: "Force" },
];

export function priorityLabel(p: number): string {
  return PRIORITIES.find((x) => x.value === p)?.label ?? String(p);
}

export function logKindColor(kind: NZBLogKind): string {
  switch (kind) {
    case "ERROR":
      return "bazarr";
    case "WARNING":
      return "radarr";
    case "INFO":
      return "nzbget";
    case "DETAIL":
      return "qbittorrent";
    default:
      return "muted";
  }
}
