import { useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronLeft, RefreshCw, Search } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { Page, SearchInput, Select, IconButton, Loading, ErrorBox, Empty, LoadMore, useDebounced, useAction, Spinner } from "@/components/ui";
import * as api from "./api";
import type { PlexSort } from "./types";
import { PlexPosterCell } from "./PlexView";

const PAGE = 48;
const SORTS: Array<{ value: PlexSort; label: string }> = [
  { value: "titleSort", label: "Title" },
  { value: "addedAt:desc", label: "Recently added" },
  { value: "lastViewedAt:desc", label: "Last viewed" },
  { value: "year:desc", label: "Year" },
  { value: "rating:desc", label: "Rating" },
];

export default function LibraryBrowser({ service, basePath }: { service: Service; basePath: string }) {
  const { key = "" } = useParams();
  const navigate = useNavigate();
  const [sort, setSort] = useState<PlexSort>("titleSort");
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 350);
  const run = useAction();

  const libs = useQuery({ queryKey: ["plex", service.id, "libraries"], queryFn: () => api.getLibraries(service.id) });
  const lib = libs.data?.find((l) => l.key === key);

  const items = useInfiniteQuery({
    queryKey: ["plex", service.id, "section", key, sort],
    queryFn: ({ pageParam }) => api.getLibraryItems(service.id, key, { sort, start: pageParam, size: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last, _all, lastParam) => (lastParam + PAGE < last.totalSize && last.items.length > 0 ? lastParam + PAGE : undefined),
    enabled: !debounced,
  });
  const searchQ = useQuery({
    queryKey: ["plex", service.id, "search", debounced],
    queryFn: () => api.search(service.id, debounced),
    enabled: !!debounced,
  });

  const loadMore = useCallback(() => {
    if (items.hasNextPage && !items.isFetchingNextPage) items.fetchNextPage();
  }, [items]);

  const open = (ratingKey: string) => navigate(`${basePath}/item/${ratingKey}`);
  const list = items.data?.pages.flatMap((p) => p.items) ?? [];
  const total = items.data?.pages[0]?.totalSize;

  return (
    <Page
      title={
        <div className="flex items-center gap-2 min-w-0">
          <IconButton label="Back" onClick={() => navigate(basePath)}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight truncate">{lib?.title ?? "Library"}</h1>
            {total !== undefined && !debounced && <div className="text-xs text-muted">{total} items</div>}
          </div>
        </div>
      }
      right={
        <IconButton label="Scan library" onClick={() => run(() => api.scanLibrary(service.id, key), "Library scan started")}>
          <RefreshCw className="size-4" />
        </IconButton>
      }
    >
      <div className="flex gap-2">
        <div className="flex-1">
          <SearchInput value={query} onChange={setQuery} placeholder="Search Plex" />
        </div>
        <Select value={sort} onChange={(e) => setSort(e.target.value as PlexSort)} className="!w-auto !h-10 text-xs px-2">
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="mt-4">
        {debounced ? (
          searchQ.isLoading ? (
            <div className="flex justify-center py-10"><Spinner /></div>
          ) : searchQ.isError ? (
            <ErrorBox error={searchQ.error} retry={() => searchQ.refetch()} />
          ) : (searchQ.data ?? []).length === 0 ? (
            <Empty icon={<Search />} title="No results" description={`Nothing found for “${debounced}”.`} />
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {(searchQ.data ?? []).map((item) => (
                <PlexPosterCell key={item.ratingKey} item={item} serviceId={service.id} onClick={() => open(item.ratingKey)} />
              ))}
            </div>
          )
        ) : items.isLoading ? (
          <Loading />
        ) : items.isError ? (
          <ErrorBox error={items.error} retry={() => items.refetch()} />
        ) : list.length === 0 ? (
          <Empty title="Empty library" />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              {list.map((item) => (
                <PlexPosterCell key={item.ratingKey} item={item} serviceId={service.id} onClick={() => open(item.ratingKey)} />
              ))}
            </div>
            <LoadMore onReach={loadMore} loading={items.isFetchingNextPage} hasMore={!!items.hasNextPage} />
          </>
        )}
      </div>
    </Page>
  );
}
