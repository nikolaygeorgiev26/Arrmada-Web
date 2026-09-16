import { useState, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { SearchInput, Poster, Badge, Spinner, ErrorBox, Empty, LoadMore, useDebounced, cx } from "@/components/ui";
import * as api from "./api";
import type { SeerrSearchResult, SeerrTmdbPage } from "./types";

export default function Discover({ service, basePath }: { service: Service; basePath: string }) {
  const [params] = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const debounced = useDebounced(query.trim(), 350);
  return (
    <div className="mt-3 flex flex-col gap-4">
      <SearchInput value={query} onChange={setQuery} placeholder="Search movies & TV" autoFocus={!!params.get("q")} />
      {debounced ? <SearchResults service={service} basePath={basePath} query={debounced} /> : <Carousels service={service} basePath={basePath} />}
    </div>
  );
}

function SearchResults({ service, basePath, query }: { service: Service; basePath: string; query: string }) {
  const q = useInfiniteQuery({
    // Distinct from the home strip's single-page useQuery (DiscoverSection), which uses ["seerr", id, "search",
    // query]. Sharing the key made this infinite query inherit the plain page object cached there and crash
    // reading data.pages, blanking the app. Keep the paginated view on its own key.
    queryKey: ["seerr", service.id, "search-all", query],
    queryFn: ({ pageParam }) => api.search(service.id, query, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });
  const items = (q.data?.pages.flatMap((p) => p.results) ?? []).filter((r) => r.mediaType !== "person");
  const loadMore = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage();
  }, [q]);
  if (q.isLoading) return <div className="flex justify-center py-10"><Spinner /></div>;
  if (q.isError) return <ErrorBox error={q.error} retry={() => q.refetch()} />;
  if (items.length === 0) return <Empty icon={<Search />} title="No results" description={`Nothing found for “${query}”.`} />;
  return (
    <>
      <PosterGrid items={items} basePath={basePath} />
      <LoadMore onReach={loadMore} loading={q.isFetchingNextPage} hasMore={!!q.hasNextPage} />
    </>
  );
}

function Carousels({ service, basePath }: { service: Service; basePath: string }) {
  return (
    <>
      <Carousel title="Trending" basePath={basePath} queryKey={["seerr", service.id, "discover", "trending"]} fetcher={() => api.discoverTrending(service.id)} />
      <Carousel title="Popular Movies" basePath={basePath} queryKey={["seerr", service.id, "discover", "movies"]} fetcher={() => api.discoverMovies(service.id)} />
      <Carousel title="Popular TV" basePath={basePath} queryKey={["seerr", service.id, "discover", "tv"]} fetcher={() => api.discoverTv(service.id)} />
      <Carousel title="Upcoming Movies" basePath={basePath} queryKey={["seerr", service.id, "discover", "upcoming"]} fetcher={() => api.upcomingMovies(service.id)} />
    </>
  );
}

function Carousel({ title, basePath, queryKey, fetcher }: { title: string; basePath: string; queryKey: string[]; fetcher: () => Promise<SeerrTmdbPage<SeerrSearchResult>> }) {
  const q = useQuery({ queryKey, queryFn: fetcher, staleTime: 10 * 60 * 1000 });
  const items = (q.data?.results ?? []).filter((r) => r.mediaType !== "person");
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      {q.isLoading ? (
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-28 shrink-0 rounded-lg bg-surface-2 animate-pulse" style={{ aspectRatio: "2/3" }} />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorBox error={q.error} compact />
      ) : (
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
          {items.map((r) => (
            <SeerrPosterCell key={`${r.mediaType}-${r.id}`} item={r} basePath={basePath} className="w-28 shrink-0" />
          ))}
        </div>
      )}
    </section>
  );
}

export function PosterGrid({ items, basePath }: { items: SeerrSearchResult[]; basePath: string }) {
  return (
    <div className="grid grid-cols-3 items-start gap-3">
      {items.map((r) => (
        <SeerrPosterCell key={`${r.mediaType}-${r.id}`} item={r} basePath={basePath} />
      ))}
    </div>
  );
}

export function SeerrPosterCell({ item, basePath, className }: { item: SeerrSearchResult; basePath: string; className?: string }) {
  const navigate = useNavigate();
  const status = item.mediaInfo?.status;
  const title = api.resultTitle(item);
  return (
    // flex-col + items-stretch: a <button> centres its content vertically by default, which would push the
    // poster up whenever the title wraps to an extra line. Posters must sit on one line; titles may differ.
    <button type="button" onClick={() => navigate(`${basePath}/media/${item.mediaType}/${item.id}`)} className={cx("flex flex-col items-stretch self-start text-left press min-w-0", className)}>
      <div className="relative">
        <Poster src={api.tmdbImage(item.posterPath)} alt={title} className="w-full" />
        {status && status > 1 && (
          <div className="absolute left-1.5 top-1.5">
            <Badge color={api.mediaStatusColor(status)} filled>
              {api.mediaStatusLabel(status)}
            </Badge>
          </div>
        )}
        <div className="absolute bottom-1.5 right-1.5">
          <Badge color={item.mediaType === "movie" ? "radarr" : "sonarr"} filled>
            {item.mediaType === "movie" ? "Movie" : "TV"}
          </Badge>
        </div>
      </div>
      <div className="mt-1.5 text-xs font-medium leading-4 line-clamp-2">{title}</div>
      <div className="text-[11px] text-muted">{api.resultYear(item)}</div>
    </button>
  );
}
