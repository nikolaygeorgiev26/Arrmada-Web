import type { LucideIcon } from "lucide-react";
import {
  Tv,
  Film,
  Hand,
  ArrowDownCircle,
  Captions,
  Play,
  SearchCheck,
  Inbox,
  MonitorPlay,
} from "lucide-react";

export const SERVICE_KINDS = [
  "sonarr",
  "radarr",
  "seerr",
  "qbittorrent",
  "bazarr",
  "plex",
  "prowlarr",
  "nzbget",
  "jellyfin",
] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

export type AuthKind = "apiKey" | "credentials" | "plexToken";

export interface KindMeta {
  name: string;
  subtitle: string;
  icon: LucideIcon;
  /** Tailwind color token name (matches --color-* in index.css). */
  color: string;
  hex: string;
  port: number;
  auth: AuthKind;
  apiKeyLabel: string;
  hint: string;
}

export const KINDS: Record<ServiceKind, KindMeta> = {
  sonarr: {
    name: "Sonarr",
    subtitle: "TV series",
    icon: Tv,
    color: "sonarr",
    hex: "#35c5f4",
    port: 8989,
    auth: "apiKey",
    apiKeyLabel: "API key",
    hint: "Settings → General → Security → API Key",
  },
  radarr: {
    name: "Radarr",
    subtitle: "Movies",
    icon: Film,
    color: "radarr",
    hex: "#ffc230",
    port: 7878,
    auth: "apiKey",
    apiKeyLabel: "API key",
    hint: "Settings → General → Security → API Key",
  },
  seerr: {
    name: "Seerr",
    subtitle: "Requests (Overseerr / Jellyseerr)",
    icon: Hand,
    color: "seerr",
    hex: "#8b5cf6",
    port: 5055,
    auth: "apiKey",
    apiKeyLabel: "API key",
    hint: "Settings → General → API Key",
  },
  qbittorrent: {
    name: "qBittorrent",
    subtitle: "Torrent client",
    icon: ArrowDownCircle,
    color: "qbittorrent",
    hex: "#3d8ef0",
    port: 8080,
    auth: "credentials",
    apiKeyLabel: "",
    hint: "WebUI username & password. Leave empty if authentication is bypassed for your subnet.",
  },
  bazarr: {
    name: "Bazarr",
    subtitle: "Subtitles",
    icon: Captions,
    color: "bazarr",
    hex: "#e0575b",
    port: 6767,
    auth: "apiKey",
    apiKeyLabel: "API key",
    hint: "Settings → General → Security → API Key",
  },
  plex: {
    name: "Plex",
    subtitle: "Media server",
    icon: Play,
    color: "plex",
    hex: "#e5a00d",
    port: 32400,
    auth: "plexToken",
    apiKeyLabel: "X-Plex-Token",
    hint: "In Plex Web: any item → ⋯ → Get Info → View XML → copy X-Plex-Token from the URL",
  },
  prowlarr: {
    name: "Prowlarr",
    subtitle: "Indexers",
    icon: SearchCheck,
    color: "prowlarr",
    hex: "#f0722b",
    port: 9696,
    auth: "apiKey",
    apiKeyLabel: "API key",
    hint: "Settings → General → Security → API Key",
  },
  nzbget: {
    name: "NZBGet",
    subtitle: "Usenet client",
    icon: Inbox,
    color: "nzbget",
    hex: "#3fb37f",
    port: 6789,
    auth: "credentials",
    apiKeyLabel: "",
    hint: "ControlUsername / ControlPassword (defaults: nzbget / tegbzn6789)",
  },
  jellyfin: {
    name: "Jellyfin",
    subtitle: "Media server",
    icon: MonitorPlay,
    color: "jellyfin",
    hex: "#aa5cc3",
    port: 8096,
    auth: "apiKey",
    apiKeyLabel: "API key",
    hint: "Jellyfin Dashboard → API Keys → + (create a key named Arrmada). Needs Jellyfin 10.9 or newer.",
  },
};

/** Service as returned by GET /api/services (no secrets). */
export interface Service {
  id: string;
  kind: ServiceKind;
  name: string;
  url: string;
  enabled: boolean;
  insecure: boolean;
  hasApiKey: boolean;
  hasCredentials: boolean;
  username?: string;
}

export function isConfigured(s: Service): boolean {
  if (!s.enabled || !s.url) return false;
  const auth = KINDS[s.kind].auth;
  if (auth === "credentials") return true;
  return s.hasApiKey;
}

export interface HealthIssue {
  level: "error" | "warning";
  message: string;
}

export interface ServiceHealth {
  version?: string;
  summary?: string;
  /** false when the service itself reports an error-level problem. */
  healthy: boolean;
  /** Warnings/errors the service reports about itself (health checks, failing indexers, …). */
  issues?: HealthIssue[];
  /** Newer version available, when the service can tell us. */
  update?: { version?: string };
}
