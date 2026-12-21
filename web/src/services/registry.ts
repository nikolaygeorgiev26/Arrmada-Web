import type { Service, ServiceHealth, ServiceKind } from "@/lib/kinds";
import { health as sonarrHealth } from "./sonarr/api";
import { health as radarrHealth } from "./radarr/api";
import { health as seerrHealth } from "./seerr/api";
import { health as qbHealth } from "./qbittorrent/api";
import { health as bazarrHealth } from "./bazarr/api";
import { health as plexHealth } from "./plex/api";
import { health as prowlarrHealth } from "./prowlarr/api";
import { health as nzbgetHealth } from "./nzbget/api";
import { health as jellyfinHealth } from "./jellyfin/api";

const CHECKERS: Record<ServiceKind, (serviceId: string) => Promise<ServiceHealth>> = {
  sonarr: sonarrHealth,
  radarr: radarrHealth,
  seerr: seerrHealth,
  qbittorrent: qbHealth,
  bazarr: bazarrHealth,
  plex: plexHealth,
  prowlarr: prowlarrHealth,
  nzbget: nzbgetHealth,
  jellyfin: jellyfinHealth,
};

export function checkHealth(service: Service): Promise<ServiceHealth> {
  return CHECKERS[service.kind](service.id);
}
