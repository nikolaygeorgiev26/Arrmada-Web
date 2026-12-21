/**
 * Sheets opened from the media detail context menu (see MediaMenu.tsx): edit forms, per-title history,
 * interactive release search, manual import and file deletion, for both Radarr movies and Sonarr series.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, relative, shortDateTime } from "@/lib/format";
import { Badge, Button, Confirm, Empty, ErrorBox, Field, List, Row, Select, Sheet, SortPicker, Toggle, cx, useAction, type SortDir } from "@/components/ui";
import { ReleaseStats, ScoreChip } from "@/components/ReleaseStats";
import { historyEvent } from "./components";
import type { ArrHistoryRecord, ArrManualImportItem, ArrRelease } from "./types";
import * as radarr from "@/services/radarr/api";
import * as sonarr from "@/services/sonarr/api";
import type { RadarrMovie } from "@/services/radarr/types";
import type { SonarrSeries } from "@/services/sonarr/types";

// ---------------------------------------------------------------- Edit

const AVAILABILITY = [
  { value: "announced", label: "Announced" },
  { value: "inCinemas", label: "In Cinemas" },
  { value: "released", label: "Released" },
];
const SERIES_TYPES = [
  { value: "standard", label: "Standard" },
  { value: "daily", label: "Daily" },
  { value: "anime", label: "Anime" },
];

export function EditMovieSheet({ open, onClose, service, movie }: { open: boolean; onClose: () => void; service: Service; movie: RadarrMovie }) {
  const qc = useQueryClient();
  const run = useAction();
  const profiles = useQuery({ queryKey: ["radarr", service.id, "profiles"], queryFn: () => radarr.getQualityProfiles(service.id), staleTime: 300_000, enabled: open });
  const [draft, setDraft] = useState(movie);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setDraft(movie);
  }, [open, movie]);

  const save = async () => {
    setBusy(true);
    const ok = await run(() => radarr.updateMovie(service.id, draft), "Movie updated");
    setBusy(false);
    if (ok) {
      qc.invalidateQueries({ queryKey: ["radarr", service.id] });
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit Media"
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" color="radarr" loading={busy} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="card px-3">
          <Toggle checked={!!draft.monitored} onChange={(monitored) => setDraft({ ...draft, monitored })} label="Monitored" description="Search for and upgrade this movie automatically" />
        </div>
        <Field label="Quality profile">
          <Select value={draft.qualityProfileId ?? ""} onChange={(e) => setDraft({ ...draft, qualityProfileId: Number(e.target.value) })}>
            {(profiles.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Minimum availability" hint="When Radarr may start searching">
          <Select value={draft.minimumAvailability ?? "released"} onChange={(e) => setDraft({ ...draft, minimumAvailability: e.target.value })}>
            {AVAILABILITY.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Path">
          <div className="break-all rounded-xl bg-surface px-3 py-2.5 text-sm text-muted">{draft.path}</div>
        </Field>
      </div>
    </Sheet>
  );
}

export function EditSeriesSheet({ open, onClose, service, series }: { open: boolean; onClose: () => void; service: Service; series: SonarrSeries }) {
  const qc = useQueryClient();
  const run = useAction();
  const profiles = useQuery({ queryKey: ["sonarr", service.id, "profiles"], queryFn: () => sonarr.getQualityProfiles(service.id), staleTime: 300_000, enabled: open });
  const [draft, setDraft] = useState(series);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setDraft(series);
  }, [open, series]);

  const save = async () => {
    setBusy(true);
    const ok = await run(() => sonarr.updateSeries(service.id, draft), "Series updated");
    setBusy(false);
    if (ok) {
      qc.invalidateQueries({ queryKey: ["sonarr", service.id] });
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit Series"
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" color="sonarr" loading={busy} onClick={save}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="card px-3">
          <Toggle checked={!!draft.monitored} onChange={(monitored) => setDraft({ ...draft, monitored })} label="Monitored" description="Search for new episodes automatically" />
          <div className="border-t border-border" />
          <Toggle checked={!!draft.seasonFolder} onChange={(seasonFolder) => setDraft({ ...draft, seasonFolder })} label="Season folders" description="Store episodes in one folder per season" />
        </div>
        <Field label="Quality profile">
          <Select value={draft.qualityProfileId ?? ""} onChange={(e) => setDraft({ ...draft, qualityProfileId: Number(e.target.value) })}>
            {(profiles.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Series type">
          <Select value={draft.seriesType ?? "standard"} onChange={(e) => setDraft({ ...draft, seriesType: e.target.value })}>
            {SERIES_TYPES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Path">
          <div className="break-all rounded-xl bg-surface px-3 py-2.5 text-sm text-muted">{draft.path}</div>
        </Field>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- History

export function HistorySheet({ open, onClose, title, queryKey, fetch }: { open: boolean; onClose: () => void; title: string; queryKey: unknown[]; fetch: () => Promise<ArrHistoryRecord[]> }) {
  const q = useQuery({ queryKey: [...queryKey, "title-history"], queryFn: fetch, enabled: open, staleTime: 30_000 });
  const records = useMemo(() => [...(q.data ?? [])].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")), [q.data]);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {q.isLoading ? (
        <Busy>Loading history…</Busy>
      ) : q.error ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : records.length === 0 ? (
        <Empty title="No history yet" />
      ) : (
        <List className="mb-2">
          {records.map((r) => {
            const ev = historyEvent(r.eventType);
            const ep = r.episode ? `S${String(r.episode.seasonNumber ?? 0).padStart(2, "0")}E${String(r.episode.episodeNumber ?? 0).padStart(2, "0")}` : undefined;
            return (
              <Row key={r.id}>
                <div className="truncate text-sm font-medium">{r.sourceTitle ?? ev.label}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                  <Badge color={ev.color}>{ev.label}</Badge>
                  {ep && <Badge>{ep}</Badge>}
                  {r.quality?.quality?.name && <Badge>{r.quality.quality.name}</Badge>}
                  {r.data?.indexer && <span>{r.data.indexer}</span>}
                  {r.data?.downloadClient && <span>{r.data.downloadClient}</span>}
                  <span title={shortDateTime(r.date)}>{relative(r.date)}</span>
                </div>
                {r.data?.message && <div className="mt-1 text-[11px] text-amber-300/90">{r.data.message}</div>}
              </Row>
            );
          })}
        </List>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- Interactive search

type ReleaseSort = "relevance" | "size" | "score" | "indexer";

const RELEASE_SORTS: Array<{ value: ReleaseSort; label: string }> = [
  { value: "relevance", label: "Relevance" },
  { value: "size", label: "Size" },
  { value: "score", label: "Score" },
  { value: "indexer", label: "Indexer" },
];

/** The direction each key starts in when picked: biggest / best first, indexers A→Z. */
const DEFAULT_DIR: Record<ReleaseSort, SortDir> = { relevance: "desc", size: "desc", score: "desc", indexer: "asc" };

