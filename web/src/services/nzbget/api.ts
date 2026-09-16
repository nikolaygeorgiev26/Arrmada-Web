import { svc } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import { speed } from "@/lib/format";
import type { NZBGroup, NZBHistoryItem, NZBLogEntry, NZBStatus } from "./types";

export type { NZBGroup, NZBHistoryItem, NZBLogEntry, NZBStatus, NZBParameter, NZBLogKind } from "./types";

interface RpcResponse<T> {
  result?: T;
  error?: { code?: number; message?: string };
}

export async function call<T>(serviceId: string, method: string, params: unknown[] = []): Promise<T> {
  const res = await svc<RpcResponse<T>>(serviceId, "/jsonrpc", {
    method: "POST",
    body: { jsonrpc: "2.0", method, params, id: 1 },
  });
  if (res && typeof res === "object" && res.error) {
    throw new Error(res.error.message ?? `NZBGet error ${res.error.code ?? ""}`.trim());
  }
  return res.result as T;
}

export async function getVersion(serviceId: string): Promise<string> {
  return String(await call<string>(serviceId, "version"));
}

export function getStatus(serviceId: string): Promise<NZBStatus> {
  return call<NZBStatus>(serviceId, "status");
}

export function listGroups(serviceId: string): Promise<NZBGroup[]> {
  return call<NZBGroup[]>(serviceId, "listgroups", [0]);
}

export function getHistory(serviceId: string, hidden = false): Promise<NZBHistoryItem[]> {
  return call<NZBHistoryItem[]>(serviceId, "history", [hidden]);
}

export function getLog(serviceId: string, count = 200): Promise<NZBLogEntry[]> {
  return call<NZBLogEntry[]>(serviceId, "log", [0, count]);
}

export async function health(serviceId: string): Promise<ServiceHealth> {
  const version = await getVersion(serviceId);
  const parts: string[] = [];
  let healthy = true;
  try {
    const [status, groups] = await Promise.all([getStatus(serviceId), listGroups(serviceId)]);
    parts.push(`↓ ${speed(status.DownloadRate)}`, `${groups.length} queued`);
    if (status.DownloadPaused || status.Download2Paused) parts.push("paused");
    healthy = !(status.NewsServers && status.NewsServers.length > 0 && status.NewsServers.every((s) => !s.Active));
  } catch {
    // version is enough
  }
  return { version, summary: parts.join(" · ") || undefined, healthy };
}

// ---- Actions --------------------------------------------------------------------

export const pauseDownload = (serviceId: string) => call<boolean>(serviceId, "pausedownload");
export const resumeDownload = (serviceId: string) => call<boolean>(serviceId, "resumedownload");
export const pausePost = (serviceId: string) => call<boolean>(serviceId, "pausepost");
export const resumePost = (serviceId: string) => call<boolean>(serviceId, "resumepost");
export const pauseScan = (serviceId: string) => call<boolean>(serviceId, "pausescan");
export const resumeScan = (serviceId: string) => call<boolean>(serviceId, "resumescan");
export const scan = (serviceId: string) => call<boolean>(serviceId, "scan");

export function setRate(serviceId: string, kbps: number): Promise<boolean> {
  return call<boolean>(serviceId, "rate", [Math.max(0, Math.round(kbps))]);
}

export async function editQueue(serviceId: string, command: string, param: string, ids: number[]): Promise<void> {
  const ok = await call<boolean>(serviceId, "editqueue", [command, param, ids]);
  if (ok === false) throw new Error(`NZBGet rejected ${command}`);
}

export const pauseGroups = (serviceId: string, ids: number[]) => editQueue(serviceId, "GroupPause", "", ids);
export const resumeGroups = (serviceId: string, ids: number[]) => editQueue(serviceId, "GroupResume", "", ids);
export const deleteGroups = (serviceId: string, ids: number[]) => editQueue(serviceId, "GroupDelete", "", ids);
export const moveTop = (serviceId: string, ids: number[]) => editQueue(serviceId, "GroupMoveTop", "", ids);
export const moveBottom = (serviceId: string, ids: number[]) => editQueue(serviceId, "GroupMoveBottom", "", ids);
export const setPriority = (serviceId: string, ids: number[], prio: number) => editQueue(serviceId, "GroupSetPriority", String(prio), ids);
export const setCategory = (serviceId: string, ids: number[], cat: string) => editQueue(serviceId, "GroupSetCategory", cat, ids);
export const retryHistory = (serviceId: string, ids: number[]) => editQueue(serviceId, "HistoryRedownload", "", ids);
export const deleteHistory = (serviceId: string, ids: number[]) => editQueue(serviceId, "HistoryDelete", "", ids);
export const markHistory = (serviceId: string, ids: number[], mark: "GOOD" | "BAD") =>
  editQueue(serviceId, mark === "GOOD" ? "HistoryMarkGood" : "HistoryMarkBad", "", ids);

export interface AddNzbInput {
  url: string;
  category?: string;
  priority?: number;
  addPaused?: boolean;
}

export async function addNzb(serviceId: string, input: AddNzbInput): Promise<number> {
  const id = await call<number>(serviceId, "append", [
    "",
    input.url,
    input.category ?? "",
    input.priority ?? 0,
    false,
    !!input.addPaused,
    "",
    0,
    "SCORE",
    [],
  ]);
  if (typeof id === "number" && id <= 0) throw new Error("NZBGet could not add the NZB (check the URL).");
  return id;
}
