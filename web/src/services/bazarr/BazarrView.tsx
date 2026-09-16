import { useMemo, useState } from "react";
import { Routes, Route, useNavigate, useParams } from "react-router-dom";
import { useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Captions, ChevronDown, ChevronRight, MoreHorizontal, Search, RefreshCw, Film, Tv } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { relative, shortDateTime, toDate } from "@/lib/format";
import {
  Page,
  Section,
  List,
  Row,
  DetailRow,
  Badge,
  Button,
  IconButton,
  Chips,
  Segmented,
  SearchInput,
  Loading,
  ErrorBox,
  Empty,
  Poster,
  Spinner,
  LoadMore,
  Confirm,
  ActionSheet,
  useAction,
  useToast,
  cx,
  type MenuItem,
} from "@/components/ui";
import * as api from "./api";
import { historyAction, subtitleLabel, type BazarrEpisode, type BazarrHistoryKind, type BazarrMovie, type BazarrSubtitle } from "./types";

type Tab = "wanted" | "series" | "movies" | "history" | "system";

interface Props {
  service: Service;
  basePath: string;
}

export default function BazarrView({ service, basePath }: Props) {
  return (
    <Routes>
      <Route index element={<BazarrHome service={service} />} />
      <Route path="series/:id" element={<SeriesDetail service={service} basePath={basePath} />} />
      <Route path="movie/:id" element={<MovieDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

function BackButton({ to }: { to: string }) {
  const navigate = useNavigate();
  return (
    <IconButton label="Back" onClick={() => navigate(to)}>
      <ArrowLeft className="size-4" />
    </IconButton>
  );
}

function BazarrHome({ service }: { service: Service }) {
  const [tab, setTab] = useState<Tab>("wanted");
  const qc = useQueryClient();
  return (
    <Page
      title={
        <div className="flex items-center gap-2">
          <BackButton to="/services" />
          <h1 className="text-2xl font-bold tracking-tight truncate">{service.name}</h1>
        </div>
      }
      right={
        <IconButton label="Refresh" onClick={() => qc.invalidateQueries({ queryKey: ["bazarr", service.id] })}>
          <RefreshCw className="size-4" />
        </IconButton>
      }
    >
      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { value: "wanted", label: "Wanted" },
          { value: "series", label: "Series" },
          { value: "movies", label: "Movies" },
          { value: "history", label: "History" },
          { value: "system", label: "System" },
        ]}
      />
      {tab === "wanted" && <WantedTab service={service} />}
      {tab === "series" && <SeriesTab service={service} />}
      {tab === "movies" && <MoviesTab service={service} />}
      {tab === "history" && <HistoryTab service={service} />}
      {tab === "system" && <SystemTab service={service} />}
    </Page>
  );
}

// ---------------------------------------------------------------- Wanted

function MissingBadges({ subs }: { subs?: BazarrSubtitle[] }) {
  if (!subs?.length) return null;
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {subs.map((s, i) => (
        <Badge key={i} color="bazarr">
          {subtitleLabel(s)}
        </Badge>
      ))}
    </div>
  );
}

function SearchButton({ onClick }: { onClick: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const run = useAction();
  return (
    <Button
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        await run(onClick, "Search started");
        setBusy(false);
      }}
    >
      <Search className="size-3.5" /> Search
    </Button>
  );
}

