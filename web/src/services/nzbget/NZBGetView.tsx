import { useMemo, useState } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, HardDrive, Package, Pause, Play, Plus, Gauge, ScanSearch, MoreHorizontal, Inbox, AlertTriangle, Check, Wrench } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, speed, shortDateTime, duration, time, releaseName } from "@/lib/format";
import {
  Page,
  Section,
  List,
  Badge,
  ProgressBar,
  HeroStat,
  Segmented,
  Loading,
  ErrorBox,
  Empty,
  Button,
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
} from "@/components/ui";
import * as api from "./api";
import {
  type NZBGroup,
  type NZBHistoryItem,
  type NZBLogKind,
  groupSize,
  groupRemaining,
  groupProgress,
  statusLabel,
  statusColor,
  isGroupPaused,
  isPostProcessing,
  historySize,
  historyStatusColor,
  historyStatusLabel,
  PRIORITIES,
  priorityLabel,
  logKindColor,
  loHi,
} from "./types";
import NZBDetail from "./NZBDetail";

type Tab = "queue" | "history" | "log";

export function NZBGroupRow({ group, serviceId, onClick }: { group: NZBGroup; serviceId: string; onClick?: () => void }) {
  void serviceId;
  const color = statusColor(group.Status);
  const unhealthy = group.Health < 1000 && group.Health < group.CriticalHealth;
  const paused = isGroupPaused(group);
  const post = isPostProcessing(group);
  const size = groupSize(group);
  const progress = groupProgress(group);
  const live = !paused && !post && group.ActiveDownloads > 0;
  const StateIcon = unhealthy ? AlertTriangle : post ? Wrench : paused ? Pause : progress >= 1 ? Check : ArrowDown;
  const right = post ? group.PostInfoText || statusLabel(group.Status) : `${bytes(groupRemaining(group))} left`;
  return (
    <div className={cx("flex gap-3 px-3 py-3", onClick && "press cursor-pointer active:bg-surface-2")} onClick={onClick}>
      <div
        className={cx("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full", live && "animate-pulse")}
        style={{ background: `color-mix(in srgb, var(--color-${color}) 16%, transparent)`, color: `var(--color-${color})` }}
      >
        <StateIcon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium leading-snug line-clamp-2 break-words">{releaseName(group.NZBNicename || group.NZBName)}</div>
        <div className="mt-2 flex items-center gap-2">
          <ProgressBar value={progress} color={color} className="flex-1" />
          <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums" style={{ color: `var(--color-${color})` }}>
            {Math.round(progress * 100)}%
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
          <span className="flex min-w-0 items-center gap-1.5">
            {unhealthy && <Badge color={color}>{statusLabel(group.Status)}</Badge>}
            {group.Category && <span className="truncate rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-text/80">{group.Category}</span>}
            {group.MaxPriority !== 0 && <Badge color={group.MaxPriority > 0 ? "prowlarr" : "muted"}>{priorityLabel(group.MaxPriority)}</Badge>}
            {unhealthy && <Badge color="bazarr">Health {(group.Health / 10).toFixed(1)}%</Badge>}
          </span>
          <span className="shrink-0 whitespace-nowrap tabular-nums truncate max-w-[55%]">{[bytes(size), right].join(" · ")}</span>
        </div>
      </div>
    </div>
  );
}

export function NZBHistoryRow({ item, serviceId, onClick }: { item: NZBHistoryItem; serviceId: string; onClick?: () => void }) {
  void serviceId;
  return (
    <div className={cx("px-3 py-2.5", onClick && "press cursor-pointer active:bg-surface-2")} onClick={onClick}>
      <div className="text-sm font-medium leading-snug line-clamp-2 break-all">{item.Name}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Badge color={historyStatusColor(item.Status)}>{historyStatusLabel(item.Status)}</Badge>
        {item.Category && <Badge>{item.Category}</Badge>}
        {item.MarkStatus && item.MarkStatus !== "NONE" && <Badge color="seerr">{item.MarkStatus.toLowerCase()}</Badge>}
      </div>
      <div className="mt-1 text-[11px] text-muted truncate">
        {bytes(historySize(item))} · {shortDateTime(item.HistoryTime)}
        {item.DownloadTimeSec > 0 && ` · ${duration(item.DownloadTimeSec)}`}
      </div>
    </div>
  );
}

