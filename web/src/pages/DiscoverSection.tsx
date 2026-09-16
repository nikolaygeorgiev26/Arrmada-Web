import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Compass, Plus, Check, Search } from "lucide-react";
import { Section, Card, Poster, Badge, SearchInput, ErrorBox, useDebounced } from "@/components/ui";
import { useServices } from "@/lib/services";
import * as seerr from "@/services/seerr/api";
import type { SeerrSearchResult } from "@/services/seerr/types";
import { SeerrMediaStatus } from "@/services/seerr/types";
import { RequestSheet } from "@/services/seerr/RequestSheet";

const DISCOVER_PATH = "/library/requests";

/** Home-tab section: search Seerr for a movie, or browse trending / upcoming, and request it in one tap. */
export function DiscoverSection() {
  const services = useServices();
  const server = services.first("seerr")!;
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 350);

  return (
    <Section>
      <div className="flex items-center justify-between mb-2 px-0.5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Compass className="size-4 text-muted" /> Discover Movies
        </h2>
        <button type="button" onClick={() => navigate(`${DISCOVER_PATH}?tab=discover`)} className="text-sm text-accent press">
          See all
        </button>
      </div>
      <SearchInput value={query} onChange={setQuery} placeholder="Search for a movie to add" />
      <div className="mt-3 flex flex-col gap-4">
        {debounced ? (
          <SearchStrip serviceId={server.id} query={debounced} />
        ) : (
          <>
            <Strip title="Trending" queryKey={["seerr", server.id, "discover", "trending"]} fetcher={() => seerr.discoverTrending(server.id)} serviceId={server.id} />
            <Strip title="Coming soon" queryKey={["seerr", server.id, "discover", "upcoming"]} fetcher={() => seerr.upcomingMovies(server.id)} serviceId={server.id} />
          </>
        )}
      </div>
    </Section>
  );
}

function SearchStrip({ serviceId, query }: { serviceId: string; query: string }) {
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["seerr", serviceId, "search", query],
    queryFn: () => seerr.search(serviceId, query, 1),
    staleTime: 5 * 60_000,
  });
  const items = (q.data?.results ?? []).filter((r) => r.mediaType === "movie").slice(0, 12);
  return (
    <StripFrame
      title={`Results for “${query}”`}
      loading={q.isLoading}
      error={q.error}
      empty={items.length === 0}
      emptyText="No movies found"
      action={
        q.data && q.data.totalResults > items.length ? (
          <button type="button" onClick={() => navigate(`${DISCOVER_PATH}?tab=discover&q=${encodeURIComponent(query)}`)} className="text-xs text-accent press">
            All {q.data.totalResults} results
          </button>
        ) : null
      }
    >
      {items.map((r) => (
        <QuickPoster key={r.id} item={r} serviceId={serviceId} />
      ))}
    </StripFrame>
  );
}

function Strip({ title, queryKey, fetcher, serviceId }: { title: string; queryKey: string[]; fetcher: () => ReturnType<typeof seerr.discoverMovies>; serviceId: string }) {
  const q = useQuery({ queryKey, queryFn: fetcher, staleTime: 10 * 60_000 });
  const items = (q.data?.results ?? []).filter((r) => r.mediaType === "movie").slice(0, 15);
  return (
    <StripFrame title={title} loading={q.isLoading} error={q.error} empty={items.length === 0} emptyText="Nothing here right now">
      {items.map((r) => (
        <QuickPoster key={r.id} item={r} serviceId={serviceId} />
      ))}
    </StripFrame>
  );
}

function StripFrame({ title, loading, error, empty, emptyText, action, children }: { title: string; loading: boolean; error: unknown; empty: boolean; emptyText: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between px-0.5">
        <div className="text-sm font-semibold text-muted">{title}</div>
        {action}
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="w-[calc((100%-24px)/3)] shrink-0 rounded-lg bg-surface-2 animate-pulse" style={{ aspectRatio: "2/3" }} />
          ))}
        </div>
      ) : error ? (
        <ErrorBox error={error} compact />
      ) : empty ? (
        <Card className="py-5 text-center text-sm text-muted">
          <Search className="mx-auto mb-1 size-4" />
          {emptyText}
        </Card>
      ) : (
        // Stays inside the page padding so its right edge lines up with the cards below; exactly three posters fit
        // per view and the strip snaps three at a time.
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory [&>*]:w-[calc((100%-24px)/3)] [&>*]:snap-start">{children}</div>
      )}
    </div>
  );
}

/** Poster with a request button that opens the quality-profile sheet. Tapping the poster opens the detail page. */
function QuickPoster({ item, serviceId }: { item: SeerrSearchResult; serviceId: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const title = seerr.resultTitle(item);
  const year = seerr.resultYear(item);
  const status = item.mediaInfo?.status;
  const requested = done || (status !== undefined && status > SeerrMediaStatus.Unknown);

  return (
    <div className="shrink-0">
      <div className="relative">
        <button type="button" onClick={() => navigate(`${DISCOVER_PATH}/media/movie/${item.id}`)} className="block w-full text-left press" aria-label={title}>
          <Poster src={seerr.tmdbImage(item.posterPath)} alt={title} className="w-full" />
        </button>
        {requested ? (
          <div className="absolute left-1 top-1">
            <Badge color={seerr.mediaStatusColor(status ?? SeerrMediaStatus.Pending)} filled>
              {done ? "Requested" : seerr.mediaStatusLabel(status)}
            </Badge>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Request ${title}`}
            className="absolute bottom-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-accent text-white shadow-lg shadow-black/40 press"
          >
            <Plus className="size-4" strokeWidth={2.5} />
          </button>
        )}
        {done && (
          <div className="absolute bottom-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-nzbget text-white">
            <Check className="size-4" strokeWidth={2.5} />
          </div>
        )}
      </div>
      <div className="mt-1.5 text-xs font-medium leading-4 line-clamp-2">{title}</div>
      <div className="text-[11px] text-muted">{year}</div>
      <RequestSheet
        open={open}
        onClose={() => setOpen(false)}
        serviceId={serviceId}
        media={{ mediaType: "movie", tmdbId: item.id, title, year: year || undefined, posterUrl: seerr.tmdbImage(item.posterPath) }}
        onRequested={() => setDone(true)}
      />
    </div>
  );
}
