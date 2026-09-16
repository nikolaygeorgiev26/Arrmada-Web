import { svc } from "@/lib/api";
import type { HealthIssue } from "@/lib/kinds";
import type { ArrHealthItem } from "./types";

interface ArrUpdate {
  version?: string;
  installed?: boolean;
  installable?: boolean;
  latest?: boolean;
}

/** Sonarr/Radarr/Prowlarr health items → our issue list, errors first. */
export function arrIssues(items: ArrHealthItem[]): HealthIssue[] {
  return items
    .filter((h) => h.message && (h.type === "error" || h.type === "warning"))
    .map((h) => ({ level: h.type === "error" ? "error" : "warning", message: h.message! }) as HealthIssue)
    .sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
}

/** GET {prefix}/update lists releases; a "latest" entry that is not installed means an update is waiting. */
export async function arrUpdate(serviceId: string, prefix: string): Promise<{ version?: string } | undefined> {
  try {
    const list = await svc<ArrUpdate[]>(serviceId, `${prefix}/update`);
    const latest = list.find((u) => u.latest) ?? list[0];
    if (latest && !latest.installed) return { version: latest.version };
  } catch {
    // Not fatal; the tile just won't show an update badge.
  }
  return undefined;
}