export default function NZBGetView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<NZBList service={service} basePath={basePath} />} />
      <Route path="nzb/:id" element={<NZBDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

function NZBList({ service, basePath }: { service: Service; basePath: string }) {
  const id = service.id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useAction();

  const [tab, setTab] = useState<Tab>("queue");
  const [logKind, setLogKind] = useState<NZBLogKind | "ALL">("ALL");
  const [showAdd, setShowAdd] = useState(false);
  const [showRate, setShowRate] = useState(false);
  const [menuGroup, setMenuGroup] = useState<NZBGroup | null>(null);
  const [prioGroup, setPrioGroup] = useState<NZBGroup | null>(null);
  const [catGroup, setCatGroup] = useState<NZBGroup | null>(null);
  const [deleteGroup, setDeleteGroup] = useState<NZBGroup | null>(null);
  const [menuHistory, setMenuHistory] = useState<NZBHistoryItem | null>(null);
  const [deleteHistoryItem, setDeleteHistoryItem] = useState<NZBHistoryItem | null>(null);

  const status = useQuery({ queryKey: ["nzb", id, "status"], queryFn: () => api.getStatus(id), refetchInterval: 3000 });
  const groups = useQuery({ queryKey: ["nzb", id, "groups"], queryFn: () => api.listGroups(id), refetchInterval: 3000 });
  const history = useQuery({ queryKey: ["nzb", id, "history"], queryFn: () => api.getHistory(id), enabled: tab === "history", refetchInterval: 15_000 });
  const log = useQuery({ queryKey: ["nzb", id, "log"], queryFn: () => api.getLog(id, 300), enabled: tab === "log", refetchInterval: 10_000 });

  const refresh = () => qc.invalidateQueries({ queryKey: ["nzb", id] });
  const act = (work: () => Promise<unknown>, msg?: string) => run(async () => { await work(); refresh(); }, msg);

  const s = status.data;
  const paused = !!(s?.DownloadPaused || s?.Download2Paused);
  const remaining = s ? loHi(s.RemainingSizeLo, s.RemainingSizeHi, s.RemainingSizeMB) : undefined;
  const freeDisk = s ? loHi(s.FreeDiskSpaceLo, s.FreeDiskSpaceHi, s.FreeDiskSpaceMB) : undefined;

  const logEntries = useMemo(() => {
    const all = [...(log.data ?? [])].sort((a, b) => b.ID - a.ID);
    return logKind === "ALL" ? all : all.filter((e) => e.Kind === logKind);
  }, [log.data, logKind]);

  const knownCategories = useMemo(() => {
    const set = new Set<string>();
    (groups.data ?? []).forEach((g) => g.Category && set.add(g.Category));
    (history.data ?? []).forEach((h) => h.Category && set.add(h.Category));
    return [...set].sort();
  }, [groups.data, history.data]);

  return (
    <Page>
      {/* Transfer summary */}
      <div className="card mt-2 overflow-hidden">
        <div className="grid grid-cols-2">
          <HeroStat
            icon={<ArrowDown className="size-3.5" />}
            label="Download"
            value={speed(s?.DownloadRate)}
            sub={!s ? "—" : paused ? "Paused" : s.DownloadRate > 0 ? `avg ${speed(s.AverageDownloadRate)}` : s.ServerStandBy ? "Idle" : "Active"}
            color="nzbget"
            active={(s?.DownloadRate ?? 0) > 0}
          />
          <HeroStat
            icon={<Package className="size-3.5" />}
            label="Remaining"
            value={remaining === undefined ? "—" : bytes(remaining)}
            sub={`${groups.data?.length ?? 0} in queue${remaining && s && s.DownloadRate > 0 ? ` · ETA ${duration(remaining / s.DownloadRate)}` : ""}`}
            color="qbittorrent"
            active={(remaining ?? 0) > 0}
          />
        </div>
        <div className="flex items-center gap-2 px-3 pb-3 pt-0.5">
          <button
            type="button"
            disabled={!s}
            onClick={() => act(() => (paused ? api.resumeDownload(id) : api.pauseDownload(id)), paused ? "Downloads resumed" : "Downloads paused")}
            className={cx("flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium press disabled:opacity-50", paused ? "bg-amber-400/20 text-amber-300" : "bg-white/[0.06] text-muted")}
          >
            {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" onClick={() => setShowRate(true)} className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-muted press">
            <Gauge className="size-3.5" />
            Limit
          </button>
          <button type="button" onClick={() => act(() => api.scan(id), "Scan started")} className="flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-muted press">
            <ScanSearch className="size-3.5" />
            Scan
          </button>
          <span className={cx("ml-auto flex items-center gap-1 text-[11px] tabular-nums", freeDisk !== undefined && freeDisk < 5 * 1024 ** 3 ? "text-red-400" : "text-muted")}>
            <HardDrive className="size-3" />
            {freeDisk === undefined ? "—" : bytes(freeDisk)} free
          </span>
        </div>
      </div>

      {status.isError && <ErrorBox error={status.error} compact />}

      {/* Tabs + add */}
      <div className="mt-3 flex items-center gap-2">
        <Segmented
          className="flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: "queue", label: groups.data?.length ? `Queue · ${groups.data.length}` : "Queue" },
            { value: "history", label: "History" },
            { value: "log", label: "Log" },
          ]}
        />
        <button type="button" aria-label="Add NZB" onClick={() => setShowAdd(true)} className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-white press">
          <Plus className="size-5" />
        </button>
      </div>

      {tab === "queue" && (
        <Section className="mt-3">
          {groups.isLoading ? (
            <Loading />
          ) : groups.isError ? (
            <ErrorBox error={groups.error} retry={() => groups.refetch()} />
          ) : (groups.data ?? []).length === 0 ? (
            <Empty icon={<Inbox />} title="Queue is empty" description="Add an NZB URL to start downloading." />
          ) : (
            <List dividers={false}>
              {(groups.data ?? []).map((g) => (
                <div key={g.NZBID} className="flex items-stretch">
                  <div className="min-w-0 flex-1">
                    <NZBGroupRow group={g} serviceId={id} onClick={() => navigate(`${basePath}/nzb/${g.NZBID}`)} />
                  </div>
                  <button type="button" aria-label="Actions" className="px-2 text-muted press" onClick={() => setMenuGroup(g)}>
                    <MoreHorizontal className="size-5" />
                  </button>
                </div>
              ))}
            </List>
          )}
        </Section>
      )}

      {tab === "history" && (
        <Section className="mt-3">
          {history.isLoading ? (
            <Loading />
          ) : history.isError ? (
            <ErrorBox error={history.error} retry={() => history.refetch()} />
          ) : (history.data ?? []).length === 0 ? (
            <Empty icon={<Inbox />} title="No history" />
          ) : (
            <List dividers={false}>
              {(history.data ?? []).map((h) => (
                <div key={h.NZBID} className="flex items-stretch">
                  <div className="min-w-0 flex-1">
                    <NZBHistoryRow item={h} serviceId={id} onClick={() => navigate(`${basePath}/nzb/${h.NZBID}?history=1`)} />
                  </div>
                  <button type="button" aria-label="Actions" className="px-2 text-muted press" onClick={() => setMenuHistory(h)}>
                    <MoreHorizontal className="size-5" />
                  </button>
                </div>
              ))}
            </List>
          )}
        </Section>
      )}

      {tab === "log" && (
        <Section className="mt-3">
          <Chips
            value={logKind}
            onChange={setLogKind}
            options={[
              { value: "ALL", label: "All" },
              { value: "ERROR", label: "Errors" },
              { value: "WARNING", label: "Warnings" },
              { value: "INFO", label: "Info" },
              { value: "DETAIL", label: "Detail" },
              { value: "DEBUG", label: "Debug" },
            ]}
          />
          {log.isLoading ? (
            <Loading />
          ) : log.isError ? (
            <ErrorBox error={log.error} retry={() => log.refetch()} />
          ) : logEntries.length === 0 ? (
            <Empty title="No log entries" />
          ) : (
            <List className="mt-1">
              {logEntries.map((e) => (
                <div key={e.ID} className="px-3 py-2">
                  <div className="flex items-center gap-2 text-[11px] text-muted">
                    <Badge color={logKindColor(e.Kind)}>{e.Kind}</Badge>
                    <span>{time(e.Time)}</span>
                  </div>
                  <div className="mt-1 text-xs break-words">{e.Text}</div>
                </div>
              ))}
            </List>
          )}
        </Section>
      )}

      <ActionSheet
        open={!!menuGroup}
        onClose={() => setMenuGroup(null)}
        title={menuGroup?.NZBNicename || menuGroup?.NZBName}
        items={
          menuGroup
            ? [
                isGroupPaused(menuGroup)
                  ? { label: "Resume", icon: <Play />, onClick: () => act(() => api.resumeGroups(id, [menuGroup.NZBID]), "Resumed") }
                  : { label: "Pause", icon: <Pause />, onClick: () => act(() => api.pauseGroups(id, [menuGroup.NZBID]), "Paused") },
                { label: "Move to top", onClick: () => act(() => api.moveTop(id, [menuGroup.NZBID])) },
                { label: "Move to bottom", onClick: () => act(() => api.moveBottom(id, [menuGroup.NZBID])) },
                { label: "Set priority…", onClick: () => setPrioGroup(menuGroup) },
                { label: "Set category…", onClick: () => setCatGroup(menuGroup) },
                { label: "Delete…", danger: true, onClick: () => setDeleteGroup(menuGroup) },
              ]
            : []
        }
      />

      <ActionSheet
        open={!!prioGroup}
        onClose={() => setPrioGroup(null)}
        title="Set priority"
        items={PRIORITIES.map((p) => ({
          label: p.label + (prioGroup?.MaxPriority === p.value ? " ✓" : ""),
          onClick: () => prioGroup && act(() => api.setPriority(id, [prioGroup.NZBID], p.value), `Priority: ${p.label}`),
        }))}
      />

      <CategorySheet
        open={!!catGroup}
        onClose={() => setCatGroup(null)}
        known={knownCategories}
        current={catGroup?.Category ?? ""}
        onPick={(cat) => catGroup && act(() => api.setCategory(id, [catGroup.NZBID], cat), cat ? `Category: ${cat}` : "Category cleared")}
      />

      <Confirm
        open={!!deleteGroup}
        onClose={() => setDeleteGroup(null)}
        title="Delete from queue?"
        description={deleteGroup?.NZBNicename || deleteGroup?.NZBName}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (deleteGroup) await act(() => api.deleteGroups(id, [deleteGroup.NZBID]), "Deleted");
        }}
      />

      <ActionSheet
        open={!!menuHistory}
        onClose={() => setMenuHistory(null)}
        title={menuHistory?.Name}
        items={
          menuHistory
            ? [
                { label: "Retry download", onClick: () => act(() => api.retryHistory(id, [menuHistory.NZBID]), "Re-queued") },
                { label: "Mark as good", onClick: () => act(() => api.markHistory(id, [menuHistory.NZBID], "GOOD"), "Marked good") },
                { label: "Mark as bad", onClick: () => act(() => api.markHistory(id, [menuHistory.NZBID], "BAD"), "Marked bad") },
                { label: "Delete from history…", danger: true, onClick: () => setDeleteHistoryItem(menuHistory) },
              ]
            : []
        }
      />

      <Confirm
        open={!!deleteHistoryItem}
        onClose={() => setDeleteHistoryItem(null)}
        title="Delete history entry?"
        description={deleteHistoryItem?.Name}
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (deleteHistoryItem) await act(() => api.deleteHistory(id, [deleteHistoryItem.NZBID]), "Deleted");
        }}
      />

      <AddNzbSheet open={showAdd} onClose={() => setShowAdd(false)} serviceId={id} known={knownCategories} onDone={refresh} />
      <RateSheet open={showRate} onClose={() => setShowRate(false)} serviceId={id} currentKbps={s ? Math.round(s.DownloadLimit / 1024) : 0} onDone={refresh} />
    </Page>
  );
}

