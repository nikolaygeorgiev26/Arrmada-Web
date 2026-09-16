import { useMemo, useState } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { useQuery, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw, FlaskConical, FolderSync, MoreHorizontal, SearchCheck, Activity, History as HistoryIcon } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { relative, shortDateTime, toDate } from "@/lib/format";
import { Page, Section, List, Row, Badge, IconButton, Chips, Loading, ErrorBox, Empty, LoadMore, ActionSheet, StatTile, useAction, useToast, cx } from "@/components/ui";
import { openExternal } from "@/lib/url";
import * as api from "./api";
import { eventLabel, type ProwlarrIndexer, type ProwlarrIndexerStatus } from "./types";
import { ProwlarrSearchTab } from "./ProwlarrSearch";

type Tab = "indexers" | "search" | "stats" | "history";

export default function ProwlarrView({ service }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route path="*" element={<ProwlarrHome service={service} />} />
    </Routes>
  );
}

function ProwlarrHome({ service }: { service: Service }) {
  const [tab, setTab] = useState<Tab>("indexers");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useAction();
  const [busy, setBusy] = useState<"test" | "sync" | null>(null);

  return (
    <Page
      title={
        <div className="flex items-center gap-2">
          <IconButton label="Back" onClick={() => navigate("/services")}>
            <ArrowLeft className="size-4" />
          </IconButton>
          <h1 className="text-2xl font-bold tracking-tight truncate">{service.name}</h1>
        </div>
      }
      right={
        tab === "indexers" ? (
          <>
            <IconButton
              label="Test all indexers"
              onClick={async () => {
                setBusy("test");
                await run(() => api.testAll(service.id), "All indexers tested OK");
                setBusy(null);
                qc.invalidateQueries({ queryKey: ["prowlarr", service.id, "statuses"] });
              }}
            >
              <FlaskConical className={cx("size-4", busy === "test" && "animate-pulse")} />
            </IconButton>
            <IconButton
              label="Sync apps"
              onClick={async () => {
                setBusy("sync");
                await run(() => api.syncApps(service.id), "Application sync started");
                setBusy(null);
              }}
            >
              <FolderSync className={cx("size-4", busy === "sync" && "animate-pulse")} />
            </IconButton>
          </>
        ) : (
          <IconButton label="Refresh" onClick={() => qc.invalidateQueries({ queryKey: ["prowlarr", service.id] })}>
            <RefreshCw className="size-4" />
          </IconButton>
        )
      }
    >
      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { value: "indexers", label: "Indexers" },
          { value: "search", label: "Search" },
          { value: "stats", label: "Stats" },
          { value: "history", label: "History" },
        ]}
      />
      {tab === "indexers" && <IndexersTab service={service} />}
      {tab === "search" && <ProwlarrSearchTab service={service} />}
      {tab === "stats" && <StatsTab service={service} />}
      {tab === "history" && <HistoryTab service={service} />}
    </Page>
  );
}

// ---------------------------------------------------------------- Indexers

