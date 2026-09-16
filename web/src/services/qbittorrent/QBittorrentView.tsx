import { useMemo, useState } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Turtle, Plus, Pause, Play, Gauge, MoreHorizontal, ClipboardPaste, ArrowDownCircle, AlertTriangle, Check, ArrowUpDown, Tag, ListFilter } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, speed, percent, releaseName } from "@/lib/format";
import {
  Page,
  Section,
  List,
  Badge,
  ProgressBar,
  HeroStat,
  PillSelect,
  Loading,
  ErrorBox,
  Empty,
  Button,
  IconButton,
  Chips,
  Field,
  Input,
  Select,
  Toggle,
  Sheet,
  Confirm,
  ActionSheet,
  useAction,
  cx,
  inputClass,
} from "@/components/ui";
import * as api from "./api";
import { type QBTorrent, type QBFilter, matchesFilter, stateLabel, stateColor, isPaused, isError, isDownloading, isSeeding, etaText } from "./types";
import TorrentDetail from "./TorrentDetail";

type SortKey = "added_on" | "name" | "progress" | "dlspeed" | "size" | "ratio";

/* Quick filters. There is no "All" chip: tapping the active chip again clears it. */
const FILTERS: Array<{ value: QBFilter; label: string }> = [
  { value: "downloading", label: "Downloading" },
  { value: "paused", label: "Paused" },
  { value: "error", label: "Error" },
];

const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: "added_on", label: "Added" },
  { value: "name", label: "Name" },
  { value: "progress", label: "Progress" },
  { value: "dlspeed", label: "Download speed" },
  { value: "size", label: "Size" },
  { value: "ratio", label: "Ratio" },
];

export function QBTorrentRow({ torrent: t, serviceId, onClick }: { torrent: QBTorrent; serviceId: string; onClick?: () => void }) {
  void serviceId;
  const color = stateColor(t.state);
  const done = t.progress >= 1;
  const paused = isPaused(t.state);
  const StateIcon = isError(t.state) ? AlertTriangle : paused ? Pause : done ? (t.upspeed > 0 ? ArrowUp : Check) : ArrowDown;
  const live = t.dlspeed > 0 || t.upspeed > 0;

  // Right-hand line under the bar: what matters for this state.
  const right: string[] = [];
  if (!done) {
    if (t.dlspeed > 0) right.push(`↓ ${speed(t.dlspeed)}`, `ETA ${etaText(t.eta)}`);
    else right.push(`${bytes(t.amount_left)} left`);
  } else {
    if (t.upspeed > 0) right.push(`↑ ${speed(t.upspeed)}`);
    right.push(`ratio ${t.ratio.toFixed(2)}`);
  }

  return (
    <div className={cx("flex gap-3 px-3 py-3", onClick && "press cursor-pointer active:bg-surface-2")} onClick={onClick}>
      <div
        className={cx("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", live && !done && "animate-pulse")}
        style={{ background: `color-mix(in srgb, var(--color-${color}) 16%, transparent)`, color: `var(--color-${color})` }}
      >
        <StateIcon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium leading-snug line-clamp-2 break-words">{releaseName(t.name)}</div>
        <div className="mt-2 flex items-center gap-2">
          <ProgressBar value={t.progress} color={color} className="flex-1" />
          <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums" style={{ color: `var(--color-${color})` }}>
            {percent(t.progress, done ? 0 : 1)}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
          {/* The icon + colours already say downloading / seeding / paused; only errors get a text label. */}
          <span className="flex min-w-0 items-center gap-1.5">
            {isError(t.state) && <Badge color={color}>{stateLabel(t.state)}</Badge>}
            {t.category && <span className="truncate rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-text/80">{t.category}</span>}
          </span>
          <span className="shrink-0 whitespace-nowrap tabular-nums">{[bytes(t.size), ...right].join(" · ")}</span>
        </div>
      </div>
    </div>
  );
}

