import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { Badge, Button, Empty, ErrorBox, Field, List, Loading, Poster, Row, SearchInput, Select, Sheet, Toggle, useAction, useDebounced } from "@/components/ui";
import { useStoredBoolean } from "@/lib/prefs";
import * as api from "./api";
import type { RadarrAvailability, RadarrMovie } from "./types";

export function AddMovieSheet({ service, onClose }: { service: Service; onClose: () => void }) {
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term, 400);
  const [picked, setPicked] = useState<RadarrMovie | null>(null);

  const existing = useQuery({ queryKey: ["radarr", service.id, "movies"], queryFn: () => api.getMovies(service.id), staleTime: 60_000 });
  const results = useQuery({
    queryKey: ["radarr", service.id, "lookup", debounced],
    queryFn: () => api.lookupMovies(service.id, debounced),
    enabled: debounced.trim().length > 1,
  });
  const existingIds = new Set((existing.data ?? []).map((m) => m.tmdbId));

  return (
    <Sheet
      open
      onClose={onClose}
      title={
        picked ? (
          <button type="button" onClick={() => setPicked(null)} className="flex items-center gap-2 press">
            <ArrowLeft className="size-4" /> {picked.title}
          </button>
        ) : (
          "Add movie"
        )
      }
    >
      {picked ? (
        <AddForm service={service} movie={picked} alreadyAdded={existingIds.has(picked.tmdbId)} onDone={onClose} />
      ) : (
        <div className="pb-2">
          <SearchInput value={term} onChange={setTerm} placeholder="Search TMDB (title, tmdb:123, imdb:tt123)" autoFocus />
          <div className="mt-3">
            {debounced.trim().length <= 1 ? (
              <Empty title="Search for a movie" description="Type a title to search TMDB." />
            ) : results.isLoading ? (
              <Loading text="Searching…" />
            ) : results.error ? (
              <ErrorBox error={results.error} retry={() => results.refetch()} />
            ) : (results.data ?? []).length === 0 ? (
              <Empty title="No results" />
            ) : (
              <List>
                {(results.data ?? []).map((m) => (
                  <Row key={m.tmdbId} onClick={() => setPicked(m)} chevron>
                    <div className="flex items-center gap-3">
                      <Poster src={m.images?.find((i) => i.coverType === "poster")?.remoteUrl} className="w-12" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{m.title}</div>
                        <div className="text-xs text-muted">{[m.year, m.studio].filter(Boolean).join(" · ")}</div>
                        {m.overview && <div className="mt-0.5 text-[11px] text-muted line-clamp-2">{m.overview}</div>}
                        {existingIds.has(m.tmdbId) && (
                          <Badge color="nzbget" className="mt-1">
                            Already added
                          </Badge>
                        )}
                      </div>
                    </div>
                  </Row>
                ))}
              </List>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function AddForm({ service, movie, alreadyAdded, onDone }: { service: Service; movie: RadarrMovie; alreadyAdded: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const profiles = useQuery({ queryKey: ["radarr", service.id, "profiles"], queryFn: () => api.getQualityProfiles(service.id), staleTime: 300_000 });
  const roots = useQuery({ queryKey: ["radarr", service.id, "rootfolders"], queryFn: () => api.getRootFolders(service.id), staleTime: 300_000 });

  const [profileId, setProfileId] = useState<number | undefined>();
  const [rootPath, setRootPath] = useState<string | undefined>();
  const [monitored, setMonitored] = useState(true);
  const [availability, setAvailability] = useState<RadarrAvailability>("released");
  const [search, setSearch] = useStoredBoolean("arrmada:search-on-add:radarr", true);
  const [busy, setBusy] = useState(false);

  const effectiveProfile = profileId ?? profiles.data?.[0]?.id;
  const effectiveRoot = rootPath ?? roots.data?.[0]?.path;

  if (profiles.isLoading || roots.isLoading) return <Loading />;
  if (profiles.error) return <ErrorBox error={profiles.error} compact />;
  if (roots.error) return <ErrorBox error={roots.error} compact />;

  const submit = async () => {
    if (!movie.tmdbId || !effectiveProfile || !effectiveRoot) return;
    setBusy(true);
    const ok = await run(
      () =>
        api.addMovie(service.id, {
          tmdbId: movie.tmdbId!,
          title: movie.title,
          titleSlug: movie.titleSlug,
          year: movie.year,
          images: movie.images,
          qualityProfileId: effectiveProfile,
          rootFolderPath: effectiveRoot,
          monitored,
          minimumAvailability: availability,
          addOptions: { searchForMovie: search, monitor: monitored ? "movieOnly" : "none" },
        }),
      `${movie.title} added`,
    );
    setBusy(false);
    if (ok) {
      qc.invalidateQueries({ queryKey: ["radarr", service.id, "movies"] });
      onDone();
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="flex gap-3">
        <Poster src={movie.images?.find((i) => i.coverType === "poster")?.remoteUrl} className="w-20" />
        <div className="min-w-0">
          <div className="font-semibold">{movie.title}</div>
          <div className="text-xs text-muted">{[movie.year, movie.studio, movie.status].filter(Boolean).join(" · ")}</div>
          {movie.overview && <p className="mt-1 text-xs text-muted line-clamp-4">{movie.overview}</p>}
        </div>
      </div>
      {alreadyAdded && <Badge color="nzbget">Already in your library</Badge>}

      <Field label="Quality profile">
        <Select value={effectiveProfile ?? ""} onChange={(e) => setProfileId(Number(e.target.value))}>
          {(profiles.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Root folder">
        <Select value={effectiveRoot ?? ""} onChange={(e) => setRootPath(e.target.value)}>
          {(roots.data ?? []).map((r) => (
            <option key={r.id} value={r.path}>
              {r.path}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Minimum availability" hint="When Radarr should start looking for the movie">
        <Select value={availability} onChange={(e) => setAvailability(e.target.value as RadarrAvailability)}>
          <option value="announced">Announced</option>
          <option value="inCinemas">In cinemas</option>
          <option value="released">Released</option>
        </Select>
      </Field>
      <div className="card px-3">
        <Toggle checked={monitored} onChange={setMonitored} label="Monitored" />
        <div className="border-t border-border" />
        <Toggle checked={search} onChange={setSearch} label="Start searching right away" description="Radarr searches your indexers as soon as the movie is added. Remembered for next time." />
      </div>
      <Button variant="primary" size="lg" color="radarr" onClick={submit} loading={busy} disabled={alreadyAdded || !effectiveProfile || !effectiveRoot}>
        Add movie
      </Button>
    </div>
  );
}
