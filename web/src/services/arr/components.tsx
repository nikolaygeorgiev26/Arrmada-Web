import { useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, MoreHorizontal, Rss, Search, RefreshCw } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Confirm,
  DetailRow,
  Empty,
  ErrorBox,
  IconButton,
  List,
  Loading,
  ProgressBar,
  Row,
  Toggle,
  LoadMore,
  useAction,
  cx,
} from "@/components/ui";
import { bytes, percent, timespanSeconds, duration, relative, shortDate, shortDateTime, addDays, startOfDay } from "@/lib/format";
import { safeHref } from "@/lib/url";
import { queueProgress, healthLabel, type ArrQueueItem, type ArrHealthItem, type ArrDiskSpace, type ArrSystemStatus, type ArrHistoryRecord, type ArrPage } from "./types";

// ---------------------------------------------------------------- Queue

function queueState(item: ArrQueueItem): { label: string; color: string } {
  const state = item.trackedDownloadState ?? item.status ?? "";
  const status = item.trackedDownloadStatus ?? "";
  if (status === "error" || item.status === "failed") return { label: "Error", color: "bazarr" };
  if (status === "warning") return { label: state || "Warning", color: "radarr" };
  switch (state) {
    case "downloading":
      return { label: "Downloading", color: "qbittorrent" };
    case "importPending":
      return { label: "Import pending", color: "radarr" };
    case "importing":
      return { label: "Importing", color: "nzbget" };
    case "imported":
      return { label: "Imported", color: "nzbget" };
    case "failedPending":
      return { label: "Failed", color: "bazarr" };
    default:
      return { label: item.status ? item.status[0].toUpperCase() + item.status.slice(1) : state || "Queued", color: "muted" };
  }
}

export function queueTitle(item: ArrQueueItem): string {
  if (item.series?.title && item.episode) {
    const s = String(item.episode.seasonNumber ?? 0).padStart(2, "0");
    const e = String(item.episode.episodeNumber ?? 0).padStart(2, "0");
    return `${item.series.title} · S${s}E${e}`;
  }
  if (item.movie?.title) return `${item.movie.title}${item.movie.year ? ` (${item.movie.year})` : ""}`;
  return item.title ?? "Unknown";
}

export function ArrQueueRow({ item, onMenu }: { item: ArrQueueItem; onMenu?: () => void }) {
  const progress = queueProgress(item);
  const state = queueState(item);
  const left = timespanSeconds(item.timeleft);
  const warnings = (item.statusMessages ?? []).flatMap((m) => m.messages ?? []);
  return (
    <div className="px-3 py-2.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{queueTitle(item)}</div>
          {item.title && item.title !== queueTitle(item) && <div className="text-[11px] text-muted truncate">{item.title}</div>}
        </div>
        {onMenu && (
          <button type="button" aria-label="More" onClick={onMenu} className="shrink-0 -mr-1 text-muted press">
            <MoreHorizontal className="size-5" />
          </button>
        )}
      </div>
      <ProgressBar value={progress} color={state.color} className="mt-2" />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
        <Badge color={state.color}>{state.label}</Badge>
        {item.quality?.quality?.name && <Badge>{item.quality.quality.name}</Badge>}
        {item.protocol && <span className="capitalize">{item.protocol}</span>}
        <span>{bytes(item.size)}</span>
        <span>{percent(progress, 0)}</span>
        {left !== undefined && left > 0 && <span>{duration(left)} left</span>}
        {item.downloadClient && <span className="truncate">{item.downloadClient}</span>}
      </div>
      {warnings.length > 0 && (
        <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-400">
          <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
          <span className="break-words">{warnings.join(" · ")}</span>
        </div>
      )}
    </div>
  );
}

export function ArrQueueList({
  items,
  isLoading,
  error,
  onRefresh,
  onRemove,
}: {
  items?: ArrQueueItem[];
  isLoading: boolean;
  error: unknown;
  onRefresh: () => void;
  onRemove: (id: number, opts: { removeFromClient: boolean; blocklist: boolean }) => Promise<unknown>;
}) {
  const [target, setTarget] = useState<ArrQueueItem | null>(null);
  const [removeFromClient, setRemoveFromClient] = useState(true);
  const [blocklist, setBlocklist] = useState(false);
  const run = useAction();

  if (isLoading && !items) return <Loading />;
  if (error && !items) return <ErrorBox error={error} retry={onRefresh} />;
  if (!items || items.length === 0) return <Empty title="Queue is empty" description="Nothing is downloading right now." />;

  return (
    <>
      <List>
        {items.map((item) => (
          <ArrQueueRow key={item.id} item={item} onMenu={() => setTarget(item)} />
        ))}
      </List>
      <Confirm
        open={target !== null}
        onClose={() => setTarget(null)}
        title="Remove from queue?"
        description={target ? queueTitle(target) : ""}
        confirmLabel="Remove"
        danger
        onConfirm={async () => {
          if (!target) return;
          await run(() => onRemove(target.id, { removeFromClient, blocklist }), "Removed from queue");
          onRefresh();
        }}
      >
        <div className="card px-3 mt-3">
          <Toggle checked={removeFromClient} onChange={setRemoveFromClient} label="Remove from download client" />
          <div className="border-t border-border" />
          <Toggle checked={blocklist} onChange={setBlocklist} label="Add to blocklist" description="Prevents this release from being grabbed again" />
        </div>
      </Confirm>
    </>
  );
}