/** Approved first, then by custom format score, then by seeders / recency. */
function byRelevance(a: ArrRelease, b: ArrRelease): number {
  return Number(!!b.approved) - Number(!!a.approved) || (b.customFormatScore ?? 0) - (a.customFormatScore ?? 0) || (b.seeders ?? 0) - (a.seeders ?? 0) || (a.ageHours ?? 0) - (b.ageHours ?? 0);
}

function sortReleases(list: ArrRelease[], sort: ReleaseSort, dir: SortDir): ArrRelease[] {
  const ranked = [...list].sort(byRelevance);
  if (sort === "relevance") return ranked;
  const sign = dir === "asc" ? 1 : -1;
  // Array.sort is stable, so ties keep their relevance order.
  return ranked.sort((a, b) => {
    switch (sort) {
      case "size":
        return sign * ((a.size ?? 0) - (b.size ?? 0));
      case "score":
        return sign * ((a.customFormatScore ?? 0) - (b.customFormatScore ?? 0));
      case "indexer":
        return sign * (a.indexer ?? "").localeCompare(b.indexer ?? "", undefined, { sensitivity: "base" });
    }
  });
}

export function InteractiveSearchSheet({
  open,
  onClose,
  title,
  color,
  queryKey,
  fetch,
  onGrab,
  header,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  color: string;
  queryKey: unknown[];
  fetch: () => Promise<ArrRelease[]>;
  onGrab: (release: ArrRelease) => Promise<unknown>;
  /** Optional controls above the list (e.g. the season picker for series). */
  header?: ReactNode;
}) {
  const run = useAction();
  const [pick, setPick] = useState<ArrRelease | null>(null);
  const q = useQuery({ queryKey: [...queryKey, "releases"], queryFn: fetch, enabled: open, staleTime: 5 * 60_000, retry: 0 });
  const [sort, setSort] = useState<ReleaseSort>("relevance");
  const [dir, setDir] = useState<SortDir>("desc");
  const releases = useMemo(() => sortReleases(q.data ?? [], sort, dir), [q.data, sort, dir]);

  return (
    <>
      <Sheet open={open} onClose={onClose} title={title}>
        {header}
        {q.isFetching && !q.data ? (
          <Busy>Searching indexers… this can take a moment.</Busy>
        ) : q.error ? (
          <ErrorBox error={q.error} retry={() => q.refetch()} />
        ) : releases.length === 0 ? (
          <Empty title="No releases found" description="No indexer returned anything for this title." />
        ) : (
          <div className="mb-2 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-xs text-muted">{releases.length} releases · tap to grab</span>
              <SortPicker
                value={sort}
                onChange={(v) => {
                  setSort(v);
                  setDir(DEFAULT_DIR[v]);
                }}
                dir={dir}
                onDirChange={setDir}
                options={RELEASE_SORTS}
                fixed={["relevance"]}
              />
            </div>
            {releases.map((r) => (
              <button key={r.guid} type="button" onClick={() => setPick(r)} className={cx("card w-full px-3 py-2.5 text-left press", r.rejected && "opacity-75")}>
                <div className="flex items-start gap-2">
                  <span className={cx("mt-0.5 shrink-0 [&>svg]:size-4", r.rejected ? "text-amber-400" : "text-green-400")}>{r.rejected ? <ThumbsDown /> : <ThumbsUp />}</span>
                  <div className="min-w-0 flex-1 break-words text-[13px] font-medium leading-snug">{r.title}</div>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{r.quality?.quality?.name ? <Badge color={color}>{r.quality.quality.name}</Badge> : <Badge>Unknown quality</Badge>}</span>
                  <ScoreChip score={r.customFormatScore ?? 0} />
                </div>
                <ReleaseStats release={r} className="mt-1.5" />
                {r.rejected && r.rejections && r.rejections.length > 0 && <div className="mt-1.5 text-[11px] text-amber-300/90">{r.rejections.join(" · ")}</div>}
              </button>
            ))}
          </div>
        )}
      </Sheet>
      <Confirm
        open={pick !== null}
        onClose={() => setPick(null)}
        title="Grab this release?"
        description={pick?.rejected ? "This release was rejected by your rules; grabbing it overrides them." : "It will be sent to your download client."}
        confirmLabel="Grab"
        onConfirm={async () => {
          if (!pick) return;
          const ok = await run(() => onGrab(pick), "Release grabbed");
          if (ok) onClose();
        }}
      >
        <div className="mt-3 break-words rounded-xl bg-surface px-3 py-2.5 text-[13px]">{pick?.title}</div>
      </Confirm>
    </>
  );
}

