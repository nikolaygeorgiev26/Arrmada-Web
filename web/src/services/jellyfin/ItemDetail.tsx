import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Star, Clock, Eye, EyeOff, RefreshCw, Check } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { durationMs, shortDate, relative } from "@/lib/format";
import { Poster, Badge, Button, IconButton, Loading, ErrorBox, List, Row, ProgressBar, useAction, cx } from "@/components/ui";
import * as api from "./api";
import type { JellyfinItem } from "./types";

export default function ItemDetail({ service, basePath }: { service: Service; basePath: string }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["jellyfin", service.id, "item", id], queryFn: () => api.getItem(service.id, id) });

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

function Details({ item, service, basePath }: { item: JellyfinItem; service: Service; basePath: string }) {
  const run = useAction();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const watched = api.isWatched(item);
  const isEpisode = item.Type === "Episode";
  const hasChildren = ["Series", "Season", "BoxSet", "Folder", "CollectionFolder"].includes(item.Type);
  const children = useQuery({
    queryKey: ["jellyfin", service.id, "children", item.Id],
    queryFn: () => api.getChildren(service.id, item),
    enabled: hasChildren,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["jellyfin", service.id] });
  const runtime = api.ticksToMs(item.RunTimeTicks);
  const progress = api.progressFraction(item);
  const resolution = api.resolutionLabel(item);
  const infoLine = api.mediaInfoLine(item);
  const people = (item.People ?? []).filter((p) => p.Type === "Actor" || p.Type === "Director").slice(0, 15);
  const childLabel = item.Type === "Series" ? "Seasons" : item.Type === "Season" ? "Episodes" : "Items";

  return (
    <div className="animate-fade-up">
      <div className="relative h-56 w-full bg-surface-2">
        {api.backdropUrl(service.id, item) && <img src={api.backdropUrl(service.id, item)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
      </div>
      <div className="px-4 -mt-20 relative">
        <div className="flex gap-4 items-end">
          <Poster
            src={isEpisode ? api.ownImageUrl(service.id, item, 400) : api.posterUrl(service.id, item, 300)}
            alt={item.Name}
            className={cx("shadow-xl", isEpisode ? "w-36" : "w-28")}
            ratio={isEpisode ? "16/9" : "2/3"}
          />
          <div className="min-w-0 flex-1 pb-1">
            <h1 className="text-xl font-bold leading-tight">{item.Name}</h1>
            <div className="text-sm text-muted">
              {isEpisode ? [item.SeriesName, api.episodeCode(item)].filter(Boolean).join(" · ") : item.Type === "Season" ? item.SeriesName : api.itemSubtitle(item)}
            </div>
          </div>
        </div>

        {progress > 0 && progress < 1 && (
          <div className="mt-3">
            <ProgressBar value={progress} color="jellyfin" />
            <div className="mt-1 text-[11px] text-muted">
              {durationMs(api.ticksToMs(item.UserData?.PlaybackPositionTicks))} of {durationMs(runtime)} watched
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {watched && (
            <Badge color="nzbget">
              <Check className="size-3 mr-0.5 inline" /> Watched
            </Badge>
          )}
          {item.CommunityRating ? (
            <Badge color="radarr">
              <Star className="size-3 mr-0.5 inline" /> {item.CommunityRating.toFixed(1)}
            </Badge>
          ) : null}
          {item.CriticRating ? <Badge color="jellyfin">{item.CriticRating}%</Badge> : null}
          {item.OfficialRating && <Badge>{item.OfficialRating}</Badge>}
          {runtime ? (
            <Badge>
              <Clock className="size-3 mr-0.5 inline" /> {durationMs(runtime)}
            </Badge>
          ) : null}
          {resolution && <Badge color="sonarr">{resolution}</Badge>}
          {item.Type === "Series" && item.RecursiveItemCount ? (
            <Badge>
              {item.RecursiveItemCount - (item.UserData?.UnplayedItemCount ?? item.RecursiveItemCount)}/{item.RecursiveItemCount} watched
            </Badge>
          ) : null}
        </div>

        {item.Taglines?.[0] && <p className="mt-3 text-sm italic text-muted">{item.Taglines[0]}</p>}
        {item.Overview && <p className="mt-2 text-sm leading-relaxed text-text/90">{item.Overview}</p>}

        {(item.Genres?.length ?? 0) > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {item.Genres!.map((g) => (
              <Badge key={g}>{g}</Badge>
            ))}
          </div>
        )}

        <div className="mt-3 text-xs text-muted flex flex-col gap-0.5">
          {infoLine && <div>{infoLine}</div>}
          {item.Studios?.[0] && <div>{item.Studios.map((s) => s.Name).join(", ")}</div>}
          {item.PremiereDate && <div>Released {shortDate(item.PremiereDate)}</div>}
          {item.DateCreated && <div>Added {relative(item.DateCreated)}</div>}
        </div>

        <div className="mt-4 flex gap-2">
          {watched ? (
            <Button className="flex-1" onClick={() => run(() => api.markUnwatched(service.id, item.Id), "Marked unwatched").then(refresh)}>
              <EyeOff className="size-4" /> Mark unwatched
            </Button>
          ) : (
            <Button className="flex-1" variant="primary" color="jellyfin" onClick={() => run(() => api.markWatched(service.id, item.Id), "Marked watched").then(refresh)}>
              <Eye className="size-4" /> Mark watched
            </Button>
          )}
          <Button onClick={() => run(() => api.refreshMetadata(service.id, item.Id), "Metadata refresh started")}>
            <RefreshCw className="size-4" />
          </Button>
        </div>

        {people.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-base font-semibold">Cast</h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4">
              {people.map((p) => (
                <div key={`${p.Id}-${p.Role ?? p.Type}`} className="w-20 shrink-0 text-center">
                  <Poster src={p.PrimaryImageTag ? api.imageUrl(service.id, p.Id, "Primary", p.PrimaryImageTag, 160) : undefined} className="w-20" rounded="rounded-full" ratio="1/1" />
                  <div className="mt-1 text-[11px] font-medium leading-tight line-clamp-2">{p.Name}</div>
                  {(p.Role || p.Type === "Director") && <div className="text-[10px] text-muted line-clamp-1">{p.Role || p.Type}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        {hasChildren && (
          <section className="mt-6">
            <h2 className="mb-2 text-base font-semibold">{childLabel}</h2>
            {children.isLoading ? (
              <Loading />
            ) : children.isError ? (
              <ErrorBox error={children.error} compact />
            ) : (children.data ?? []).length === 0 ? (
              <div className="text-sm text-muted">Nothing here yet.</div>
            ) : (
              <List>
                {(children.data ?? []).map((c) => {
                  const ep = c.Type === "Episode";
                  return (
                    <Row key={c.Id} chevron onClick={() => navigate(`${basePath}/item/${c.Id}`)}>
                      <div className="flex items-center gap-3">
                        <Poster src={api.ownImageUrl(service.id, c, ep ? 320 : 200)} className={ep ? "w-24" : "w-12"} ratio={ep ? "16/9" : "2/3"} />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{ep ? `${c.IndexNumber ?? "?"}. ${c.Name}` : c.Name}</div>
                          <div className="text-xs text-muted truncate">
                            {ep
                              ? [durationMs(api.ticksToMs(c.RunTimeTicks)), c.PremiereDate?.slice(0, 10)].filter((x) => x && x !== "—").join(" · ")
                              : c.Type === "Season"
                                ? `${c.ChildCount ?? 0} episodes${c.UserData?.UnplayedItemCount === 0 ? " · all watched" : ""}`
                                : api.itemSubtitle(c)}
                          </div>
                          {api.progressFraction(c) > 0 && <ProgressBar value={api.progressFraction(c)} color="jellyfin" className="mt-1.5 w-24" />}
                        </div>
                        {api.isWatched(c) && <Check className="size-4 text-green-500 shrink-0" />}
                      </div>
                    </Row>
                  );
                })}
              </List>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
