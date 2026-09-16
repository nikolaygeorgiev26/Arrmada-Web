import { useMemo, useState } from "react";
import { Routes, Route, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Film, Plus, Search, Clapperboard, Building2, CheckCircle2, EyeOff, CalendarClock, CircleDashed } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { dayHeader, startOfDay, toDate, minutes } from "@/lib/format";
import { Badge, Button, Chips, Empty, ErrorBox, IconButton, List, Loading, LoadMore, Poster, Row, SearchInput, Select, useAction, cx } from "@/components/ui";
import { MediaCard } from "@/components/media";
import * as api from "./api";
import { movieStatusLabel, movieCalendarDate, type RadarrMovie } from "./types";
import { ArrQueueList, ArrHistoryList, ArrSystemPanel, WeekNavigator, defaultWeekRange, RefreshButton } from "../arr/components";
import { MovieDetail } from "./MovieDetail";
import { AddMovieSheet } from "./AddMovie";

type Tab = "library" | "queue" | "calendar" | "missing" | "history" | "system";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "library", label: "Library" },
  { value: "queue", label: "Queue" },
  { value: "calendar", label: "Calendar" },
  { value: "missing", label: "Missing" },
  { value: "history", label: "History" },
  { value: "system", label: "System" },
];

export default function RadarrView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<RadarrHome service={service} basePath={basePath} />} />
      <Route path="movie/:id" element={<MovieDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

function RadarrHome({ service, basePath }: { service: Service; basePath: string }) {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "library";
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });
  const [adding, setAdding] = useState(false);

  return (
    <div className="px-4 pb-6">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Chips value={tab} onChange={setTab} options={TABS} className="-ml-4 pl-4 pr-6 [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]" />
        </div>
        <RefreshButton queryKey={["radarr", service.id]} />
        <IconButton label="Add movie" onClick={() => setAdding(true)} active>
          <Plus className="size-4" />
        </IconButton>
      </div>
      <div className="mt-2 animate-fade-up" key={tab}>
        {tab === "library" && <Library service={service} basePath={basePath} />}
        {tab === "queue" && <Queue service={service} />}
        {tab === "calendar" && <Calendar service={service} basePath={basePath} />}
        {tab === "missing" && <Missing service={service} basePath={basePath} />}
        {tab === "history" && <ArrHistoryList queryKey={["radarr", service.id]} fetchPage={(p) => api.getHistory(service.id, p)} />}
        {tab === "system" && <System service={service} />}
      </div>
      {adding && <AddMovieSheet service={service} onClose={() => setAdding(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Library

type SortKey = "title" | "added" | "year" | "release";

export function RadarrMovieRow({ movie, serviceId, onClick }: { movie: RadarrMovie; serviceId: string; onClick?: () => void }) {
  const st = movieStatusLabel(movie);
  return (
    <MediaCard
      poster={api.posterUrl(serviceId, movie)}
      title={movie.title}
      year={movie.year}
      meta={[...(movie.runtime ? [{ icon: <Clapperboard />, text: minutes(movie.runtime) }] : []), ...(movie.studio ? [{ icon: <Building2 />, text: movie.studio }] : [])]}
      status={{ label: st.label === "Downloaded" ? "Complete" : st.label, color: st.color === "muted" ? "surface-2" : st.color, icon: movie.hasFile ? <CheckCircle2 /> : movie.monitored === false ? <EyeOff /> : st.label === "Unreleased" ? <CalendarClock /> : <CircleDashed /> }}
      badges={
        <>
          {movie.movieFile?.quality?.quality?.name && <Badge color="nzbget">{movie.movieFile.quality.quality.name}</Badge>}
          {movie.movieFile?.mediaInfo?.resolution && <Badge>{movie.movieFile.mediaInfo.resolution}</Badge>}
          {movie.monitored === false && movie.hasFile && <Badge>Unmonitored</Badge>}
        </>
      }
      overview={movie.overview}
      genres={movie.genres}
      onClick={onClick}
    />
  );
}

function Library({ service, basePath }: { service: Service; basePath: string }) {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["radarr", service.id, "movies"], queryFn: () => api.getMovies(service.id), staleTime: 60_000 });
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<SortKey>("title");

  const list = useMemo(() => {
    const items = (q.data ?? []).filter((m) => !filter || m.title.toLowerCase().includes(filter.toLowerCase()));
    const cmp: Record<SortKey, (a: RadarrMovie, b: RadarrMovie) => number> = {
      title: (a, b) => (a.sortTitle ?? a.title).localeCompare(b.sortTitle ?? b.title),
      added: (a, b) => (toDate(b.added)?.getTime() ?? 0) - (toDate(a.added)?.getTime() ?? 0),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
      release: (a, b) => (toDate(movieCalendarDate(b))?.getTime() ?? 0) - (toDate(movieCalendarDate(a))?.getTime() ?? 0),
    };
    return [...items].sort(cmp[sort]);
  }, [q.data, filter, sort]);

  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} retry={() => q.refetch()} />;

  return (
    <div>
      <div className="flex gap-2">
        <div className="flex-1">
          <SearchInput value={filter} onChange={setFilter} placeholder="Filter movies" />
        </div>
        <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="!w-auto !h-10 text-xs">
          <option value="title">Title</option>
          <option value="added">Recently added</option>
          <option value="year">Year</option>
          <option value="release">Release date</option>
        </Select>
      </div>
      <div className="mt-1 mb-2 text-[11px] text-muted px-1">{list.length} of {q.data?.length ?? 0} movies</div>
      {list.length === 0 ? (
        <Empty icon={<Film />} title={filter ? "No matches" : "No movies yet"} description={filter ? undefined : "Tap + to add your first movie."} />
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((m) => (
            <RadarrMovieRow key={m.id ?? m.tmdbId} movie={m} serviceId={service.id} onClick={() => navigate(`${basePath}/movie/${m.id}`)} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Queue

function Queue({ service }: { service: Service }) {
  const q = useQuery({ queryKey: ["radarr", service.id, "queue"], queryFn: () => api.getQueue(service.id), refetchInterval: 10_000 });
  return <ArrQueueList items={q.data} isLoading={q.isLoading} error={q.error} onRefresh={() => q.refetch()} onRemove={(id, opts) => api.removeQueueItem(service.id, id, opts)} />;
}

// ---------------------------------------------------------------- Calendar

export function RadarrCalendarRow({ movie, serviceId, onClick }: { movie: RadarrMovie; serviceId: string; onClick?: () => void }) {
  const st = movieStatusLabel(movie);
  const kind = movie.digitalRelease ? "Digital" : movie.physicalRelease ? "Physical" : movie.inCinemas ? "Cinema" : undefined;
  return (
    <Row onClick={onClick} chevron={!!onClick}>
      <div className="flex items-center gap-3">
        <Poster src={api.posterUrl(serviceId, movie)} className="w-10" />
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate">{movie.title}</div>
          <div className="text-xs text-muted truncate">{[movie.year, movie.studio].filter(Boolean).join(" · ")}</div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
            {kind && <span>{kind} release</span>}
            <Badge color={st.color}>{st.label}</Badge>
          </div>
        </div>
      </div>
    </Row>
  );
}

function Calendar({ service, basePath }: { service: Service; basePath: string }) {
  const navigate = useNavigate();
  const [offset, setOffset] = useState(0);
  const range = defaultWeekRange(offset);
  const q = useQuery({ queryKey: ["radarr", service.id, "calendar", offset], queryFn: () => api.getCalendar(service.id, range.start, range.end) });

  const groups = useMemo(() => {
    const byDay = new Map<number, RadarrMovie[]>();
    for (const m of q.data ?? []) {
      // Pick the release date that falls inside the range (Radarr returns the movie if any does).
      const candidates = [m.digitalRelease, m.physicalRelease, m.inCinemas].map(toDate).filter((d): d is Date => !!d && d >= range.start && d <= range.end);
      const d = candidates[0] ?? toDate(movieCalendarDate(m));
      if (!d) continue;
      const key = startOfDay(d).getTime();
      byDay.set(key, [...(byDay.get(key) ?? []), m]);
    }
    return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([k, movies]) => ({ day: new Date(k), movies }));
  }, [q.data, range.start, range.end]);

  return (
    <div>
      <WeekNavigator offset={offset} onChange={setOffset} />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : groups.length === 0 ? (
        <Empty title="No releases" description="No movies releasing in this range." />
      ) : (
        groups.map((g) => (
          <div key={g.day.getTime()} className="mt-3">
            <div className={cx("mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide", startOfDay(new Date()).getTime() === g.day.getTime() ? "text-accent" : "text-muted")}>
              {dayHeader(g.day)}
            </div>
            <List>
              {g.movies.map((m) => (
                <RadarrCalendarRow key={m.id} movie={m} serviceId={service.id} onClick={() => navigate(`${basePath}/movie/${m.id}`)} />
              ))}
            </List>
          </div>
        ))
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Missing

function Missing({ service, basePath }: { service: Service; basePath: string }) {
  const navigate = useNavigate();
  const run = useAction();
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<RadarrMovie[]>([]);
  const [total, setTotal] = useState(0);
  const q = useQuery({
    queryKey: ["radarr", service.id, "missing", page],
    queryFn: async () => {
      const p = await api.getWantedMissing(service.id, page);
      setTotal(p.totalRecords);
      setItems((prev) => (page === 1 ? p.records : [...prev.filter((x) => !p.records.some((r) => r.id === x.id)), ...p.records]));
      return p;
    },
  });
  const [searchingAll, setSearchingAll] = useState(false);

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] text-muted px-1">{total} missing movies</div>
        <Button
          size="sm"
          loading={searchingAll}
          onClick={async () => {
            setSearchingAll(true);
            await run(() => api.searchMissing(service.id), "Searching all missing");
            setSearchingAll(false);
          }}
        >
          <Search className="size-3.5" /> Search all
        </Button>
      </div>
      {q.isLoading && items.length === 0 ? (
        <Loading />
      ) : q.error && items.length === 0 ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty title="Nothing missing" description="Every monitored, released movie has a file." />
      ) : (
        <>
          <List>
            {items.map((m) => (
              <div key={m.id} className="flex items-center gap-2 pr-2">
                <div className="min-w-0 flex-1">
                  <RadarrMovieRow movie={m} serviceId={service.id} onClick={() => navigate(`${basePath}/movie/${m.id}`)} />
                </div>
                <IconButton label="Search" onClick={() => m.id && run(() => api.searchMovies(service.id, [m.id!]), `Searching ${m.title}`)}>
                  <Search className="size-4" />
                </IconButton>
              </div>
            ))}
          </List>
          <LoadMore onReach={() => setPage((p) => p + 1)} loading={q.isFetching} hasMore={items.length < total} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- System

function System({ service }: { service: Service }) {
  const status = useQuery({ queryKey: ["radarr", service.id, "status"], queryFn: () => api.getSystemStatus(service.id) });
  const healthQ = useQuery({ queryKey: ["radarr", service.id, "health"], queryFn: () => api.getHealth(service.id) });
  const disk = useQuery({ queryKey: ["radarr", service.id, "diskspace"], queryFn: () => api.getDiskSpace(service.id) });
  const queue = useQuery({ queryKey: ["radarr", service.id, "queue"], queryFn: () => api.getQueue(service.id) });
  return (
    <ArrSystemPanel
      status={status.data}
      health={healthQ.data}
      diskSpace={disk.data}
      isLoading={status.isLoading}
      error={status.error}
      onRefresh={() => {
        status.refetch();
        healthQ.refetch();
        disk.refetch();
      }}
      onRssSync={() => api.rssSync(service.id)}
      onSearchMissing={() => api.searchMissing(service.id)}
      queueSize={queue.data?.length}
    />
  );
}