function WantedTab({ service }: { service: Service }) {
  const PAGE = 50;
  const run = useAction();
  const [busyAll, setBusyAll] = useState(false);

  const eps = useInfiniteQuery({
    queryKey: ["bazarr", service.id, "wanted", "episodes"],
    queryFn: ({ pageParam }) => api.getWantedEpisodes(service.id, { start: pageParam, length: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + (p.data?.length ?? 0), 0);
      const total = typeof last.total === "number" ? last.total : loaded;
      return (last.data?.length ?? 0) === PAGE && loaded < total ? loaded : undefined;
    },
  });
  const movies = useInfiniteQuery({
    queryKey: ["bazarr", service.id, "wanted", "movies"],
    queryFn: ({ pageParam }) => api.getWantedMovies(service.id, { start: pageParam, length: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + (p.data?.length ?? 0), 0);
      const total = typeof last.total === "number" ? last.total : loaded;
      return (last.data?.length ?? 0) === PAGE && loaded < total ? loaded : undefined;
    },
  });

  const epItems = eps.data?.pages.flatMap((p) => p.data ?? []) ?? [];
  const movieItems = movies.data?.pages.flatMap((p) => p.data ?? []) ?? [];
  const epTotal = eps.data?.pages[0]?.total ?? epItems.length;
  const movieTotal = movies.data?.pages[0]?.total ?? movieItems.length;

  return (
    <>
      <div className="mt-3">
        <Button
          size="lg"
          variant="primary"
          color="bazarr"
          loading={busyAll}
          onClick={async () => {
            setBusyAll(true);
            await run(async () => {
              await Promise.all([api.searchWantedEpisodes(service.id), api.searchWantedMovies(service.id)]);
            }, "Searching all wanted subtitles");
            setBusyAll(false);
          }}
        >
          <Search className="size-4" /> Search all wanted
        </Button>
      </div>

      <Section title={<span className="flex items-center gap-2"><Tv className="size-4 text-muted" /> Episodes {eps.data && <Badge>{epTotal}</Badge>}</span>}>
        {eps.isLoading ? (
          <Loading />
        ) : eps.isError ? (
          <ErrorBox error={eps.error} retry={() => eps.refetch()} compact />
        ) : epItems.length === 0 ? (
          <Empty icon={<Captions />} title="No wanted episode subtitles" />
        ) : (
          <>
            <List>
              {epItems.map((e) => (
                <Row key={e.sonarrEpisodeId}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{e.seriesTitle}</div>
                      <div className="text-xs text-muted truncate">
                        {e.episode_number} · {e.episodeTitle}
                      </div>
                      <MissingBadges subs={e.missing_subtitles} />
                    </div>
                    <SearchButton onClick={() => api.searchEpisode(service.id, e.sonarrSeriesId, e.sonarrEpisodeId)} />
                  </div>
                </Row>
              ))}
            </List>
            <LoadMore onReach={() => eps.fetchNextPage()} loading={eps.isFetchingNextPage} hasMore={!!eps.hasNextPage} />
          </>
        )}
      </Section>

      <Section title={<span className="flex items-center gap-2"><Film className="size-4 text-muted" /> Movies {movies.data && <Badge>{movieTotal}</Badge>}</span>}>
        {movies.isLoading ? (
          <Loading />
        ) : movies.isError ? (
          <ErrorBox error={movies.error} retry={() => movies.refetch()} compact />
        ) : movieItems.length === 0 ? (
          <Empty icon={<Captions />} title="No wanted movie subtitles" />
        ) : (
          <>
            <List>
              {movieItems.map((m) => (
                <Row key={m.radarrId}>
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{m.title}</div>
                      <MissingBadges subs={m.missing_subtitles} />
                    </div>
                    <SearchButton onClick={() => api.searchMovie(service.id, m.radarrId)} />
                  </div>
                </Row>
              ))}
            </List>
            <LoadMore onReach={() => movies.fetchNextPage()} loading={movies.isFetchingNextPage} hasMore={!!movies.hasNextPage} />
          </>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------- Series

function SeriesTab({ service }: { service: Service }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["bazarr", service.id, "series"],
    queryFn: () => api.getSeries(service.id, { start: 0, length: 5000 }),
  });
  const items = useMemo(() => {
    const list = q.data?.data ?? [];
    const f = filter.trim().toLowerCase();
    return (f ? list.filter((s) => s.title.toLowerCase().includes(f)) : list).slice().sort((a, b) => a.title.localeCompare(b.title));
  }, [q.data, filter]);

  return (
    <>
      <div className="mt-3">
        <SearchInput value={filter} onChange={setFilter} placeholder="Filter series" />
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty icon={<Tv />} title="No series" />
      ) : (
        <List className="mt-3">
          {items.map((s) => (
            <Row key={s.sonarrSeriesId} chevron onClick={() => navigate(`series/${s.sonarrSeriesId}`)}>
              <MediaRow poster={api.posterUrl(service.id, s.poster)} title={s.title} year={s.year} missing={s.episodeMissingCount} monitored={s.monitored} />
            </Row>
          ))}
        </List>
      )}
    </>
  );
}

