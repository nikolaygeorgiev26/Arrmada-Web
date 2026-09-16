import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, MoreHorizontal, Search, Bookmark, BookmarkCheck, Clock, Tv, Layers, Folder, HardDrive, CalendarPlus, CalendarClock, Radio, Shield, Film, CheckCircle2, CircleDashed, EyeOff, PlaySquare } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, shortDate, minutes, relative } from "@/lib/format";
import { ActionSheet, Badge, ErrorBox, List, Loading, useAction, cx } from "@/components/ui";
import { MediaPage, FloatingHeader, FloatingButton, Hero, StatusPill, RatingsCard, Collapsible, Fact, FactGrid, TrailerCard, SubtitlesSection, WatchStatsSection, ChipStrip, SectionHead } from "@/components/media";
import { SonarrTiles } from "@/services/arr/ManageTiles";
import { SeriesMenu } from "@/services/arr/MediaMenu";
import { useSeerrDetails, CastCrew, Recommendations, WhereToWatch } from "@/services/seerr/extras";
import * as api from "./api";
import { episodeCode, seriesStatusLabel, type SonarrEpisode, type SonarrSeries } from "./types";

export function SeriesDetail({ service, basePath }: { service: Service; basePath: string }) {
  const { id } = useParams();
  const seriesId = Number(id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useAction();

  const seriesQ = useQuery({ queryKey: ["sonarr", service.id, "series", seriesId], queryFn: () => api.getSeriesById(service.id, seriesId), enabled: Number.isFinite(seriesId) });
  const episodesQ = useQuery({ queryKey: ["sonarr", service.id, "episodes", seriesId], queryFn: () => api.getEpisodes(service.id, seriesId), enabled: Number.isFinite(seriesId) });
  const profiles = useQuery({ queryKey: ["sonarr", service.id, "profiles"], queryFn: () => api.getQualityProfiles(service.id), staleTime: 300_000 });
  const series = seriesQ.data;
  const seerr = useSeerrDetails({ mediaType: "tv", title: series?.title, year: series?.year });

  const [menu, setMenu] = useState(false);
  const [episodeMenu, setEpisodeMenu] = useState<SonarrEpisode | null>(null);
  const [openSeasons, setOpenSeasons] = useState<Set<number>>(new Set());

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["sonarr", service.id, "series"] });
    qc.invalidateQueries({ queryKey: ["sonarr", service.id, "episodes", seriesId] });
  };

  const seasons = useMemo(() => {
    const eps = episodesQ.data ?? [];
    const bySeason = new Map<number, SonarrEpisode[]>();
    for (const ep of eps) bySeason.set(ep.seasonNumber, [...(bySeason.get(ep.seasonNumber) ?? []), ep]);
    const declared = series?.seasons ?? [];
    const numbers = new Set<number>([...declared.map((s) => s.seasonNumber), ...bySeason.keys()]);
    return [...numbers]
      .sort((a, b) => b - a)
      .map((n) => ({
        number: n,
        meta: declared.find((s) => s.seasonNumber === n),
        episodes: (bySeason.get(n) ?? []).sort((a, b) => b.episodeNumber - a.episodeNumber),
      }));
  }, [episodesQ.data, series]);

  const toggleSeason = (n: number) =>
    setOpenSeasons((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const setSeasonMonitored = (n: number, monitored: boolean) =>
    series &&
    run(
      () => api.updateSeries(service.id, { ...series, seasons: (series.seasons ?? []).map((s) => (s.seasonNumber === n ? { ...s, monitored } : s)) }).then(invalidate),
      monitored ? `Season ${n} monitored` : `Season ${n} unmonitored`,
    );

  const st = series ? seriesStatusLabel(series) : undefined;
  const profileName = profiles.data?.find((p) => p.id === series?.qualityProfileId)?.name;
  const stats = series?.statistics;
  const complete = !!stats && (stats.episodeCount ?? 0) > 0 && (stats.episodeFileCount ?? 0) >= (stats.episodeCount ?? 0);

  return (
    <MediaPage ambient={api.posterUrl(service.id, series, 500)}>
      <FloatingHeader
        onBack={() => navigate(-1)}
        right={
          <FloatingButton label="More" onClick={() => setMenu(true)}>
            <MoreHorizontal className="size-5" />
          </FloatingButton>
        }
      />

      {seriesQ.isLoading ? (
        <Loading />
      ) : seriesQ.error || !series ? (
        <ErrorBox error={seriesQ.error ?? new Error("Series not found")} retry={() => seriesQ.refetch()} />
      ) : (
        <div className="animate-fade-up">
          <Hero poster={api.posterUrl(service.id, series, 500)} title={series.title} subtitle={[series.year, stats?.seasonCount ? `${stats.seasonCount} season${stats.seasonCount === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ")} />

          <StatusPill
            label={series.monitored === false ? `${st!.label} · Unmonitored` : st!.label}
            color={st!.color === "muted" ? "bg-white/15" : st!.color}
            icon={series.monitored === false ? <EyeOff /> : st!.label === "Upcoming" ? <CalendarClock /> : complete ? <CheckCircle2 /> : <CircleDashed />}
          />
          {stats && (
            <div className="mt-2 flex justify-center gap-1.5">
              <Badge color={complete ? "nzbget" : (stats.episodeFileCount ?? 0) === 0 ? "muted" : "radarr"}>
                {stats.episodeFileCount ?? 0}/{stats.episodeCount ?? 0} episodes
              </Badge>
              {stats.sizeOnDisk ? <Badge>{bytes(stats.sizeOnDisk)}</Badge> : null}
            </div>
          )}

          <RatingsCard
            items={[
              { value: series.ratings?.value ? series.ratings.value.toFixed(1) : undefined, label: series.ratings?.type === "user" ? "TVDB" : (series.ratings?.type ?? "Rating").toUpperCase() },
              { value: seerr.data?.rating ? seerr.data.rating.toFixed(1) : undefined, label: "TMDB" },
            ]}
          />

          <SonarrTiles service={service} series={series} onDeleted={() => navigate(basePath, { replace: true })} />

          {series.overview && (
            <Collapsible title="Overview">
              <p className="text-[15px] leading-relaxed text-text/95">{series.overview}</p>
              {series.genres && series.genres.length > 0 && <p className="mt-3 text-sm text-muted">{series.genres.join(", ")}</p>}
            </Collapsible>
          )}

          <TrailerCard youtubeKey={seerr.data?.trailerKey} title={series.title} />

          <Collapsible title="Details">
            <FactGrid>
              <Fact icon={<Radio />} label="Network" value={series.network} />
              <Fact icon={<Clock />} label="Episode runtime" value={series.runtime ? minutes(series.runtime) : undefined} />
              <Fact icon={<CalendarClock />} label="Air time" value={series.airTime} />
              <Fact icon={<Film />} label="Type" value={series.seriesType && series.seriesType[0].toUpperCase() + series.seriesType.slice(1)} />
              <Fact icon={<Shield />} label="Certification" value={series.certification} />
              <Fact icon={<Layers />} label="Quality Profile" value={profileName} />
              <Fact icon={<PlaySquare />} label="Next airing" value={series.nextAiring && shortDate(series.nextAiring)} />
              <Fact icon={<Tv />} label="Last aired" value={series.previousAiring && shortDate(series.previousAiring)} />
              <Fact icon={<HardDrive />} label="Size on Disk" value={stats?.sizeOnDisk ? bytes(stats.sizeOnDisk) : undefined} />
              <Fact icon={<CalendarPlus />} label="Added" value={series.added && relative(series.added)} />
              <Fact icon={<Folder />} label="Path" value={series.path} />
            </FactGrid>
          </Collapsible>

          {/* Seasons */}
          <section className="mt-7">
            <SectionHead title="Seasons" />
            {episodesQ.isLoading ? (
              <Loading />
            ) : episodesQ.error ? (
              <ErrorBox error={episodesQ.error} compact />
            ) : (
              <div className="flex flex-col gap-2.5">
                {seasons.map((s) => {
                  const sstats = s.meta?.statistics;
                  const files = sstats?.episodeFileCount ?? s.episodes.filter((e) => e.hasFile).length;
                  const total = sstats?.episodeCount ?? s.episodes.length;
                  const open = openSeasons.has(s.number);
                  return (
                    <div key={s.number} className="glass-card overflow-hidden">
                      <div className="flex items-center gap-2 px-3 py-3">
                        <button type="button" onClick={() => toggleSeason(s.number)} className="flex min-w-0 flex-1 items-center gap-2 text-left press">
                          {open ? <ChevronDown className="size-4 text-muted" /> : <ChevronRight className="size-4 text-muted" />}
                          <span className="font-semibold">{s.number === 0 ? "Specials" : `Season ${s.number}`}</span>
                          <Badge color={total > 0 && files >= total ? "nzbget" : files === 0 ? "muted" : "radarr"}>
                            {files}/{total}
                          </Badge>
                          {sstats?.sizeOnDisk ? <span className="text-[11px] text-muted">{bytes(sstats.sizeOnDisk)}</span> : null}
                        </button>
                        <button type="button" aria-label="Toggle season monitoring" onClick={() => setSeasonMonitored(s.number, !(s.meta?.monitored ?? false))} className={cx("press", s.meta?.monitored ? "text-sonarr" : "text-muted/50")}>
                          {s.meta?.monitored ? <BookmarkCheck className="size-5" /> : <Bookmark className="size-5" />}
                        </button>
                        <button type="button" aria-label="Search season" onClick={() => run(() => api.searchSeason(service.id, seriesId, s.number), `Searching season ${s.number}`)} className="press text-muted">
                          <Search className="size-5" />
                        </button>
                      </div>
                      {open && (
                        <List className="!rounded-none !border-0 !bg-transparent !shadow-none border-t !border-t-white/10">
                          {s.episodes.length === 0 && <div className="px-3 py-3 text-xs text-muted">No episodes known yet.</div>}
                          {s.episodes.map((ep) => (
                            <EpisodeRow key={ep.id} episode={ep} onMenu={() => setEpisodeMenu(ep)} />
                          ))}
                        </List>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <SubtitlesSection series />
          <WatchStatsSection guids={[...(series.tvdbId ? [`tvdb://${series.tvdbId}`] : []), ...(series.imdbId ? [`imdb://${series.imdbId}`] : []), ...(seerr.data ? [`tmdb://${seerr.data.tmdbId}`] : [])]} title={series.title} year={series.year} type="show" />
          <CastCrew d={seerr.data} />
          <ChipStrip title="Networks & Studios" items={[...new Set([series.network, ...(seerr.data?.networks ?? []), ...(seerr.data?.companies.map((c) => c.name) ?? [])].filter((x): x is string => !!x))]} />
          <WhereToWatch
            d={seerr.data}
            guids={[...(series.tvdbId ? [`tvdb://${series.tvdbId}`] : []), ...(series.imdbId ? [`imdb://${series.imdbId}`] : []), ...(seerr.data ? [`tmdb://${seerr.data.tmdbId}`] : [])]}
            title={series.title}
            year={series.year}
            type="show"
          />
          <Recommendations d={seerr.data} />
        </div>
      )}

      <SeriesMenu open={menu} onClose={() => setMenu(false)} service={service} series={series} episodes={episodesQ.data} seerr={seerr.data} onDeleted={() => navigate(basePath, { replace: true })} />

      <ActionSheet
        open={episodeMenu !== null}
        onClose={() => setEpisodeMenu(null)}
        title={episodeMenu ? `${episodeCode(episodeMenu)} · ${episodeMenu.title ?? ""}` : ""}
        items={
          episodeMenu
            ? [
                {
                  label: episodeMenu.monitored ? "Unmonitor episode" : "Monitor episode",
                  icon: episodeMenu.monitored ? <Bookmark /> : <BookmarkCheck />,
                  onClick: async () => {
                    await run(() => api.setEpisodesMonitored(service.id, [episodeMenu.id], !episodeMenu.monitored).then(invalidate), episodeMonitorToast(episodeMenu));
                  },
                },
                {
                  label: "Search for episode",
                  icon: <Search />,
                  onClick: async () => {
                    await run(() => api.searchEpisodes(service.id, [episodeMenu.id]), "Search started");
                  },
                },
              ]
            : []
        }
      />
    </MediaPage>
  );
}

function episodeMonitorToast(ep: SonarrEpisode): string {
  return ep.monitored ? `${episodeCode(ep)} unmonitored` : `${episodeCode(ep)} monitored`;
}

function EpisodeRow({ episode, onMenu }: { episode: SonarrEpisode; onMenu: () => void }) {
  const aired = episode.airDateUtc ? new Date(episode.airDateUtc).getTime() < Date.now() : false;
  return (
    <div className="flex items-center gap-2 px-3 py-2">
      <div className={cx("w-7 shrink-0 text-center text-sm font-semibold", episode.monitored === false && "text-muted/60")}>{episode.episodeNumber}</div>
      <div className="min-w-0 flex-1">
        <div className={cx("text-sm truncate", episode.monitored === false && "text-muted")}>{episode.title || "TBA"}</div>
        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
          <span>{episode.airDate ? shortDate(episode.airDate) : "TBA"}</span>
          {episode.hasFile ? (
            <Badge color="nzbget">{episode.episodeFile?.quality?.quality?.name ?? "File"}</Badge>
          ) : aired ? (
            <Badge color={episode.monitored === false ? "muted" : "radarr"}>Missing</Badge>
          ) : (
            <Badge color="qbittorrent">Unaired</Badge>
          )}
          {episode.episodeFile?.size ? <span>{bytes(episode.episodeFile.size)}</span> : null}
        </div>
      </div>
      <button type="button" aria-label="More" onClick={onMenu} className="shrink-0 text-muted press">
        <MoreHorizontal className="size-5" />
      </button>
    </div>
  );
}

export type { SonarrSeries };
