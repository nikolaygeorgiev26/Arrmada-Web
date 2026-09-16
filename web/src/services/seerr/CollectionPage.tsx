import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Plus } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { Poster, Badge, Loading, ErrorBox, cx } from "@/components/ui";
import * as api from "./api";
import { SeerrMediaStatus } from "./types";
import { RequestSheet, type RequestTarget } from "./RequestSheet";

/** A TMDB collection (e.g. "Spider-Man (MCU) Collection"): every movie in it with its request state. */
export default function CollectionPage({ service, basePath }: { service: Service; basePath: string }) {
  const { collectionId } = useParams();
  const navigate = useNavigate();
  const id = Number(collectionId);
  const q = useQuery({ queryKey: ["seerr", service.id, "collection", id], queryFn: () => api.getCollection(service.id, id), staleTime: 60 * 60 * 1000 });
  const [target, setTarget] = useState<RequestTarget | null>(null);
  const c = q.data;
  const parts = [...(c?.parts ?? [])].sort((a, b) => (a.releaseDate ?? "9999").localeCompare(b.releaseDate ?? "9999"));

  return (
    <div className="relative min-h-full">
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
        {c?.backdropPath && <img src={api.tmdbImage(c.backdropPath, "w780")} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-3xl saturate-150 opacity-60" />}
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/55 to-bg/90" />
      </div>
      <div className="fixed left-3 z-30 safe-top" style={{ top: "0.75rem" }}>
        <button type="button" aria-label="Back" onClick={() => navigate(-1)} className="flex size-11 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white shadow-lg backdrop-blur-xl press">
          <ChevronLeft className="size-5" />
        </button>
      </div>

      <div className="relative px-4 pb-10 pt-[calc(var(--safe-top)+4.5rem)]">
        {q.isLoading ? (
          <Loading />
        ) : q.isError ? (
          <ErrorBox error={q.error} retry={() => q.refetch()} />
        ) : (
          c && (
            <div className="animate-fade-up">
              <div className="flex flex-col items-center text-center">
                <Poster src={api.tmdbImage(c.posterPath)} alt={c.name} className="w-36 shadow-2xl shadow-black/60" rounded="rounded-2xl" />
                <h1 className="mt-5 text-2xl font-bold leading-tight tracking-tight">{c.name}</h1>
                <div className="mt-1 text-sm text-muted">{parts.length} movies</div>
              </div>
              {c.overview && (
                <div className="glass-card mt-5 px-4 py-3.5">
                  <p className="text-[15px] leading-relaxed text-text/95">{c.overview}</p>
                </div>
              )}
              <div className="mt-5 flex flex-col gap-2.5">
                {parts.map((p) => {
                  const status = p.mediaInfo?.status ?? SeerrMediaStatus.Unknown;
                  const requested = status > SeerrMediaStatus.Unknown;
                  return (
                    <div key={p.id} className="glass-card flex items-center gap-3 p-2.5">
                      <button type="button" onClick={() => navigate(`${basePath}/media/movie/${p.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left press">
                        <Poster src={api.tmdbImage(p.posterPath, "w185")} className="w-14" />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold leading-tight line-clamp-2">{api.resultTitle(p)}</div>
                          <div className="mt-1 text-xs text-muted">{api.resultYear(p) || "TBA"}</div>
                          {requested && <Badge color={api.mediaStatusColor(status)} className="mt-1.5">{api.mediaStatusLabel(status)}</Badge>}
                        </div>
                      </button>
                      {!requested && (
                        <button
                          type="button"
                          onClick={() => setTarget({ mediaType: "movie", tmdbId: p.id, title: api.resultTitle(p), year: api.resultYear(p) || undefined, posterUrl: api.tmdbImage(p.posterPath) })}
                          className={cx("flex h-9 shrink-0 items-center gap-1 rounded-xl bg-white/10 px-3 text-sm font-medium press")}
                        >
                          <Plus className="size-4" /> Request
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}
      </div>
      {target && <RequestSheet open onClose={() => setTarget(null)} serviceId={service.id} media={target} />}
    </div>
  );
}
