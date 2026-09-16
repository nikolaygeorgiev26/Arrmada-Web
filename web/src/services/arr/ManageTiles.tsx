/**
 * The Radarr / Sonarr management tiles (actions + quality profile + delete confirm) as self-contained
 * components, so both the Library detail pages and the Seerr page can show them for titles that exist
 * in Radarr or Sonarr.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Search, Trash2, Bookmark, BookmarkCheck } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { useServices } from "@/lib/services";
import { Confirm, Toggle, useAction } from "@/components/ui";
import { ActionsTile, ProfileTile } from "@/components/media";
import * as radarr from "@/services/radarr/api";
import * as sonarr from "@/services/sonarr/api";
import type { RadarrMovie } from "@/services/radarr/types";
import type { SonarrSeries } from "@/services/sonarr/types";

// ---------------------------------------------------------------- Radarr

export function RadarrTiles({ service, movie, onDeleted }: { service: Service; movie: RadarrMovie; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const movieId = movie.id!;
  const profiles = useQuery({ queryKey: ["radarr", service.id, "profiles"], queryFn: () => radarr.getQualityProfiles(service.id), staleTime: 300_000 });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["radarr", service.id, "movies"] });
    qc.invalidateQueries({ queryKey: ["radarr", service.id, "movie", movieId] });
  };
  const toggleMonitored = () => run(() => radarr.updateMovie(service.id, { ...movie, monitored: !movie.monitored }).then(invalidate), movie.monitored ? "Unmonitored" : "Monitored");
  const setProfile = async (qualityProfileId: number) => {
    setSavingProfile(true);
    await run(() => radarr.updateMovie(service.id, { ...movie, qualityProfileId }).then(invalidate), `Profile: ${profiles.data?.find((p) => p.id === qualityProfileId)?.name ?? "updated"}`);
    setSavingProfile(false);
  };

  return (
    <>
      <ActionsTile
        title="Radarr"
        subtitle={movie.monitored ? "Monitored" : "Unmonitored"}
        color="radarr"
        actions={[
          { label: movie.monitored ? "Monitored" : "Monitor", icon: movie.monitored ? <BookmarkCheck /> : <Bookmark />, onClick: toggleMonitored, active: !!movie.monitored },
          { label: "Search", icon: <Search />, onClick: () => run(() => radarr.searchMovies(service.id, [movieId]), "Search started") },
          { label: "Refresh", icon: <RefreshCw />, onClick: () => run(() => radarr.refreshMovie(service.id, movieId).then(invalidate), "Refreshing") },
          { label: "Delete", icon: <Trash2 />, onClick: () => setConfirmDelete(true), danger: true },
        ]}
      />
      <ProfileTile current={movie.qualityProfileId} profiles={profiles.data ?? []} onSelect={setProfile} color="radarr" busy={savingProfile} />
      <DeleteMovieConfirm open={confirmDelete} onClose={() => setConfirmDelete(false)} service={service} movie={movie} onDeleted={onDeleted} />
    </>
  );
}

export function DeleteMovieConfirm({ open, onClose, service, movie, onDeleted }: { open: boolean; onClose: () => void; service: Service; movie?: RadarrMovie; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [exclude, setExclude] = useState(false);
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title={`Delete ${movie?.title ?? "movie"}?`}
      description="The movie will be removed from Radarr."
      confirmLabel="Delete"
      danger
      onConfirm={async () => {
        if (!movie?.id) return;
        const ok = await run(() => radarr.deleteMovie(service.id, movie.id!, { deleteFiles, addImportExclusion: exclude }), "Movie deleted");
        if (ok) {
          qc.invalidateQueries({ queryKey: ["radarr", service.id] });
          onDeleted?.();
        }
      }}
    >
      <div className="card px-3 mt-3">
        <Toggle checked={deleteFiles} onChange={setDeleteFiles} label="Also delete files from disk" description="Cannot be undone" />
        <div className="border-t border-border" />
        <Toggle checked={exclude} onChange={setExclude} label="Add to import exclusion list" description="Prevents lists from re-adding it" />
      </div>
    </Confirm>
  );
}

/** Radarr tiles for a TMDB id, if the movie is in the Radarr library. Renders nothing otherwise. */
export function RadarrTilesForTmdb({ tmdbId }: { tmdbId: number }) {
  const services = useServices();
  const svc = services.first("radarr");
  const movies = useQuery({ queryKey: ["radarr", svc?.id, "movies"], queryFn: () => radarr.getMovies(svc!.id), enabled: !!svc, staleTime: 60_000 });
  const movie = movies.data?.find((m) => m.tmdbId === tmdbId);
  if (!svc || !movie?.id) return null;
  return <RadarrTiles service={svc} movie={movie} />;
}

