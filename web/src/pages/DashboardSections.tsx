import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowDownCircle, Clapperboard, PlayCircle, Inbox, BarChart3, Film, Tv, PlaySquare, HardDrive, Trophy } from "lucide-react";
import { Section, Card, Spinner, ErrorBox, cx } from "@/components/ui";
import { useServices } from "@/lib/services";
import { errorMessage } from "@/lib/api";
import { speed, bytes, startOfDay, addDays } from "@/lib/format";
import * as qb from "@/services/qbittorrent/api";
import * as nzb from "@/services/nzbget/api";
import * as plex from "@/services/plex/api";
import * as jellyfin from "@/services/jellyfin/api";
import * as radarr from "@/services/radarr/api";
import * as sonarr from "@/services/sonarr/api";
import { useMovieReleases, groupByDay } from "@/lib/releases";
import { ReleaseDayList } from "@/components/ReleaseCalendar";
import { DiscoverSection } from "./DiscoverSection";
import { QBTorrentRow } from "@/services/qbittorrent/QBittorrentView";
import { NZBGroupRow } from "@/services/nzbget/NZBGetView";
import { PlexSessionRow } from "@/services/plex/PlexView";
import { JellyfinSessionRow } from "@/services/jellyfin/JellyfinView";

/** The service-specific parts of the Home tab. Each section only renders when its service is configured. */
export function DashboardSections() {
  const services = useServices();
  return (
    <>
      {(services.has("qbittorrent") || services.has("nzbget")) && <DownloadsSection />}
      {(services.has("plex") || services.has("jellyfin")) && <NowPlayingSection />}
      {services.has("seerr") && <DiscoverSection />}
      {(services.has("radarr") || services.has("seerr")) && <MovieReleasesSection />}
      {(services.has("radarr") || services.has("sonarr")) && <LibraryStatsSection />}
    </>
  );
}

function Header({ icon, title, to }: { icon: ReactNode; title: string; to: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center justify-between mb-2 px-0.5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <span className="text-muted [&>svg]:size-4">{icon}</span>
        {title}
      </h2>
      <button type="button" onClick={() => navigate(to)} className="text-sm text-accent press">
        See all
      </button>
    </div>
  );
}

function Body({ loading, error, empty, emptyText, children }: { loading: boolean; error: unknown; empty: boolean; emptyText: string; children: ReactNode }) {
  if (loading) return <div className="flex justify-center py-6"><Spinner /></div>;
  if (error) return <ErrorBox error={error} compact />;
  if (empty) return <div className="py-5 text-center text-sm text-muted">{emptyText}</div>;
  return <>{children}</>;
}

// ------------------------------------------------------------------ Downloads