export default function QBittorrentView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<TorrentList service={service} basePath={basePath} />} />
      <Route path="torrent/:hash" element={<TorrentDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

function TorrentList({ service, basePath }: { service: Service; basePath: string }) {
  const id = service.id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useAction();

  const [filter, setFilter] = useState<QBFilter>("all");
  const [sort, setSort] = useState<SortKey>("added_on");
  const [category, setCategory] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showLimits, setShowLimits] = useState(false);
  const [menuTorrent, setMenuTorrent] = useState<QBTorrent | null>(null);
  const [showTools, setShowTools] = useState(false);
  const [catTorrent, setCatTorrent] = useState<QBTorrent | null>(null);
  const [deleteTorrent, setDeleteTorrent] = useState<QBTorrent | null>(null);
  const [deleteFiles, setDeleteFiles] = useState(false);

  const torrents = useQuery({ queryKey: ["qb", id, "torrents"], queryFn: () => api.getTorrents(id), refetchInterval: 3000 });
  const transfer = useQuery({ queryKey: ["qb", id, "transfer"], queryFn: () => api.getTransferInfo(id), refetchInterval: 3000 });
  const categories = useQuery({ queryKey: ["qb", id, "categories"], queryFn: () => api.getCategories(id), staleTime: 60_000 });
  const alt = useQuery({ queryKey: ["qb", id, "alt"], queryFn: () => api.getAltSpeedEnabled(id), refetchInterval: 10_000 });

  const refresh = () => qc.invalidateQueries({ queryKey: ["qb", id] });
  const act = (work: () => Promise<unknown>, msg?: string) => run(async () => { await work(); refresh(); }, msg);

  const list = useMemo(() => {
    const all = torrents.data ?? [];
    const filtered = all.filter((t) => matchesFilter(t, filter) && (!category || t.category === category));
    const sorted = [...filtered].sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      return (b[sort] as number) - (a[sort] as number);
    });
    return sorted;
  }, [torrents.data, filter, category, sort]);

  const all = torrents.data ?? [];
  const counts = useMemo(() => {
    const c: Record<QBFilter, number> = { all: all.length, downloading: 0, seeding: 0, completed: 0, paused: 0, error: 0 };
    for (const t of all) {
      if (matchesFilter(t, "downloading")) c.downloading++;
      if (matchesFilter(t, "seeding")) c.seeding++;
      if (matchesFilter(t, "completed")) c.completed++;
      if (matchesFilter(t, "paused")) c.paused++;
      if (matchesFilter(t, "error")) c.error++;
    }
    return c;
  }, [all]);
  const dlActive = all.filter((t) => isDownloading(t.state) && t.dlspeed > 0).length;
  const seedActive = all.filter((t) => isSeeding(t.state) && t.upspeed > 0).length;
  const categoryNames = Object.keys(categories.data ?? {}).sort();
  const filterOptions = FILTERS.filter((f) => counts[f.value] > 0 || f.value === filter).map((f) => ({
    value: f.value,
    label: (
      <span className="flex items-center gap-1.5">
        {f.label}
        <span className={cx("rounded-full px-1.5 text-[10px] tabular-nums", filter === f.value ? "bg-white/25" : "bg-white/10")}>{counts[f.value]}</span>
      </span>
    ),
  }));

  return (
    <Page>
      {/* Transfer summary */}
      <div className="card mt-2 overflow-hidden">
        <div className="grid grid-cols-2">
          <HeroStat icon={<ArrowDown className="size-3.5" />} label="Download" value={speed(transfer.data?.dl_info_speed)} sub={`${dlActive} active · ${bytes(transfer.data?.dl_info_data)} this session`} color="qbittorrent" active={(transfer.data?.dl_info_speed ?? 0) > 0} />
          <HeroStat icon={<ArrowUp className="size-3.5" />} label="Upload" value={speed(transfer.data?.up_info_speed)} sub={`${seedActive} seeding · ${bytes(transfer.data?.up_info_data)} this session`} color="nzbget" active={(transfer.data?.up_info_speed ?? 0) > 0} />
        </div>
        <div className="flex items-center gap-2 px-3 pb-3 pt-0.5">
          <button
            type="button"
            onClick={() => act(() => api.toggleAltSpeed(id), alt.data ? "Alternative speed off" : "Alternative speed on")}
            className={cx("flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium press", alt.data ? "bg-green-500/20 text-green-300" : "bg-white/[0.06] text-muted")}
          >
            <Turtle className="size-3.5" />
            Alt speed {alt.data === undefined ? "" : alt.data ? "on" : "off"}
          </button>
          <button type="button" onClick={() => setShowLimits(true)} className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-muted press">
            <Gauge className="size-3.5" />
            Limits
          </button>
          <span className="ml-auto text-[11px] text-muted tabular-nums">{all.length} torrent{all.length === 1 ? "" : "s"}</span>
        </div>
      </div>

      {/* Filters + actions */}
      {filterOptions.length > 0 && <Chips value={filter} onChange={(v) => setFilter(v === filter ? "all" : v)} options={filterOptions} className="-mx-4 px-4 mt-3" />}
      <div className="mt-2 flex items-center gap-2">
        <PillSelect icon={<ArrowUpDown className="size-3.5" />} value={sort} onChange={(v) => setSort(v as SortKey)} options={SORTS.map((o) => ({ value: o.value, label: o.label }))} />
        {categoryNames.length > 0 && (
          <PillSelect icon={<Tag className="size-3.5" />} value={category} onChange={setCategory} options={[{ value: "", label: "All categories" }, ...categoryNames.map((c) => ({ value: c, label: c }))]} />
        )}
        <div className="ml-auto flex items-center gap-2">
          <IconButton label="More" onClick={() => setShowTools(true)}>
            <MoreHorizontal className="size-4" />
          </IconButton>
          <button type="button" aria-label="Add torrent" onClick={() => setShowAdd(true)} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-white press">
            <Plus className="size-5" />
          </button>
        </div>
      </div>

      <ActionSheet
        open={showTools}
        onClose={() => setShowTools(false)}
        title="Torrents"
        items={[
          { label: "Pause all", icon: <Pause />, onClick: () => act(() => api.pauseAll(id), "Paused all") },
          { label: "Resume all", icon: <Play />, onClick: () => act(() => api.resumeAll(id), "Resumed all") },
          { label: "Speed limits…", icon: <Gauge />, onClick: () => setShowLimits(true) },
          { label: alt.data ? "Turn alternative speed off" : "Turn alternative speed on", icon: <Turtle />, onClick: () => act(() => api.toggleAltSpeed(id)) },
        ]}
      />

      <Section
        title={<span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{torrents.data ? (list.length === all.length ? `${all.length} torrents` : `${list.length} of ${all.length} torrents`) : "Torrents"}</span>}
        action={filter !== "all" || category ? (
          <button type="button" onClick={() => { setFilter("all"); setCategory(""); }} className="flex items-center gap-1 text-xs text-accent press">
            <ListFilter className="size-3.5" /> Clear filters
          </button>
        ) : undefined}
        className="mt-4"
      >
        {torrents.isLoading ? (
          <Loading />
        ) : torrents.isError ? (
          <ErrorBox error={torrents.error} retry={() => torrents.refetch()} />
        ) : list.length === 0 ? (
          <Empty icon={<ArrowDownCircle />} title="No torrents" description={torrents.data?.length ? "Nothing matches the current filter." : "Add a magnet link to get started."} />
        ) : (
          <List dividers={false}>
            {list.map((t) => (
              <div key={t.hash} className="flex items-stretch">
                <div className="min-w-0 flex-1">
                  <QBTorrentRow torrent={t} serviceId={id} onClick={() => navigate(`${basePath}/torrent/${t.hash}`)} />
                </div>
                <button type="button" aria-label="Actions" className="px-2 text-muted press" onClick={() => setMenuTorrent(t)}>
                  <MoreHorizontal className="size-5" />
                </button>
              </div>
            ))}
          </List>
        )}
      </Section>

      <ActionSheet
        open={!!menuTorrent}
        onClose={() => setMenuTorrent(null)}
        title={menuTorrent?.name}
        items={
          menuTorrent
            ? [
                isPaused(menuTorrent.state)
                  ? { label: "Resume", icon: <Play />, onClick: () => act(() => api.resume(id, [menuTorrent.hash]), "Resumed") }
                  : { label: "Pause", icon: <Pause />, onClick: () => act(() => api.pause(id, [menuTorrent.hash]), "Paused") },
                { label: "Force recheck", onClick: () => act(() => api.recheck(id, [menuTorrent.hash]), "Rechecking") },
                { label: "Reannounce", onClick: () => act(() => api.reannounce(id, [menuTorrent.hash]), "Reannounced") },
                { label: "Move to top", onClick: () => act(() => api.topPrio(id, [menuTorrent.hash])) },
                { label: "Move to bottom", onClick: () => act(() => api.bottomPrio(id, [menuTorrent.hash])) },
                { label: "Set category…", onClick: () => setCatTorrent(menuTorrent) },
                { label: "Delete…", danger: true, onClick: () => { setDeleteFiles(false); setDeleteTorrent(menuTorrent); } },
              ]
            : []
        }
      />

      <ActionSheet
        open={!!catTorrent}
        onClose={() => setCatTorrent(null)}
        title="Set category"
        items={[
          { label: "(none)", onClick: () => catTorrent && act(() => api.setCategory(id, [catTorrent.hash], ""), "Category cleared") },
          ...categoryNames.map((c) => ({ label: c, onClick: () => catTorrent && act(() => api.setCategory(id, [catTorrent.hash], c), `Category: ${c}`) })),
        ]}
      />

      <Confirm
        open={!!deleteTorrent}
        onClose={() => setDeleteTorrent(null)}
        title="Delete torrent?"
        description={deleteTorrent?.name}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (deleteTorrent) await act(() => api.deleteTorrents(id, [deleteTorrent.hash], deleteFiles), "Deleted");
        }}
      >
        <div className="card px-3 mt-3">
          <Toggle checked={deleteFiles} onChange={setDeleteFiles} label="Also delete downloaded files" />
        </div>
      </Confirm>

      <AddTorrentSheet open={showAdd} onClose={() => setShowAdd(false)} serviceId={id} categories={categoryNames} onDone={refresh} />
      <SpeedLimitsSheet open={showLimits} onClose={() => setShowLimits(false)} serviceId={id} />
    </Page>
  );
}

