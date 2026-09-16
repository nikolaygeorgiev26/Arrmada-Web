import { useState } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, MoreHorizontal, Film, Tv, Music, Image as ImageIcon, Folder, Play, Pause, Loader2, Square } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { durationMs } from "@/lib/format";
import { Page, Chips, List, Row, Badge, Poster, ProgressBar, Loading, ErrorBox, Empty, IconButton, ActionSheet, Confirm, useAction, cx } from "@/components/ui";
import * as api from "./api";
import type { PlexItem, PlexLibrary, PlexSession } from "./types";
import LibraryBrowser from "./LibraryBrowser";
import ItemDetail from "./ItemDetail";
import Streams from "./Streams";

export default function PlexView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<PlexHome service={service} basePath={basePath} />} />
      <Route path="streams" element={<Streams service={service} basePath={basePath} />} />
      <Route path="section/:key" element={<LibraryBrowser service={service} basePath={basePath} />} />
      <Route path="item/:ratingKey" element={<ItemDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

type Tab = "now" | "libraries" | "recent";

function PlexHome({ service, basePath }: { service: Service; basePath: string }) {
  const [tab, setTab] = useState<Tab>("now");
  const navigate = useNavigate();
  return (
    <Page
      title={
        <div className="flex items-center gap-2">
          <IconButton label="Back" onClick={() => navigate("/services")}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <h1 className="text-2xl font-bold tracking-tight truncate">{service.name}</h1>
        </div>
      }
    >
      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { value: "now", label: "Now Playing" },
          { value: "libraries", label: "Libraries" },
          { value: "recent", label: "Recent" },
        ]}
      />
      {tab === "now" && <NowPlaying service={service} basePath={basePath} />}
      {tab === "libraries" && <Libraries service={service} basePath={basePath} />}
      {tab === "recent" && <Recent service={service} basePath={basePath} />}
    </Page>
  );
}

// ---------------------------------------------------------------- Now playing

function NowPlaying({ service, basePath }: { service: Service; basePath: string }) {
  const q = useQuery({
    queryKey: ["plex", service.id, "sessions"],
    queryFn: () => api.getSessions(service.id),
    refetchInterval: 5000,
  });
  const navigate = useNavigate();
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} retry={() => q.refetch()} />;
  const sessions = q.data ?? [];
  if (sessions.length === 0) return <Empty icon={<Play />} title="Nothing playing" description="Streams show up here as soon as someone presses play." />;
  return (
    <List className="mt-3">
      {sessions.map((s) => (
        <SessionRowWithMenu key={api.sessionId(s)} session={s} serviceId={service.id} onOpen={() => navigate(`${basePath}/item/${s.ratingKey}`)} />
      ))}
    </List>
  );
}

function SessionRowWithMenu({ session, serviceId, onOpen }: { session: PlexSession; serviceId: string; onOpen: () => void }) {
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const run = useAction();
  const qc = useQueryClient();
  return (
    <>
      <div className="flex items-center">
        <div className="min-w-0 flex-1">
          <PlexSessionRow session={session} serviceId={serviceId} onClick={onOpen} />
        </div>
        <button type="button" aria-label="Actions" onClick={() => setMenu(true)} className="shrink-0 px-3 py-4 text-muted press">
          <MoreHorizontal className="size-5" />
        </button>
      </div>
      <ActionSheet open={menu} onClose={() => setMenu(false)} title={api.displayTitle(session)} items={[{ label: "Stop stream", icon: <Square />, danger: true, onClick: () => setConfirm(true) }]} />
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Stop this stream?"
        description={`${session.User?.title ?? "The viewer"} will be disconnected. Plex Pass may be required for this feature.`}
        confirmLabel="Stop"
        danger
        onConfirm={async () => {
          if (await run(() => api.terminateSession(serviceId, api.sessionId(session)), "Stream stopped")) {
            qc.invalidateQueries({ queryKey: ["plex", serviceId, "sessions"] });
          }
        }}
      />
    </>
  );
}

/** Compact "now playing" row. Reused on the dashboard. */
export function PlexSessionRow({ session, serviceId, onClick, onStop }: { session: PlexSession; serviceId: string; onClick?: () => void; onStop?: () => void }) {
  const state = session.Player?.state ?? "playing";
  const StateIcon = state === "paused" ? Pause : state === "buffering" ? Loader2 : Play;
  const stateColor = state === "paused" ? "radarr" : state === "buffering" ? "muted" : "nzbget";
  const transcoding = api.isTranscoding(session);
  const resolution = api.resolutionLabel(session);
  const location = session.Session?.location ?? (session.Player?.local ? "lan" : undefined);
  const who = [session.User?.title, session.Player?.product, session.Player?.title].filter(Boolean).join(" · ");

  return (
    <Row onClick={onClick}>
      <div className="flex gap-3">
        <Poster src={api.imageUrl(serviceId, api.posterPath(session), 200, 300)} className="w-14" />
        <div className="min-w-0 flex-1 py-0.5">
          <div className="font-medium leading-tight line-clamp-2">{api.displayTitle(session)}</div>
          <div className="mt-0.5 text-[11px] text-muted truncate">{who}</div>
          <ProgressBar value={api.progressFraction(session)} color={stateColor} className="mt-2" />
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <Badge color={stateColor} filled>
              <StateIcon className={cx("size-3 mr-0.5 inline", state === "buffering" && "animate-spin")} />
              {state === "paused" ? "Paused" : state === "buffering" ? "Buffering" : "Playing"}
            </Badge>
            <Badge color={transcoding ? "prowlarr" : "sonarr"}>{api.decisionLabel(session)}</Badge>
            {resolution && <Badge>{resolution}</Badge>}
            {location && <Badge color={location === "lan" ? "nzbget" : "seerr"}>{location.toUpperCase()}</Badge>}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {durationMs(session.viewOffset)} / {durationMs(session.duration)}
            {onStop && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onStop(); }} className="ml-2 text-red-400 font-medium">
                Stop
              </button>
            )}
          </div>
        </div>
      </div>
    </Row>
  );
}