function DownloadsSection() {
  const services = useServices();
  const navigate = useNavigate();
  const qbit = services.first("qbittorrent");
  const nzbget = services.first("nzbget");

  const torrents = useQuery({
    queryKey: ["qbittorrent", qbit?.id, "torrents", "dash"],
    queryFn: () => qb.getTorrents(qbit!.id),
    enabled: !!qbit,
    refetchInterval: 5000,
  });
  const transfer = useQuery({
    queryKey: ["qbittorrent", qbit?.id, "transfer"],
    queryFn: () => qb.getTransferInfo(qbit!.id),
    enabled: !!qbit,
    refetchInterval: 5000,
  });
  const groups = useQuery({
    queryKey: ["nzbget", nzbget?.id, "groups", "dash"],
    queryFn: () => nzb.listGroups(nzbget!.id),
    enabled: !!nzbget,
    refetchInterval: 5000,
  });
  const status = useQuery({
    queryKey: ["nzbget", nzbget?.id, "status"],
    queryFn: () => nzb.getStatus(nzbget!.id),
    enabled: !!nzbget,
    refetchInterval: 5000,
  });

  const active = useMemo(
    () => (torrents.data ?? []).filter((t) => t.dlspeed > 0 || t.upspeed > 0 || t.state === "downloading" || t.state === "metaDL").sort((a, b) => b.dlspeed - a.dlspeed),
    [torrents.data],
  );
  const nzbActive = groups.data ?? [];
  const loading = (!!qbit && torrents.isLoading) || (!!nzbget && groups.isLoading);
  const error = (!!qbit && torrents.error) || (!!nzbget && groups.error);
  const extra = Math.max(0, active.length - 5) + Math.max(0, nzbActive.length - 5);

  return (
    <Section>
      <Header icon={<ArrowDownCircle />} title="Downloads" to={qbit ? "/downloads/torrents" : "/downloads/usenet"} />
      <Card className="px-3 py-2">
        {(transfer.data || status.data) && (
          <div className="flex items-center gap-4 px-3 py-1 text-xs font-medium text-muted">
            {transfer.data && (
              <>
                <span className="flex items-center gap-1"><ArrowDown className="size-3.5" />{speed(transfer.data.dl_info_speed)}</span>
                <span className="flex items-center gap-1"><ArrowUp className="size-3.5" />{speed(transfer.data.up_info_speed)}</span>
              </>
            )}
            {status.data && (
              <span className="flex items-center gap-1">
                <Inbox className="size-3.5" />
                {speed(status.data.DownloadRate)}
                {status.data.DownloadPaused && <span className="text-amber-400">· paused</span>}
              </span>
            )}
          </div>
        )}
        <Body loading={loading && active.length === 0 && nzbActive.length === 0} error={active.length || nzbActive.length ? null : error} empty={active.length === 0 && nzbActive.length === 0} emptyText="Nothing downloading">
          <div className="-mx-3">
            {active.slice(0, 5).map((t) => (
              <div key={t.hash} className="px-3">
                <QBTorrentRow torrent={t} serviceId={qbit!.id} onClick={() => navigate(`/downloads/torrents/torrent/${t.hash}`)} />
              </div>
            ))}
            {nzbActive.slice(0, 5).map((g) => (
              <div key={g.NZBID} className="px-3">
                <NZBGroupRow group={g} serviceId={nzbget!.id} onClick={() => navigate(`/downloads/usenet/nzb/${g.NZBID}`)} />
              </div>
            ))}
          </div>
          {extra > 0 && <div className="pt-2 text-xs text-muted">+{extra} more</div>}
        </Body>
      </Card>
    </Section>
  );
}

// ------------------------------------------------------------------ Now playing

/** Streams from Plex and/or Jellyfin, whichever are configured. */
function NowPlayingSection() {
  const services = useServices();
  const plexServer = services.first("plex");
  const jellyfinServer = services.first("jellyfin");
  const plexSessions = useQuery({
    queryKey: ["plex", plexServer?.id, "sessions"],
    queryFn: () => plex.getSessions(plexServer!.id),
    enabled: !!plexServer,
    refetchInterval: 8000,
  });
  const jellyfinSessions = useQuery({
    queryKey: ["jellyfin", jellyfinServer?.id, "sessions"],
    queryFn: () => jellyfin.getSessions(jellyfinServer!.id),
    enabled: !!jellyfinServer,
    refetchInterval: 8000,
  });
  // A failed refetch keeps the last data in react-query, so a server that went down would keep showing "Playing".
  // While a server's query is in error, its rows are dropped and its error shows inline; the other server's stay.
  const plexList = plexSessions.isError ? [] : plexSessions.data ?? [];
  const jellyfinList = jellyfinSessions.isError ? [] : jellyfinSessions.data ?? [];
  const both = !!plexServer && !!jellyfinServer;
  const errors = [
    plexSessions.isError && { name: "Plex", error: plexSessions.error },
    jellyfinSessions.isError && { name: "Jellyfin", error: jellyfinSessions.error },
  ].filter((e): e is { name: string; error: Error } => !!e);
  const empty = plexList.length === 0 && jellyfinList.length === 0 && errors.length === 0;
  const loading = plexSessions.isLoading || jellyfinSessions.isLoading;
  return (
    <Section>
      <Header icon={<PlayCircle />} title="Now Playing" to={plexServer ? "/services/plex/streams" : "/services/jellyfin"} />
      <Card className="px-3 py-1">
        <Body loading={loading && empty} error={null} empty={empty} emptyText="Nothing playing">
          {errors.map((e) => (
            <ErrorBox key={e.name} error={both ? new Error(`${e.name}: ${errorMessage(e.error)}`) : e.error} compact />
          ))}
          <div className="-mx-3">
            {plexList.map((s, i) => (
              <div key={`plex-${s.Session?.id ?? s.ratingKey ?? i}`} className="px-3">
                <PlexSessionRow session={s} serviceId={plexServer!.id} />
              </div>
            ))}
            {jellyfinList.map((s) => (
              <div key={`jellyfin-${s.Id}`} className="px-3">
                <JellyfinSessionRow session={s} serviceId={jellyfinServer!.id} />
              </div>
            ))}
          </div>
        </Body>
      </Card>
    </Section>
  );
}

