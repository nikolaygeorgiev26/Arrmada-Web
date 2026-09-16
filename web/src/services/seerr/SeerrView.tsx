import { useState, useCallback } from "react";
import { Routes, Route, useNavigate, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Check, X, RotateCcw, Trash2, Hand, User, Clapperboard, CheckCircle2, Hourglass, CircleDashed, Layers } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { relative, minutes } from "@/lib/format";
import { Chips, Badge, Loading, ErrorBox, Empty, LoadMore, ActionSheet, Confirm, useAction } from "@/components/ui";
import { MediaCard } from "@/components/media";
import * as api from "./api";
import type { SeerrRequest, SeerrRequestFilter } from "./types";
import { SeerrRequestStatus, SeerrMediaStatus } from "./types";
import Discover from "./Discover";
import MediaDetail from "./MediaDetail";
import CollectionPage from "./CollectionPage";

const FILTERS: Array<{ value: SeerrRequestFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "processing", label: "Processing" },
  { value: "available", label: "Available" },
  { value: "declined", label: "Declined" },
  { value: "failed", label: "Failed" },
];

export default function SeerrView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<SeerrHome service={service} basePath={basePath} />} />
      <Route path="media/:type/:tmdbId" element={<MediaDetail service={service} basePath={basePath} />} />
      <Route path="collection/:collectionId" element={<CollectionPage service={service} basePath={basePath} />} />
    </Routes>
  );
}

function SeerrHome({ service, basePath }: { service: Service; basePath: string }) {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "discover" ? "discover" : "requests";
  const setTab = (t: "requests" | "discover") =>
    setParams((p) => {
      if (t === "discover") p.set("tab", "discover");
      else {
        p.delete("tab");
        p.delete("q");
      }
      return p;
    }, { replace: true });
  return (
    <div className="px-4 pb-6">
      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { value: "requests", label: "Requests" },
          { value: "discover", label: "Discover" },
        ]}
      />
      {tab === "requests" ? <RequestsList service={service} basePath={basePath} /> : <Discover service={service} basePath={basePath} />}
    </div>
  );
}

const PAGE = 20;

function RequestsList({ service, basePath }: { service: Service; basePath: string }) {
  const [filter, setFilter] = useState<SeerrRequestFilter>("all");
  const navigate = useNavigate();
  const q = useInfiniteQuery({
    queryKey: ["seerr", service.id, "requests", filter],
    queryFn: ({ pageParam }) => api.getRequests(service.id, { filter, take: PAGE, skip: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, _all, lastParam) => (last.results.length < PAGE ? undefined : lastParam + PAGE),
    refetchInterval: 30_000,
  });
  const items = q.data?.pages.flatMap((p) => p.results) ?? [];
  const loadMore = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage();
  }, [q]);

  return (
    <div className="mt-2">
      <Chips value={filter} onChange={setFilter} options={FILTERS} />
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty icon={<Hand />} title="No requests" description={filter === "all" ? "Nobody has requested anything yet." : `No ${filter} requests.`} />
      ) : (
        <>
          <div className="mt-3 flex flex-col gap-3">
            {items.map((r) => (
              <RequestRowWithMenu key={r.id} request={r} serviceId={service.id} onOpen={() => navigate(`${basePath}/media/${r.type}/${r.media.tmdbId}`)} />
            ))}
          </div>
          <LoadMore onReach={loadMore} loading={q.isFetchingNextPage} hasMore={!!q.hasNextPage} />
        </>
      )}
    </div>
  );
}