function AddTorrentSheet({ open, onClose, serviceId, categories, onDone }: { open: boolean; onClose: () => void; serviceId: string; categories: string[]; onDone: () => void }) {
  const run = useAction();
  const [urls, setUrls] = useState("");
  const [category, setCategory] = useState("");
  const [savePath, setSavePath] = useState("");
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrls((u) => (u ? `${u}\n${text}` : text));
    } catch {
      // clipboard blocked
    }
  };

  const submit = async () => {
    const list = urls.split(/\s+/).map((s) => s.trim()).filter(Boolean);
    if (list.length === 0) return;
    setBusy(true);
    const ok = await run(() => api.addTorrent(serviceId, { urls: list, category: category || undefined, savepath: savePath || undefined, paused }), "Torrent added");
    setBusy(false);
    if (ok) {
      setUrls("");
      onDone();
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add torrent"
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" onClick={submit} loading={busy} disabled={!urls.trim()}>
            Add
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="Magnet links or URLs (one per line)">
          <textarea value={urls} onChange={(e) => setUrls(e.target.value)} rows={4} className={cx(inputClass, "!h-auto py-2 font-mono text-xs")} placeholder="magnet:?xt=urn:btih:…" />
          <Button size="sm" className="mt-2" onClick={paste}>
            <ClipboardPaste className="size-4" /> Paste
          </Button>
        </Field>
        <Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">(default)</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Save path" hint="Leave empty to use the default">
          <Input value={savePath} onChange={(e) => setSavePath(e.target.value)} placeholder="/downloads" />
        </Field>
        <div className="card px-3">
          <Toggle checked={paused} onChange={setPaused} label="Start paused" />
        </div>
      </div>
    </Sheet>
  );
}

