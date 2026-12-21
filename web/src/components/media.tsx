/**
 * Building blocks for the immersive media detail pages (Seerr, Radarr, Sonarr): blurred-poster ambient,
 * floating header buttons, centered hero, status pill, ratings row, collapsible glass cards, fact grid,
 * people strip, trailer, and the Bazarr / Plex / Jellyfin powered Subtitles and Watch Statistics cards.
 */
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, Minus, Play, User, Captions, Check, Loader2, ExternalLink, ChevronRight } from "lucide-react";
import { relative } from "@/lib/format";
import { useServices } from "@/lib/services";
import { KINDS } from "@/lib/kinds";
import { openExternal } from "@/lib/url";
import * as bazarrApi from "@/services/bazarr/api";
import * as plexApi from "@/services/plex/api";
import * as jellyfinApi from "@/services/jellyfin/api";
import type { BazarrMovie } from "@/services/bazarr/types";
import { Poster, cx } from "./ui";

// ---------------------------------------------------------------- Frame

export function Ambient({ src }: { src?: string }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {src && <img src={src} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-3xl saturate-150 opacity-60" />}
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/55 to-bg/90" />
    </div>
  );
}

export function FloatingButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex size-11 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white shadow-lg backdrop-blur-xl press">
      {children}
    </button>
  );
}

/** Fixed header row with a back button on the left and optional buttons on the right. */
export function FloatingHeader({ onBack, right }: { onBack: () => void; right?: ReactNode }) {
  return (
    <div className="fixed inset-x-3 z-30 flex items-center justify-between safe-top" style={{ top: "0.75rem" }}>
      <FloatingButton label="Back" onClick={onBack}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </FloatingButton>
      <div className="flex items-center gap-2">{right}</div>
    </div>
  );
}

/** Scroll body with room for the floating header. */
export function MediaPage({ ambient, children }: { ambient?: string; children: ReactNode }) {
  return (
    <div className="relative min-h-full">
      <Ambient src={ambient} />
      <div className="relative px-4 pb-10 pt-[calc(var(--safe-top)+4.5rem)]">{children}</div>
    </div>
  );
}

export function Hero({ poster, title, subtitle }: { poster?: string; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <Poster src={poster} alt={title} className="w-44 shadow-2xl shadow-black/60" rounded="rounded-2xl" />
      <h1 className="mt-6 text-3xl font-bold leading-tight tracking-tight">{title}</h1>
      {subtitle && <div className="mt-1.5 text-lg text-muted">{subtitle}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Cards

/** Full-width coloured status capsule under the hero. `color` is a --color-* token or a Tailwind bg class. */
export function StatusPill({ label, icon, color, spinning }: { label: string; icon?: ReactNode; color: string; spinning?: boolean }) {
  const isClass = color.startsWith("bg-");
  return (
    <div
      className={cx("mt-6 flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold text-white shadow-lg", isClass && color, "[&>svg]:size-4", spinning && "[&>svg]:animate-spin")}
      style={isClass ? undefined : { background: `var(--color-${color})` }}
    >
      {icon}
      {label}
    </div>
  );
}

export function RatingsCard({ items }: { items: Array<{ value?: string; label: string }> }) {
  if (!items.some((i) => i.value)) return null;
  return (
    <div className="glass-card mt-3 grid py-3" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((i) => (
        <div key={i.label} className="text-center">
          <div className={cx("text-xl font-bold tabular-nums", !i.value && "text-muted")}>{i.value ?? "—"}</div>
          <div className="mt-0.5 text-xs text-muted">{i.label}</div>
        </div>
      ))}
    </div>
  );
}

export function Collapsible({ title, children, defaultOpen = true, badge }: { title: string; children: ReactNode; defaultOpen?: boolean; badge?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="glass-card mt-3 px-4 py-3.5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between text-left">
        <span className="flex items-center gap-2 text-xl font-semibold">
          {title}
          {badge}
        </span>
        {open ? <Minus className="size-5 text-muted" /> : <Plus className="size-5 text-muted" />}
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}

export function Fact({ icon, label, value }: { icon: ReactNode; label: string; value?: ReactNode }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="mt-0.5 shrink-0 text-text/90 [&>svg]:size-5">{icon}</span>
      <div className="min-w-0">
        <div className="text-[15px] font-medium leading-tight">{label}</div>
        <div className="mt-0.5 text-sm text-muted break-words">{value}</div>
      </div>
    </div>
  );
}

export function FactGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-4">{children}</div>;
}

export function SectionHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-xl font-semibold">{title}</h2>
      {action}
    </div>
  );
}