// ------------------------------------------------------------------ Movie releases

const DASH_RELEASE_DAYS = 60;
const DASH_RELEASE_LIMIT = 8;

function MovieReleasesSection() {
  const navigate = useNavigate();
  const start = useMemo(() => startOfDay(new Date()), []);
  const end = useMemo(() => addDays(start, DASH_RELEASE_DAYS), [start]);
  const { releases, loading, error } = useMovieReleases(start, end);
  const days = useMemo(() => groupByDay(releases.slice(0, DASH_RELEASE_LIMIT)), [releases]);
  const more = releases.length - DASH_RELEASE_LIMIT;

  return (
    <Section>
      <Header icon={<Clapperboard />} title="Movie Releases" to="/calendar" />
      <Card className="px-3 py-1">
        <Body loading={loading && days.length === 0} error={error} empty={days.length === 0} emptyText={`No cinema, digital or physical releases in the next ${DASH_RELEASE_DAYS} days`}>
          <ReleaseDayList days={days} onOpen={(r) => navigate(r.to)} />
          {more > 0 && (
            <button type="button" onClick={() => navigate("/calendar")} className="w-full py-2 text-center text-xs text-accent press">
              +{more} more in the next {DASH_RELEASE_DAYS} days
            </button>
          )}
        </Body>
      </Card>
    </Section>
  );
}

// ------------------------------------------------------------------ Library statistics

