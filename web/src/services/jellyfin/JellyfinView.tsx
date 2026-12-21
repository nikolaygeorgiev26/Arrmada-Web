import { useState } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, MoreHorizontal, Film, Tv, Music, Library, Folder, Play, Pause, Square } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { durationMs } from "@/lib/format";
import { Page, Chips, List, Row, Badge, Poster, ProgressBar, Loading, ErrorBox, Empty, IconButton, ActionSheet, Confirm, useAction, cx } from "@/components/ui";
import * as api from "./api";
import type { JellyfinItem, JellyfinSession } from "./types";
import LibraryBrowser from "./LibraryBrowser";
import ItemDetail from "./ItemDetail";

export default function JellyfinView({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <Routes>
      <Route index element={<JellyfinHome service={service} basePath={basePath} />} />
      <Route path="library/:id" element={<LibraryBrowser service={service} basePath={basePath} />} />
      <Route path="item/:id" element={<ItemDetail service={service} basePath={basePath} />} />
    </Routes>
  );
}

type Tab = "now" | "libraries" | "recent";

function JellyfinHome({ service, basePath }: { service: Service; basePath: string }) {
  const [tab, setTab] = useState<Tab>("now");
  const navigate = useNavigate();
  // Which Jellyfin user libraries, resume and watched state belong to (see actingUser in api.ts).
  const user = useQuery({ queryKey: ["jellyfin", service.id, "actingUser"], queryFn: () => api.actingUser(service.id), staleTime: 5 * 60_000 });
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
      subtitle={user.data ? <span className="pl-11">Viewing as {user.data.Name}</span> : undefined}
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
    queryKey: ["jellyfin", service.id, "sessions"],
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
        <SessionRowWithMenu key={s.Id} session={s} serviceId={service.id} onOpen={() => navigate(`${basePath}/item/${s.NowPlayingItem!.Id}`)} />
      ))}
    </List>
  );
}

function SessionRowWithMenu({ session, serviceId, onOpen }: { session: JellyfinSession; serviceId: string; onOpen: () => void }) {
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  // Stop is the only action, and Jellyfin can only forward it to clients that accept remote control.
  const canStop = session.SupportsRemoteControl !== false;
  return (
    <>
      <div className="flex items-center">
        <div className="min-w-0 flex-1">
          <JellyfinSessionRow session={session} serviceId={serviceId} onClick={onOpen} />
        </div>
        {canStop && (
          <button type="button" aria-label="Actions" onClick={() => setMenu(true)} className="shrink-0 px-3 py-4 text-muted press">
            <MoreHorizontal className="size-5" />
          </button>
        )}
      </div>
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={session.NowPlayingItem ? api.displayTitle(session.NowPlayingItem) : undefined}
        items={[{ label: "Stop playback", icon: <Square />, danger: true, onClick: () => setConfirm(true) }]}
      />
      <StopConfirm session={session} serviceId={serviceId} open={confirm} onClose={() => setConfirm(false)} />
    </>
  );
}

/** "Stop playback?" dialog. Jellyfin forwards the stop to the client. */
function StopConfirm({ session, serviceId, open, onClose }: { session: JellyfinSession; serviceId: string; open: boolean; onClose: () => void }) {
  const run = useAction();
  const qc = useQueryClient();
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title="Stop playback?"
      description={`Playback on ${session.DeviceName ?? session.Client ?? "this device"} will stop${session.UserName ? ` for ${session.UserName}` : ""}.`}
      confirmLabel="Stop"
      danger
      onConfirm={async () => {
        if (await run(() => api.stopSession(serviceId, session.Id), "Stop sent")) {
          qc.invalidateQueries({ queryKey: ["jellyfin", serviceId, "sessions"] });
        }
      }}
    />
  );
}

/** Compact "now playing" row. Reused on the dashboard. */
export function JellyfinSessionRow({ session, serviceId, onClick }: { session: JellyfinSession; serviceId: string; onClick?: () => void }) {
  const item = session.NowPlayingItem;
  if (!item) return null;
  const paused = !!session.PlayState?.IsPaused;
  const StateIcon = paused ? Pause : Play;
  const stateColor = paused ? "radarr" : "nzbget";
  const position = session.PlayState?.PositionTicks;
  const resolution = api.resolutionLabel(item);
  const who = [session.UserName, session.Client, session.DeviceName].filter(Boolean).join(" · ");

  return (
    <Row onClick={onClick}>
      <div className="flex gap-3">
        <Poster src={api.posterUrl(serviceId, item, 200)} className="w-14" />
        <div className="min-w-0 flex-1 py-0.5">
          <div className="font-medium leading-tight line-clamp-2">{api.displayTitle(item)}</div>
          <div className="mt-0.5 text-[11px] text-muted truncate">{who}</div>
          <ProgressBar value={api.progressFraction(item, position)} color={stateColor} className="mt-2" />
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <Badge color={stateColor} filled>
              <StateIcon className="size-3 mr-0.5 inline" />
              {paused ? "Paused" : "Playing"}
            </Badge>
            <Badge color={api.isTranscoding(session) ? "prowlarr" : "sonarr"}>{api.playMethodLabel(session)}</Badge>
            {resolution && <Badge>{resolution}</Badge>}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {durationMs(api.ticksToMs(position))} / {durationMs(api.ticksToMs(item.RunTimeTicks))}
          </div>
        </div>
      </div>
    </Row>
  );
}

