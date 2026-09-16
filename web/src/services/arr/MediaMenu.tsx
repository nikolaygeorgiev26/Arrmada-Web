/**
 * The "⋯" context menu on the Radarr movie and Sonarr series pages: one section per service that knows the
 * title (Radarr / Sonarr, Bazarr, Seerr) plus external links. Sections only appear for configured services.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Captions, CircleCheck, Clapperboard, FolderInput, FolderMinus, HardDrive, History, Pencil, Play, RefreshCw, RotateCw, ScanSearch, Search, Sparkles, SquareArrowOutUpRight, Trash2, Tv } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { useServices } from "@/lib/services";
import { openExternal } from "@/lib/url";
import { Chips, useAction } from "@/components/ui";
import { ContextMenu, LetterIcon, type MenuEntry, type MenuSection } from "@/components/menu";
import * as radarr from "@/services/radarr/api";
import * as sonarr from "@/services/sonarr/api";
import * as bazarr from "@/services/bazarr/api";
import * as seerrApi from "@/services/seerr/api";
import type { RadarrMovie } from "@/services/radarr/types";
import type { SonarrEpisode, SonarrSeries } from "@/services/sonarr/types";
import type { SeerrMediaDetails } from "@/services/seerr/types";
import { DeleteMovieConfirm, DeleteSeriesConfirm } from "./ManageTiles";
import { DeleteEpisodeFilesConfirm, DeleteMovieFileConfirm, EditMovieSheet, EditSeriesSheet, HistorySheet, InteractiveSearchSheet, ManualImportSheet } from "./MediaSheets";

const SEERR_PATH = "/library/requests";

type SheetKind = "edit" | "history" | "search" | "import" | "delete" | "deleteFile" | null;

const open = (url: string) => openExternal(url);

// ---------------------------------------------------------------- Shared: Seerr + external links

function useSeerrSection(seerr: SeerrMediaDetails | undefined, onSeerrPage?: boolean): MenuSection | null {
  const services = useServices();
  const svc = services.first("seerr");
  const qc = useQueryClient();
  const run = useAction();
  const navigate = useNavigate();
  if (!svc) return null;
  const requests = seerr?.mediaInfo?.requests ?? [];
  const items: MenuEntry[] = [];
  if (seerr && !onSeerrPage) items.push({ label: "Open in Seerr", icon: <Sparkles />, onClick: () => navigate(`${SEERR_PATH}/media/${seerr.mediaType}/${seerr.tmdbId}`) });
  else if (!seerr) items.push({ label: "Not found in Seerr", icon: <Sparkles />, disabled: true });
  else if (requests.length === 0) items.push({ label: "No requests", icon: <Sparkles />, disabled: true });
  const footer: MenuEntry[] = requests.map((r) => ({
    label: requests.length > 1 ? `Delete Request · ${seerrApi.userName(r.requestedBy)}` : "Delete Request",
    hint: requests.length > 1 ? undefined : `by ${seerrApi.userName(r.requestedBy)}${r.is4k ? " · 4K" : ""}`,
    icon: <Trash2 />,
    danger: true,
    onClick: async () => {
      const ok = await run(() => seerrApi.deleteRequest(svc.id, r.id), "Request deleted");
      if (ok) qc.invalidateQueries({ queryKey: ["seerr"] });
    },
  }));
  return { key: "seerr", label: "Seerr", icon: <Sparkles />, items, footer };
}

function linksSection(links: MenuEntry[]): MenuSection {
  return { key: "links", label: "External Links", icon: <SquareArrowOutUpRight />, items: links };
}

// ---------------------------------------------------------------- Movie

export function MovieMenu({ open: isOpen, onClose, service, movie, seerr, onSeerrPage, onDeleted }: { open: boolean; onClose: () => void; service: Service; movie?: RadarrMovie; seerr?: SeerrMediaDetails; onSeerrPage?: boolean; onDeleted: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const services = useServices();
  const bazarrSvc = services.first("bazarr");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const movieId = movie?.id ?? 0;

  const bz = useQuery({ queryKey: ["bazarr", bazarrSvc?.id, "find", { radarrId: movieId }], queryFn: () => bazarr.getMovie(bazarrSvc!.id, movieId), enabled: !!bazarrSvc && !!movieId && isOpen, staleTime: 5 * 60_000 });
  const seerrSection = useSeerrSection(seerr, onSeerrPage);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["radarr", service.id] });

  const sections = useMemo<MenuSection[]>(() => {
    if (!movie) return [];
    const list: MenuSection[] = [
      {
        key: "radarr",
        label: "Radarr",
        icon: <Clapperboard />,
        items: [
          { label: "Edit Media", icon: <Pencil />, onClick: () => setSheet("edit") },
          { label: "Quick Search", icon: <Search />, onClick: () => run(() => radarr.searchMovies(service.id, [movieId]), "Search started") },
          { label: "Interactive Search", icon: <ScanSearch />, onClick: () => setSheet("search") },
          { label: "Refresh & Scan", icon: <RotateCw />, onClick: () => run(() => radarr.refreshMovie(service.id, movieId).then(invalidate), "Refreshing") },
          { label: "History", icon: <History />, onClick: () => setSheet("history") },
          { label: "Manual Import", icon: <FolderInput />, onClick: () => setSheet("import"), disabled: !movie.path },
        ],
        footer: [
          { label: "Delete from Library", icon: <Trash2 />, danger: true, onClick: () => setSheet("delete") },
          { label: "Delete File", icon: <FolderMinus />, danger: true, disabled: !movie.movieFile?.id, onClick: () => setSheet("deleteFile") },
        ],
      },
    ];
    if (bazarrSvc) {
      const m = bz.data;
      const missing = m?.missing_subtitles?.length ?? 0;
      list.push({
        key: "bazarr",
        label: "Bazarr",
        icon: <Captions />,
        items: m
          ? [
              missing > 0
                ? { label: `${missing} missing subtitle${missing === 1 ? "" : "s"}`, hint: "Search now", icon: <Search />, onClick: () => run(() => bazarr.searchMovie(bazarrSvc.id, movieId), "Subtitle search started") }
                : { label: "No missing subtitles", icon: <CircleCheck />, disabled: true },
              { label: "Sync", hint: "Pull the latest data from Radarr", icon: <RefreshCw />, onClick: () => run(() => bazarr.movieAction(bazarrSvc.id, movieId, "sync"), "Syncing with Radarr") },
              { label: "Scan Disk", hint: "Re-index subtitle files on disk", icon: <HardDrive />, onClick: () => run(() => bazarr.movieAction(bazarrSvc.id, movieId, "scan-disk"), "Disk scan started") },
            ]
          : [{ label: bz.isLoading ? "Checking Bazarr…" : "Not found in Bazarr", icon: <Captions />, disabled: true }],
      });
    }
    if (seerrSection) list.push(seerrSection);
    const trailer = movie.youTubeTrailerId ?? seerr?.trailerKey;
    const links: MenuEntry[] = [];
    if (trailer) links.push({ label: "Watch Trailer", icon: <Play />, onClick: () => open(`https://www.youtube.com/watch?v=${trailer}`) });
    if (movie.imdbId) links.push({ label: "Open IMDb", icon: <LetterIcon>I</LetterIcon>, onClick: () => open(`https://www.imdb.com/title/${movie.imdbId}/`) });
    if (movie.tmdbId) links.push({ label: "Open TMDB", icon: <LetterIcon>T</LetterIcon>, onClick: () => open(`https://www.themoviedb.org/movie/${movie.tmdbId}`) });
    if (movie.tmdbId) links.push({ label: "Open Letterboxd", icon: <LetterIcon>L</LetterIcon>, onClick: () => open(`https://letterboxd.com/tmdb/${movie.tmdbId}`) });
    links.push({ label: "Open Rotten Tomatoes", icon: <LetterIcon>R</LetterIcon>, onClick: () => open(`https://www.rottentomatoes.com/search?search=${encodeURIComponent(movie.title)}`) });
    list.push(linksSection(links));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movie, bz.data, bz.isLoading, bazarrSvc, seerrSection, service.id, movieId]);

  const close = () => setSheet(null);
  return (
    <>
      <ContextMenu open={isOpen} onClose={onClose} sections={sections} />
      {movie && (
        <>
          <EditMovieSheet open={sheet === "edit"} onClose={close} service={service} movie={movie} />
          <HistorySheet open={sheet === "history"} onClose={close} title="History" queryKey={["radarr", service.id, "movie", movieId]} fetch={() => radarr.getMovieHistory(service.id, movieId)} />
          <InteractiveSearchSheet
            open={sheet === "search"}
            onClose={close}
            title="Interactive Search"
            color="radarr"
            queryKey={["radarr", service.id, "movie", movieId]}
            fetch={() => radarr.getReleases(service.id, movieId)}
            onGrab={(r) => radarr.grabRelease(service.id, r, movieId)}
          />
          <ManualImportSheet
            open={sheet === "import"}
            onClose={close}
            title="Manual Import"
            color="radarr"
            folder={movie.path}
            queryKey={["radarr", service.id, "movie", movieId]}
            fetch={() => radarr.getManualImport(service.id, movieId, movie.path!)}
            onImport={(files) => radarr.manualImport(service.id, movieId, files).then(invalidate)}
          />
          <DeleteMovieConfirm open={sheet === "delete"} onClose={close} service={service} movie={movie} onDeleted={onDeleted} />
          <DeleteMovieFileConfirm open={sheet === "deleteFile"} onClose={close} service={service} movie={movie} />
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Series

export function SeriesMenu({
  open: isOpen,
  onClose,
  service,
  series,
  episodes,
  seerr,
  onSeerrPage,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  service: Service;
  series?: SonarrSeries;
  episodes?: SonarrEpisode[];
  seerr?: SeerrMediaDetails;
  onSeerrPage?: boolean;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const run = useAction();
  const services = useServices();
  const bazarrSvc = services.first("bazarr");
  const [sheet, setSheet] = useState<SheetKind>(null);
  const seriesId = series?.id ?? 0;

  const seasonNumbers = useMemo(() => [...new Set((series?.seasons ?? []).map((s) => s.seasonNumber).filter((n) => n > 0))].sort((a, b) => b - a), [series]);
  const [season, setSeason] = useState<string>("");
  const pickedSeason = Number(season || seasonNumbers[0] || 1);
  const fileIds = useMemo(() => (episodes ?? []).map((e) => e.episodeFileId ?? 0).filter((id) => id > 0), [episodes]);

  const bz = useQuery({ queryKey: ["bazarr", bazarrSvc?.id, "series", seriesId], queryFn: () => bazarr.getSeriesOne(bazarrSvc!.id, seriesId), enabled: !!bazarrSvc && !!seriesId && isOpen, staleTime: 5 * 60_000 });
  const seerrSection = useSeerrSection(seerr, onSeerrPage);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["sonarr", service.id] });

  const sections = useMemo<MenuSection[]>(() => {
    if (!series) return [];
    const list: MenuSection[] = [
      {
        key: "sonarr",
        label: "Sonarr",
        icon: <Tv />,
        items: [
          { label: "Edit Series", icon: <Pencil />, onClick: () => setSheet("edit") },
          { label: "Quick Search", hint: "All monitored episodes", icon: <Search />, onClick: () => run(() => sonarr.searchSeries(service.id, seriesId), "Search started") },
          { label: "Interactive Search", hint: "Season packs", icon: <ScanSearch />, onClick: () => setSheet("search"), disabled: seasonNumbers.length === 0 },
          { label: "Refresh & Scan", icon: <RotateCw />, onClick: () => run(() => sonarr.refreshSeries(service.id, seriesId).then(invalidate), "Refreshing") },
          { label: "History", icon: <History />, onClick: () => setSheet("history") },
          { label: "Manual Import", icon: <FolderInput />, onClick: () => setSheet("import"), disabled: !series.path },
        ],
        footer: [
          { label: "Delete from Library", icon: <Trash2 />, danger: true, onClick: () => setSheet("delete") },
          { label: "Delete Files", hint: fileIds.length ? `${fileIds.length} episode file${fileIds.length === 1 ? "" : "s"}` : undefined, icon: <FolderMinus />, danger: true, disabled: fileIds.length === 0, onClick: () => setSheet("deleteFile") },
        ],
      },
    ];
    if (bazarrSvc) {
      const s = bz.data;
      const missing = s?.episodeMissingCount ?? 0;
      list.push({
        key: "bazarr",
        label: "Bazarr",
        icon: <Captions />,
        items: s
          ? [
              missing > 0
                ? { label: `${missing} episode${missing === 1 ? "" : "s"} missing subtitles`, hint: "Search now", icon: <Search />, onClick: () => run(() => bazarr.seriesAction(bazarrSvc.id, seriesId, "search-missing"), "Subtitle search started") }
                : { label: "No missing subtitles", icon: <CircleCheck />, disabled: true },
              { label: "Sync", hint: "Pull the latest data from Sonarr", icon: <RefreshCw />, onClick: () => run(() => bazarr.seriesAction(bazarrSvc.id, seriesId, "sync"), "Syncing with Sonarr") },
              { label: "Scan Disk", hint: "Re-index subtitle files on disk", icon: <HardDrive />, onClick: () => run(() => bazarr.seriesAction(bazarrSvc.id, seriesId, "scan-disk"), "Disk scan started") },
            ]
          : [{ label: bz.isLoading ? "Checking Bazarr…" : "Not found in Bazarr", icon: <Captions />, disabled: true }],
      });
    }
    if (seerrSection) list.push(seerrSection);
    const trailer = seerr?.trailerKey;
    const tmdbId = seerr?.tmdbId;
    const links: MenuEntry[] = [];
    if (trailer) links.push({ label: "Watch Trailer", icon: <Play />, onClick: () => open(`https://www.youtube.com/watch?v=${trailer}`) });
    if (series.imdbId) links.push({ label: "Open IMDb", icon: <LetterIcon>I</LetterIcon>, onClick: () => open(`https://www.imdb.com/title/${series.imdbId}/`) });
    if (tmdbId) links.push({ label: "Open TMDB", icon: <LetterIcon>T</LetterIcon>, onClick: () => open(`https://www.themoviedb.org/tv/${tmdbId}`) });
    if (series.tvdbId) links.push({ label: "Open TheTVDB", icon: <LetterIcon>V</LetterIcon>, onClick: () => open(`https://www.thetvdb.com/?tab=series&id=${series.tvdbId}`) });
    links.push({ label: "Open Rotten Tomatoes", icon: <LetterIcon>R</LetterIcon>, onClick: () => open(`https://www.rottentomatoes.com/search?search=${encodeURIComponent(series.title)}`) });
    list.push(linksSection(links));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, bz.data, bz.isLoading, bazarrSvc, seerrSection, seerr, service.id, seriesId, fileIds, seasonNumbers.length]);

  const close = () => setSheet(null);
  return (
    <>
      <ContextMenu open={isOpen} onClose={onClose} sections={sections} />
      {series && (
        <>
          <EditSeriesSheet open={sheet === "edit"} onClose={close} service={service} series={series} />
          <HistorySheet open={sheet === "history"} onClose={close} title="History" queryKey={["sonarr", service.id, "series", seriesId]} fetch={() => sonarr.getSeriesHistory(service.id, seriesId)} />
          <InteractiveSearchSheet
            open={sheet === "search"}
            onClose={close}
            title="Interactive Search"
            color="sonarr"
            queryKey={["sonarr", service.id, "series", seriesId, "season", pickedSeason]}
            fetch={() => sonarr.getSeasonReleases(service.id, seriesId, pickedSeason)}
            onGrab={(r) => sonarr.grabRelease(service.id, r, seriesId)}
            header={
              seasonNumbers.length > 1 ? (
                <div className="mb-3">
                  <Chips value={String(pickedSeason)} onChange={setSeason} options={seasonNumbers.map((n) => ({ value: String(n), label: `Season ${n}` }))} />
                </div>
              ) : undefined
            }
          />
          <ManualImportSheet
            open={sheet === "import"}
            onClose={close}
            title="Manual Import"
            color="sonarr"
            folder={series.path}
            queryKey={["sonarr", service.id, "series", seriesId]}
            fetch={() => sonarr.getManualImport(service.id, seriesId, series.path!)}
            onImport={(files) => sonarr.manualImport(service.id, seriesId, files).then(invalidate)}
          />
          <DeleteSeriesConfirm open={sheet === "delete"} onClose={close} service={service} series={series} onDeleted={onDeleted} />
          <DeleteEpisodeFilesConfirm open={sheet === "deleteFile"} onClose={close} service={service} series={series} episodeFileIds={fileIds} />
        </>
      )}
    </>
  );
}