/** Horizontal strip that bleeds to the screen edges but keeps the page inset for its content. */
export function Strip({ children, gap = "gap-3", snap }: { children: ReactNode; gap?: string; snap?: boolean }) {
  return <div className={cx("-mx-4 flex overflow-x-auto px-4 pb-2 no-scrollbar", gap, snap && "snap-x scroll-px-4")}>{children}</div>;
}

// ---------------------------------------------------------------- People / studios

export interface Person {
  id: string | number;
  name: string;
  role?: string;
  photo?: string;
}

export function PeopleStrip({ title, people, color = "seerr" }: { title: string; people: Person[]; color?: string }) {
  if (people.length === 0) return null;
  return (
    <section className="mt-7">
      <SectionHead title={title} />
      <Strip gap="gap-4">
        {people.map((p) => (
          <div key={p.id} className="w-[4.75rem] shrink-0 text-center">
            <div className="mx-auto size-[4.75rem] rounded-full p-[2px]" style={{ background: `linear-gradient(160deg, color-mix(in srgb, var(--color-${color}) 80%, white), var(--color-${color}))` }}>
              <div className="size-full overflow-hidden rounded-full bg-surface-2 ring-2 ring-bg">
                {p.photo ? <img src={p.photo} alt="" className="size-full object-cover" loading="lazy" /> : <User className="m-auto mt-5 size-7 text-muted" />}
              </div>
            </div>
            <div className="mt-2 text-xs font-medium leading-tight line-clamp-2">{p.name}</div>
            {p.role && <div className="mt-0.5 text-[11px] text-muted line-clamp-1">{p.role}</div>}
          </div>
        ))}
      </Strip>
    </section>
  );
}

export function ChipStrip({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-7">
      <SectionHead title={title} />
      <Strip gap="gap-2.5">
        {items.map((name) => (
          <span key={name} className="glass-card shrink-0 rounded-2xl px-5 py-3 text-base font-medium whitespace-nowrap">
            {name}
          </span>
        ))}
      </Strip>
    </section>
  );
}

// ---------------------------------------------------------------- Where to watch

export interface WatchProviderItem {
  name: string;
  logo?: string;
}

/** A title to look up in the user's own media servers, by external ids ("tmdb://1", "imdb://tt2", "tvdb://3"). */
export interface LibraryLookup {
  guids: string[];
  title: string;
  year?: string | number;
  type: "movie" | "show";
}

/**
 * "Where to watch" — streaming/rent/buy providers for the viewer's region (TMDB via Seerr), plus a highlighted
 * entry when the title is already on the user's own Plex or Jellyfin (matched directly against the server's
 * library by external id, so it works even when Seerr hasn't synced a media server URL). Renders nothing when
 * there's nowhere to watch it.
 */
