/**
 * Seerr-powered extras shared by every media detail page: cast & crew, recommendations, and the
 * request sheet for recommended titles. Radarr/Sonarr pages use these when a Seerr service exists.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, Star } from "lucide-react";
import { shortDate } from "@/lib/format";
import { useServices } from "@/lib/services";
import { Poster, cx } from "@/components/ui";
import { PeopleStrip, SectionHead, Strip, WatchProvidersSection, type Person } from "@/components/media";
import * as api from "./api";
import { SeerrMediaStatus } from "./types";
import type { SeerrMediaDetails, SeerrMediaType, SeerrSearchResult, SeerrWatchProvider } from "./types";
import { RequestSheet, type RequestTarget } from "./RequestSheet";

const SEERR_PATH = "/library/requests";

/** Resolves a title to Seerr details, by TMDB id when known or by title + year search otherwise. */
export function useSeerrDetails(input: { mediaType: SeerrMediaType; tmdbId?: number; title?: string; year?: string | number }) {
  const services = useServices();
  const seerr = services.first("seerr");
  const enabled = !!seerr && (!!input.tmdbId || !!input.title);
  return useQuery({
    queryKey: ["seerr", seerr?.id, "resolve", input.mediaType, input.tmdbId ?? input.title, input.year],
    enabled,
    staleTime: 60 * 60 * 1000,
    retry: 0,
    queryFn: async (): Promise<SeerrMediaDetails | undefined> => {
      let tmdbId = input.tmdbId;
      if (!tmdbId && input.title) {
        const page = await api.search(seerr!.id, input.title);
        const hits = page.results.filter((r) => r.mediaType === input.mediaType);
        const match = (input.year && hits.find((r) => api.resultYear(r) === String(input.year))) || hits[0];
        tmdbId = match?.id;
      }
      return tmdbId ? api.getDetails(seerr!.id, input.mediaType, tmdbId) : undefined;
    },
  });
}

/**
 * "Where to watch": streaming/rent/buy providers (from Seerr's TMDB details `d`) for the viewer's region, plus a
 * Plex / Jellyfin entry when the title is in the user's library. Self-contained so every detail page — Seerr, Radarr, Sonarr —
 * can drop it in with the Seerr details it already has.
 */
export function WhereToWatch({
  d,
  guids,
  title,
  year,
  type,
}: {
  d?: SeerrMediaDetails;
  guids: string[];
  title: string;
  year?: string | number;
  type: "movie" | "show";
}) {
  const services = useServices();
  const seerr = services.first("seerr");
  const settings = useQuery({ queryKey: ["seerr", seerr?.id, "settings"], queryFn: () => api.getPublicSettings(seerr!.id), enabled: !!seerr, staleTime: Infinity });
  const region = settings.data?.region || api.viewerRegion();
  const providers = api.pickWatchProviders(d?.watchProviders, region);
  const toProvider = (p: SeerrWatchProvider) => ({ name: p.name, logo: api.providerLogo(p.logoPath) });
  const stream = (providers?.flatrate ?? []).map(toProvider);
  const rentBuy = Array.from(new Map([...(providers?.rent ?? []), ...(providers?.buy ?? [])].map((p) => [p.id, p])).values()).map(toProvider);
  return <WatchProvidersSection region={providers?.iso_3166_1} stream={stream} rentBuy={rentBuy} link={providers?.link} library={{ guids, title, year, type }} />;
}

export function peopleOf(d?: SeerrMediaDetails): Person[] {
  if (!d) return [];
  return [
    ...d.cast.map((c) => ({ id: `c${c.id}`, name: c.name, role: c.character, photo: api.tmdbImage(c.profilePath, "w185") })),
    ...d.crew.map((c) => ({ id: `w${c.id}`, name: c.name, role: c.job, photo: api.tmdbImage(c.profilePath, "w185") })),
  ];
}

export function CastCrew({ d }: { d?: SeerrMediaDetails }) {
  return <PeopleStrip title="Cast & Crew" people={peopleOf(d)} />;
}

export function Recommendations({ d }: { d?: SeerrMediaDetails }) {
  const services = useServices();
  const seerr = services.first("seerr");
  const navigate = useNavigate();
  const [target, setTarget] = useState<RequestTarget | null>(null);
  const recs = useQuery({
    queryKey: ["seerr", seerr?.id, "recs", d?.mediaType, d?.tmdbId],
    queryFn: () => api.getRecommendations(seerr!.id, d!.mediaType, d!.tmdbId),
    enabled: !!seerr && !!d,
    staleTime: 60 * 60 * 1000,
  });
  if (!seerr || !d || (recs.data?.length ?? 0) === 0) return null;
  return (
    <section className="mt-7">
      <SectionHead title="Recommendations" />
      <Strip snap>
        {recs.data!.map((r) => (
          <RecommendationCard
            key={r.id}
            item={r}
            onOpen={() => navigate(`${SEERR_PATH}/media/${r.mediaType}/${r.id}`)}
            onRequest={() => setTarget({ mediaType: r.mediaType as SeerrMediaType, tmdbId: r.id, title: api.resultTitle(r), year: api.resultYear(r) || undefined, posterUrl: api.tmdbImage(r.posterPath) })}
          />
        ))}
      </Strip>
      {target && <RequestSheet open onClose={() => setTarget(null)} serviceId={seerr.id} media={target} />}
    </section>
  );
}

export function RecommendationCard({ item, onOpen, onRequest }: { item: SeerrSearchResult; onOpen: () => void; onRequest: () => void }) {
  const status = item.mediaInfo?.status ?? SeerrMediaStatus.Unknown;
  const requested = status > SeerrMediaStatus.Unknown;
  const date = item.releaseDate ?? item.firstAirDate;
  return (
    <div className="glass-card w-40 shrink-0 snap-start p-2.5">
      <button type="button" onClick={onOpen} className="block w-full text-left press">
        <Poster src={api.tmdbImage(item.posterPath)} alt="" className="w-full" rounded="rounded-xl" />
        <div className="mt-2.5 text-sm font-semibold leading-snug line-clamp-2 min-h-[2.5rem]">{api.resultTitle(item)}</div>
        <div className="mt-1 text-xs text-muted">{date ? shortDate(date) : api.resultYear(item)}</div>
        {item.voteAverage ? (
          <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
            <Star className="size-3.5 text-radarr" /> {item.voteAverage.toFixed(1)}
          </div>
        ) : null}
      </button>
      <button
        type="button"
        onClick={requested ? onOpen : onRequest}
        className={cx("mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium press", requested ? "text-muted" : "bg-white/10")}
        style={requested ? { color: `var(--color-${api.mediaStatusColor(status)})` } : undefined}
      >
        {requested ? api.mediaStatusLabel(status) : (<><Plus className="size-4" /> Request</>)}
      </button>
    </div>
  );
}

/** Collection tile linking to the Seerr collection page. */
export function CollectionTile({ id, name, posterPath }: { id: number; name: string; posterPath?: string | null }) {
  const navigate = useNavigate();
  return (
    <section className="mt-7">
      <SectionHead title="Collection" />
      <button type="button" onClick={() => navigate(`${SEERR_PATH}/collection/${id}`)} className="glass-card flex w-full items-center gap-4 p-3 text-left press">
        <Poster src={api.tmdbImage(posterPath, "w185")} className="w-14" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-tight">{name}</div>
          <div className="mt-0.5 text-sm text-muted">Tap to view all movies</div>
        </div>
        <svg viewBox="0 0 24 24" className="size-5 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>
    </section>
  );
}