function CategorySheet({ open, onClose, known, current, onPick }: { open: boolean; onClose: () => void; known: string[]; current: string; onPick: (cat: string) => void }) {
  const [custom, setCustom] = useState("");
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Set category"
      footer={
        <Button
          className="flex-1"
          variant="primary"
          disabled={!custom.trim()}
          onClick={() => {
            onPick(custom.trim());
            setCustom("");
            onClose();
          }}
        >
          Use "{custom.trim() || "…"}"
        </Button>
      }
    >
      <div className="flex flex-col gap-2 pb-2">
        {[...(current ? [] : []), "", ...known].map((c) => (
          <button
            key={c || "(none)"}
            type="button"
            className={cx("rounded-xl px-3 py-3 text-left text-sm press bg-surface-2", c === current && "border border-accent")}
            onClick={() => {
              onPick(c);
              onClose();
            }}
          >
            {c || "(none)"}
          </button>
        ))}
        <Field label="Other category">
          <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. movies" />
        </Field>
      </div>
    </Sheet>
  );
}

function AddNzbSheet({ open, onClose, serviceId, known, onDone }: { open: boolean; onClose: () => void; serviceId: string; known: string[]; onDone: () => void }) {
  const run = useAction();
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState(0);
  const [addPaused, setAddPaused] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!url.trim()) return;
    setBusy(true);
    const ok = await run(() => api.addNzb(serviceId, { url: url.trim(), category, priority, addPaused }), "NZB added");
    setBusy(false);
    if (ok) {
      setUrl("");
      onDone();
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add NZB"
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" onClick={submit} loading={busy} disabled={!url.trim()}>
            Add
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <Field label="NZB URL">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/file.nzb" inputMode="url" autoCapitalize="none" autoCorrect="off" />
        </Field>
        <Field label="Category">
          <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="(default)" list="nzb-categories" />
          <datalist id="nzb-categories">
            {known.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="card px-3">
          <Toggle checked={addPaused} onChange={setAddPaused} label="Add paused" />
        </div>
      </div>
    </Sheet>
  );
}

function RateSheet({ open, onClose, serviceId, currentKbps, onDone }: { open: boolean; onClose: () => void; serviceId: string; currentKbps: number; onDone: () => void }) {
  const run = useAction();
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = value ?? String(currentKbps);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Download speed limit"
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            variant="primary"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await run(() => api.setRate(serviceId, Number(shown || 0)), "Speed limit updated");
              setBusy(false);
              if (ok) {
                onDone();
                onClose();
              }
            }}
          >
            Apply
          </Button>
        </>
      }
    >
      <Field label="Limit (KB/s)" hint="0 = unlimited">
        <Input inputMode="numeric" value={shown} onChange={(e) => setValue(e.target.value)} />
      </Field>
    </Sheet>
  );
}