export function WatchProvidersSection({
  region,
  stream,
  rentBuy,
  link,
  library,
}: {
  region?: string;
  stream: WatchProviderItem[];
  rentBuy: WatchProviderItem[];
  link?: string;
  library?: LibraryLookup;
}) {
  const services = useServices();
  const navigate = useNavigate();
  const plexSvc = services.first("plex");
  const jellyfinSvc = services.first("jellyfin");
  const hasIds = (library?.guids.length ?? 0) > 0;
  const plexHit = useQuery({
    queryKey: ["plex", plexSvc?.id, "find", library?.guids, library?.title],
    queryFn: () => plexApi.findByGuids(plexSvc!.id, library!.guids, library!.title, library!.year, library!.type),
    enabled: !!plexSvc && hasIds,
    staleTime: 5 * 60_000,
  });
  const jellyfinHit = useQuery({
    queryKey: ["jellyfin", jellyfinSvc?.id, "find", library?.guids, library?.title],
    queryFn: () => jellyfinApi.findByGuids(jellyfinSvc!.id, library!.guids, library!.title, library!.year, library!.type),
    enabled: !!jellyfinSvc && hasIds,
    staleTime: 5 * 60_000,
  });
  const onPlex = plexHit.data;
  const onJellyfin = jellyfinHit.data;

  if (!onPlex && !onJellyfin && stream.length === 0 && rentBuy.length === 0) return null;
  const openLink = () => link && openExternal(link);
  return (
    <section className="mt-7">
      <SectionHead title="Where to watch" action={region ? <span className="text-xs text-muted">in {region}</span> : undefined} />
      {/* In-app links to the server's item page (Plex is mounted at /services/plex, Jellyfin at /services/jellyfin). */}
      {onPlex && <OnYourServer kind="plex" onClick={() => navigate(`/services/plex/item/${onPlex.ratingKey}`)} />}
      {onJellyfin && <OnYourServer kind="jellyfin" onClick={() => navigate(`/services/jellyfin/item/${onJellyfin.Id}`)} />}
      {stream.length > 0 && <ProviderRow label="Stream" items={stream} onOpen={openLink} />}
      {rentBuy.length > 0 && <ProviderRow label="Rent or buy" items={rentBuy} onOpen={openLink} />}
      {link && (
        <button type="button" onClick={openLink} className="mt-1 inline-flex items-center gap-1 text-xs text-accent press">
          More options <ExternalLink className="size-3" />
        </button>
      )}
    </section>
  );
}

