import { useMemo, useState } from "react";
import { Routes, Route, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, Tv, Radio, CheckCircle2, EyeOff, CalendarClock, CircleDashed } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { time, dayHeader, startOfDay, toDate } from "@/lib/format";
import { Badge, Button, Chips, Empty, ErrorBox, IconButton, List, Loading, LoadMore, Poster, Row, SearchInput, Select, useAction, cx } from "@/components/ui";
import { MediaCard } from "@/components/media";
import * as api from "./api";
import { episodeCode, seriesStatusLabel, type SonarrEpisode, type SonarrSeries } from "./types";
import { ArrQueueList, ArrHistoryList, ArrSystemPanel, WeekNavigator, defaultWeekRange, RefreshButton } from "../arr/components";
import { SeriesDetail } from "./SeriesDetail";
import { AddSeriesSheet } from "./AddSeries";

type Tab = "library" | "queue" | "calendar" | "missing" | "history" | "system";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "library", label: "Library" },
  { value: "queue", label: "Queue" },
  { value: "calendar", label: "Calendar" },
  { value: "missing", label: "Missing" },
  { value: "history", label: "History" },
  { value: "system", label: "System" },
];

export default function SonarrView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<SonarrHome service={service} basePath={basePath} />} />
      <Route path="series/:id" element={<SeriesDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

function SonarrHome({ service, basePath }: { service: Service; basePath: string }) {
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
        <RefreshButton queryKey={["sonarr", service.id]} />
        <IconButton label="Add series" onClick={() => setAdding(true)} active>
          <Plus className="size-4" />
        </IconButton>
      </div>
      <div className="mt-2 animate-fade-up" key={tab}>
        {tab === "library" && <Library service={service} basePath={basePath} />}
        {tab === "queue" && <Queue service={service} />}
        {tab === "calendar" && <Calendar service={service} basePath={basePath} />}
        {tab === "missing" && <Missing service={service} basePath={basePath} />}
        {tab === "history" && <ArrHistoryList queryKey={["sonarr", service.id]} fetchPage={(p) => api.getHistory(service.id, p)} />}
        {tab === "system" && <System service={service} />}
      </div>
      {adding && <AddSeriesSheet service={service} onClose={() => setAdding(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------- Library

type SortKey = "title" | "added" | "nextAiring";

export function SonarrSeriesRow({ series, serviceId, onClick }: { series: SonarrSeries; serviceId: string; onClick?: () => void }) {
  const st = seriesStatusLabel(series);
  const stats = series.statistics;
  const files = stats?.episodeFileCount ?? 0;
  const total = stats?.episodeCount ?? 0;
  const complete = total > 0 && files >= total;
  return (
    <MediaCard
      poster={api.posterUrl(serviceId, series)}
      title={series.title}
      year={series.year}
      meta={[...(series.network ? [{ icon: <Radio />, text: series.network }] : []), ...(stats?.seasonCount ? [{ icon: <Tv />, text: `${stats.seasonCount} season${stats.seasonCount === 1 ? "" : "s"} · ${files}/${total} episodes` }] : [])]}
      status={
        series.monitored === false
          ? { label: "Unmonitored", color: "surface-2", icon: <EyeOff /> }
          : complete
            ? { label: "Complete", color: "nzbget", icon: <CheckCircle2 /> }
            : files === 0 && total > 0
              ? { label: "Missing", color: "radarr", icon: <CircleDashed /> }
              : { label: st.label, color: st.color === "muted" ? "surface-2" : st.color, icon: st.label === "Upcoming" ? <CalendarClock /> : <CircleDashed /> }
      }
      badges={
        <>
          <Badge color={st.color}>{st.label}</Badge>
          {total > 0 && !complete && <Badge color="radarr">{files}/{total}</Badge>}
        </>
      }
      overview={series.overview}
      genres={series.genres}
      onClick={onClick}
    />
  );
}

function Library({ service, basePath }: { service: Service; basePath: string }) {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["sonarr", service.id, "series"], queryFn: () => api.getSeries(service.id), staleTime: 60_000 });
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<SortKey>("title");

  const list = useMemo(() => {
    const items = (q.data ?? []).filter((s) => !filter || s.title.toLowerCase().includes(filter.toLowerCase()));
    const cmp: Record<SortKey, (a: SonarrSeries, b: SonarrSeries) => number> = {
      title: (a, b) => (a.sortTitle ?? a.title).localeCompare(b.sortTitle ?? b.title),
      added: (a, b) => (toDate(b.added)?.getTime() ?? 0) - (toDate(a.added)?.getTime() ?? 0),
      nextAiring: (a, b) => (toDate(a.nextAiring)?.getTime() ?? Infinity) - (toDate(b.nextAiring)?.getTime() ?? Infinity),
    };
    return [...items].sort(cmp[sort]);
  }, [q.data, filter, sort]);

  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} retry={() => q.refetch()} />;

  return (
    <div>
      <div className="flex gap-2">
        <div className="flex-1">
          <SearchInput value={filter} onChange={setFilter} placeholder="Filter series" />
        </div>
        <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="!w-auto !h-10 text-xs">
          <option value="title">Title</option>
          <option value="added">Recently added</option>
          <option value="nextAiring">Next airing</option>
        </Select>
      </div>
      <div className="mt-1 mb-2 text-[11px] text-muted px-1">{list.length} of {q.data?.length ?? 0} series</div>
      {list.length === 0 ? (
        <Empty icon={<Tv />} title={filter ? "No matches" : "No series yet"} description={filter ? undefined : "Tap + to add your first series."} />
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((s) => (
            <SonarrSeriesRow key={s.id ?? s.tvdbId} series={s} serviceId={service.id} onClick={() => navigate(`${basePath}/series/${s.id}`)} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Queue

function Queue({ service }: { service: Service }) {
  const q = useQuery({ queryKey: ["sonarr", service.id, "queue"], queryFn: () => api.getQueue(service.id), refetchInterval: 10_000 });
  return (
    <ArrQueueList
      items={q.data}
      isLoading={q.isLoading}
      error={q.error}
      onRefresh={() => q.refetch()}
      onRemove={(id, opts) => api.removeQueueItem(service.id, id, opts)}
    />
  );
}

// ---------------------------------------------------------------- Calendar

export function SonarrCalendarRow({ episode, serviceId, onClick }: { episode: SonarrEpisode; serviceId: string; onClick?: () => void }) {
  const airDate = toDate(episode.airDateUtc ?? episode.airDate);
  const aired = airDate ? airDate.getTime() < Date.now() : false;
  return (
    <Row onClick={onClick} chevron={!!onClick}>
      <div className="flex items-center gap-3">
        <Poster src={api.posterUrl(serviceId, episode.series)} className="w-10" />
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate">{episode.series?.title ?? `Series ${episode.seriesId}`}</div>
          <div className="text-xs text-muted truncate">
            {episodeCode(episode)}
            {episode.title ? ` · ${episode.title}` : ""}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
            <span>{airDate ? time(airDate) : "—"}</span>
            {episode.hasFile ? (
              <Badge color="nzbget">{episode.episodeFile?.quality?.quality?.name ?? "Downloaded"}</Badge>
            ) : aired ? (
              <Badge color="radarr">Missing</Badge>
            ) : (
              <Badge color="qbittorrent">Upcoming</Badge>
            )}
            {episode.monitored === false && <Badge>Unmonitored</Badge>}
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
  const q = useQuery({
    queryKey: ["sonarr", service.id, "calendar", offset],
    queryFn: () => api.getCalendar(service.id, range.start, range.end),
  });

  const groups = useMemo(() => {
    const byDay = new Map<number, SonarrEpisode[]>();
    for (const ep of q.data ?? []) {
      const d = toDate(ep.airDateUtc ?? ep.airDate);
      if (!d) continue;
      const key = startOfDay(d).getTime();
      byDay.set(key, [...(byDay.get(key) ?? []), ep]);
    }
    return [...byDay.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([k, eps]) => ({ day: new Date(k), episodes: eps.sort((a, b) => (toDate(a.airDateUtc)?.getTime() ?? 0) - (toDate(b.airDateUtc)?.getTime() ?? 0)) }));
  }, [q.data]);

  return (
    <div>
      <WeekNavigator offset={offset} onChange={setOffset} />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : groups.length === 0 ? (
        <Empty title="Nothing airing" description="No episodes in this range." />
      ) : (
        groups.map((g) => (
          <div key={g.day.getTime()} className="mt-3">
            <div className={cx("mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide", startOfDay(new Date()).getTime() === g.day.getTime() ? "text-accent" : "text-muted")}>
              {dayHeader(g.day)}
            </div>
            <List>
              {g.episodes.map((ep) => (
                <SonarrCalendarRow key={ep.id} episode={ep} serviceId={service.id} onClick={() => navigate(`${basePath}/series/${ep.seriesId}`)} />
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
  const [items, setItems] = useState<SonarrEpisode[]>([]);
  const [total, setTotal] = useState(0);
  const q = useQuery({
    queryKey: ["sonarr", service.id, "missing", page],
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
        <div className="text-[11px] text-muted px-1">{total} missing episodes</div>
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
        <Empty title="Nothing missing" description="Every monitored episode has a file." />
      ) : (
        <>
          <List>
            {items.map((ep) => (
              <div key={ep.id} className="flex items-center gap-2 pr-2">
                <div className="min-w-0 flex-1">
                  <SonarrCalendarRow episode={ep} serviceId={service.id} onClick={() => navigate(`${basePath}/series/${ep.seriesId}`)} />
                </div>
                <IconButton label="Search" onClick={() => run(() => api.searchEpisodes(service.id, [ep.id]), `Searching ${episodeCode(ep)}`)}>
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
  const status = useQuery({ queryKey: ["sonarr", service.id, "status"], queryFn: () => api.getSystemStatus(service.id) });
  const healthQ = useQuery({ queryKey: ["sonarr", service.id, "health"], queryFn: () => api.getHealth(service.id) });
  const disk = useQuery({ queryKey: ["sonarr", service.id, "diskspace"], queryFn: () => api.getDiskSpace(service.id) });
  const queue = useQuery({ queryKey: ["sonarr", service.id, "queue"], queryFn: () => api.getQueue(service.id) });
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

