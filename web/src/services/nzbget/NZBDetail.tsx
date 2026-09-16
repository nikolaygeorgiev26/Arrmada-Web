import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Pause, Play, Trash2, RotateCcw } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, percent, duration, shortDateTime } from "@/lib/format";
import { Page, List, DetailRow, Badge, ProgressBar, Loading, ErrorBox, Empty, Button, Confirm, Section, useAction } from "@/components/ui";
import * as api from "./api";
import {
  groupSize,
  groupRemaining,
  groupDownloaded,
  groupProgress,
  statusLabel,
  statusColor,
  isGroupPaused,
  historySize,
  historyStatusColor,
  historyStatusLabel,
  priorityLabel,
} from "./types";

export default function NZBDetail({ service, basePath }: { service: Service; basePath: string }) {
  const { id: rawId = "" } = useParams();
  const [params] = useSearchParams();
  const nzbId = Number(rawId);
  const fromHistory = params.get("history") === "1";
  const id = service.id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const groups = useQuery({ queryKey: ["nzb", id, "groups"], queryFn: () => api.listGroups(id), refetchInterval: 3000, enabled: !fromHistory });
  const history = useQuery({ queryKey: ["nzb", id, "history"], queryFn: () => api.getHistory(id), enabled: fromHistory });

  const refresh = () => qc.invalidateQueries({ queryKey: ["nzb", id] });
  const act = (work: () => Promise<unknown>, msg?: string) => run(async () => { await work(); refresh(); }, msg);
  const back = () => navigate(basePath);

  const header = (
    <button type="button" onClick={back} className="flex items-center gap-1 text-accent text-sm font-medium press">
      <ChevronLeft className="size-5" /> {fromHistory ? "History" : "Queue"}
    </button>
  );

  if (fromHistory) {
    const item = history.data?.find((h) => h.NZBID === nzbId);
    return (
      <Page title={header}>
        {history.isLoading ? (
          <Loading />
        ) : history.isError ? (
          <ErrorBox error={history.error} retry={() => history.refetch()} />
        ) : !item ? (
          <Empty title="Not found" action={<Button onClick={back}>Back</Button>} />
        ) : (
          <>
            <h1 className="text-lg font-semibold leading-snug break-all">{item.Name}</h1>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge color={historyStatusColor(item.Status)} filled>
                {historyStatusLabel(item.Status)}
              </Badge>
              {item.Category && <Badge>{item.Category}</Badge>}
            </div>
            <div className="mt-4 flex gap-2">
              <Button className="flex-1" onClick={() => act(() => api.retryHistory(id, [item.NZBID]), "Re-queued")}>
                <RotateCcw className="size-4" /> Retry
              </Button>
              <Button onClick={() => act(() => api.markHistory(id, [item.NZBID], "GOOD"), "Marked good")}>Good</Button>
              <Button onClick={() => act(() => api.markHistory(id, [item.NZBID], "BAD"), "Marked bad")}>Bad</Button>
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <Section title="Details">
              <List>
                <DetailRow label="Status" value={item.Status} />
                <DetailRow label="Size" value={bytes(historySize(item))} />
                <DetailRow label="Finished" value={shortDateTime(item.HistoryTime)} />
                <DetailRow label="Download time" value={duration(item.DownloadTimeSec)} />
                <DetailRow label="Post-processing time" value={duration(item.PostTotalTimeSec)} />
                <DetailRow label="Health" value={`${(item.Health / 10).toFixed(1)}%`} />
                <DetailRow label="Par" value={item.ParStatus} />
                <DetailRow label="Unpack" value={item.UnpackStatus} />
                <DetailRow label="Move" value={item.MoveStatus} />
                <DetailRow label="Script" value={item.ScriptStatus} />
                <DetailRow label="Delete" value={item.DeleteStatus} />
                <DetailRow label="Mark" value={item.MarkStatus} />
                <DetailRow label="Destination" value={item.FinalDir || item.DestDir || "—"} />
              </List>
            </Section>
            {item.Parameters && item.Parameters.length > 0 && (
              <Section title="Parameters">
                <List>
                  {item.Parameters.map((p) => (
                    <DetailRow key={p.Name} label={p.Name} value={p.Value} />
                  ))}
                </List>
              </Section>
            )}
            <Confirm
              open={confirmDelete}
              onClose={() => setConfirmDelete(false)}
              title="Delete history entry?"
              description={item.Name}
              confirmLabel="Delete"
              danger
              onConfirm={async () => {
                const ok = await act(() => api.deleteHistory(id, [item.NZBID]), "Deleted");
                if (ok) back();
              }}
            />
          </>
        )}
      </Page>
    );
  }

  const group = groups.data?.find((g) => g.NZBID === nzbId);
  return (
    <Page title={header}>
      {groups.isLoading ? (
        <Loading />
      ) : groups.isError ? (
        <ErrorBox error={groups.error} retry={() => groups.refetch()} />
      ) : !group ? (
        <Empty title="Not in queue" description="It may have finished or been removed." action={<Button onClick={back}>Back</Button>} />
      ) : (
        <>
          <h1 className="text-lg font-semibold leading-snug break-all">{group.NZBNicename || group.NZBName}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge color={statusColor(group.Status)} filled>
              {statusLabel(group.Status)}
            </Badge>
            {group.Category && <Badge>{group.Category}</Badge>}
            {group.MaxPriority !== 0 && <Badge color="prowlarr">{priorityLabel(group.MaxPriority)}</Badge>}
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold" style={{ color: `var(--color-${statusColor(group.Status)})` }}>
              {percent(groupProgress(group), 1)}
            </span>
            <span className="text-xs text-muted">
              {bytes(groupDownloaded(group))} of {bytes(groupSize(group))}
            </span>
          </div>
          <ProgressBar value={groupProgress(group)} color={statusColor(group.Status)} className="mt-2 h-2" />
          {group.PostInfoText && <div className="mt-2 text-xs text-muted">{group.PostInfoText}</div>}

          <div className="mt-4 flex gap-2">
            {isGroupPaused(group) ? (
              <Button className="flex-1" variant="primary" color="nzbget" onClick={() => act(() => api.resumeGroups(id, [group.NZBID]), "Resumed")}>
                <Play className="size-4" /> Resume
              </Button>
            ) : (
              <Button className="flex-1" onClick={() => act(() => api.pauseGroups(id, [group.NZBID]), "Paused")}>
                <Pause className="size-4" /> Pause
              </Button>
            )}
            <Button onClick={() => act(() => api.moveTop(id, [group.NZBID]), "Moved to top")}>Top</Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" />
            </Button>
          </div>

          <Section title="Details">
            <List>
              <DetailRow label="Status" value={statusLabel(group.Status)} />
              <DetailRow label="Size" value={bytes(groupSize(group))} />
              <DetailRow label="Remaining" value={bytes(groupRemaining(group))} />
              <DetailRow label="Paused" value={`${bytes(group.PausedSizeMB * 1024 * 1024)}`} />
              <DetailRow label="Files" value={`${group.FileCount - group.RemainingFileCount} / ${group.FileCount}`} />
              <DetailRow label="Active downloads" value={group.ActiveDownloads} />
              <DetailRow label="Health" value={`${(group.Health / 10).toFixed(1)}% (critical below ${(group.CriticalHealth / 10).toFixed(1)}%)`} />
              <DetailRow label="Priority" value={priorityLabel(group.MaxPriority)} />
              <DetailRow label="Kind" value={group.Kind} />
              {group.MinPostTime ? <DetailRow label="Posted" value={shortDateTime(group.MinPostTime)} /> : null}
              {group.DestDir && <DetailRow label="Destination" value={group.DestDir} />}
              <DetailRow label="NZB ID" value={group.NZBID} />
            </List>
          </Section>

          {group.Parameters && group.Parameters.length > 0 && (
            <Section title="Parameters">
              <List>
                {group.Parameters.map((p) => (
                  <DetailRow key={p.Name} label={p.Name} value={p.Value} />
                ))}
              </List>
            </Section>
          )}

          <Confirm
            open={confirmDelete}
            onClose={() => setConfirmDelete(false)}
            title="Delete from queue?"
            description={group.NZBNicename || group.NZBName}
            confirmLabel="Delete"
            danger
            onConfirm={async () => {
              const ok = await act(() => api.deleteGroups(id, [group.NZBID]), "Deleted");
              if (ok) back();
            }}
          />
        </>
      )}
    </Page>
  );
}
