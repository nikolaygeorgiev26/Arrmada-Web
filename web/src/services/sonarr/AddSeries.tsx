import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { Badge, Button, Empty, ErrorBox, Field, List, Loading, Poster, Row, SearchInput, Select, Sheet, Toggle, useAction, useDebounced } from "@/components/ui";
import { useStoredBoolean } from "@/lib/prefs";
import * as api from "./api";
import type { SonarrMonitorOption, SonarrSeries } from "./types";

export function AddSeriesSheet({ service, onClose }: { service: Service; onClose: () => void }) {
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term, 400);
  const [picked, setPicked] = useState<SonarrSeries | null>(null);

  const existing = useQuery({ queryKey: ["sonarr", service.id, "series"], queryFn: () => api.getSeries(service.id), staleTime: 60_000 });
  const results = useQuery({
    queryKey: ["sonarr", service.id, "lookup", debounced],
    queryFn: () => api.lookupSeries(service.id, debounced),
    enabled: debounced.trim().length > 1,
  });
  const existingIds = new Set((existing.data ?? []).map((s) => s.tvdbId));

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
          "Add series"
        )
      }
    >
      {picked ? (
        <AddForm service={service} series={picked} alreadyAdded={existingIds.has(picked.tvdbId)} onDone={onClose} />
      ) : (
        <div className="pb-2">
          <SearchInput value={term} onChange={setTerm} placeholder="Search TheTVDB" autoFocus />
          <div className="mt-3">
            {debounced.trim().length <= 1 ? (
              <Empty title="Search for a series" description="Type a title to search TheTVDB." />
            ) : results.isLoading ? (
              <Loading text="Searching…" />
            ) : results.error ? (
              <ErrorBox error={results.error} retry={() => results.refetch()} />
            ) : (results.data ?? []).length === 0 ? (
              <Empty title="No results" />
            ) : (
              <List>
                {(results.data ?? []).map((s) => (
                  <Row key={s.tvdbId} onClick={() => setPicked(s)} chevron>
                    <div className="flex items-center gap-3">
                      <Poster src={s.images?.find((i) => i.coverType === "poster")?.remoteUrl} className="w-12" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{s.title}</div>
                        <div className="text-xs text-muted">{[s.year, s.network].filter(Boolean).join(" · ")}</div>
                        {s.overview && <div className="mt-0.5 text-[11px] text-muted line-clamp-2">{s.overview}</div>}
                        {existingIds.has(s.tvdbId) && (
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

function AddForm({ service, series, alreadyAdded, onDone }: { service: Service; series: SonarrSeries; alreadyAdded: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const profiles = useQuery({ queryKey: ["sonarr", service.id, "profiles"], queryFn: () => api.getQualityProfiles(service.id), staleTime: 300_000 });
  const roots = useQuery({ queryKey: ["sonarr", service.id, "rootfolders"], queryFn: () => api.getRootFolders(service.id), staleTime: 300_000 });

  const [profileId, setProfileId] = useState<number | undefined>();
  const [rootPath, setRootPath] = useState<string | undefined>();
  const [monitored, setMonitored] = useState(true);
  const [monitor, setMonitor] = useState<SonarrMonitorOption>("all");
  const [seasonFolder, setSeasonFolder] = useState(true);
  const [search, setSearch] = useStoredBoolean("arrmada:search-on-add:sonarr", true);
  const [busy, setBusy] = useState(false);

  const effectiveProfile = profileId ?? profiles.data?.[0]?.id;
  const effectiveRoot = rootPath ?? roots.data?.[0]?.path;

  if (profiles.isLoading || roots.isLoading) return <Loading />;
  if (profiles.error) return <ErrorBox error={profiles.error} compact />;
  if (roots.error) return <ErrorBox error={roots.error} compact />;

  const submit = async () => {
    if (!series.tvdbId || !effectiveProfile || !effectiveRoot) return;
    setBusy(true);
    const ok = await run(
      () =>
        api.addSeries(service.id, {
          tvdbId: series.tvdbId!,
          title: series.title,
          titleSlug: series.titleSlug,
          images: series.images,
          seasons: (series.seasons ?? []).map((s) => ({ ...s, monitored: monitor !== "none" })),
          year: series.year,
          qualityProfileId: effectiveProfile,
          rootFolderPath: effectiveRoot,
          monitored,
          seasonFolder,
          seriesType: series.seriesType ?? "standard",
          addOptions: { monitor, searchForMissingEpisodes: search, searchForCutoffUnmetEpisodes: false },
        }),
      `${series.title} added`,
    );
    setBusy(false);
    if (ok) {
      qc.invalidateQueries({ queryKey: ["sonarr", service.id, "series"] });
      onDone();
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="flex gap-3">
        <Poster src={series.images?.find((i) => i.coverType === "poster")?.remoteUrl} className="w-20" />
        <div className="min-w-0">
          <div className="font-semibold">{series.title}</div>
          <div className="text-xs text-muted">{[series.year, series.network, series.status].filter(Boolean).join(" · ")}</div>
          {series.overview && <p className="mt-1 text-xs text-muted line-clamp-4">{series.overview}</p>}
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
      <Field label="Monitor">
        <Select value={monitor} onChange={(e) => setMonitor(e.target.value as SonarrMonitorOption)}>
          <option value="all">All episodes</option>
          <option value="future">Future episodes</option>
          <option value="missing">Missing episodes</option>
          <option value="existing">Existing episodes</option>
          <option value="firstSeason">First season</option>
          <option value="latestSeason">Latest season</option>
          <option value="pilot">Pilot only</option>
          <option value="none">None</option>
        </Select>
      </Field>
      <div className="card px-3">
        <Toggle checked={monitored} onChange={setMonitored} label="Monitored" />
        <div className="border-t border-border" />
        <Toggle checked={seasonFolder} onChange={setSeasonFolder} label="Use season folders" />
        <div className="border-t border-border" />
        <Toggle checked={search} onChange={setSearch} label="Start searching right away" description="Sonarr searches for missing monitored episodes as soon as the series is added. Remembered for next time." />
      </div>
      <Button variant="primary" size="lg" color="sonarr" onClick={submit} loading={busy} disabled={alreadyAdded || !effectiveProfile || !effectiveRoot}>
        Add series
      </Button>
    </div>
  );
}