function LibraryStatsSection() {
  const services = useServices();
  const radarrSvc = services.first("radarr");
  const sonarrSvc = services.first("sonarr");
  const movies = useQuery({
    queryKey: ["radarr", radarrSvc?.id, "movies"],
    queryFn: () => radarr.getMovies(radarrSvc!.id),
    enabled: !!radarrSvc,
    staleTime: 60_000,
  });
  const series = useQuery({
    queryKey: ["sonarr", sonarrSvc?.id, "series"],
    queryFn: () => sonarr.getSeries(sonarrSvc!.id),
    enabled: !!sonarrSvc,
    staleTime: 60_000,
  });

  const stats = useMemo(() => {
    const m = movies.data ?? [];
    const s = series.data ?? [];
    const released = m.filter((x) => x.hasFile || x.isAvailable !== false);
    const moviesDone = m.filter((x) => x.hasFile).length;
    const showsDone = s.filter((x) => (x.statistics?.episodeCount ?? 0) > 0 && (x.statistics?.episodeFileCount ?? 0) >= (x.statistics?.episodeCount ?? 0)).length;
    const episodesDone = s.reduce((n, x) => n + (x.statistics?.episodeFileCount ?? 0), 0);
    const episodesTotal = s.reduce((n, x) => n + (x.statistics?.episodeCount ?? 0), 0);
    const storage = m.reduce((n, x) => n + (x.sizeOnDisk ?? 0), 0) + s.reduce((n, x) => n + (x.statistics?.sizeOnDisk ?? 0), 0);
    const genres = new Map<string, number>();
    for (const g of [...m, ...s].flatMap((x) => x.genres ?? [])) genres.set(g, (genres.get(g) ?? 0) + 1);
    const topGenres = [...genres.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return { movies: m.length, shows: s.length, released: released.length, moviesDone, showsDone, episodesDone, episodesTotal, storage, topGenres };
  }, [movies.data, series.data]);

  const loading = (radarrSvc && movies.isLoading) || (sonarrSvc && series.isLoading);
  const error = movies.error ?? series.error;

  return (
    <Section>
      <Header icon={<BarChart3 />} title="Library Statistics" to="/library" />
      <Body loading={!!loading} error={error} empty={false} emptyText="">
        <div className="flex flex-col gap-3">
          <Card className="p-4">
            <div className="text-base font-semibold">Overview</div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {radarrSvc && <Stat icon={<Film />} label="Movies" value={stats.movies} />}
              {sonarrSvc && <Stat icon={<Tv />} label="TV Shows" value={stats.shows} />}
              {sonarrSvc && <Stat icon={<PlaySquare />} label="Episodes" value={stats.episodesDone} />}
              <Stat icon={<HardDrive />} label="Storage" value={bytes(stats.storage)} />
            </div>
          </Card>

          <Card className="p-4">
            <div className="text-base font-semibold">Completeness</div>
            <div className="mt-3 flex flex-col gap-4">
              {radarrSvc && <Completeness icon={<Film />} label="Movies" done={stats.moviesDone} total={stats.released} color="radarr" note={`${stats.moviesDone} of ${stats.released} complete`} />}
              {sonarrSvc && (
                <Completeness
                  icon={<Tv />}
                  label="TV Shows"
                  done={stats.showsDone}
                  total={stats.shows}
                  color="sonarr"
                  note={`${stats.showsDone} of ${stats.shows} complete`}
                  sub={`${stats.episodesDone} of ${stats.episodesTotal} episodes`}
                />
              )}
            </div>
          </Card>

          {stats.topGenres.length > 0 && (
            <Card className="p-4">
              <div className="text-base font-semibold">Top {radarrSvc && sonarrSvc ? "Movie / TV" : radarrSvc ? "Movie" : "TV"} Genres</div>
              <div className="mt-3 flex flex-col gap-3">
                {stats.topGenres.map(([genre, count]) => (
                  <div key={genre}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{genre}</span>
                      <span className="tabular-nums text-muted">{count}</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full rounded-full bg-seerr" style={{ width: `${Math.max(4, (count / stats.topGenres[0][1]) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </Body>
    </Section>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <span className="mt-0.5 text-muted [&>svg]:size-5">{icon}</span>
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        <div className="text-sm text-muted tabular-nums truncate">{value}</div>
      </div>
    </div>
  );
}

function Completeness({ icon, label, done, total, color, note, sub }: { icon: ReactNode; label: string; done: number; total: number; color: string; note: string; sub?: string }) {
  const pct = total > 0 ? done / total : 0;
  const full = total > 0 && done >= total;
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-medium [&>svg]:size-4 [&>svg]:text-muted">
          {icon}
          {label}
        </span>
        <span className={cx("flex items-center gap-1 text-sm font-semibold tabular-nums", full && "text-yellow-300")}>
          {full && <Trophy className="size-4" />}
          {(pct * 100).toFixed(1)}%
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-white/10 overflow-hidden">
        <div className="h-full rounded-full transition-[width]" style={{ width: `${pct * 100}%`, background: full ? "#facc15" : `var(--color-${color})` }} />
      </div>
      <div className="mt-1.5 text-xs text-muted">{note}</div>
      {sub && <div className="text-xs text-muted/70">{sub}</div>}
    </div>
  );
}
