import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Star, Clock, Eye, EyeOff, RefreshCw, Check } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { durationMs, shortDate, relative } from "@/lib/format";
import { Poster, Badge, Button, IconButton, Loading, ErrorBox, List, Row, ProgressBar, useAction, cx } from "@/components/ui";
import * as api from "./api";
import type { PlexItem } from "./types";

export default function ItemDetail({ service, basePath }: { service: Service; basePath: string }) {
  const { ratingKey = "" } = useParams();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["plex", service.id, "item", ratingKey], queryFn: () => api.getItem(service.id, ratingKey) });

  return (
    <div className="min-h-full pb-8">
      <div className="fixed left-3 z-30 safe-top" style={{ top: "0.75rem" }}>
        <IconButton label="Back" onClick={() => navigate(-1)} className="bg-black/50 backdrop-blur text-white">
          <ChevronLeft className="size-5" />
        </IconButton>
      </div>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBox error={q.error} retry={() => q.refetch()} /> : q.data && <Details item={q.data} service={service} basePath={basePath} />}
    </div>
  );
}

function Details({ item, service, basePath }: { item: PlexItem; service: Service; basePath: string }) {
  const run = useAction();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const watched = api.isWatched(item);
  const hasChildren = item.type === "show" || item.type === "season";
  const children = useQuery({
    queryKey: ["plex", service.id, "children", item.ratingKey],
    queryFn: () => api.getChildren(service.id, item.ratingKey),
    enabled: hasChildren,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["plex", service.id] });
  const backdrop = api.imageUrl(service.id, api.backdropPath(item), 900, 500);
  const progress = api.progressFraction(item);
  const resolution = api.resolutionLabel(item);
  const infoLine = api.mediaInfoLine(item);

  return (
    <div className="animate-fade-up">
      <div className="relative h-56 w-full bg-surface-2">
        {backdrop && <img src={backdrop} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
      </div>
      <div className="px-4 -mt-20 relative">
        <div className="flex gap-4 items-end">
          <Poster src={api.imageUrl(service.id, api.posterPath(item), 300, 450)} alt={item.title} className={cx("shadow-xl", item.type === "episode" ? "w-36" : "w-28")} ratio={item.type === "episode" ? "16/9" : "2/3"} />
          <div className="min-w-0 flex-1 pb-1">
            <h1 className="text-xl font-bold leading-tight">{item.type === "episode" || item.type === "season" ? item.title : item.title}</h1>
            <div className="text-sm text-muted">
              {item.type === "episode"
                ? [item.grandparentTitle, `S${String(item.parentIndex ?? 0).padStart(2, "0")}E${String(item.index ?? 0).padStart(2, "0")}`].filter(Boolean).join(" · ")
                : item.type === "season"
                  ? item.parentTitle
                  : api.itemSubtitle(item)}
            </div>
          </div>
        </div>

        {progress > 0 && progress < 1 && (
          <div className="mt-3">
            <ProgressBar value={progress} color="plex" />
            <div className="mt-1 text-[11px] text-muted">
              {durationMs(item.viewOffset)} of {durationMs(item.duration)} watched
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {watched && (
            <Badge color="nzbget">
              <Check className="size-3 mr-0.5 inline" /> Watched
            </Badge>
          )}
          {item.rating ? (
            <Badge color="radarr">
              <Star className="size-3 mr-0.5 inline" /> {item.rating.toFixed(1)}
            </Badge>
          ) : null}
          {item.audienceRating ? <Badge color="plex">{item.audienceRating.toFixed(1)}</Badge> : null}
          {item.contentRating && <Badge>{item.contentRating}</Badge>}
          {item.duration ? (
            <Badge>
              <Clock className="size-3 mr-0.5 inline" /> {durationMs(item.duration)}
            </Badge>
          ) : null}
          {resolution && <Badge color="sonarr">{resolution}</Badge>}
          {item.type === "show" && item.leafCount ? <Badge>{item.viewedLeafCount ?? 0}/{item.leafCount} watched</Badge> : null}
        </div>

        {item.tagline && <p className="mt-3 text-sm italic text-muted">{item.tagline}</p>}
        {item.summary && <p className="mt-2 text-sm leading-relaxed text-text/90">{item.summary}</p>}

        {(item.Genre?.length ?? 0) > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {item.Genre!.map((g) => (
              <Badge key={g.tag}>{g.tag}</Badge>
            ))}
          </div>
        )}

        <div className="mt-3 text-xs text-muted flex flex-col gap-0.5">
          {infoLine && <div>{infoLine}</div>}
          {item.studio && <div>{item.studio}</div>}
          {item.originallyAvailableAt && <div>Released {shortDate(item.originallyAvailableAt)}</div>}
          {item.addedAt && <div>Added {relative(item.addedAt)}</div>}
        </div>

        <div className="mt-4 flex gap-2">
          {watched ? (
            <Button className="flex-1" onClick={() => run(() => api.markUnwatched(service.id, item.ratingKey), "Marked unwatched").then(refresh)}>
              <EyeOff className="size-4" /> Mark unwatched
            </Button>
          ) : (
            <Button className="flex-1" variant="primary" color="plex" onClick={() => run(() => api.markWatched(service.id, item.ratingKey), "Marked watched").then(refresh)}>
              <Eye className="size-4" /> Mark watched
            </Button>
          )}
          <Button onClick={() => run(() => api.refreshMetadata(service.id, item.ratingKey), "Metadata refresh started")}>
            <RefreshCw className="size-4" />
          </Button>
        </div>

        {(item.Role?.length ?? 0) > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-base font-semibold">Cast</h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4">
              {item.Role!.slice(0, 15).map((r) => (
                <div key={r.tag} className="w-20 shrink-0 text-center">
                  <Poster src={api.imageUrl(service.id, r.thumb, 160, 160)} className="w-20" rounded="rounded-full" ratio="1/1" />
                  <div className="mt-1 text-[11px] font-medium leading-tight line-clamp-2">{r.tag}</div>
                  {r.role && <div className="text-[10px] text-muted line-clamp-1">{r.role}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {hasChildren && (
          <section className="mt-6">
            <h2 className="mb-2 text-base font-semibold">{item.type === "show" ? "Seasons" : "Episodes"}</h2>
            {children.isLoading ? (
              <Loading />
            ) : children.isError ? (
              <ErrorBox error={children.error} compact />
            ) : (
              <List>
                {(children.data ?? []).map((c) => (
                  <Row key={c.ratingKey} chevron onClick={() => navigate(`${basePath}/item/${c.ratingKey}`)}>
                    <div className="flex items-center gap-3">
                      <Poster
                        src={api.imageUrl(service.id, c.thumb ?? api.posterPath(c), c.type === "episode" ? 320 : 200, c.type === "episode" ? 180 : 300)}
                        className={c.type === "episode" ? "w-24" : "w-12"}
                        ratio={c.type === "episode" ? "16/9" : "2/3"}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{c.type === "episode" ? `${c.index ?? "?"}. ${c.title}` : c.title}</div>
                        <div className="text-xs text-muted truncate">
                          {c.type === "episode"
                            ? [durationMs(c.duration), c.originallyAvailableAt].filter((x) => x && x !== "—").join(" · ")
                            : `${c.leafCount ?? 0} episodes${c.viewedLeafCount ? ` · ${c.viewedLeafCount} watched` : ""}`}
                        </div>
                        {api.progressFraction(c) > 0 && <ProgressBar value={api.progressFraction(c)} color="plex" className="mt-1.5 w-24" />}
                      </div>
                      {api.isWatched(c) && <Check className="size-4 text-green-500 shrink-0" />}
                    </div>
                  </Row>
                ))}
              </List>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
