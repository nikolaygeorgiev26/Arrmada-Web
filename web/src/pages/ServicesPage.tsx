import { Routes, Route, Link, useNavigate } from "react-router-dom";
import { useQueries, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { RefreshCw, Plus, ArrowUpCircle, AlertTriangle, XCircle, ChevronRight } from "lucide-react";
import { Page, Section, List, Row, Badge, Spinner, Empty, Button, cx } from "@/components/ui";
import { useServices } from "@/lib/services";
import { KINDS, SERVICE_KINDS, type Service, type ServiceHealth, type ServiceKind } from "@/lib/kinds";
import { checkHealth } from "@/services/registry";
import { errorMessage } from "@/lib/api";
import { Instance } from "./LibraryPage";
import PlexView from "@/services/plex/PlexView";
import JellyfinView from "@/services/jellyfin/JellyfinView";
import BazarrView from "@/services/bazarr/BazarrView";
import ProwlarrView from "@/services/prowlarr/ProwlarrView";

/** Where tapping a service card goes: its own view under this tab, or the tab that hosts it. */
const TAB_FOR: Record<ServiceKind, string> = {
  sonarr: "/library/tv",
  radarr: "/library/movies",
  seerr: "/library/requests",
  qbittorrent: "/downloads/torrents",
  nzbget: "/downloads/usenet",
  plex: "/services/plex",
  jellyfin: "/services/jellyfin",
  bazarr: "/services/bazarr",
  prowlarr: "/services/prowlarr",
};

export default function ServicesPage() {
  return (
    <Routes>
      <Route index element={<ServicesIndex />} />
      <Route path="plex/*" element={<Instance kind="plex" render={(s) => <PlexView service={s} basePath="/services/plex" />} />} />
      <Route path="jellyfin/*" element={<Instance kind="jellyfin" render={(s) => <JellyfinView service={s} basePath="/services/jellyfin" />} />} />
      <Route path="bazarr/*" element={<Instance kind="bazarr" render={(s) => <BazarrView service={s} basePath="/services/bazarr" />} />} />
      <Route path="prowlarr/*" element={<Instance kind="prowlarr" render={(s) => <ProwlarrView service={s} basePath="/services/prowlarr" />} />} />
    </Routes>
  );
}

function ServicesIndex() {
  const services = useServices();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const active = services.active;

  const health = useQueries({
    queries: active.map((s) => ({
      queryKey: ["health", s.id],
      queryFn: () => checkHealth(s),
      refetchInterval: 60_000,
      retry: 0,
    })),
  });
  const refreshAll = () => {
    health.forEach((q) => q.refetch());
    qc.invalidateQueries({ queryKey: ["services"] });
  };
  const anyFetching = health.some((q) => q.isFetching);
  const missing = SERVICE_KINDS.filter((k) => !services.has(k));

  return (
    <Page
      title="Services"
      right={
        <button type="button" onClick={refreshAll} aria-label="Refresh" className="flex size-9 items-center justify-center rounded-full bg-surface-2 press">
          <RefreshCw className={cx("size-4", anyFetching && "animate-spin")} />
        </button>
      }
    >
      {services.isLoading ? (
        <div className="py-16 flex justify-center">
          <Spinner />
        </div>
      ) : active.length === 0 ? (
        <Empty
          title="No services yet"
          description="Add Sonarr, Radarr, Plex and friends to see their status here."
          action={
            <Button variant="primary" onClick={() => navigate("/settings")}>
              Add a service
            </Button>
          }
        />
      ) : (
        <Section className="mt-1">
          <div className="flex flex-col gap-2.5">
            {active.map((s, i) => (
              <HealthCard key={s.id} service={s} query={health[i]} onClick={() => navigate(TAB_FOR[s.kind])} />
            ))}
          </div>
        </Section>
      )}

      {missing.length > 0 && active.length > 0 && (
        <Section title="Not set up" action={<Link to="/settings" className="text-sm text-accent press">Settings</Link>}>
          <List>
            {missing.map((kind) => {
              const meta = KINDS[kind];
              return (
                <Link key={kind} to="/settings" className="block">
                  <Row chevron>
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 items-center justify-center rounded-xl shrink-0" style={{ background: `color-mix(in srgb, ${meta.hex} 6%, transparent)`, color: "var(--color-muted)" }}>
                        <meta.icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{meta.name}</div>
                        <div className="text-xs text-muted">{meta.subtitle}</div>
                      </div>
                      <Badge>
                        <Plus className="size-3 mr-0.5 inline" />
                        Setup
                      </Badge>
                    </div>
                  </Row>
                </Link>
              );
            })}
          </List>
        </Section>
      )}
    </Page>
  );
}

type Status = "checking" | "online" | "warning" | "error" | "offline";

const STATUS: Record<Status, { label: string; dot: string; text: string }> = {
  checking: { label: "Checking", dot: "bg-white/25", text: "text-muted" },
  online: { label: "Online", dot: "bg-green-500", text: "text-green-400" },
  warning: { label: "Warning", dot: "bg-amber-400", text: "text-amber-300" },
  error: { label: "Error", dot: "bg-red-500", text: "text-red-400" },
  offline: { label: "Offline", dot: "bg-red-500", text: "text-red-400" },
};

function HealthCard({ service, query, onClick }: { service: Service; query: UseQueryResult<ServiceHealth>; onClick: () => void }) {
  const meta = KINDS[service.kind];
  const data = query.data;
  const issues = data?.issues ?? [];
  const status: Status = query.isError ? "offline" : !data ? "checking" : !data.healthy || issues.some((i) => i.level === "error") ? "error" : issues.length > 0 ? "warning" : "online";
  const st = STATUS[status];
  const stats = data?.summary?.split(" · ").filter(Boolean) ?? [];
  const shown = issues.slice(0, 2);
  const more = issues.length - shown.length;

  return (
    <button type="button" onClick={onClick} className="card p-3.5 text-left press min-w-0 w-full">
      {/* Identity + status */}
      <div className="flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-xl shrink-0" style={{ background: `color-mix(in srgb, ${meta.hex} 18%, transparent)`, color: meta.hex }}>
          <meta.icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold truncate">{service.name}</div>
          <div className="text-xs text-muted truncate">{meta.subtitle}</div>
        </div>
        <div className={cx("flex items-center gap-1.5 text-xs font-medium shrink-0", st.text)}>
          {status === "checking" ? <Spinner className="size-3" /> : <span className={cx("size-2 rounded-full", st.dot)} />}
          {st.label}
        </div>
        <ChevronRight className="size-4 text-muted shrink-0 -mr-1" />
      </div>

      {/* Version + live stats */}
      {(data || query.isError) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {data?.version && <Badge>v{data.version}</Badge>}
          {data?.update && (
            <Badge color="accent" filled>
              <ArrowUpCircle className="size-3 mr-1 inline" />
              {data.update.version ? `Update ${data.update.version}` : "Update available"}
            </Badge>
          )}
          {stats.map((part) => (
            <span key={part} className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-text/85 whitespace-nowrap">
              {part}
            </span>
          ))}
        </div>
      )}

      {/* Problems */}
      {query.isError ? (
        <IssueLine level="error" message={errorMessage(query.error)} />
      ) : (
        shown.length > 0 && (
          <div className="mt-2.5 flex flex-col gap-1">
            {shown.map((i, n) => (
              <IssueLine key={n} level={i.level} message={i.message} />
            ))}
            {more > 0 && <div className="pl-5 text-[11px] text-muted">+{more} more</div>}
          </div>
        )
      )}
    </button>
  );
}

function IssueLine({ level, message }: { level: "error" | "warning"; message: string }) {
  const Icon = level === "error" ? XCircle : AlertTriangle;
  return (
    <div className={cx("mt-2.5 first:mt-0 flex items-start gap-1.5 text-xs leading-4", level === "error" ? "text-red-400" : "text-amber-300")}>
      <Icon className="size-3.5 shrink-0 mt-px" />
      <span className="line-clamp-2">{message}</span>
    </div>
  );
}
