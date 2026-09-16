import { svc } from "@/lib/api";
import type { ServiceHealth } from "@/lib/kinds";
import { isoDate } from "@/lib/format";
import type {
  ProwlarrApplication,
  ProwlarrDownloadClient,
  ProwlarrHealthItem,
  ProwlarrHistoryPage,
  ProwlarrIndexer,
  ProwlarrIndexerStatus,
  ProwlarrRawIndexer,
  ProwlarrRelease,
  ProwlarrSearchParams,
  ProwlarrStats,
  ProwlarrSystemStatus,
  ProwlarrTag,
} from "./types";

import { arrIssues, arrUpdate } from "../arr/health";

const V1 = "/api/v1";

export async function health(serviceId: string): Promise<ServiceHealth> {
  const status = await svc<ProwlarrSystemStatus>(serviceId, `${V1}/system/status`);
  let summary: string | undefined;
  let issues: ServiceHealth["issues"];
  const update = await arrUpdate(serviceId, V1);
  try {
    const [indexers, items] = await Promise.all([getIndexers(serviceId), getHealth(serviceId)]);
    summary = `${indexers.length} indexers · ${indexers.filter((i) => i.enable).length} enabled`;
    issues = arrIssues(items);
  } catch {
    summary = undefined;
  }
  return { version: status.version, summary, healthy: !issues?.some((i) => i.level === "error"), issues, update };
}

export function getSystemStatus(serviceId: string): Promise<ProwlarrSystemStatus> {
  return svc(serviceId, `${V1}/system/status`);
}

export function getHealth(serviceId: string): Promise<ProwlarrHealthItem[]> {
  return svc(serviceId, `${V1}/health`);
}

export function getTags(serviceId: string): Promise<ProwlarrTag[]> {
  return svc(serviceId, `${V1}/tag`);
}

export function getIndexers(serviceId: string): Promise<ProwlarrIndexer[]> {
  return svc(serviceId, `${V1}/indexer`);
}

export function getRawIndexer(serviceId: string, id: number): Promise<ProwlarrRawIndexer> {
  return svc(serviceId, `${V1}/indexer/${id}`);
}

export function getIndexerStatuses(serviceId: string): Promise<ProwlarrIndexerStatus[]> {
  return svc(serviceId, `${V1}/indexerstatus`);
}

export function getStats(serviceId: string, startDate: Date, endDate: Date): Promise<ProwlarrStats> {
  return svc(serviceId, `${V1}/indexerstats`, { query: { startDate: isoDate(startDate), endDate: isoDate(endDate) } });
}

export function getApplications(serviceId: string): Promise<ProwlarrApplication[]> {
  return svc(serviceId, `${V1}/applications`);
}

export function getDownloadClients(serviceId: string): Promise<ProwlarrDownloadClient[]> {
  return svc(serviceId, `${V1}/downloadclient`);
}

export function getHistory(serviceId: string, { page = 1, pageSize = 50 }: { page?: number; pageSize?: number } = {}): Promise<ProwlarrHistoryPage> {
  return svc(serviceId, `${V1}/history`, { query: { page, pageSize, sortKey: "date", sortDirection: "descending" } });
}

// ---- Actions

export async function setIndexerEnabled(serviceId: string, id: number, enabled: boolean): Promise<ProwlarrRawIndexer> {
  const raw = await getRawIndexer(serviceId, id);
  return svc<ProwlarrRawIndexer>(serviceId, `${V1}/indexer/${id}`, { method: "PUT", body: { ...raw, enable: enabled } });
}

export async function testIndexer(serviceId: string, id: number): Promise<void> {
  const raw = await getRawIndexer(serviceId, id);
  await svc(serviceId, `${V1}/indexer/test`, { method: "POST", body: raw });
}

export function testAll(serviceId: string): Promise<void> {
  return svc(serviceId, `${V1}/indexer/testall`, { method: "POST" });
}

export function syncApps(serviceId: string): Promise<void> {
  return svc(serviceId, `${V1}/command`, { method: "POST", body: { name: "ApplicationIndexerSync" } });
}

export function search(serviceId: string, { query, indexerIds, categories, type = "search", limit = 100 }: ProwlarrSearchParams): Promise<ProwlarrRelease[]> {
  return svc(serviceId, `${V1}/search`, {
    query: {
      query,
      indexerIds: indexerIds && indexerIds.length ? indexerIds : undefined,
      categories: categories && categories.length ? categories : undefined,
      type,
      limit,
    },
  });
}

export function grab(serviceId: string, release: Pick<ProwlarrRelease, "guid" | "indexerId">): Promise<void> {
  return svc(serviceId, `${V1}/search`, { method: "POST", body: { guid: release.guid, indexerId: release.indexerId } });
}
