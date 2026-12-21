import { useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronLeft, RefreshCw, Search } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { Page, SearchInput, Select, IconButton, Loading, ErrorBox, Empty, LoadMore, useDebounced, useAction, Spinner } from "@/components/ui";
import * as api from "./api";
import type { JellyfinSort } from "./types";
import { JellyfinPosterCell } from "./JellyfinView";

const PAGE = 48;
const SORTS: Array<{ value: JellyfinSort; label: string }> = [
  { value: "SortName", label: "Title" },
  { value: "DateCreated", label: "Recently added" },
  { value: "DatePlayed", label: "Last played" },
  { value: "ProductionYear", label: "Year" },
  { value: "CommunityRating", label: "Rating" },
];

export default function LibraryBrowser({ service, basePath }: { service: Service; basePath: string }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [sort, setSort] = useState<JellyfinSort>("SortName");
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 350);
  const run = useAction();

  const libs = useQuery({ queryKey: ["jellyfin", service.id, "libraries"], queryFn: () => api.getLibraries(service.id) });
  const lib = libs.data?.find((l) => l.Id === id);

  const items = useInfiniteQuery({
    queryKey: ["jellyfin", service.id, "library", id, sort],
    queryFn: ({ pageParam }) => api.getLibraryItems(service.id, { Id: id, CollectionType: lib?.CollectionType }, { sort, start: pageParam, size: PAGE }),
    initialPageParam: 0,
    getNextPageParam: (last, _all, lastParam) => (lastParam + PAGE < last.totalSize && last.items.length > 0 ? lastParam + PAGE : undefined),
    // Wait for the library list: its collection type decides which item types to list.
    enabled: !debounced && !!lib,
  });
  const searchQ = useQuery({
    queryKey: ["jellyfin", service.id, "search", debounced],
    queryFn: () => api.search(service.id, debounced),
    enabled: !!debounced,
  });

  const loadMore = useCallback(() => {
    if (items.hasNextPage && !items.isFetchingNextPage) items.fetchNextPage();
  }, [items]);

  const open = (itemId: string) => navigate(`${basePath}/item/${itemId}`);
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
            <h1 className="text-xl font-bold tracking-tight truncate">{lib?.Name ?? "Library"}</h1>
            {total !== undefined && !debounced && <div className="text-xs text-muted">{total} items</div>}
          </div>
        </div>
      }
      right={
        <IconButton label="Scan library" onClick={() => run(() => api.scanLibrary(service.id, id), "Library scan started")}>
          <RefreshCw className="size-4" />
        </IconButton>
      }
    >
      <div className="flex gap-2">
        <div className="flex-1">
          <SearchInput value={query} onChange={setQuery} placeholder="Search Jellyfin" />
        </div>
        <Select value={sort} onChange={(e) => setSort(e.target.value as JellyfinSort)} className="!w-auto !h-10 text-xs px-2">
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
                <JellyfinPosterCell key={item.Id} item={item} serviceId={service.id} onClick={() => open(item.Id)} />
              ))}
            </div>
          )
        ) : libs.isError ? (
          <ErrorBox error={libs.error} retry={() => libs.refetch()} />
        ) : libs.isLoading || items.isLoading ? (
          <Loading />
        ) : !lib ? (
          <Empty title="Library not found" />
        ) : items.isError ? (
          <ErrorBox error={items.error} retry={() => items.refetch()} />
        ) : list.length === 0 ? (
          <Empty title="Empty library" />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3">
              {list.map((item) => (
                <JellyfinPosterCell key={item.Id} item={item} serviceId={service.id} onClick={() => open(item.Id)} />
              ))}
            </div>
            <LoadMore onReach={loadMore} loading={items.isFetchingNextPage} hasMore={!!items.hasNextPage} />
          </>
        )}
      </div>
    </Page>
  );
}