function SpeedLimitsSheet({ open, onClose, serviceId }: { open: boolean; onClose: () => void; serviceId: string }) {
  const run = useAction();
  const prefs = useQuery({ queryKey: ["qb", serviceId, "prefs"], queryFn: () => api.getPreferences(serviceId), enabled: open });
  const [dl, setDl] = useState<string | null>(null);
  const [up, setUp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dlValue = dl ?? (prefs.data ? String(Math.round(prefs.data.dl_limit / 1024)) : "");
  const upValue = up ?? (prefs.data ? String(Math.round(prefs.data.up_limit / 1024)) : "");

  const submit = async () => {
    setBusy(true);
    const ok = await run(() => api.setGlobalLimits(serviceId, { dl: Number(dlValue || 0) * 1024, up: Number(upValue || 0) * 1024 }), "Speed limits updated");
    setBusy(false);
    if (ok) {
      prefs.refetch();
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Global speed limits"
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" onClick={submit} loading={busy}>
            Apply
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="Download limit (KB/s)" hint="0 = unlimited">
          <Input inputMode="numeric" value={dlValue} onChange={(e) => setDl(e.target.value)} />
        </Field>
        <Field label="Upload limit (KB/s)" hint="0 = unlimited">
          <Input inputMode="numeric" value={upValue} onChange={(e) => setUp(e.target.value)} />
        </Field>
        {prefs.data && (
          <div className="text-xs text-muted">
            Alternative limits: ↓ {prefs.data.alt_dl_limit ? `${Math.round(prefs.data.alt_dl_limit / 1024)} KB/s` : "unlimited"} · ↑ {prefs.data.alt_up_limit ? `${Math.round(prefs.data.alt_up_limit / 1024)} KB/s` : "unlimited"}
          </div>
        )}
      </div>
    </Sheet>
  );
}