function MediaRow({ poster, title, year, missing, monitored }: { poster?: string; title: string; year?: string | number; missing?: number; monitored?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Poster src={poster} className="w-10" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium truncate">{title}</div>
        <div className="text-xs text-muted">{year || ""}</div>
      </div>
      <div className="flex flex-col items-end gap-1">
        {missing ? <Badge color="radarr">missing {missing}</Badge> : null}
        {monitored === false && <Badge>Unmonitored</Badge>}
      </div>
    </div>
  );
}

function SubtitleBadges({ subs, missing }: { subs?: BazarrSubtitle[]; missing?: BazarrSubtitle[] }) {
  const have = (subs ?? []).filter((s) => s.path || s.code2);
  if (!have.length && !missing?.length) return <span className="text-xs text-muted">No subtitles</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {have.map((s, i) => (
        <Badge key={`h${i}`} color="nzbget">
          {subtitleLabel(s)}
        </Badge>
      ))}
      {(missing ?? []).map((s, i) => (
        <Badge key={`m${i}`} color="bazarr">
          {subtitleLabel(s)}
        </Badge>
      ))}
    </div>
  );
}

function useSubtitleMenu(service: Service) {
  const run = useAction();
  const qc = useQueryClient();
  const [menu, setMenu] = useState<{ title: string; items: MenuItem[] } | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; action: () => Promise<void> } | null>(null);

  const openEpisode = (ep: BazarrEpisode) => {
    const items: MenuItem[] = [
      {
        label: "Search subtitles",
        icon: <Search />,
        onClick: () => run(() => api.searchEpisode(service.id, ep.sonarrSeriesId, ep.sonarrEpisodeId), "Search started"),
      },
    ];
    for (const s of ep.subtitles ?? []) {
      if (!s.path) continue;
      items.push({
        label: `Delete ${subtitleLabel(s)} subtitle`,
        danger: true,
        onClick: () =>
          setConfirm({
            title: `Delete ${subtitleLabel(s)} subtitle?`,
            action: async () => {
              await run(
                () =>
                  api.deleteEpisodeSubtitle(service.id, {
                    seriesId: ep.sonarrSeriesId,
                    episodeId: ep.sonarrEpisodeId,
                    language: s.code2 ?? "",
                    path: s.path ?? "",
                    forced: !!s.forced,
                    hi: !!s.hi,
                  }),
                "Subtitle deleted",
              );
              qc.invalidateQueries({ queryKey: ["bazarr", service.id] });
            },
          }),
      });
    }
    setMenu({ title: `S${ep.season}E${ep.episode} · ${ep.title ?? ""}`, items });
  };

  const openMovie = (m: BazarrMovie) => {
    const items: MenuItem[] = [
      { label: "Search subtitles", icon: <Search />, onClick: () => run(() => api.searchMovie(service.id, m.radarrId), "Search started") },
    ];
    for (const s of m.subtitles ?? []) {
      if (!s.path) continue;
      items.push({
        label: `Delete ${subtitleLabel(s)} subtitle`,
        danger: true,
        onClick: () =>
          setConfirm({
            title: `Delete ${subtitleLabel(s)} subtitle?`,
            action: async () => {
              await run(
                () =>
                  api.deleteMovieSubtitle(service.id, {
                    radarrId: m.radarrId,
                    language: s.code2 ?? "",
                    path: s.path ?? "",
                    forced: !!s.forced,
                    hi: !!s.hi,
                  }),
                "Subtitle deleted",
              );
              qc.invalidateQueries({ queryKey: ["bazarr", service.id] });
            },
          }),
      });
    }
    setMenu({ title: m.title, items });
  };

  const overlay = (
    <>
      <ActionSheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title} items={menu?.items ?? []} />
      <Confirm
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.title ?? ""}
        description="The subtitle file will be removed from disk."
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          await confirm?.action();
        }}
      />
    </>
  );
  return { openEpisode, openMovie, overlay };
}

