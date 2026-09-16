import { useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useServices } from "@/lib/services";
import { startOfDay, toDate, year as fmtYear } from "@/lib/format";
import * as radarr from "@/services/radarr/api";
import * as seerr from "@/services/seerr/api";
import { movieStatusLabel, type RadarrMovie } from "@/services/radarr/types";
import type { SeerrRequest } from "@/services/seerr/types";

export type ReleaseKind = "cinema" | "digital" | "physical";
export const RELEASE_KINDS: ReleaseKind[] = ["cinema", "digital", "physical"];

export interface MovieRelease {
  key: string;
  tmdbId?: number;
  title: string;
  year?: string;
  posterUrl?: string;
  date: Date;
  kind: ReleaseKind;
  source: "radarr" | "seerr";
  status?: { label: string; color: string };
  /** Where tapping the row goes. */
  to: string;
}

export interface ReleaseDay {
  day: Date;
  items: MovieRelease[];
}

/** Max number of Seerr movies we fetch TMDB release dates for (one request each, cached for hours). */
const SEERR_DETAIL_LIMIT = 80;

/**
 * Upcoming movie releases (cinema / digital / physical) in [start, end], merged from Radarr's calendar and
 * the movies requested through Seerr that are not available yet. A movie known to both shows once, from Radarr.
 */
export function useMovieReleases(start: Date, end: Date) {
  const services = useServices();
  const radarrSvc = services.first("radarr");
  const seerrSvc = services.first("seerr");
  const startKey = startOfDay(start).toISOString();
  const endKey = startOfDay(end).toISOString();

  const radarrQ = useQuery({
    queryKey: ["radarr", radarrSvc?.id, "calendar", "releases", startKey, endKey],
    queryFn: () => radarr.getCalendar(radarrSvc!.id, start, end),
    enabled: !!radarrSvc,
    staleTime: 5 * 60_000,
  });

  const seerrReqs = useQuery({
    queryKey: ["seerr", seerrSvc?.id, "requests", "unreleased-movies"],
    queryFn: async () => {
      const [processing, pending, approved] = await Promise.all([
        seerr.getRequests(seerrSvc!.id, { filter: "processing", take: 100 }),
        seerr.getRequests(seerrSvc!.id, { filter: "pending", take: 50 }),
        seerr.getRequests(seerrSvc!.id, { filter: "approved", take: 100 }),
      ]);
      const byTmdb = new Map<number, SeerrRequest>();
      for (const r of [...processing.results, ...pending.results, ...approved.results]) {
        if (r.type !== "movie" || !r.media?.tmdbId) continue;
        // Approved requests include already-available movies; skip those.
        const st = r.is4k ? r.media.status4k : r.media.status;
        if (st === seerr.SeerrMediaStatus.Available) continue;
        if (!byTmdb.has(r.media.tmdbId)) byTmdb.set(r.media.tmdbId, r);
      }
      return [...byTmdb.values()].slice(0, SEERR_DETAIL_LIMIT);
    },
    enabled: !!seerrSvc,
    staleTime: 5 * 60_000,
  });

  const settings = useQuery({
    queryKey: ["seerr", seerrSvc?.id, "settings", "public"],
    queryFn: () => seerr.getPublicSettings(seerrSvc!.id),
    enabled: !!seerrSvc,
    staleTime: Infinity,
    retry: 0,
  });

  const details = useQueries({
    queries: (seerrReqs.data ?? []).map((r) => ({
      queryKey: ["seerr", seerrSvc?.id, "movie", r.media.tmdbId],
      queryFn: () => seerr.getMovie(seerrSvc!.id, r.media.tmdbId),
      staleTime: 6 * 60 * 60_000,
      gcTime: 24 * 60 * 60_000,
      retry: 0,
    })),
  });

  const releases = useMemo(() => {
    const lo = startOfDay(start).getTime();
    const hi = startOfDay(end).getTime() + 86_400_000;
    const inRange = (d?: Date): d is Date => !!d && d.getTime() >= lo && d.getTime() < hi;
    const out: MovieRelease[] = [];
    const seen = new Set<number>();

    for (const m of (radarrQ.data ?? []) as RadarrMovie[]) {
      if (m.tmdbId) seen.add(m.tmdbId);
      const dates: Array<[ReleaseKind, string | undefined]> = [
        ["cinema", m.inCinemas],
        ["digital", m.digitalRelease],
        ["physical", m.physicalRelease],
      ];
      for (const [kind, raw] of dates) {
        const d = toDate(raw);
        if (!inRange(d)) continue;
        out.push({
          key: `radarr:${m.id}:${kind}`,
          tmdbId: m.tmdbId,
          title: m.title,
          year: m.year ? String(m.year) : undefined,
          posterUrl: radarr.posterUrl(radarrSvc!.id, m),
          date: d,
          kind,
          source: "radarr",
          status: movieStatusLabel(m),
          to: `/library/movies/movie/${m.id}`,
        });
      }
    }

    const region = settings.data?.region || undefined;
    for (const q of details) {
      const m = q.data;
      if (!m || seen.has(m.id)) continue;
      const rel = seerr.movieReleaseDates(m, region);
      const dates: Array<[ReleaseKind, string | undefined]> = [
        ["cinema", rel.cinema],
        ["digital", rel.digital],
        ["physical", rel.physical],
      ];
      const st = m.mediaInfo?.status;
      for (const [kind, raw] of dates) {
        const d = toDate(raw);
        if (!inRange(d)) continue;
        out.push({
          key: `seerr:${m.id}:${kind}`,
          tmdbId: m.id,
          title: m.title,
          year: fmtYear(m.releaseDate) || undefined,
          posterUrl: seerr.tmdbImage(m.posterPath),
          date: d,
          kind,
          source: "seerr",
          status: { label: seerr.mediaStatusLabel(st), color: seerr.mediaStatusColor(st) },
          to: `/library/requests/media/movie/${m.id}`,
        });
      }
    }

    out.sort((a, b) => a.date.getTime() - b.date.getTime() || a.title.localeCompare(b.title));
    return out;
  }, [radarrQ.data, details, settings.data, start, end, radarrSvc]);

  const detailsLoading = details.some((q) => q.isLoading);
  const loading = (!!radarrSvc && radarrQ.isLoading) || (!!seerrSvc && (seerrReqs.isLoading || detailsLoading));
  const error = releases.length ? null : (!!radarrSvc && radarrQ.error) || (!!seerrSvc && seerrReqs.error) || null;
  const refetch = () => {
    radarrQ.refetch();
    seerrReqs.refetch();
  };

  return { releases, loading, error, refetch, hasSource: !!radarrSvc || !!seerrSvc };
}

export function groupByDay(items: MovieRelease[]): ReleaseDay[] {
  const grouped = new Map<string, ReleaseDay>();
  for (const it of items) {
    const day = startOfDay(it.date);
    const k = day.toISOString();
    if (!grouped.has(k)) grouped.set(k, { day, items: [] });
    grouped.get(k)!.items.push(it);
  }
  return [...grouped.values()];
}