function OnYourServer({ kind, onClick }: { kind: "plex" | "jellyfin"; onClick: () => void }) {
  const { name, hex } = KINDS[kind];
  return (
    <button type="button" onClick={onClick} className="mb-3 flex w-full items-center gap-3 rounded-2xl glass-card px-4 py-3 press">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${hex} 22%, transparent)`, color: hex }}>
        <Play className="size-5 fill-current" />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-semibold">On your {name}</span>
        <span className="block text-xs text-muted">Available to stream now</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted" />
    </button>
  );
}

function ProviderRow({ label, items, onOpen }: { label: string; items: WatchProviderItem[]; onOpen: () => void }) {
  return (
    <div className="mb-2">
      <div className="mb-1.5 text-xs font-medium text-muted">{label}</div>
      <Strip gap="gap-2.5">
        {items.map((p) => (
          <button key={p.name} type="button" onClick={onOpen} className="flex shrink-0 items-center gap-2 rounded-2xl glass-card py-2 pl-2 pr-3.5 press">
            {p.logo ? (
              <img src={p.logo} alt="" className="size-8 rounded-lg" loading="lazy" />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-[11px] font-semibold">{p.name.slice(0, 2)}</span>
            )}
            <span className="whitespace-nowrap text-sm font-medium">{p.name}</span>
          </button>
        ))}
      </Strip>
    </div>
  );
}

// ---------------------------------------------------------------- Trailer

export function TrailerCard({ youtubeKey, title }: { youtubeKey?: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  if (!youtubeKey) return null;
  return (
    <div className="glass-card mt-3 overflow-hidden">
      <div className="relative aspect-video w-full bg-black">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1&playsinline=1&rel=0`}
            title={`${title} trailer`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            // The app default is Referrer-Policy: no-referrer; YouTube's embed player needs a referrer to validate
            // the embedding origin (missing one triggers "Video player configuration error" / Error 153). Send only
            // our origin, cross-origin over HTTPS, for this one request.
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 press" aria-label="Play trailer">
            <img src={`https://img.youtube.com/vi/${youtubeKey}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" loading="lazy" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
            <span className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-black shadow-xl">
              <Play className="ml-0.5 size-6 fill-current" />
            </span>
            <span className="absolute bottom-3 left-4 text-sm font-semibold text-white">Trailer</span>
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Subtitles (Bazarr)

type SubtitleLookup = { radarrId: number } | { tmdbId?: number; imdbId?: string; title: string; year?: string | number };

/** Movie subtitles as Bazarr sees them. Renders nothing when Bazarr is not configured. */
export function SubtitlesSection({ lookup, series }: { lookup?: SubtitleLookup; series?: boolean }) {
  const services = useServices();
  const bazarr = services.first("bazarr");
  const q = useQuery({
    queryKey: ["bazarr", bazarr?.id, "find", lookup],
    queryFn: (): Promise<BazarrMovie | undefined> => ("radarrId" in lookup! ? bazarrApi.getMovie(bazarr!.id, lookup.radarrId) : bazarrApi.findMovie(bazarr!.id, lookup!)),
    enabled: !!bazarr && !!lookup && !series,
    staleTime: 5 * 60_000,
  });
  if (!bazarr) return null;
  const m = q.data;
  const subs = m?.subtitles ?? [];
  const missing = m?.missing_subtitles ?? [];
  const label = (x: { name?: string; forced?: boolean; hi?: boolean }) => [x.name, x.hi && "HI", x.forced && "Forced"].filter(Boolean).join(" · ");
  return (
    <section className="mt-7">
      <SectionHead title="Subtitles" />
      <div className="glass-card px-4 py-3.5">
        {series ? (
          <p className="text-sm text-muted">Subtitles for series are managed per episode in Bazarr.</p>
        ) : q.isLoading ? (
          <p className="text-sm text-muted">Checking Bazarr…</p>
        ) : q.isError ? (
          <p className="text-sm text-muted">Could not reach Bazarr.</p>
        ) : !m ? (
          <p className="text-sm text-muted">Movie not found in Bazarr</p>
        ) : subs.length === 0 && missing.length === 0 ? (
          <p className="text-sm text-muted">No subtitle languages configured for this movie.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {subs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {subs.map((x, i) => (
                  <span key={i} className="flex items-center gap-1 rounded-full bg-green-500/15 px-2.5 py-1 text-xs font-medium text-green-300">
                    <Captions className="size-3.5" /> {label(x)}
                  </span>
                ))}
              </div>
            )}
            {missing.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted">Missing:</span>
                {missing.map((x, i) => (
                  <span key={i} className="rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-medium text-amber-300">
                    {label(x)}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Watch statistics (Plex / Jellyfin)

/**
 * Plays, viewers and last-watched from the user's media servers: Plex history and/or Jellyfin per-user play data.
 * Renders nothing when neither is configured; with both, each gets its own labelled card.
 */
export function WatchStatsSection(props: LibraryLookup) {
  const services = useServices();
  const plex = services.first("plex");
  const jellyfin = services.first("jellyfin");
  if (!plex && !jellyfin) return null;
  const both = !!plex && !!jellyfin;
  return (
    <StatsFrame>
      <div className="flex flex-col gap-3">
        {plex && <PlexWatchStats serviceId={plex.id} label={both ? "Plex" : undefined} {...props} />}
        {jellyfin && <JellyfinWatchStats serviceId={jellyfin.id} label={both ? "Jellyfin" : undefined} {...props} />}
      </div>
    </StatsFrame>
  );
}

function StatsFrame({ children }: { children: ReactNode }) {
  return (
    <section className="mt-7">
      <SectionHead title="Watch Statistics" />
      {children}
    </section>
  );
}

type ServerStatsProps = LibraryLookup & { serviceId: string; label?: string };

function PlexWatchStats({ serviceId, label, guids, title, year, type }: ServerStatsProps) {
  const item = useQuery({
    queryKey: ["plex", serviceId, "find", guids, title],
    queryFn: () => plexApi.findByGuids(serviceId, guids, title, year, type),
    enabled: guids.length > 0,
    staleTime: 5 * 60_000,
  });
  const history = useQuery({
    queryKey: ["plex", serviceId, "history", item.data?.ratingKey],
    queryFn: () => plexApi.getWatchHistory(serviceId, item.data!.ratingKey),
    enabled: !!item.data,
    staleTime: 60_000,
  });
  const accounts = useQuery({ queryKey: ["plex", serviceId, "accounts"], queryFn: () => plexApi.getAccounts(serviceId), enabled: !!item.data, staleTime: 10 * 60_000 });

  if (item.isLoading) return <p className="px-1 text-sm text-muted">Checking Plex…</p>;
  if (item.isError) return <p className="px-1 text-sm text-muted">Couldn't reach Plex.</p>;
  const it = item.data;
  if (!it) return <p className="px-1 text-sm text-muted">Not in your Plex library yet.</p>;
  const rows = history.data ?? [];
  const plays = Math.max(rows.length, it.viewCount ?? 0);
  const last = rows[0]?.viewedAt ?? it.lastViewedAt;
  const names = [...new Set(rows.map((r) => accounts.data?.find((a) => a.id === r.accountID)?.name).filter((n): n is string => !!n))];
  const inProgress = it.viewOffset && it.duration ? it.viewOffset / it.duration : 0;
  return <StatsCard label={label} plays={plays} viewers={names.length || (plays > 0 ? 1 : 0)} names={names} last={last ? last * 1000 : undefined} inProgress={inProgress} color="plex" />;
}

function JellyfinWatchStats({ serviceId, label, guids, title, year, type }: ServerStatsProps) {
  const item = useQuery({
    queryKey: ["jellyfin", serviceId, "find", guids, title],
    queryFn: () => jellyfinApi.findByGuids(serviceId, guids, title, year, type),
    enabled: guids.length > 0,
    staleTime: 5 * 60_000,
  });
  const stats = useQuery({
    queryKey: ["jellyfin", serviceId, "watchstats", item.data?.Id],
    queryFn: () => jellyfinApi.getWatchStats(serviceId, item.data!),
    enabled: !!item.data,
    staleTime: 60_000,
  });

  if (item.isLoading || (item.data && stats.isLoading)) return <p className="px-1 text-sm text-muted">Checking Jellyfin…</p>;
  if (item.isError) return <p className="px-1 text-sm text-muted">Couldn't reach Jellyfin.</p>;
  if (!item.data) return <p className="px-1 text-sm text-muted">Not in your Jellyfin library yet.</p>;
  const s = stats.data;
  if (!s) return <p className="px-1 text-sm text-muted">Couldn't load Jellyfin play data.</p>;
  return <StatsCard label={label} plays={s.plays} viewers={s.viewers.length} names={s.viewers} last={s.lastPlayed} inProgress={s.inProgress} color="jellyfin" />;
}

function StatsCard({ label, plays, viewers, names, last, inProgress, color }: { label?: string; plays: number; viewers: number; names: string[]; last?: string | number; inProgress: number; color: string }) {
  return (
    <div className="glass-card px-4 py-3.5">
      {label && <div className="mb-2 text-xs font-medium text-muted">{label}</div>}
      <div className="grid grid-cols-3 text-center">
        <div>
          <div className="text-xl font-bold tabular-nums">{plays}</div>
          <div className="mt-0.5 text-xs text-muted">{plays === 1 ? "Play" : "Plays"}</div>
        </div>
        <div>
          <div className="text-xl font-bold tabular-nums">{viewers}</div>
          <div className="mt-0.5 text-xs text-muted">{viewers === 1 ? "Viewer" : "Viewers"}</div>
        </div>
        <div>
          <div className="text-xl font-bold">{last ? relative(last) : "—"}</div>
          <div className="mt-0.5 text-xs text-muted">Last watched</div>
        </div>
      </div>
      {inProgress > 0 && inProgress < 1 && (
        <div className="mt-3">
          <div className="flex justify-between text-xs text-muted">
            <span>In progress</span>
            <span>{Math.round(inProgress * 100)}%</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${inProgress * 100}%`, background: `var(--color-${color})` }} />
          </div>
        </div>
      )}
      {names.length > 0 && <div className="mt-3 text-sm text-muted">Watched by {names.join(", ")}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- Library list card

export interface MediaCardProps {
  poster?: string;
  title: string;
  year?: string | number;
  /** Small icon + text lines under the year (runtime, network, requester…). */
  meta?: Array<{ icon: ReactNode; text: string }>;
  /** Filled capsule under the poster (Complete, Missing, Available…). `color` is a --color-* token. */
  status?: { label: string; color: string; icon?: ReactNode };
  /** Extra badges (quality, 4K, request state…) rendered under the meta lines. */
  badges?: ReactNode;
  /** Rendered centred under the status capsule (e.g. the quality profile). */
  underStatus?: ReactNode;
  overview?: string;
  genres?: string[];
  onClick?: () => void;
  /** Rendered top-right (e.g. a "…" button). */
  action?: ReactNode;
}

/** Big glass tile for library / request lists: poster + status on the left, text on the right. */
export function MediaCard({ poster, title, year, meta = [], status, badges, underStatus, overview, genres, onClick, action }: MediaCardProps) {
  return (
    <div className={cx("glass-card relative flex gap-4 p-3", onClick && "press cursor-pointer")} onClick={onClick}>
      <div className="w-[7.25rem] shrink-0">
        <Poster src={poster} alt={title} className="w-full" rounded="rounded-xl" />
        {status && (
          <div className="mt-2.5 flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-white [&>svg]:size-3.5" style={{ background: `var(--color-${status.color})` }}>
            {status.icon}
            {status.label}
          </div>
        )}
        {underStatus && <div className="mt-2">{underStatus}</div>}
      </div>
      <div className={cx("min-w-0 flex-1", !!action && "pr-8")}>
        <div className="text-xl font-semibold leading-tight line-clamp-2">{title}</div>
        {year && <div className="mt-0.5 text-base text-muted">{year}</div>}
        {meta.length > 0 && (
          <div className="mt-1.5 flex flex-col gap-1">
            {meta.map((m, i) => (
              <div key={i} className="flex items-center gap-1.5 text-sm text-text/90 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted">
                {m.icon}
                <span className="truncate">{m.text}</span>
              </div>
            ))}
          </div>
        )}
        {badges && <div className="mt-2 flex flex-wrap gap-1">{badges}</div>}
        {overview && <p className="mt-2 text-sm leading-snug text-muted line-clamp-4">{overview}</p>}
        {genres && genres.length > 0 && <div className="mt-2 text-sm text-muted/80">{genres.join(", ")}</div>}
      </div>
      {action && (
        <div className="absolute right-2 top-2" onClick={(e) => e.stopPropagation()}>
          {action}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Service action tile

export interface MediaAction {
  label: string;
  icon: ReactNode;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  color?: string;
}

/** Collapsed-by-default glass tile holding the Radarr / Sonarr management buttons. */
export function ActionsTile({ title, subtitle, color, actions }: { title: string; subtitle?: string; color: string; actions: MediaAction[] }) {
  return (
    <Collapsible
      title={title}
      defaultOpen={false}
      badge={subtitle ? <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, var(--color-${color}) 18%, transparent)`, color: `var(--color-${color})` }}>{subtitle}</span> : undefined}
    >
      <div className="grid grid-cols-4 gap-2">
        {actions.map((a) => {
          const tint = a.danger ? "#f87171" : a.active ? `var(--color-${a.color ?? color})` : undefined;
          return (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className={cx("glass-btn flex h-16 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-medium press [&>svg]:size-5", !tint && "text-text/90")}
              style={tint ? ({ "--tint": tint, color: a.danger ? "#fca5a5" : `color-mix(in srgb, ${tint} 65%, white)` } as React.CSSProperties) : undefined}
            >
              {a.icon}
              {a.label}
            </button>
          );
        })}
      </div>
    </Collapsible>
  );
}

// ---------------------------------------------------------------- Quality profile tile

/** Collapsed glass tile showing the current quality profile; expand to switch with one tap. */
export function ProfileTile({ current, profiles, onSelect, color, busy }: { current?: number; profiles: Array<{ id: number; name: string }>; onSelect: (id: number) => void; color: string; busy?: boolean }) {
  const name = profiles.find((p) => p.id === current)?.name;
  return (
    <Collapsible
      title="Quality Profile"
      defaultOpen={false}
      badge={
        name ? (
          <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, var(--color-${color}) 18%, transparent)`, color: `var(--color-${color})` }}>
            {name}
          </span>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-1.5">
        {profiles.length === 0 && <div className="text-sm text-muted">No profiles found.</div>}
        {profiles.map((p) => {
          const selected = p.id === current;
          return (
            <button
              key={p.id}
              type="button"
              disabled={busy || selected}
              onClick={() => onSelect(p.id)}
              className={cx("glass-btn flex h-11 items-center justify-between rounded-xl px-3.5 text-sm font-medium press disabled:opacity-100", !selected && "text-text/90")}
              style={selected ? ({ "--tint": `var(--color-${color})`, color: `color-mix(in srgb, var(--color-${color}) 65%, white)` } as React.CSSProperties) : undefined}
            >
              {p.name}
              {selected ? <Check className="size-4" /> : busy ? <Loader2 className="size-4 animate-spin text-muted" /> : null}
            </button>
          );
        })}
      </div>
    </Collapsible>
  );
}

export function languageName(code?: string): string | undefined {
  if (!code) return undefined;
  try {
    return new Intl.DisplayNames([navigator.language || "en"], { type: "language" }).of(code) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}