function SeriesDetail({ service, basePath }: Props) {
  const { id } = useParams();
  const seriesId = Number(id);
  const series = useQuery({ queryKey: ["bazarr", service.id, "series", seriesId], queryFn: () => api.getSeriesOne(service.id, seriesId) });
  const eps = useQuery({ queryKey: ["bazarr", service.id, "episodes", seriesId], queryFn: () => api.getEpisodes(service.id, seriesId) });
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const menu = useSubtitleMenu(service);

  const seasons = useMemo(() => {
    const map = new Map<number, BazarrEpisode[]>();
    for (const e of eps.data ?? []) {
      if (!map.has(e.season)) map.set(e.season, []);
      map.get(e.season)!.push(e);
    }
    return [...map.entries()].sort((a, b) => b[0] - a[0]).map(([season, list]) => [season, list.sort((a, b) => b.episode - a.episode)] as const);
  }, [eps.data]);

  const s = series.data;
  return (
    <Page
      title={
        <div className="flex items-center gap-2">
          <BackButton to={basePath} />
          <h1 className="text-xl font-bold tracking-tight truncate">{s?.title ?? "Series"}</h1>
        </div>
      }
    >
      {s && (
        <div className="flex gap-3 mt-2">
          <Poster src={api.posterUrl(service.id, s.poster)} className="w-20" />
          <div className="min-w-0 flex-1 text-sm">
            <div className="text-muted">{s.year}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {s.episodeMissingCount ? <Badge color="radarr">missing {s.episodeMissingCount}</Badge> : <Badge color="nzbget">All subtitles present</Badge>}
              {s.seriesType && <Badge>{s.seriesType}</Badge>}
              {s.monitored === false && <Badge>Unmonitored</Badge>}
            </div>
            {s.audio_language?.length ? <div className="mt-2 text-xs text-muted">Audio: {s.audio_language.map((a) => a.name).join(", ")}</div> : null}
          </div>
        </div>
      )}
      {eps.isLoading ? (
        <Loading />
      ) : eps.isError ? (
        <ErrorBox error={eps.error} retry={() => eps.refetch()} />
      ) : seasons.length === 0 ? (
        <Empty icon={<Tv />} title="No episodes" />
      ) : (
        seasons.map(([season, list]) => {
          const missing = list.reduce((n, e) => n + (e.missing_subtitles?.length ?? 0), 0);
          const isOpen = open[season] ?? season === seasons[0][0];
          return (
            <Section key={season} className="mt-4">
              <button type="button" className="flex w-full items-center gap-2 py-1 text-left" onClick={() => setOpen((o) => ({ ...o, [season]: !isOpen }))}>
                {isOpen ? <ChevronDown className="size-4 text-muted" /> : <ChevronRight className="size-4 text-muted" />}
                <span className="font-semibold flex-1">{season === 0 ? "Specials" : `Season ${season}`}</span>
                <span className="text-xs text-muted">{list.length} eps</span>
                {missing > 0 && <Badge color="radarr">missing {missing}</Badge>}
              </button>
              {isOpen && (
                <List className="mt-1">
                  {list.map((e) => (
                    <Row key={e.sonarrEpisodeId} onClick={() => menu.openEpisode(e)}>
                      <div className="flex items-center gap-3">
                        <div className="w-9 shrink-0 text-xs font-mono text-muted">{String(e.episode).padStart(2, "0")}</div>
                        <div className="min-w-0 flex-1">
                          <div className={cx("text-sm truncate", e.monitored === false && "text-muted")}>{e.title || `Episode ${e.episode}`}</div>
                          <div className="mt-1">
                            <SubtitleBadges subs={e.subtitles} missing={e.missing_subtitles} />
                          </div>
                        </div>
                        <MoreHorizontal className="size-4 text-muted shrink-0" />
                      </div>
                    </Row>
                  ))}
                </List>
              )}
            </Section>
          );
        })
      )}
      {menu.overlay}
    </Page>
  );
}