// ---------------------------------------------------------------- Calendar navigation

export interface WeekRange {
  start: Date;
  end: Date;
}

export function defaultWeekRange(offsetWeeks = 0): WeekRange {
  const today = startOfDay(new Date());
  const start = addDays(today, -7 + offsetWeeks * 7);
  const end = addDays(today, 7 + offsetWeeks * 7);
  return { start, end };
}

export function WeekNavigator({ offset, onChange }: { offset: number; onChange: (offset: number) => void }) {
  const range = defaultWeekRange(offset);
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <IconButton label="Previous" onClick={() => onChange(offset - 1)}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <button type="button" onClick={() => onChange(0)} className="text-sm font-medium press">
        {shortDate(range.start)} – {shortDate(range.end)}
      </button>
      <IconButton label="Next" onClick={() => onChange(offset + 1)}>
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}

// ---------------------------------------------------------------- History

export function historyEvent(type?: string): { label: string; color: string } {
  switch (type) {
    case "grabbed":
      return { label: "Grabbed", color: "qbittorrent" };
    case "downloadFolderImported":
      return { label: "Imported", color: "nzbget" };
    case "downloadFailed":
      return { label: "Failed", color: "bazarr" };
    case "episodeFileDeleted":
    case "movieFileDeleted":
      return { label: "Deleted", color: "bazarr" };
    case "episodeFileRenamed":
    case "movieFileRenamed":
      return { label: "Renamed", color: "muted" };
    case "downloadIgnored":
      return { label: "Ignored", color: "muted" };
    case "seriesFolderImported":
      return { label: "Folder imported", color: "nzbget" };
    default:
      return { label: type ?? "Event", color: "muted" };
  }
}

export function historyTitle(r: ArrHistoryRecord): string {
  if (r.series?.title && r.episode) {
    const s = String(r.episode.seasonNumber ?? 0).padStart(2, "0");
    const e = String(r.episode.episodeNumber ?? 0).padStart(2, "0");
    return `${r.series.title} · S${s}E${e}`;
  }
  if (r.movie?.title) return `${r.movie.title}${r.movie.year ? ` (${r.movie.year})` : ""}`;
  return r.sourceTitle ?? "Unknown";
}

export function ArrHistoryList({ fetchPage, queryKey }: { fetchPage: (page: number) => Promise<ArrPage<ArrHistoryRecord>>; queryKey: unknown[] }) {
  const [pages, setPages] = useState<ArrPage<ArrHistoryRecord>[]>([]);
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: [...queryKey, "history", page],
    queryFn: async () => {
      const p = await fetchPage(page);
      setPages((prev) => {
        const next = prev.filter((x) => x.page !== p.page);
        next.push(p);
        return next.sort((a, b) => a.page - b.page);
      });
      return p;
    },
  });
  const records = pages.flatMap((p) => p.records);
  const total = pages[0]?.totalRecords ?? 0;
  const hasMore = records.length < total;

  if (q.isLoading && records.length === 0) return <Loading />;
  if (q.error && records.length === 0) return <ErrorBox error={q.error} retry={() => q.refetch()} />;
  if (records.length === 0) return <Empty title="No history yet" />;

  return (
    <>
      <List>
        {records.map((r) => {
          const ev = historyEvent(r.eventType);
          return (
            <Row key={r.id}>
              <div className="text-sm font-medium truncate">{historyTitle(r)}</div>
              {r.sourceTitle && r.sourceTitle !== historyTitle(r) && <div className="text-[11px] text-muted truncate">{r.sourceTitle}</div>}
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                <Badge color={ev.color}>{ev.label}</Badge>
                {r.quality?.quality?.name && <Badge>{r.quality.quality.name}</Badge>}
                {r.data?.indexer && <span>{r.data.indexer}</span>}
                <span title={shortDateTime(r.date)}>{relative(r.date)}</span>
              </div>
            </Row>
          );
        })}
      </List>
      <LoadMore onReach={() => setPage((p) => p + 1)} loading={q.isFetching} hasMore={hasMore} />
    </>
  );
}