// ---------------------------------------------------------------- Sonarr

export function SonarrTiles({ service, series, onDeleted }: { service: Service; series: SonarrSeries; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const seriesId = series.id!;
  const profiles = useQuery({ queryKey: ["sonarr", service.id, "profiles"], queryFn: () => sonarr.getQualityProfiles(service.id), staleTime: 300_000 });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["sonarr", service.id, "series"] });
    qc.invalidateQueries({ queryKey: ["sonarr", service.id, "episodes", seriesId] });
  };
  const toggleMonitored = () => run(() => sonarr.updateSeries(service.id, { ...series, monitored: !series.monitored }).then(invalidate), series.monitored ? "Unmonitored" : "Monitored");
  const setProfile = async (qualityProfileId: number) => {
    setSavingProfile(true);
    await run(() => sonarr.updateSeries(service.id, { ...series, qualityProfileId }).then(invalidate), `Profile: ${profiles.data?.find((p) => p.id === qualityProfileId)?.name ?? "updated"}`);
    setSavingProfile(false);
  };

  return (
    <>
      <ActionsTile
        title="Sonarr"
        subtitle={series.monitored ? "Monitored" : "Unmonitored"}
        color="sonarr"
        actions={[
          { label: series.monitored ? "Monitored" : "Monitor", icon: series.monitored ? <BookmarkCheck /> : <Bookmark />, onClick: toggleMonitored, active: !!series.monitored },
          { label: "Search", icon: <Search />, onClick: () => run(() => sonarr.searchSeries(service.id, seriesId), "Search started") },
          { label: "Refresh", icon: <RefreshCw />, onClick: () => run(() => sonarr.refreshSeries(service.id, seriesId).then(invalidate), "Refreshing") },
          { label: "Delete", icon: <Trash2 />, onClick: () => setConfirmDelete(true), danger: true },
        ]}
      />
      <ProfileTile current={series.qualityProfileId} profiles={profiles.data ?? []} onSelect={setProfile} color="sonarr" busy={savingProfile} />
      <DeleteSeriesConfirm open={confirmDelete} onClose={() => setConfirmDelete(false)} service={service} series={series} onDeleted={onDeleted} />
    </>
  );
}

export function DeleteSeriesConfirm({ open, onClose, service, series, onDeleted }: { open: boolean; onClose: () => void; service: Service; series?: SonarrSeries; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const [deleteFiles, setDeleteFiles] = useState(false);
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title={`Delete ${series?.title ?? "series"}?`}
      description="The series will be removed from Sonarr."
      confirmLabel="Delete"
      danger
      onConfirm={async () => {
        if (!series?.id) return;
        const ok = await run(() => sonarr.deleteSeries(service.id, series.id!, deleteFiles), "Series deleted");
        if (ok) {
          qc.invalidateQueries({ queryKey: ["sonarr", service.id] });
          onDeleted?.();
        }
      }}
    >
      <div className="card px-3 mt-3">
        <Toggle checked={deleteFiles} onChange={setDeleteFiles} label="Also delete files from disk" description="Cannot be undone" />
      </div>
    </Confirm>
  );
}

/** Sonarr tiles for a TVDB id, if the series is in the Sonarr library. Renders nothing otherwise. */
export function SonarrTilesForTvdb({ tvdbId }: { tvdbId?: number | null }) {
  const services = useServices();
  const svc = services.first("sonarr");
  const list = useQuery({ queryKey: ["sonarr", svc?.id, "series"], queryFn: () => sonarr.getSeries(svc!.id), enabled: !!svc && !!tvdbId, staleTime: 60_000 });
  const series = list.data?.find((s) => s.tvdbId === tvdbId);
  if (!svc || !series?.id) return null;
  return <SonarrTiles service={svc} series={series} />;
}
