import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal, Plus, Clock, Globe, Drama, Disc3, Download, CalendarClock, CheckCircle2, Hourglass, User, Tv, Layers, ExternalLink, RefreshCw, Film } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { minutes, shortDate } from "@/lib/format";
import { useServices } from "@/lib/services";
import * as radarrApi from "@/services/radarr/api";
import * as sonarrApi from "@/services/sonarr/api";
import { Button, Loading, ErrorBox, ActionSheet } from "@/components/ui";
import { MediaPage, FloatingHeader, FloatingButton, Hero, StatusPill, RatingsCard, Collapsible, Fact, FactGrid, TrailerCard, SubtitlesSection, WatchStatsSection, ChipStrip, languageName } from "@/components/media";
import { openExternal } from "@/lib/url";
import * as api from "./api";
import { SeerrMediaStatus } from "./types";
import type { SeerrMediaDetails, SeerrMediaType } from "./types";
import { RequestSheet } from "./RequestSheet";
import { CastCrew, Recommendations, CollectionTile, WhereToWatch } from "./extras";
import { RadarrTilesForTmdb, SonarrTilesForTvdb } from "@/services/arr/ManageTiles";
import { MovieMenu, SeriesMenu } from "@/services/arr/MediaMenu";

export default function MediaDetail({ service }: { service: Service; basePath: string }) {
  const { type, tmdbId } = useParams();
  const navigate = useNavigate();
  const mediaType = (type === "tv" ? "tv" : "movie") as SeerrMediaType;
  const id = Number(tmdbId);
  const q = useQuery({
    queryKey: ["seerr", service.id, "details", mediaType, id],
    queryFn: () => api.getDetails(service.id, mediaType, id),
    staleTime: 60 * 60 * 1000,
  });
  const [menu, setMenu] = useState(false);
  const d = q.data;

  // Requested titles exist in Radarr / Sonarr; those get the full management menu instead of the plain links.
  const services = useServices();
  const radarrSvc = services.first("radarr");
  const sonarrSvc = services.first("sonarr");
  const movies = useQuery({ queryKey: ["radarr", radarrSvc?.id, "movies"], queryFn: () => radarrApi.getMovies(radarrSvc!.id), enabled: !!radarrSvc && mediaType === "movie", staleTime: 60_000 });
  const movie = mediaType === "movie" ? movies.data?.find((m) => m.tmdbId === id) : undefined;
  const seriesList = useQuery({ queryKey: ["sonarr", sonarrSvc?.id, "series"], queryFn: () => sonarrApi.getSeries(sonarrSvc!.id), enabled: !!sonarrSvc && mediaType === "tv" && !!d?.tvdbId, staleTime: 60_000 });
  const series = mediaType === "tv" ? seriesList.data?.find((s) => s.tvdbId === d?.tvdbId) : undefined;
  const episodes = useQuery({ queryKey: ["sonarr", sonarrSvc?.id, "episodes", series?.id], queryFn: () => sonarrApi.getEpisodes(sonarrSvc!.id, series!.id!), enabled: !!sonarrSvc && !!series?.id && menu, staleTime: 60_000 });
  const inArr = !!(movie?.id && radarrSvc) || !!(series?.id && sonarrSvc);

  return (
    <MediaPage ambient={d?.posterUrl ?? d?.backdropUrl}>
      <FloatingHeader
        onBack={() => navigate(-1)}
        right={
          <FloatingButton label="More" onClick={() => setMenu(true)}>
            <MoreHorizontal className="size-5" />
          </FloatingButton>
        }
      />
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBox error={q.error} retry={() => q.refetch()} /> : d && <Details d={d} service={service} />}
      {movie?.id && radarrSvc && <MovieMenu open={menu} onClose={() => setMenu(false)} service={radarrSvc} movie={movie} seerr={d} onSeerrPage onDeleted={() => q.refetch()} />}
      {series?.id && sonarrSvc && <SeriesMenu open={menu} onClose={() => setMenu(false)} service={sonarrSvc} series={series} episodes={episodes.data} seerr={d} onSeerrPage onDeleted={() => q.refetch()} />}
      <ActionSheet
        open={menu && !inArr}
        onClose={() => setMenu(false)}
        title={d?.title}
        items={[
          ...(d?.mediaInfo?.plexUrl ? [{ label: "Open in Plex", icon: <ExternalLink />, onClick: () => openExternal(d.mediaInfo!.plexUrl) }] : []),
          ...(d?.mediaInfo?.serviceUrl ? [{ label: d.mediaType === "movie" ? "Open in Radarr" : "Open in Sonarr", icon: <ExternalLink />, onClick: () => openExternal(d.mediaInfo!.serviceUrl) }] : []),
          { label: "Open on TMDB", icon: <ExternalLink />, onClick: () => openExternal(`https://www.themoviedb.org/${mediaType}/${id}`) },
          ...(d?.imdbId ? [{ label: "Open on IMDb", icon: <ExternalLink />, onClick: () => openExternal(`https://www.imdb.com/title/${d.imdbId}/`) }] : []),
          { label: "Refresh", icon: <RefreshCw />, onClick: () => q.refetch() },
        ]}
      />
    </MediaPage>
  );
}