// ---------------------------------------------------------------- Libraries

const LIB_ICON: Record<string, typeof Film> = { movie: Film, show: Tv, artist: Music, photo: ImageIcon };

function Libraries({ service, basePath }: { service: Service; basePath: string }) {
  const q = useQuery({ queryKey: ["plex", service.id, "libraries"], queryFn: () => api.getLibraries(service.id) });
  const navigate = useNavigate();
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} retry={() => q.refetch()} />;
  const libs = q.data ?? [];
  if (libs.length === 0) return <Empty icon={<Folder />} title="No libraries" />;
  return (
    <List className="mt-3">
      {libs.map((lib: PlexLibrary) => {
        const Icon = LIB_ICON[lib.type] ?? Folder;
        return (
          <Row key={lib.key} chevron onClick={() => navigate(`${basePath}/section/${lib.key}`)}>
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-plex/15 text-plex shrink-0">
                <Icon className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{lib.title}</div>
                <div className="text-xs text-muted capitalize">
                  {lib.type === "show" ? "TV Shows" : lib.type === "artist" ? "Music" : lib.type === "photo" ? "Photos" : "Movies"}
                  {lib.count ? ` · ${lib.count}` : ""}
                </div>
              </div>
            </div>
          </Row>
        );
      })}
    </List>
  );
}

// ---------------------------------------------------------------- Recent

function Recent({ service, basePath }: { service: Service; basePath: string }) {
  const navigate = useNavigate();
  const onDeck = useQuery({ queryKey: ["plex", service.id, "ondeck"], queryFn: () => api.getOnDeck(service.id) });
  const recent = useQuery({ queryKey: ["plex", service.id, "recent"], queryFn: () => api.getRecentlyAdded(service.id, 30) });
  const open = (item: PlexItem) => navigate(`${basePath}/item/${item.ratingKey}`);
  return (
    <div className="mt-3 flex flex-col gap-5">
      <section>
        <h2 className="mb-2 text-base font-semibold">On Deck</h2>
        {onDeck.isLoading ? (
          <Loading />
        ) : onDeck.isError ? (
          <ErrorBox error={onDeck.error} compact />
        ) : (onDeck.data ?? []).length === 0 ? (
          <div className="text-sm text-muted">Nothing in progress.</div>
        ) : (
          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4">
            {(onDeck.data ?? []).map((item) => (
              <PlexPosterCell key={item.ratingKey} item={item} serviceId={service.id} onClick={() => open(item)} className="w-28 shrink-0" />
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-2 text-base font-semibold">Recently Added</h2>
        {recent.isLoading ? (
          <Loading />
        ) : recent.isError ? (
          <ErrorBox error={recent.error} compact />
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {(recent.data ?? []).map((item) => (
              <PlexPosterCell key={item.ratingKey} item={item} serviceId={service.id} onClick={() => open(item)} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Poster tile with title / subtitle. */
export function PlexPosterCell({ item, serviceId, onClick, className, width }: { item: PlexItem; serviceId: string; onClick?: () => void; className?: string; width?: number }) {
  const progress = api.progressFraction(item);
  const watched = api.isWatched(item);
  const isEpisode = item.type === "episode";
  return (
    <button type="button" onClick={onClick} className={cx("text-left press min-w-0", className)} style={width ? { width } : undefined}>
      <div className="relative">
        <Poster src={api.imageUrl(serviceId, api.posterPath(item), 300, 450)} alt={item.title} className="w-full" />
        {!watched && item.type !== "episode" && (item.leafCount ?? 0) - (item.viewedLeafCount ?? 0) > 0 && item.type === "show" && (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-plex px-1.5 text-[10px] font-bold text-black">{(item.leafCount ?? 0) - (item.viewedLeafCount ?? 0)}</span>
        )}
        {progress > 0 && <ProgressBar value={progress} color="plex" className="absolute inset-x-0 bottom-0 rounded-none h-1" />}
      </div>
      <div className="mt-1.5 text-xs font-medium leading-4 line-clamp-2">{isEpisode ? item.grandparentTitle ?? item.title : item.title}</div>
      <div className="text-[11px] text-muted truncate">{isEpisode ? `S${String(item.parentIndex ?? 0).padStart(2, "0")}E${String(item.index ?? 0).padStart(2, "0")} · ${item.title}` : api.itemSubtitle(item)}</div>
    </button>
  );
}
