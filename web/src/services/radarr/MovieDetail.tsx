import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal, Clock, Drama, Disc3, Download, Film, Folder, HardDrive, Shield, Layers, CalendarPlus, CheckCircle2, CalendarClock, EyeOff, CircleDashed, Video, Volume2, Users, FileVideo } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, shortDate, minutes, relative } from "@/lib/format";
import { ErrorBox, Loading, Badge } from "@/components/ui";
import { MediaPage, FloatingHeader, FloatingButton, Hero, StatusPill, RatingsCard, Collapsible, Fact, FactGrid, TrailerCard, SubtitlesSection, WatchStatsSection, ChipStrip } from "@/components/media";
import { RadarrTiles } from "@/services/arr/ManageTiles";
import { MovieMenu } from "@/services/arr/MediaMenu";
import { useSeerrDetails, CastCrew, Recommendations, CollectionTile, WhereToWatch } from "@/services/seerr/extras";
import * as api from "./api";
import { movieStatusLabel } from "./types";

const AVAILABILITY: Record<string, string> = { announced: "Announced", inCinemas: "In cinemas", released: "Released", tba: "TBA" };

export function MovieDetail({ service, basePath }: { service: Service; basePath: string }) {
  const { id } = useParams();
  const movieId = Number(id);
  const navigate = useNavigate();

  const movieQ = useQuery({ queryKey: ["radarr", service.id, "movie", movieId], queryFn: () => api.getMovie(service.id, movieId), enabled: Number.isFinite(movieId) });
  const profiles = useQuery({ queryKey: ["radarr", service.id, "profiles"], queryFn: () => api.getQualityProfiles(service.id), staleTime: 300_000 });
  const movie = movieQ.data;
  const seerr = useSeerrDetails({ mediaType: "movie", tmdbId: movie?.tmdbId, title: movie?.title, year: movie?.year });

  const [menu, setMenu] = useState(false);

  const st = movie ? movieStatusLabel(movie) : undefined;
  const file = movie?.movieFile;
  const profileName = profiles.data?.find((p) => p.id === movie?.qualityProfileId)?.name;

  return (
    <MediaPage ambient={api.posterUrl(service.id, movie, 500)}>
      <FloatingHeader
        onBack={() => navigate(-1)}
        right={
          <FloatingButton label="More" onClick={() => setMenu(true)}>
            <MoreHorizontal className="size-5" />
          </FloatingButton>
        }
      />

      {movieQ.isLoading ? (
        <Loading />
      ) : movieQ.error || !movie ? (
        <ErrorBox error={movieQ.error ?? new Error("Movie not found")} retry={() => movieQ.refetch()} />
      ) : (
        <div className="animate-fade-up">
          <Hero poster={api.posterUrl(service.id, movie, 500)} title={movie.title} subtitle={[movie.year, movie.certification].filter(Boolean).join(" · ")} />

          <StatusPill
            label={st!.label}
            color={st!.color === "muted" ? "bg-white/15" : st!.color}
            icon={movie.hasFile ? <CheckCircle2 /> : movie.monitored === false ? <EyeOff /> : st!.label === "Unreleased" ? <CalendarClock /> : <CircleDashed />}
          />
          {file?.quality?.quality?.name && (
            <div className="mt-2 flex justify-center gap-1.5">
              <Badge color="nzbget">{file.quality.quality.name}</Badge>
              {file.mediaInfo?.resolution && <Badge>{file.mediaInfo.resolution}</Badge>}
              {file.size ? <Badge>{bytes(file.size)}</Badge> : null}
            </div>
          )}

          <RatingsCard
            items={[
              { value: movie.ratings?.imdb?.value ? movie.ratings.imdb.value.toFixed(1) : undefined, label: "IMDb" },
              { value: movie.ratings?.rottenTomatoes?.value ? `${movie.ratings.rottenTomatoes.value}%` : undefined, label: "Rotten Tomatoes" },
              { value: movie.ratings?.tmdb?.value ? movie.ratings.tmdb.value.toFixed(1) : undefined, label: "TMDB" },
            ]}
          />

          <RadarrTiles service={service} movie={movie} onDeleted={() => navigate(basePath, { replace: true })} />

          {movie.overview && (
            <Collapsible title="Overview">
              <p className="text-[15px] leading-relaxed text-text/95">{movie.overview}</p>
              {movie.genres && movie.genres.length > 0 && <p className="mt-3 text-sm text-muted">{movie.genres.join(", ")}</p>}
            </Collapsible>
          )}

          <TrailerCard youtubeKey={movie.youTubeTrailerId ?? seerr.data?.trailerKey} title={movie.title} />

          <Collapsible title="Details">
            <FactGrid>
              <Fact icon={<Clock />} label="Runtime" value={movie.runtime ? minutes(movie.runtime) : undefined} />
              <Fact icon={<Film />} label="Status" value={AVAILABILITY[movie.status ?? ""] ?? movie.status} />
              <Fact icon={<Drama />} label="Cinema Release" value={movie.inCinemas && shortDate(movie.inCinemas)} />
              <Fact icon={<Download />} label="Digital Release" value={movie.digitalRelease && shortDate(movie.digitalRelease)} />
              <Fact icon={<Disc3 />} label="Disc Release" value={movie.physicalRelease && shortDate(movie.physicalRelease)} />
              <Fact icon={<Layers />} label="Quality Profile" value={profileName} />
              <Fact icon={<Shield />} label="Min. Availability" value={AVAILABILITY[movie.minimumAvailability ?? ""] ?? movie.minimumAvailability} />
              <Fact icon={<HardDrive />} label="Size on Disk" value={movie.sizeOnDisk ? bytes(movie.sizeOnDisk) : undefined} />
              <Fact icon={<CalendarPlus />} label="Added" value={movie.added && relative(movie.added)} />
              <Fact icon={<Folder />} label="Path" value={movie.path} />
            </FactGrid>
          </Collapsible>

          {file && (
            <Collapsible title="File" defaultOpen={false}>
              <FactGrid>
                <Fact icon={<Layers />} label="Quality" value={file.quality?.quality?.name} />
                <Fact icon={<HardDrive />} label="Size" value={bytes(file.size)} />
                <Fact icon={<Video />} label="Video" value={[file.mediaInfo?.resolution, file.mediaInfo?.videoCodec].filter(Boolean).join(" · ")} />
                <Fact icon={<Volume2 />} label="Audio" value={file.mediaInfo?.audioCodec && `${file.mediaInfo.audioCodec}${file.mediaInfo.audioChannels ? ` ${file.mediaInfo.audioChannels}ch` : ""}`} />
                <Fact icon={<Users />} label="Release Group" value={file.releaseGroup} />
                <Fact icon={<CalendarPlus />} label="Imported" value={file.dateAdded && shortDate(file.dateAdded)} />
              </FactGrid>
              <div className="mt-3 flex items-start gap-2.5 text-sm text-muted break-all">
                <FileVideo className="mt-0.5 size-4 shrink-0" />
                {file.relativePath ?? file.path}
              </div>
            </Collapsible>
          )}

          <SubtitlesSection lookup={{ radarrId: movieId }} />
          <WatchStatsSection guids={[...(movie.tmdbId ? [`tmdb://${movie.tmdbId}`] : []), ...(movie.imdbId ? [`imdb://${movie.imdbId}`] : [])]} title={movie.title} year={movie.year} type="movie" />
          <CastCrew d={seerr.data} />
          {seerr.data?.collection ? (
            <CollectionTile id={seerr.data.collection.id} name={seerr.data.collection.name} posterPath={seerr.data.collection.posterPath} />
          ) : movie.collection?.title ? (
            <section className="mt-7">
              <h2 className="mb-3 text-xl font-semibold">Collection</h2>
              <div className="glass-card px-4 py-3.5 font-semibold">{movie.collection.title}</div>
            </section>
          ) : null}
          <ChipStrip title="Studios" items={seerr.data?.companies.map((c) => c.name) ?? (movie.studio ? [movie.studio] : [])} />
          <WhereToWatch
            d={seerr.data}
            guids={[...(movie.tmdbId ? [`tmdb://${movie.tmdbId}`] : []), ...(movie.imdbId ? [`imdb://${movie.imdbId}`] : [])]}
            title={movie.title}
            year={movie.year}
            type="movie"
          />
          <Recommendations d={seerr.data} />
        </div>
      )}

      <MovieMenu open={menu} onClose={() => setMenu(false)} service={service} movie={movie} seerr={seerr.data} onDeleted={() => navigate(basePath, { replace: true })} />
    </MediaPage>
  );
}