function RequestRowWithMenu({ request, serviceId, onOpen }: { request: SeerrRequest; serviceId: string; onOpen: () => void }) {
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const qc = useQueryClient();
  const run = useAction();
  const refresh = () => qc.invalidateQueries({ queryKey: ["seerr", serviceId, "requests"] });
  const pending = request.status === SeerrRequestStatus.Pending;
  const failed = request.status === SeerrRequestStatus.Failed;

  return (
    <>
      <SeerrRequestRow
        request={request}
        serviceId={serviceId}
        onClick={onOpen}
        action={
          <button type="button" aria-label="Actions" onClick={() => setMenu(true)} className="flex size-9 items-center justify-center rounded-full text-muted press">
            <MoreHorizontal className="size-5" />
          </button>
        }
      />
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title="Request"
        items={[
          ...(pending
            ? [
                { label: "Approve", icon: <Check />, onClick: async () => (await run(() => api.approve(serviceId, request.id), "Approved")) && refresh() },
                { label: "Decline", icon: <X />, onClick: async () => (await run(() => api.decline(serviceId, request.id), "Declined")) && refresh() },
              ]
            : []),
          ...(failed ? [{ label: "Retry", icon: <RotateCcw />, onClick: async () => (await run(() => api.retry(serviceId, request.id), "Retrying")) && refresh() }] : []),
          { label: "Delete request", icon: <Trash2 />, danger: true, onClick: () => setConfirmDelete(true) },
        ]}
      />
      <Confirm
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this request?"
        description="The request is removed from Seerr. Already downloaded media is not deleted."
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (await run(() => api.deleteRequest(serviceId, request.id), "Request deleted")) refresh();
        }}
      />
    </>
  );
}

/** Request tile; loads title/poster/overview lazily. */
export function SeerrRequestRow({ request, serviceId, onClick, action }: { request: SeerrRequest; serviceId: string; onClick?: () => void; action?: React.ReactNode }) {
  const details = useQuery({
    queryKey: ["seerr", serviceId, "details", request.type, request.media.tmdbId],
    queryFn: () => api.getDetails(serviceId, request.type, request.media.tmdbId),
    staleTime: 60 * 60 * 1000,
    retry: 0,
  });
  const d = details.data;
  const defaultProfile = useQuery({
    queryKey: ["seerr", serviceId, "defaultProfile", request.type === "movie" ? "radarr" : "sonarr", request.is4k],
    queryFn: () => api.getDefaultProfileName(serviceId, request.type === "movie" ? "radarr" : "sonarr", request.is4k),
    enabled: !request.profileName,
    staleTime: 10 * 60_000,
    retry: 0,
  });
  const profileName = request.profileName ?? defaultProfile.data;
  const mediaStatus = request.is4k ? request.media.status4k : request.media.status;
  const seasons = request.type === "tv" && request.seasons?.length ? `S${request.seasons.map((s) => s.seasonNumber).join(", ")}` : null;
  const StatusIcon = mediaStatus === SeerrMediaStatus.Available ? CheckCircle2 : mediaStatus === SeerrMediaStatus.Processing || mediaStatus === SeerrMediaStatus.Pending ? Hourglass : CircleDashed;

  return (
    <MediaCard
      poster={d?.posterUrl}
      title={d?.title ?? (details.isLoading ? "Loading…" : `TMDB ${request.media.tmdbId}`)}
      year={d?.year}
      meta={[
        { icon: <User />, text: `${api.userName(request.requestedBy)} · ${relative(request.createdAt)}` },
        ...(d?.runtime ? [{ icon: <Clapperboard />, text: minutes(d.runtime) }] : []),
      ]}
      status={{ label: api.mediaStatusLabel(mediaStatus), color: api.mediaStatusColor(mediaStatus) === "muted" ? "surface-2" : api.mediaStatusColor(mediaStatus), icon: <StatusIcon /> }}
      badges={
        <>
          <Badge color={request.type === "movie" ? "radarr" : "sonarr"}>{request.type === "movie" ? "Movie" : "TV"}</Badge>
          <Badge color={api.requestStatusColor(request.status)}>{api.requestStatusLabel(request.status)}</Badge>
          {request.is4k && <Badge color="seerr">4K</Badge>}
          {seasons && <Badge>{seasons}</Badge>}
        </>
      }
      underStatus={
        profileName && (
          <div className="flex h-8 w-full items-center justify-center gap-1.5 rounded-full px-2 text-xs font-semibold" style={{ background: "color-mix(in srgb, var(--color-nzbget) 18%, transparent)", color: "var(--color-nzbget)" }}>
            <Layers className="size-3.5 shrink-0" />
            <span className="truncate">{profileName}</span>
          </div>
        )
      }
      overview={d?.overview}
      genres={d?.genres}
      onClick={onClick}
      action={action}
    />
  );
}