function IndexersTab({ service }: { service: Service }) {
  const qc = useQueryClient();
  const run = useAction();
  const { push } = useToast();
  const indexers = useQuery({ queryKey: ["prowlarr", service.id, "indexers"], queryFn: () => api.getIndexers(service.id) });
  const statuses = useQuery({ queryKey: ["prowlarr", service.id, "statuses"], queryFn: () => api.getIndexerStatuses(service.id), refetchInterval: 60_000 });
  const [menu, setMenu] = useState<ProwlarrIndexer | null>(null);
  const [pending, setPending] = useState<Record<number, boolean>>({});

  const statusFor = useMemo(() => {
    const map = new Map<number, ProwlarrIndexerStatus>();
    for (const s of statuses.data ?? []) map.set(s.indexerId, s);
    return map;
  }, [statuses.data]);

  const toggle = async (i: ProwlarrIndexer, enabled: boolean) => {
    setPending((p) => ({ ...p, [i.id]: true }));
    qc.setQueryData<ProwlarrIndexer[]>(["prowlarr", service.id, "indexers"], (old) => old?.map((x) => (x.id === i.id ? { ...x, enable: enabled } : x)));
    const ok = await run(() => api.setIndexerEnabled(service.id, i.id, enabled), `${i.name} ${enabled ? "enabled" : "disabled"}`);
    if (!ok) qc.setQueryData<ProwlarrIndexer[]>(["prowlarr", service.id, "indexers"], (old) => old?.map((x) => (x.id === i.id ? { ...x, enable: !enabled } : x)));
    setPending((p) => ({ ...p, [i.id]: false }));
    qc.invalidateQueries({ queryKey: ["prowlarr", service.id, "indexers"] });
  };

  if (indexers.isLoading) return <Loading />;
  if (indexers.isError) return <ErrorBox error={indexers.error} retry={() => indexers.refetch()} />;
  const list = (indexers.data ?? []).slice().sort((a, b) => (a.priority ?? 25) - (b.priority ?? 25) || a.name.localeCompare(b.name));
  if (list.length === 0) return <Empty icon={<SearchCheck />} title="No indexers" description="Add indexers in Prowlarr's web UI." />;

  return (
    <>
      <List className="mt-3">
        {list.map((i) => {
          const st = statusFor.get(i.id);
          const disabledTill = toDate(st?.disabledTill);
          const failing = !!disabledTill && disabledTill.getTime() > Date.now();
          return (
            <Row key={i.id}>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1" onClick={() => setMenu(i)}>
                  <div className={cx("text-sm font-medium truncate", !i.enable && "text-muted")}>{i.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <Badge color={i.protocol === "usenet" ? "nzbget" : "qbittorrent"}>{i.protocol}</Badge>
                    {i.privacy && <Badge>{i.privacy}</Badge>}
                    {typeof i.priority === "number" && <span className="text-[11px] text-muted">prio {i.priority}</span>}
                    {failing && (
                      <Badge color="bazarr" className="max-w-[60vw] truncate" >
                        failing · {st?.mostRecentFailure ? `since ${relative(st.mostRecentFailure)}` : `until ${shortDateTime(disabledTill)}`}
                      </Badge>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={i.enable ? "Disable" : "Enable"}
                  disabled={pending[i.id]}
                  onClick={() => toggle(i, !i.enable)}
                  className={cx("relative inline-block h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50", i.enable ? "bg-green-500" : "bg-white/15")}
                >
                  <span className={cx("absolute left-0 top-0.5 size-6 rounded-full bg-white shadow transition-transform", i.enable ? "translate-x-[22px]" : "translate-x-0.5")} />
                </button>
                <button type="button" aria-label="More" onClick={() => setMenu(i)} className="text-muted p-1">
                  <MoreHorizontal className="size-4" />
                </button>
              </div>
            </Row>
          );
        })}
      </List>
      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menu?.name}
        items={
          menu
            ? [
                {
                  label: "Test indexer",
                  icon: <FlaskConical />,
                  onClick: async () => {
                    push(`Testing ${menu.name}…`);
                    await run(() => api.testIndexer(service.id, menu.id), `${menu.name} test passed`);
                    qc.invalidateQueries({ queryKey: ["prowlarr", service.id, "statuses"] });
                  },
                },
                { label: menu.enable ? "Disable" : "Enable", onClick: () => toggle(menu, !menu.enable) },
                ...(menu.indexerUrls?.[0]
                  ? [{ label: "Open indexer site", onClick: () => { openExternal(menu.indexerUrls![0]); } }]
                  : []),
              ]
            : []
        }
      />
    </>
  );
}

// ---------------------------------------------------------------- Stats

function StatsTab({ service }: { service: Service }) {
  const [range, setRange] = useState<"7" | "30" | "90">("7");
  const days = Number(range);
  const end = useMemo(() => new Date(), []);
  const start = useMemo(() => {
    const d = new Date(end);
    d.setDate(d.getDate() - days);
    return d;
  }, [end, days]);
  const q = useQuery({ queryKey: ["prowlarr", service.id, "stats", range], queryFn: () => api.getStats(service.id, start, end) });

  const indexers = (q.data?.indexers ?? []).slice().sort((a, b) => (b.numberOfQueries ?? 0) - (a.numberOfQueries ?? 0));
  const totals = indexers.reduce(
    (t, i) => ({
      queries: t.queries + (i.numberOfQueries ?? 0) + (i.numberOfRssQueries ?? 0),
      grabs: t.grabs + (i.numberOfGrabs ?? 0),
      failed: t.failed + (i.numberOfFailedQueries ?? 0) + (i.numberOfFailedRssQueries ?? 0) + (i.numberOfFailedGrabs ?? 0),
    }),
    { queries: 0, grabs: 0, failed: 0 },
  );

  return (
    <>
      <Chips
        value={range}
        onChange={setRange}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "90", label: "90 days" },
        ]}
      />
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Queries" value={totals.queries} icon={<Activity className="size-3.5" />} color="sonarr" />
            <StatTile label="Grabs" value={totals.grabs} color="nzbget" />
            <StatTile label="Failed" value={totals.failed} color={totals.failed > 0 ? "bazarr" : "muted"} />
          </div>
          <Section title="Indexers">
            {indexers.length === 0 ? (
              <Empty icon={<Activity />} title="No activity in this period" />
            ) : (
              <List>
                {indexers.map((i) => {
                  const failed = (i.numberOfFailedQueries ?? 0) + (i.numberOfFailedRssQueries ?? 0) + (i.numberOfFailedGrabs ?? 0);
                  return (
                    <Row key={i.indexerId}>
                      <div className="text-sm font-medium truncate">{i.indexerName}</div>
                      <div className="mt-1 grid grid-cols-4 gap-1 text-[11px] text-muted">
                        <span>
                          <span className="text-text">{(i.numberOfQueries ?? 0) + (i.numberOfRssQueries ?? 0)}</span> queries
                        </span>
                        <span>
                          <span className="text-text">{i.numberOfGrabs ?? 0}</span> grabs
                        </span>
                        <span>
                          <span className={failed > 0 ? "text-red-400" : "text-text"}>{failed}</span> failed
                        </span>
                        <span>
                          <span className="text-text">{Math.round(i.averageResponseTime ?? 0)}</span> ms
                        </span>
                      </div>
                    </Row>
                  );
                })}
              </List>
            )}
          </Section>
          {(q.data?.hosts?.length ?? 0) > 0 && (
            <Section title="Top hosts">
              <List>
                {q.data!.hosts!.slice(0, 8).map((h, i) => (
                  <Row key={i}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate">{h.host || "unknown"}</span>
                      <span className="text-xs text-muted shrink-0">
                        {h.numberOfQueries ?? 0} q · {h.numberOfGrabs ?? 0} g
                      </span>
                    </div>
                  </Row>
                ))}
              </List>
            </Section>
          )}
          {(q.data?.userAgents?.length ?? 0) > 0 && (
            <Section title="User agents">
              <List>
                {q.data!.userAgents!.slice(0, 8).map((u, i) => (
                  <Row key={i}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">{u.userAgent || "unknown"}</span>
                      <span className="text-xs text-muted shrink-0">
                        {u.numberOfQueries ?? 0} q · {u.numberOfGrabs ?? 0} g
                      </span>
                    </div>
                  </Row>
                ))}
              </List>
            </Section>
          )}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- History

function HistoryTab({ service }: { service: Service }) {
  const PAGE = 50;
  const indexers = useQuery({ queryKey: ["prowlarr", service.id, "indexers"], queryFn: () => api.getIndexers(service.id) });
  const names = useMemo(() => new Map((indexers.data ?? []).map((i) => [i.id, i.name])), [indexers.data]);
  const q = useInfiniteQuery({
    queryKey: ["prowlarr", service.id, "history"],
    queryFn: ({ pageParam }) => api.getHistory(service.id, { page: pageParam, pageSize: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.totalRecords ? last.page + 1 : undefined),
  });
  const records = q.data?.pages.flatMap((p) => p.records ?? []) ?? [];

  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} retry={() => q.refetch()} />;
  if (records.length === 0) return <Empty icon={<HistoryIcon />} title="No history yet" />;

  return (
    <>
      <List className="mt-3">
        {records.map((r) => {
          const ev = eventLabel(r.eventType);
          const text = r.data?.grabTitle ?? r.data?.title ?? r.data?.query ?? r.data?.source ?? "—";
          const elapsed = r.data?.elapsedTime ? `${r.data.elapsedTime} ms` : "";
          return (
            <Row key={r.id}>
              <div className="flex items-start gap-3">
                <span className={cx("mt-1.5 size-2 rounded-full shrink-0", r.successful === false ? "bg-red-500" : "bg-green-500")} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge color={ev.color}>{ev.label}</Badge>
                    <span className="text-xs text-muted truncate">{(r.indexerId && names.get(r.indexerId)) || `Indexer ${r.indexerId ?? "?"}`}</span>
                  </div>
                  <div className="mt-1 text-sm break-words line-clamp-2">{text}</div>
                  <div className="mt-0.5 text-[11px] text-muted">
                    {[r.data?.queryResults !== undefined ? `${r.data.queryResults} results` : "", elapsed, r.data?.source].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="text-[11px] text-muted shrink-0 whitespace-nowrap" title={shortDateTime(r.date)}>
                  {relative(r.date)}
                </div>
              </div>
            </Row>
          );
        })}
      </List>
      <LoadMore onReach={() => q.fetchNextPage()} loading={q.isFetchingNextPage} hasMore={!!q.hasNextPage} />
    </>
  );
}