// ---------------------------------------------------------------- Movies

function MoviesTab({ service }: { service: Service }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("");
  const q = useQuery({
    queryKey: ["bazarr", service.id, "movies"],
    queryFn: () => api.getMovies(service.id, { start: 0, length: 5000 }),
  });
  const items = useMemo(() => {
    const list = q.data?.data ?? [];
    const f = filter.trim().toLowerCase();
    return (f ? list.filter((m) => m.title.toLowerCase().includes(f)) : list).slice().sort((a, b) => a.title.localeCompare(b.title));
  }, [q.data, filter]);

  return (
    <>
      <div className="mt-3">
        <SearchInput value={filter} onChange={setFilter} placeholder="Filter movies" />
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty icon={<Film />} title="No movies" />
      ) : (
        <List className="mt-3">
          {items.map((m) => (
            <Row key={m.radarrId} chevron onClick={() => navigate(`movie/${m.radarrId}`)}>
              <MediaRow poster={api.posterUrl(service.id, m.poster)} title={m.title} year={m.year} missing={m.missing_subtitles?.length} monitored={m.monitored} />
            </Row>
          ))}
        </List>
      )}
    </>
  );
}

function MovieDetail({ service, basePath }: Props) {
  const { id } = useParams();
  const radarrId = Number(id);
  const q = useQuery({ queryKey: ["bazarr", service.id, "movie", radarrId], queryFn: () => api.getMovie(service.id, radarrId) });
  const run = useAction();
  const menu = useSubtitleMenu(service);
  const m = q.data;

  return (
    <Page
      title={
        <div className="flex items-center gap-2">
          <BackButton to={basePath} />
          <h1 className="text-xl font-bold tracking-tight truncate">{m?.title ?? "Movie"}</h1>
        </div>
      }
      right={
        m && (
          <IconButton label="Actions" onClick={() => menu.openMovie(m)}>
            <MoreHorizontal className="size-4" />
          </IconButton>
        )
      }
    >
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : !m ? (
        <Empty icon={<Film />} title="Movie not found" />
      ) : (
        <>
          <div className="flex gap-3 mt-2">
            <Poster src={api.posterUrl(service.id, m.poster)} className="w-24" />
            <div className="min-w-0 flex-1 text-sm">
              <div className="text-muted">{m.year}</div>
              <div className="mt-2">
                <SubtitleBadges subs={m.subtitles} missing={m.missing_subtitles} />
              </div>
              {m.audio_language?.length ? <div className="mt-2 text-xs text-muted">Audio: {m.audio_language.map((a) => a.name).join(", ")}</div> : null}
              {m.monitored === false && <Badge className="mt-2">Unmonitored</Badge>}
            </div>
          </div>
          <div className="mt-4">
            <Button size="lg" variant="primary" color="bazarr" onClick={() => run(() => api.searchMovie(service.id, m.radarrId), "Search started")}>
              <Search className="size-4" /> Search subtitles
            </Button>
          </div>
          <Section title="Subtitles">
            <List>
              {(m.subtitles ?? []).filter((s) => s.path).length === 0 && <div className="px-3 py-4 text-sm text-muted">No subtitle files</div>}
              {(m.subtitles ?? [])
                .filter((s) => s.path)
                .map((s, i) => (
                  <Row key={i}>
                    <div className="flex items-center gap-2">
                      <Badge color="nzbget">{subtitleLabel(s)}</Badge>
                      <span className="text-xs text-muted truncate flex-1">{s.path}</span>
                    </div>
                  </Row>
                ))}
            </List>
          </Section>
          <Section title="Details">
            <List>
              <DetailRow label="Path" value={m.path} />
              <DetailRow label="Scene name" value={m.sceneName ?? "—"} />
              <DetailRow label="IMDb" value={m.imdbId} />
              <DetailRow label="TMDb" value={m.tmdbId} />
              <DetailRow label="Tags" value={m.tags?.join(", ") || "—"} />
            </List>
          </Section>
        </>
      )}
      {menu.overlay}
    </Page>
  );
}

