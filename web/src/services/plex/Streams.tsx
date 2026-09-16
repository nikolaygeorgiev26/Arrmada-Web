import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Play, Pause, Loader2, Square, Activity, Cpu, Globe, Users, ExternalLink } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { durationMs, time } from "@/lib/format";
import { Page, Card, Badge, Poster, ProgressBar, StatTile, Loading, ErrorBox, Empty, IconButton, Button, Confirm, useAction, cx } from "@/components/ui";
import * as api from "./api";
import type { PlexSession, PlexStream } from "./types";

/** "See all" from the dashboard's Now Playing: every active stream with the full picture of who, where, and how. */
export default function Streams({ service, basePath }: { service: Service; basePath: string }) {
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["plex", service.id, "sessions"],
    queryFn: () => api.getSessions(service.id),
    refetchInterval: 5000,
  });
  const sessions = q.data ?? [];

  return (
    <Page
      title={
        <div className="flex items-center gap-2">
          <IconButton label="Back" onClick={() => navigate(-1)}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <h1 className="text-2xl font-bold tracking-tight truncate">Streams</h1>
        </div>
      }
      subtitle={<span className="pl-11">{service.name}</span>}
    >
      {q.isLoading ? (
        <Loading />
      ) : q.isError ? (
        <ErrorBox error={q.error} retry={() => q.refetch()} />
      ) : sessions.length === 0 ? (
        <Empty icon={<Play />} title="Nothing playing" description="Streams show up here as soon as someone presses play." />
      ) : (
        <>
          <Summary sessions={sessions} />
          <div className="mt-4 flex flex-col gap-3">
            {sessions.map((s) => (
              <SessionCard key={api.sessionId(s)} session={s} service={service} basePath={basePath} />
            ))}
          </div>
        </>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- Summary tiles

function Summary({ sessions }: { sessions: PlexSession[] }) {
  const transcoding = sessions.filter(api.isTranscoding).length;
  const direct = sessions.length - transcoding;
  const bandwidth = sessions.reduce((sum, s) => sum + (s.Session?.bandwidth ?? s.Media?.[0]?.bitrate ?? 0), 0);
  const lan = sessions.filter((s) => locationOf(s) === "lan").length;
  const wan = sessions.length - lan;
  const viewers = new Set(sessions.map((s) => s.User?.title ?? "?")).size;
  return (
    <div className="grid grid-cols-2 gap-2 animate-fade-up">
      <StatTile icon={<Users className="size-3.5" />} label="Viewers" value={`${viewers} · ${sessions.length} stream${sessions.length === 1 ? "" : "s"}`} />
      <StatTile icon={<Activity className="size-3.5" />} label="Bandwidth" value={api.bitrateLabel(bandwidth) ?? "—"} color="sonarr" />
      <StatTile icon={<Cpu className="size-3.5" />} label="Transcoding" value={`${transcoding} · ${direct} direct`} color={transcoding ? "prowlarr" : "nzbget"} />
      <StatTile icon={<Globe className="size-3.5" />} label="Location" value={`${lan} LAN · ${wan} remote`} color="seerr" />
    </div>
  );
}

function locationOf(s: PlexSession): "lan" | "wan" | undefined {
  const loc = s.Session?.location;
  if (loc === "lan" || loc === "wan") return loc;
  if (s.Player?.local != null) return s.Player.local ? "lan" : "wan";
  return undefined;
}

// ---------------------------------------------------------------- One stream

function SessionCard({ session, service, basePath }: { session: PlexSession; service: Service; basePath: string }) {
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const run = useAction();
  const qc = useQueryClient();

  const state = session.Player?.state ?? "playing";
  const StateIcon = state === "paused" ? Pause : state === "buffering" ? Loader2 : Play;
  const stateColor = state === "paused" ? "radarr" : state === "buffering" ? "muted" : "nzbget";
  const transcoding = api.isTranscoding(session);
  const t = session.TranscodeSession;
  const media = session.Media?.find((m) => m.selected) ?? session.Media?.[0];
  const part = media?.Part?.[0];
  const { video, audio, subtitle } = api.sessionStreams(session);
  const player = session.Player;
  const location = locationOf(session);
  const remaining = session.duration && session.viewOffset != null ? session.duration - session.viewOffset : undefined;
  const endsAt = remaining != null && state !== "paused" ? new Date(Date.now() + remaining) : undefined;

  const sourceRes = api.resolutionLabel(session);
  const targetRes = t?.height ? (t.height >= 2000 ? "4K" : `${t.height}p`) : undefined;

  return (
    <Card className="overflow-hidden animate-fade-up">
      {/* Header: what & who */}
      <div className="flex gap-3 p-3">
        <Poster src={api.imageUrl(service.id, api.posterPath(session), 200, 300)} className="w-16" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-tight line-clamp-2">{api.displayTitle(session)}</div>
          <div className="mt-0.5 text-xs text-muted truncate">{[session.User?.title, player?.product, player?.title].filter(Boolean).join(" · ")}</div>
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Badge color={stateColor} filled>
              <StateIcon className={cx("size-3 mr-0.5 inline", state === "buffering" && "animate-spin")} />
              {state === "paused" ? "Paused" : state === "buffering" ? "Buffering" : "Playing"}
            </Badge>
            <Badge color={transcoding ? "prowlarr" : "sonarr"}>{api.decisionLabel(session)}</Badge>
            {location && <Badge color={location === "lan" ? "nzbget" : "seerr"}>{location === "lan" ? "LAN" : "Remote"}</Badge>}
            {player?.relayed && <Badge color="radarr">Relayed</Badge>}
          </div>
        </div>
      </div>

      {/* Progress */}
      <div className="px-3 pb-3">
        <ProgressBar value={api.progressFraction(session)} color={stateColor} />
        <div className="mt-1.5 flex justify-between text-[11px] text-muted">
          <span>
            {durationMs(session.viewOffset)} / {durationMs(session.duration)}
          </span>
          <span>{endsAt ? `Ends ${time(endsAt)}` : remaining != null ? `${durationMs(remaining)} left` : ""}</span>
        </div>
      </div>

      {/* Details */}
      <Group title="Viewer">
        <Detail label="User" value={session.User?.title} />
        <Detail label="Player" value={[player?.product, player?.version].filter(Boolean).join(" ")} />
        <Detail label="Device" value={[player?.title, player?.platform && player.platform !== player.title ? player.platform : null, player?.platformVersion].filter(Boolean).join(" · ")} />
        <Detail label="IP address" value={player?.remotePublicAddress && player.remotePublicAddress !== player.address ? `${player.address} (${player.remotePublicAddress})` : player?.address} />
        <Detail label="Connection" value={[location === "lan" ? "Local network" : location === "wan" ? "Remote" : null, player?.secure ? "Secure" : null, player?.relayed ? "via Plex relay" : null].filter(Boolean).join(" · ")} />
      </Group>

      <Group title="Playback">
        <Detail label="Decision" value={api.decisionLabel(session)} />
        <Detail label="Bandwidth" value={api.bitrateLabel(session.Session?.bandwidth)} />
        <Detail label="Source bitrate" value={api.bitrateLabel(media?.bitrate)} />
        <Detail label="Container" value={arrow(part?.container?.toUpperCase(), transcoding || t ? t?.container?.toUpperCase() : undefined)} />
        {t && (
          <>
            <Detail label="Protocol" value={t.protocol?.toUpperCase()} />
            <Detail label="Transcode speed" value={t.speed != null ? `${t.speed.toFixed(1)}× ${t.throttled ? "(throttled)" : ""}`.trim() : undefined} />
            <Detail label="Transcode progress" value={t.progress != null ? `${Math.round(t.progress)}%` : undefined} />
            <Detail
              label="Hardware"
              value={
                t.transcodeHwFullPipeline
                  ? `Full pipeline (${t.transcodeHwEncoding ?? t.transcodeHwDecoding ?? "HW"})`
                  : t.transcodeHwDecoding || t.transcodeHwEncoding
                    ? [t.transcodeHwDecoding && `decode: ${t.transcodeHwDecoding}`, t.transcodeHwEncoding && `encode: ${t.transcodeHwEncoding}`].filter(Boolean).join(", ")
                    : t.transcodeHwRequested
                      ? "Requested, not used"
                      : "Software"
              }
            />
          </>
        )}
      </Group>

      <Group title="Video" badge={decisionBadge(video?.decision ?? t?.videoDecision, transcoding)}>
        <Detail label="Codec" value={arrow(codecLabel(video?.codec ?? media?.videoCodec), t?.videoDecision === "transcode" ? codecLabel(t.videoCodec) : undefined)} />
        <Detail label="Resolution" value={arrow(sourceRes ?? (video?.height ? `${video.height}p` : undefined), t?.videoDecision === "transcode" ? targetRes : undefined)} />
        <Detail label="Bitrate" value={api.bitrateLabel(video?.bitrate)} />
        <Detail label="Frame rate" value={video?.frameRate ? `${Number(video.frameRate.toFixed(3))} fps` : media?.videoFrameRate} />
        <Detail label="Dynamic range" value={hdrLabel(video)} />
        <Detail label="Profile" value={[video?.profile, video?.bitDepth && `${video.bitDepth}-bit`].filter(Boolean).join(" · ")} />
      </Group>

      <Group title="Audio" badge={decisionBadge(audio?.decision ?? t?.audioDecision, transcoding)}>
        <Detail label="Track" value={audio?.extendedDisplayTitle ?? audio?.displayTitle} />
        <Detail label="Codec" value={arrow(codecLabel(audio?.codec ?? media?.audioCodec), t?.audioDecision === "transcode" ? codecLabel(t.audioCodec) : undefined)} />
        <Detail label="Channels" value={arrow(channelsLabel(audio?.channels ?? media?.audioChannels, audio?.audioChannelLayout), t?.audioDecision === "transcode" ? channelsLabel(t.audioChannels) : undefined)} />
        <Detail label="Language" value={audio?.language} />
        <Detail label="Bitrate" value={api.bitrateLabel(audio?.bitrate)} />
      </Group>

      <Group title="Subtitles" badge={subtitle ? decisionBadge(subtitle.decision ?? t?.subtitleDecision, transcoding) : undefined}>
        {subtitle ? (
          <>
            <Detail label="Track" value={subtitle.extendedDisplayTitle ?? subtitle.displayTitle} />
            <Detail label="Format" value={subtitle.codec?.toUpperCase()} />
            <Detail label="Language" value={subtitle.language} />
            <Detail label="Source" value={subtitle.location === "embedded" ? "Embedded" : subtitle.location === "agent" ? "Downloaded" : subtitle.location === "direct" ? "Sidecar file" : subtitle.location} />
          </>
        ) : (
          <Detail label="Track" value="None" />
        )}
      </Group>

      <div className="flex gap-2 p-3">
        <Button size="sm" className="flex-1" onClick={() => navigate(`${basePath}/item/${session.ratingKey}`)}>
          <ExternalLink className="size-4" />
          Open in library
        </Button>
        <Button size="sm" variant="danger" className="flex-1" onClick={() => setConfirm(true)}>
          <Square className="size-4" />
          Stop stream
        </Button>
      </div>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Stop this stream?"
        description={`${session.User?.title ?? "The viewer"} will be disconnected. Plex Pass may be required for this feature.`}
        confirmLabel="Stop"
        danger
        onConfirm={async () => {
          if (await run(() => api.terminateSession(service.id, api.sessionId(session)), "Stream stopped")) {
            qc.invalidateQueries({ queryKey: ["plex", service.id, "sessions"] });
          }
        }}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- Detail primitives

function Group({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-border">
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</div>
        {badge}
      </div>
      <div className="pb-1.5">{children}</div>
    </div>
  );
}

/** Label/value line; hidden entirely when there is nothing to say. */
function Detail({ label, value }: { label: string; value?: ReactNode }) {
  if (value == null || value === "") return null;
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-1 text-sm">
      <span className="text-muted shrink-0">{label}</span>
      <span className="text-right break-words min-w-0">{value}</span>
    </div>
  );
}

function decisionBadge(decision: string | undefined, transcoding: boolean): ReactNode {
  if (!decision) return transcoding ? undefined : <Badge color="sonarr">Direct</Badge>;
  if (decision === "transcode") return <Badge color="prowlarr">Transcode</Badge>;
  if (decision === "burn") return <Badge color="prowlarr">Burned in</Badge>;
  if (decision === "copy") return <Badge color="sonarr">Direct Stream</Badge>;
  return <Badge>{decision}</Badge>;
}

/** "source → target" when a transcode changes the value, otherwise just the source. */
function arrow(source?: string, target?: string): string | undefined {
  if (!source) return target;
  if (!target || target === source) return source;
  return `${source} → ${target}`;
}

function codecLabel(codec?: string): string | undefined {
  if (!codec) return undefined;
  const map: Record<string, string> = { hevc: "HEVC", h264: "H.264", av1: "AV1", mpeg4: "MPEG-4", vc1: "VC-1", eac3: "E-AC-3", ac3: "AC-3", dca: "DTS", "dca-ma": "DTS-HD MA", truehd: "TrueHD", aac: "AAC", flac: "FLAC", mp3: "MP3", opus: "Opus", pcm: "PCM" };
  return map[codec.toLowerCase()] ?? codec.toUpperCase();
}

function channelsLabel(channels?: number, layout?: string): string | undefined {
  if (layout) return layout.replace(/\(side\)|\(back\)/g, "").trim();
  if (!channels) return undefined;
  if (channels === 1) return "Mono";
  if (channels === 2) return "Stereo";
  if (channels === 6) return "5.1";
  if (channels === 8) return "7.1";
  return `${channels}ch`;
}

function hdrLabel(video?: PlexStream): string | undefined {
  if (!video) return undefined;
  if (video.DOVIPresent) return `Dolby Vision${video.DOVIProfile ? ` P${video.DOVIProfile}` : ""}`;
  if (video.colorTrc === "smpte2084") return "HDR10";
  if (video.colorTrc === "arib-std-b67") return "HLG";
  if (video.colorPrimaries === "bt2020") return "HDR";
  if (video.bitDepth || video.colorPrimaries) return "SDR";
  return undefined;
}
