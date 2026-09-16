import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Pause, Play, RefreshCw, Trash2 } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, speed, percent, duration, shortDateTime } from "@/lib/format";
import { Page, List, DetailRow, Badge, ProgressBar, Loading, ErrorBox, Button, Segmented, Select, Confirm, Toggle, Empty, useAction } from "@/components/ui";
import * as api from "./api";
import { stateLabel, stateColor, isPaused, etaText, trackerStatusLabel } from "./types";

type Tab = "general" | "files" | "trackers";

export default function TorrentDetail({ service, basePath }: { service: Service; basePath: string }) {
  const { hash = "" } = useParams();
  const id = service.id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useAction();
  const [tab, setTab] = useState<Tab>("general");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteFiles, setDeleteFiles] = useState(false);

  const torrents = useQuery({ queryKey: ["qb", id, "torrents"], queryFn: () => api.getTorrents(id), refetchInterval: 3000 });
  const torrent = torrents.data?.find((t) => t.hash === hash);
  const props = useQuery({ queryKey: ["qb", id, "props", hash], queryFn: () => api.getProperties(id, hash), refetchInterval: 5000 });
  const files = useQuery({ queryKey: ["qb", id, "files", hash], queryFn: () => api.getFiles(id, hash), enabled: tab === "files", refetchInterval: 5000 });
  const trackers = useQuery({ queryKey: ["qb", id, "trackers", hash], queryFn: () => api.getTrackers(id, hash), enabled: tab === "trackers", refetchInterval: 10000 });

  const refresh = () => qc.invalidateQueries({ queryKey: ["qb", id] });
  const act = (work: () => Promise<unknown>, msg?: string) => run(async () => { await work(); refresh(); }, msg);

  const back = () => navigate(basePath);

  return (
    <Page
      title={
        <button type="button" onClick={back} className="flex items-center gap-1 text-accent text-sm font-medium press">
          <ChevronLeft className="size-5" /> Torrents
        </button>
      }
    >
      {torrents.isLoading ? (
        <Loading />
      ) : torrents.isError ? (
        <ErrorBox error={torrents.error} retry={() => torrents.refetch()} />
      ) : !torrent ? (
        <Empty title="Torrent not found" description="It may have been removed." action={<Button onClick={back}>Back</Button>} />
      ) : (
        <>
          <h1 className="text-lg font-semibold leading-snug break-all">{torrent.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge color={stateColor(torrent.state)} filled>
              {stateLabel(torrent.state)}
            </Badge>
            {torrent.category && <Badge>{torrent.category}</Badge>}
            {torrent.tags && torrent.tags.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <Badge key={t}>{t}</Badge>)}
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold" style={{ color: `var(--color-${stateColor(torrent.state)})` }}>
              {percent(torrent.progress, 1)}
            </span>
            <span className="text-xs text-muted">
              {bytes(torrent.downloaded)} of {bytes(torrent.size)}
              {torrent.progress < 1 && ` · ETA ${etaText(torrent.eta)}`}
            </span>
          </div>
          <ProgressBar value={torrent.progress} color={stateColor(torrent.state)} className="mt-2 h-2" />

          <div className="mt-4 flex gap-2">
            {isPaused(torrent.state) ? (
              <Button className="flex-1" variant="primary" onClick={() => act(() => api.resume(id, [hash]), "Resumed")}>
                <Play className="size-4" /> Resume
              </Button>
            ) : (
              <Button className="flex-1" onClick={() => act(() => api.pause(id, [hash]), "Paused")}>
                <Pause className="size-4" /> Pause
              </Button>
            )}
            <Button onClick={() => act(() => api.recheck(id, [hash]), "Rechecking")}>
              <RefreshCw className="size-4" /> Recheck
            </Button>
            <Button variant="danger" onClick={() => { setDeleteFiles(false); setConfirmDelete(true); }}>
              <Trash2 className="size-4" />
            </Button>
          </div>

          <Segmented
            className="mt-4"
            value={tab}
            onChange={setTab}
            options={[
              { value: "general", label: "General" },
              { value: "files", label: "Files" },
              { value: "trackers", label: "Trackers" },
            ]}
          />

          <div className="mt-3">
            {tab === "general" && (
              <List>
                <DetailRow label="State" value={stateLabel(torrent.state)} />
                <DetailRow label="Save path" value={torrent.save_path} />
                <DetailRow label="Size" value={bytes(torrent.size)} />
                <DetailRow label="Downloaded" value={bytes(torrent.downloaded)} />
                <DetailRow label="Uploaded" value={bytes(torrent.uploaded)} />
                <DetailRow label="Ratio" value={torrent.ratio.toFixed(2)} />
                <DetailRow label="Download speed" value={speed(torrent.dlspeed)} />
                <DetailRow label="Upload speed" value={speed(torrent.upspeed)} />
                <DetailRow label="ETA" value={etaText(torrent.eta)} />
                <DetailRow label="Seeds" value={`${torrent.num_seeds} (${torrent.num_complete} total)`} />
                <DetailRow label="Peers" value={`${torrent.num_leechs} (${torrent.num_incomplete} total)`} />
                <DetailRow label="Availability" value={torrent.availability >= 0 ? torrent.availability.toFixed(2) : "—"} />
                <DetailRow label="Added" value={shortDateTime(torrent.added_on)} />
                <DetailRow label="Completed" value={torrent.completion_on > 0 ? shortDateTime(torrent.completion_on) : "—"} />
                <DetailRow label="Time active" value={duration(torrent.time_active)} />
                <DetailRow label="Seeding time" value={duration(torrent.seeding_time)} />
                <DetailRow label="Tracker" value={torrent.tracker || "—"} />
                {props.data && (
                  <>
                    <DetailRow label="Connections" value={props.data.nb_connections} />
                    <DetailRow label="Wasted" value={bytes(props.data.total_wasted)} />
                    <DetailRow label="Piece size" value={bytes(props.data.piece_size)} />
                    <DetailRow label="Comment" value={props.data.comment || "—"} />
                    <DetailRow label="Created by" value={props.data.created_by || "—"} />
                    <DetailRow label="Created" value={props.data.creation_date > 0 ? shortDateTime(props.data.creation_date) : "—"} />
                  </>
                )}
                <DetailRow label="Hash" value={<span className="font-mono text-xs">{hash}</span>} />
              </List>
            )}

            {tab === "files" &&
              (files.isLoading ? (
                <Loading />
              ) : files.isError ? (
                <ErrorBox error={files.error} retry={() => files.refetch()} compact />
              ) : (
                <List>
                  {(files.data ?? []).map((f) => (
                    <div key={f.index} className="px-3 py-2.5">
                      <div className="text-xs font-medium break-all line-clamp-2">{f.name}</div>
                      <ProgressBar value={f.progress} color={f.priority === 0 ? "muted" : "qbittorrent"} className="mt-1.5" />
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span>
                          {bytes(f.size)} · {percent(f.progress)}
                        </span>
                        <Select
                          value={f.priority}
                          onChange={(e) => act(() => api.setFilePriority(id, hash, [f.index], Number(e.target.value)))}
                          className="!h-7 !w-auto text-[11px] px-2"
                        >
                          <option value={0}>Skip</option>
                          <option value={1}>Normal</option>
                          <option value={6}>High</option>
                          <option value={7}>Maximum</option>
                        </Select>
                      </div>
                    </div>
                  ))}
                  {files.data?.length === 0 && <div className="px-3 py-6 text-center text-sm text-muted">No files yet (metadata pending)</div>}
                </List>
              ))}

            {tab === "trackers" &&
              (trackers.isLoading ? (
                <Loading />
              ) : trackers.isError ? (
                <ErrorBox error={trackers.error} retry={() => trackers.refetch()} compact />
              ) : (
                <List>
                  {(trackers.data ?? []).map((t, i) => (
                    <div key={`${t.url}-${i}`} className="px-3 py-2.5">
                      <div className="text-xs font-medium break-all">{t.url}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        <Badge color={t.status === 2 ? "nzbget" : t.status === 4 ? "bazarr" : "muted"}>{trackerStatusLabel(t.status)}</Badge>
                        <span>
                          seeds {t.num_seeds >= 0 ? t.num_seeds : "—"} · peers {t.num_peers >= 0 ? t.num_peers : "—"}
                        </span>
                        {t.msg && <span className="break-all">· {t.msg}</span>}
                      </div>
                    </div>
                  ))}
                </List>
              ))}
          </div>

          <Confirm
            open={confirmDelete}
            onClose={() => setConfirmDelete(false)}
            title="Delete torrent?"
            description={torrent.name}
            confirmLabel="Delete"
            danger
            onConfirm={async () => {
              const ok = await act(() => api.deleteTorrents(id, [hash], deleteFiles), "Deleted");
              if (ok) back();
            }}
          >
            <div className="card px-3 mt-3">
              <Toggle checked={deleteFiles} onChange={setDeleteFiles} label="Also delete downloaded files" />
            </div>
          </Confirm>
        </>
      )}
    </Page>
  );
}