// ---------------------------------------------------------------- History

function HistoryTab({ service }: { service: Service }) {
  const PAGE = 50;
  const [kind, setKind] = useState<BazarrHistoryKind>("episodes");
  const q = useInfiniteQuery({
    queryKey: ["bazarr", service.id, "history", kind],
    queryFn: ({ pageParam }) => api.getHistory(service.id, kind, { start: pageParam, length: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + (p.data?.length ?? 0), 0);
      const total = typeof last.total === "number" ? last.total : loaded;
      return (last.data?.length ?? 0) === PAGE && loaded < total ? loaded : undefined;
    },
  });
  const items = q.data?.pages.flatMap((p) => p.data ?? []) ?? [];

  return (
    <>
      <div className="mt-3">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: "episodes", label: "Episodes" },
            { value: "movies", label: "Movies" },
          ]}
        />
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty icon={<Captions />} title="No history" />
      ) : (
        <>
          <List className="mt-3">
            {items.map((h, i) => {
              const a = historyAction(h.action);
              const title = h.seriesTitle ?? h.title ?? "—";
              const sub = [h.episode_number, h.episodeTitle].filter(Boolean).join(" · ");
              const when = toDate(h.parsed_timestamp) ? relative(h.parsed_timestamp) : h.timestamp;
              return (
                <Row key={h.id ?? i}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{title}</div>
                      {sub && <div className="text-xs text-muted truncate">{sub}</div>}
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
                        <Badge color={a.color}>{a.label}</Badge>
                        {h.language && <Badge>{subtitleLabel(h.language)}</Badge>}
                        {h.provider && <span>{h.provider}</span>}
                        {h.score !== undefined && h.score !== null && h.score !== "" && <span>· score {h.score}</span>}
                      </div>
                      {h.description && <div className="mt-1 text-[11px] text-muted line-clamp-2">{h.description}</div>}
                    </div>
                    <div className="text-[11px] text-muted shrink-0 whitespace-nowrap" title={h.parsed_timestamp}>
                      {when}
                    </div>
                  </div>
                </Row>
              );
            })}
          </List>
          <LoadMore onReach={() => q.fetchNextPage()} loading={q.isFetchingNextPage} hasMore={!!q.hasNextPage} />
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- System

function SystemTab({ service }: { service: Service }) {
  const status = useQuery({ queryKey: ["bazarr", service.id, "system", "status"], queryFn: () => api.getSystemStatus(service.id) });
  const healthQ = useQuery({ queryKey: ["bazarr", service.id, "system", "health"], queryFn: () => api.getSystemHealth(service.id) });
  const providers = useQuery({ queryKey: ["bazarr", service.id, "providers"], queryFn: () => api.getProviders(service.id) });
  const tasks = useQuery({ queryKey: ["bazarr", service.id, "tasks"], queryFn: () => api.getTasks(service.id), refetchInterval: 15_000 });
  const languages = useQuery({ queryKey: ["bazarr", service.id, "languages"], queryFn: () => api.getLanguages(service.id) });
  const run = useAction();
  const { push } = useToast();
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [runningTask, setRunningTask] = useState<string | null>(null);

  const s = status.data;
  const startTime = s?.start_time !== undefined ? toDate(typeof s.start_time === "string" ? Number(s.start_time) || s.start_time : s.start_time) : undefined;

  return (
    <>
      <Section title="Status">
        {status.isLoading ? (
          <Loading />
        ) : status.isError ? (
          <ErrorBox error={status.error} retry={() => status.refetch()} compact />
        ) : (
          <List>
            <DetailRow label="Bazarr" value={s?.bazarr_version} />
            <DetailRow label="Sonarr" value={s?.sonarr_version || "—"} />
            <DetailRow label="Radarr" value={s?.radarr_version || "—"} />
            <DetailRow label="OS" value={s?.operating_system} />
            <DetailRow label="Python" value={s?.python_version} />
            <DetailRow label="Started" value={startTime ? `${shortDateTime(startTime)} (${relative(startTime)})` : "—"} />
            <DetailRow label="Timezone" value={s?.timezone} />
            <DetailRow label="Config dir" value={s?.bazarr_config_directory} />
          </List>
        )}
      </Section>

      <Section title="Health">
        {healthQ.isLoading ? (
          <Loading />
        ) : healthQ.isError ? (
          <ErrorBox error={healthQ.error} compact />
        ) : (healthQ.data?.length ?? 0) === 0 ? (
          <div className="card px-3 py-3 text-sm text-green-400">No issues reported</div>
        ) : (
          <List>
            {healthQ.data!.map((h, i) => (
              <Row key={i}>
                <div className="text-sm">{h.object}</div>
                <div className="text-xs text-amber-400">{h.issue}</div>
              </Row>
            ))}
          </List>
        )}
      </Section>

      <Section
        title="Providers"
        action={
          <Button size="sm" onClick={() => run(async () => { await api.resetProviders(service.id); await providers.refetch(); }, "Providers reset")}>
            Reset
          </Button>
        }
      >
        {providers.isLoading ? (
          <Loading />
        ) : providers.isError ? (
          <ErrorBox error={providers.error} compact />
        ) : (
          <List>
            {(providers.data ?? []).length === 0 && <div className="px-3 py-3 text-sm text-muted">No providers configured</div>}
            {(providers.data ?? []).map((p) => {
              const ok = !p.status || /available|ok/i.test(p.status);
              return (
                <Row key={p.name}>
                  <div className="flex items-center gap-2">
                    <span className={cx("size-2 rounded-full shrink-0", ok ? "bg-green-500" : "bg-red-500")} />
                    <span className="text-sm flex-1 truncate">{p.name}</span>
                    <span className="text-xs text-muted truncate max-w-[50%]">{p.status ?? "Available"}{p.retry && p.retry !== "-" ? ` · retry ${p.retry}` : ""}</span>
                  </div>
                </Row>
              );
            })}
          </List>
        )}
      </Section>

      <Section title="Scheduled tasks">
        {tasks.isLoading ? (
          <Loading />
        ) : tasks.isError ? (
          <ErrorBox error={tasks.error} compact />
        ) : (
          <List>
            {(tasks.data ?? []).map((t) => (
              <Row key={t.job_id}>
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm truncate">{t.name}</div>
                    <div className="text-xs text-muted">
                      {t.interval ? `Every ${t.interval}` : ""}
                      {t.next_run_in ? ` · next in ${t.next_run_in}` : ""}
                    </div>
                  </div>
                  {t.job_running ? (
                    <Spinner className="size-4" />
                  ) : (
                    <Button
                      size="sm"
                      loading={runningTask === t.job_id}
                      onClick={async () => {
                        setRunningTask(t.job_id);
                        await run(() => api.runTask(service.id, t.job_id), `${t.name} started`);
                        setRunningTask(null);
                        tasks.refetch();
                      }}
                    >
                      Run
                    </Button>
                  )}
                </div>
              </Row>
            ))}
          </List>
        )}
      </Section>

      <Section title="Languages">
        {languages.isLoading ? (
          <Loading />
        ) : languages.isError ? (
          <ErrorBox error={languages.error} compact />
        ) : (
          <div className="card px-3 py-3 flex flex-wrap gap-1">
            {(languages.data ?? []).filter((l) => l.enabled !== false).length === 0 && <span className="text-sm text-muted">No languages enabled</span>}
            {(languages.data ?? [])
              .filter((l) => l.enabled !== false)
              .map((l) => (
                <Badge key={l.code2} color="sonarr">
                  {l.name} ({l.code2})
                </Badge>
              ))}
          </div>
        )}
      </Section>

      <Section>
        <Button size="lg" variant="danger" onClick={() => setConfirmRestart(true)}>
          Restart Bazarr
        </Button>
      </Section>
      <Confirm
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        title="Restart Bazarr?"
        description="Bazarr will be unavailable for a few seconds."
        confirmLabel="Restart"
        danger
        onConfirm={async () => {
          await api.restart(service.id);
          push("Restarting Bazarr", "success");
        }}
      />
    </>
  );
}