// ---------------------------------------------------------------- Manual import

export function ManualImportSheet({
  open,
  onClose,
  title,
  color,
  folder,
  queryKey,
  fetch,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  color: string;
  folder?: string;
  queryKey: unknown[];
  fetch: () => Promise<ArrManualImportItem[]>;
  onImport: (files: ArrManualImportItem[]) => Promise<unknown>;
}) {
  const run = useAction();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: [...queryKey, "manual-import"], queryFn: fetch, enabled: open && !!folder, staleTime: 0, retry: 0 });
  useEffect(() => {
    if (!open) setSelected(new Set());
  }, [open]);

  const items = q.data ?? [];
  const importable = (f: ArrManualImportItem) => !f.rejections?.length && !!f.quality;
  const toggle = (path: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  const chosen = items.filter((f) => selected.has(f.path));

  const doImport = async () => {
    setBusy(true);
    const ok = await run(() => onImport(chosen), `Importing ${chosen.length} file${chosen.length === 1 ? "" : "s"}`);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" color={color} disabled={chosen.length === 0} loading={busy} onClick={doImport}>
            Import{chosen.length ? ` (${chosen.length})` : ""}
          </Button>
        </>
      }
    >
      {folder && <div className="mb-3 break-all text-xs text-muted">{folder}</div>}
      {!folder ? (
        <Empty title="No folder" description="This title has no path yet." />
      ) : q.isLoading ? (
        <Busy>Scanning folder…</Busy>
      ) : q.error ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty title="Nothing to import" description="No new video files were found in this folder." />
      ) : (
        <div className="mb-2 flex flex-col gap-2">
          {items.map((f) => {
            const ok = importable(f);
            const on = selected.has(f.path);
            const eps = f.episodes?.map((e) => `S${String(e.seasonNumber ?? 0).padStart(2, "0")}E${String(e.episodeNumber ?? 0).padStart(2, "0")}`).join(", ");
            return (
              <button key={f.path} type="button" disabled={!ok} onClick={() => toggle(f.path)} className={cx("card flex w-full items-start gap-3 px-3 py-2.5 text-left press disabled:opacity-60")}>
                <span className={cx("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border", on ? "border-transparent text-white" : "border-white/30")} style={on ? { background: `var(--color-${color})` } : undefined}>
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="break-words text-[13px] font-medium leading-snug">{f.relativePath ?? f.name ?? f.path}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                    {f.quality?.quality?.name && <Badge color={color}>{f.quality.quality.name}</Badge>}
                    {eps && <Badge>{eps}</Badge>}
                    {f.size ? <span>{bytes(f.size)}</span> : null}
                    {f.releaseGroup && <span>{f.releaseGroup}</span>}
                  </div>
                  {f.rejections && f.rejections.length > 0 && <div className="mt-1 text-[11px] text-amber-300/90">{f.rejections.map((r) => r.reason).filter(Boolean).join(" · ")}</div>}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

// ---------------------------------------------------------------- Delete files

export function DeleteMovieFileConfirm({ open, onClose, service, movie }: { open: boolean; onClose: () => void; service: Service; movie: RadarrMovie }) {
  const qc = useQueryClient();
  const run = useAction();
  const file = movie.movieFile;
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title="Delete file?"
      description="The movie stays in Radarr; only the file on disk is deleted. This cannot be undone."
      confirmLabel="Delete File"
      danger
      onConfirm={async () => {
        if (!file?.id) return;
        const ok = await run(() => radarr.deleteMovieFile(service.id, file.id!), "File deleted");
        if (ok) qc.invalidateQueries({ queryKey: ["radarr", service.id] });
      }}
    >
      <div className="mt-3 break-all rounded-xl bg-surface px-3 py-2.5 text-[13px]">
        {file?.relativePath ?? file?.path}
        {file?.size ? <span className="text-muted"> · {bytes(file.size)}</span> : null}
      </div>
    </Confirm>
  );
}

export function DeleteEpisodeFilesConfirm({ open, onClose, service, series, episodeFileIds }: { open: boolean; onClose: () => void; service: Service; series: SonarrSeries; episodeFileIds: number[] }) {
  const qc = useQueryClient();
  const run = useAction();
  const n = episodeFileIds.length;
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title={`Delete ${n} episode file${n === 1 ? "" : "s"}?`}
      description="The series stays in Sonarr; only the files on disk are deleted. This cannot be undone."
      confirmLabel="Delete Files"
      danger
      onConfirm={async () => {
        if (!n) return;
        const ok = await run(() => sonarr.deleteEpisodeFiles(service.id, episodeFileIds), "Files deleted");
        if (ok) qc.invalidateQueries({ queryKey: ["sonarr", service.id] });
      }}
    >
      <div className="mt-3 rounded-xl bg-surface px-3 py-2.5 text-[13px]">
        {series.title}
        {series.statistics?.sizeOnDisk ? <span className="text-muted"> · {bytes(series.statistics.sizeOnDisk)}</span> : null}
      </div>
    </Confirm>
  );
}

// ---------------------------------------------------------------- Bits

function Busy({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 py-8 text-sm text-muted">
      <Loader2 className="size-4 animate-spin" />
      {children}
    </div>
  );
}