// ---------------------------------------------------------------- System

export function ArrSystemPanel({
  status,
  health,
  diskSpace,
  isLoading,
  error,
  onRefresh,
  onRssSync,
  onSearchMissing,
  queueSize,
}: {
  status?: ArrSystemStatus;
  health?: ArrHealthItem[];
  diskSpace?: ArrDiskSpace[];
  isLoading: boolean;
  error: unknown;
  onRefresh: () => void;
  onRssSync: () => Promise<unknown>;
  onSearchMissing: () => Promise<unknown>;
  queueSize?: number;
}) {
  const run = useAction();
  const [busy, setBusy] = useState<"rss" | "missing" | null>(null);
  if (isLoading && !status) return <Loading />;
  if (error && !status) return <ErrorBox error={error} retry={onRefresh} />;

  const wrap = async (which: "rss" | "missing", work: () => Promise<unknown>, msg: string) => {
    setBusy(which);
    try {
      await run(work, msg);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => wrap("rss", onRssSync, "RSS sync started")} loading={busy === "rss"}>
          <Rss className="size-4" /> RSS sync
        </Button>
        <Button onClick={() => wrap("missing", onSearchMissing, "Search started")} loading={busy === "missing"}>
          <Search className="size-4" /> Search missing
        </Button>
      </div>

      {health && health.length > 0 && (
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Health</div>
          <List>
            {health.map((h, i) => {
              const hl = healthLabel(h.type);
              return (
                <Row key={i}>
                  <div className="flex items-start gap-2">
                    <Badge color={hl.color} className="mt-0.5">
                      {hl.label}
                    </Badge>
                    <div className="min-w-0">
                      <div className="text-sm break-words">{h.message}</div>
                      {safeHref(h.wikiUrl) && (
                        <a href={safeHref(h.wikiUrl)} target="_blank" rel="noreferrer" className="text-[11px] text-accent">
                          Learn more
                        </a>
                      )}
                    </div>
                  </div>
                </Row>
              );
            })}
          </List>
        </div>
      )}
      {health && health.length === 0 && <div className="text-xs text-green-400 px-1">No health issues.</div>}

      {diskSpace && diskSpace.length > 0 && (
        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Disk space</div>
          <List>
            {diskSpace.map((d, i) => {
              const total = d.totalSpace ?? 0;
              const free = d.freeSpace ?? 0;
              const used = total > 0 ? (total - free) / total : 0;
              return (
                <div key={i} className="px-3 py-2.5">
                  <div className="flex justify-between text-sm">
                    <span className="truncate">{d.label || d.path}</span>
                    <span className="text-muted shrink-0">{bytes(free)} free</span>
                  </div>
                  <ProgressBar value={used} color={used > 0.9 ? "bazarr" : used > 0.75 ? "radarr" : "accent"} className="mt-1.5" />
                  <div className="mt-1 text-[11px] text-muted">
                    {bytes(total - free)} of {bytes(total)} used
                  </div>
                </div>
              );
            })}
          </List>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">About</div>
        <List>
          <DetailRow label="Version" value={status?.version} />
          <DetailRow label="Branch" value={status?.branch} />
          <DetailRow label="OS" value={[status?.osName, status?.osVersion].filter(Boolean).join(" ")} />
          <DetailRow label="Runtime" value={status?.runtimeVersion} />
          <DetailRow label="Database" value={[status?.databaseType, status?.databaseVersion].filter(Boolean).join(" ")} />
          <DetailRow label="Docker" value={status?.isDocker ? "Yes" : "No"} />
          <DetailRow label="Started" value={status?.startTime ? `${relative(status.startTime)} (${shortDateTime(status.startTime)})` : "—"} />
          <DetailRow label="Queue" value={queueSize ?? "—"} />
          <DetailRow label="App data" value={status?.appData} />
        </List>
      </div>
      <div className="flex justify-center">
        <Button variant="ghost" size="sm" onClick={onRefresh}>
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </div>
    </div>
  );
}

/** Tiny helper: refresh button that invalidates a key prefix. */
export function RefreshButton({ queryKey, spinning }: { queryKey: unknown[]; spinning?: boolean }) {
  const qc = useQueryClient();
  return (
    <IconButton label="Refresh" onClick={() => qc.invalidateQueries({ queryKey })}>
      <RefreshCw className={cx("size-4", spinning && "animate-spin")} />
    </IconButton>
  );
}