function Details({ d, service }: { d: SeerrMediaDetails; service: Service }) {
  const services = useServices();
  const radarr = services.first("radarr");
  const status = d.mediaInfo?.status ?? SeerrMediaStatus.Unknown;
  const canRequest = status < SeerrMediaStatus.Processing && status !== SeerrMediaStatus.Pending;
  const [requesting, setRequesting] = useState(false);

  const settings = useQuery({ queryKey: ["seerr", service.id, "settings"], queryFn: () => api.getPublicSettings(service.id), staleTime: Infinity });
  const ratings = useQuery({ queryKey: ["seerr", service.id, "ratings", d.mediaType, d.tmdbId], queryFn: () => api.getRatings(service.id, d.mediaType, d.tmdbId), staleTime: 60 * 60 * 1000 });
  // Seerr rarely lists trailers; Radarr's lookup knows one for almost every movie.
  const trailerFallback = useQuery({
    queryKey: ["radarr", radarr?.id, "lookup", d.tmdbId],
    queryFn: () => radarrApi.lookupByTmdb(radarr!.id, d.tmdbId),
    enabled: !!radarr && d.mediaType === "movie" && !d.trailerKey,
    staleTime: 24 * 60 * 60 * 1000,
    retry: 0,
  });

  const releases = d.mediaType === "movie" ? api.movieReleaseDates({ id: d.tmdbId, title: d.title, releases: d.releases }, settings.data?.region) : {};
  const releaseDate = d.releaseDate ?? releases.cinema;
  const upcoming = !!releaseDate && new Date(releaseDate).getTime() > Date.now();
  const requestedBy = d.mediaInfo?.requests?.[0]?.requestedBy;
  const studios = d.mediaType === "movie" ? d.companies.map((c) => c.name) : [...d.networks, ...d.companies.map((c) => c.name)];

  const pill =
    status === SeerrMediaStatus.Available ? { label: "Available", icon: <CheckCircle2 />, color: "bg-green-500" }
    : status === SeerrMediaStatus.PartiallyAvailable ? { label: "Partially available", icon: <CheckCircle2 />, color: "bg-green-500" }
    : status === SeerrMediaStatus.Processing ? { label: "Processing", icon: <Hourglass />, color: "seerr" }
    : status === SeerrMediaStatus.Pending ? { label: "Requested", icon: <Hourglass />, color: "bg-amber-500" }
    : upcoming ? { label: "Upcoming", icon: <CalendarClock />, color: "bg-blue-500" }
    : { label: "Not requested", icon: <Film />, color: "bg-white/15" };

  return (
    <div className="animate-fade-up">
      <Hero poster={d.posterUrl} title={d.title} subtitle={[d.year, d.mediaType === "tv" && d.numberOfSeasons ? `${d.numberOfSeasons} season${d.numberOfSeasons === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ")} />
      <StatusPill {...pill} />
      {canRequest && (
        <Button variant="primary" color="seerr" size="lg" className="mt-2" onClick={() => setRequesting(true)}>
          <Plus className="size-4" /> Request
        </Button>
      )}

      <RatingsCard
        items={[
          { value: ratings.data?.imdb ? ratings.data.imdb.toFixed(1) : undefined, label: "IMDb" },
          { value: ratings.data?.rtCritics ? `${ratings.data.rtCritics}%` : undefined, label: "Rotten Tomatoes" },
          { value: d.rating ? d.rating.toFixed(1) : undefined, label: "TMDB" },
        ]}
      />

      {/* Already in Radarr / Sonarr (i.e. requested or imported): manage it from here too. */}
      {d.mediaType === "movie" ? <RadarrTilesForTmdb tmdbId={d.tmdbId} /> : <SonarrTilesForTvdb tvdbId={d.tvdbId} />}

      {(d.overview || d.tagline) && (
        <Collapsible title="Overview">
          {d.tagline && <p className="mb-2 text-sm italic text-muted">{d.tagline}</p>}
          <p className="text-[15px] leading-relaxed text-text/95">{d.overview}</p>
          {d.genres.length > 0 && <p className="mt-3 text-sm text-muted">{d.genres.join(", ")}</p>}
        </Collapsible>
      )}

      <TrailerCard youtubeKey={d.trailerKey ?? trailerFallback.data?.youTubeTrailerId} title={d.title} />

      <Collapsible title="Details">
        <FactGrid>
          <Fact icon={<Clock />} label={d.mediaType === "tv" ? "Episode runtime" : "Runtime"} value={d.runtime ? minutes(d.runtime) : undefined} />
          <Fact icon={<Globe />} label="Original Language" value={languageName(d.originalLanguage)} />
          {d.mediaType === "movie" ? (
            <>
              <Fact icon={<Drama />} label="Cinema Release" value={releases.cinema && shortDate(releases.cinema)} />
              <Fact icon={<Download />} label="Digital Release" value={releases.digital && shortDate(releases.digital)} />
              <Fact icon={<Disc3 />} label="Disc Release" value={releases.physical && shortDate(releases.physical)} />
              {!releases.cinema && <Fact icon={<CalendarClock />} label="Release" value={d.releaseDate && shortDate(d.releaseDate)} />}
            </>
          ) : (
            <>
              <Fact icon={<CalendarClock />} label="First Aired" value={d.releaseDate && shortDate(d.releaseDate)} />
              <Fact icon={<Tv />} label="Episodes" value={d.numberOfEpisodes ? String(d.numberOfEpisodes) : undefined} />
              <Fact icon={<Layers />} label="Network" value={d.networks[0]} />
            </>
          )}
          <Fact icon={<Film />} label="Status" value={d.status} />
          <Fact icon={<User />} label="Requested by" value={requestedBy && (requestedBy.displayName ?? requestedBy.username ?? requestedBy.plexUsername)} />
        </FactGrid>
      </Collapsible>

      <SubtitlesSection lookup={{ tmdbId: d.tmdbId, imdbId: d.imdbId, title: d.title, year: d.year }} series={d.mediaType === "tv"} />
      <WatchStatsSection guids={[`tmdb://${d.tmdbId}`, ...(d.imdbId ? [`imdb://${d.imdbId}`] : []), ...(d.tvdbId ? [`tvdb://${d.tvdbId}`] : [])]} title={d.title} year={d.year} type={d.mediaType === "tv" ? "show" : "movie"} />
      <CastCrew d={d} />
      {d.collection && <CollectionTile id={d.collection.id} name={d.collection.name} posterPath={d.collection.posterPath} />}
      <ChipStrip title={d.mediaType === "movie" ? "Studios" : "Networks & Studios"} items={studios} />

      <WhereToWatch
        d={d}
        guids={[`tmdb://${d.tmdbId}`, ...(d.imdbId ? [`imdb://${d.imdbId}`] : []), ...(d.tvdbId ? [`tvdb://${d.tvdbId}`] : [])]}
        title={d.title}
        year={d.year}
        type={d.mediaType === "tv" ? "show" : "movie"}
      />

      <Recommendations d={d} />

      <RequestSheet
        open={requesting}
        onClose={() => setRequesting(false)}
        serviceId={service.id}
        media={{ mediaType: d.mediaType, tmdbId: d.tmdbId, title: d.title, year: d.year || undefined, posterUrl: d.posterUrl, seasons: d.seasons }}
      />
    </div>
  );
}