// ---------------------------------------------------------------- Libraries

const LIB_ICON: Record<string, typeof Film> = { movies: Film, tvshows: Tv, music: Music, boxsets: Library };
const LIB_LABEL: Record<string, string> = { movies: "Movies", tvshows: "TV Shows", music: "Music", boxsets: "Collections", homevideos: "Home videos", musicvideos: "Music videos" };

function Libraries({ service, basePath }: { service: Service; basePath: string }) {
  const q = useQuery({ queryKey: ["jellyfin", service.id, "libraries"], queryFn: () => api.getLibraries(service.id) });
  const navigate = useNavigate();
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} retry={() => q.refetch()} />;
  const libs = q.data ?? [];
  if (libs.length === 0) return <Empty icon={<Folder />} title="No libraries" />;
  return (
    <List className="mt-3">
      {libs.map((lib: JellyfinItem) => {
        const Icon = LIB_ICON[lib.CollectionType ?? ""] ?? Folder;
        return (
          <Row key={lib.Id} chevron onClick={() => navigate(`${basePath}/library/${lib.Id}`)}>
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-jellyfin/15 text-jellyfin shrink-0">
                <Icon className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{lib.Name}</div>
                <div className="text-xs text-muted">{LIB_LABEL[lib.CollectionType ?? ""] ?? "Mixed"}</div>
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
  const resume = useQuery({ queryKey: ["jellyfin", service.id, "resume"], queryFn: () => api.getResume(service.id) });
  const latest = useQuery({ queryKey: ["jellyfin", service.id, "latest"], queryFn: () => api.getLatest(service.id, 30) });
  const open = (item: JellyfinItem) => navigate(`${basePath}/item/${item.Id}`);
  const resumeItems = resume.data ?? [];
  const latestItems = latest.data ?? [];
  return (
    <div className="mt-3 flex flex-col gap-5">
      <section>
        <h2 className="mb-2 text-base font-semibold">Continue Watching</h2>
        {resume.isLoading ? (
          <Loading />
        ) : resume.isError ? (
          <ErrorBox error={resume.error} compact />
        ) : resumeItems.length === 0 ? (
          <div className="text-sm text-muted">Nothing in progress.</div>
        ) : (
          <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4">
            {resumeItems.map((item) => (
              <JellyfinPosterCell key={item.Id} item={item} serviceId={service.id} onClick={() => open(item)} className="w-28 shrink-0" />
            ))}
          </div>
        )}
      </section>
      <section>
        <h2 className="mb-2 text-base font-semibold">Recently Added</h2>
        {latest.isLoading ? (
          <Loading />
        ) : latest.isError ? (
          <ErrorBox error={latest.error} compact />
        ) : latestItems.length === 0 ? (
          <div className="text-sm text-muted">Nothing added yet.</div>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            {latestItems.map((item) => (
              <JellyfinPosterCell key={item.Id} item={item} serviceId={service.id} onClick={() => open(item)} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** Poster tile with title / subtitle. */
export function JellyfinPosterCell({ item, serviceId, onClick, className }: { item: JellyfinItem; serviceId: string; onClick?: () => void; className?: string }) {
  const progress = api.progressFraction(item);
  const isEpisode = item.Type === "Episode";
  const unplayed = item.Type === "Series" ? item.UserData?.UnplayedItemCount ?? 0 : 0;
  return (
    <button type="button" onClick={onClick} className={cx("text-left press min-w-0", className)}>
      <div className="relative">
        <Poster src={api.posterUrl(serviceId, item, 300)} alt={item.Name} className="w-full" />
        {unplayed > 0 && <span className="absolute right-1.5 top-1.5 rounded-full bg-jellyfin px-1.5 text-[10px] font-bold text-white">{unplayed}</span>}
        {progress > 0 && <ProgressBar value={progress} color="jellyfin" className="absolute inset-x-0 bottom-0 rounded-none h-1" />}
      </div>
      <div className="mt-1.5 text-xs font-medium leading-4 line-clamp-2">{isEpisode ? item.SeriesName ?? item.Name : item.Name}</div>
      <div className="text-[11px] text-muted truncate">{isEpisode ? `${api.episodeCode(item)} · ${item.Name}` : api.itemSubtitle(item)}</div>
    </button>
  );
}
