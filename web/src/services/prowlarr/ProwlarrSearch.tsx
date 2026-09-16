import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, Download, ExternalLink, Copy, Magnet } from "lucide-react";
import type { Service } from "@/lib/kinds";
import { bytes, shortDateTime } from "@/lib/format";
import { Badge, Button, Chips, DetailRow, Empty, ErrorBox, IconButton, List, Loading, Row, SearchInput, Select, Sheet, Toggle, cx, useAction, useToast } from "@/components/ui";
import { safeHref } from "@/lib/url";
import * as api from "./api";
import { CATEGORY_PRESETS, releaseAge, type ProwlarrRelease } from "./types";

type Sort = "seeders" | "size" | "age" | "title";

export function ProwlarrReleaseRow({ release, onClick }: { release: ProwlarrRelease; onClick?: () => void }) {
  const cat = release.categories?.[0]?.name;
  return (
    <Row onClick={onClick} chevron={!!onClick}>
      <div className="text-sm font-medium leading-5 line-clamp-2 break-words">{release.title}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="font-medium text-text/80">{release.indexer}</span>
        <span>{bytes(release.size)}</span>
        <span>{releaseAge(release)}</span>
        {release.protocol === "usenet" ? (
          <Badge color="nzbget">usenet</Badge>
        ) : (
          <span className={cx((release.seeders ?? 0) > 0 ? "text-green-400" : "text-red-400")}>
            ↑{release.seeders ?? 0} ↓{release.leechers ?? 0}
          </span>
        )}
        {cat && <Badge>{cat}</Badge>}
      </div>
    </Row>
  );
}

export function ProwlarrSearchTab({ service }: { service: Service }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [preset, setPreset] = useState("all");
  const [sort, setSort] = useState<Sort>("seeders");
  const [selectedIndexers, setSelectedIndexers] = useState<number[] | null>(null); // null = all
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<ProwlarrRelease | null>(null);

  const indexers = useQuery({ queryKey: ["prowlarr", service.id, "indexers"], queryFn: () => api.getIndexers(service.id) });
  const enabledIndexers = useMemo(() => (indexers.data ?? []).filter((i) => i.enable), [indexers.data]);
  const categories = CATEGORY_PRESETS.find((p) => p.value === preset)?.ids ?? [];

  const results = useQuery({
    queryKey: ["prowlarr", service.id, "search", query, preset, selectedIndexers],
    queryFn: () => api.search(service.id, { query, categories, indexerIds: selectedIndexers ?? undefined }),
    enabled: query.trim().length > 0,
    staleTime: 5 * 60_000,
  });

  const sorted = useMemo(() => {
    const list = (results.data ?? []).slice();
    switch (sort) {
      case "seeders":
        return list.sort((a, b) => (b.seeders ?? -1) - (a.seeders ?? -1));
      case "size":
        return list.sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
      case "age":
        return list.sort((a, b) => (a.ageMinutes ?? (a.age ?? 0) * 1440) - (b.ageMinutes ?? (b.age ?? 0) * 1440));
      case "title":
        return list.sort((a, b) => a.title.localeCompare(b.title));
    }
  }, [results.data, sort]);

  const indexerLabel = selectedIndexers === null ? "All indexers" : `${selectedIndexers.length} indexer${selectedIndexers.length === 1 ? "" : "s"}`;

  return (
    <>
      <div className="mt-3 flex gap-2">
        <div className="flex-1">
          <SearchInput value={text} onChange={setText} placeholder="Search releases" onSubmit={() => setQuery(text.trim())} />
        </div>
        <IconButton label="Indexers" onClick={() => setPickerOpen(true)} active={selectedIndexers !== null}>
          <SlidersHorizontal className="size-4" />
        </IconButton>
      </div>
      <Chips value={preset} onChange={setPreset} options={CATEGORY_PRESETS.map((p) => ({ value: p.value, label: p.label }))} />
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span>
          {indexerLabel}
          {results.data ? ` · ${results.data.length} results` : ""}
        </span>
        <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="!h-8 !w-auto text-xs px-2">
          <option value="seeders">Seeders</option>
          <option value="size">Size</option>
          <option value="age">Age</option>
          <option value="title">Title</option>
        </Select>
      </div>

      {!query ? (
        <Empty icon={<Search />} title="Search your indexers" description="Type a query and press enter." />
      ) : results.isLoading ? (
        <Loading text="Searching…" />
      ) : results.isError ? (
        <ErrorBox error={results.error} retry={() => results.refetch()} />
      ) : sorted.length === 0 ? (
        <Empty icon={<Search />} title="No results" description={`Nothing found for “${query}”.`} />
      ) : (
        <List className="mt-2">
          {sorted.map((r) => (
            <ProwlarrReleaseRow key={`${r.indexerId}-${r.guid}`} release={r} onClick={() => setSelected(r)} />
          ))}
        </List>
      )}

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="Indexers">
        <div className="flex gap-2 mb-2">
          <Button size="sm" onClick={() => setSelectedIndexers(null)}>
            All
          </Button>
          <Button size="sm" onClick={() => setSelectedIndexers([])}>
            None
          </Button>
        </div>
        <div className="card px-3 divide-y divide-border">
          {enabledIndexers.map((i) => {
            const checked = selectedIndexers === null || selectedIndexers.includes(i.id);
            return (
              <Toggle
                key={i.id}
                checked={checked}
                label={i.name}
                description={i.protocol}
                onChange={(v) => {
                  const base = selectedIndexers === null ? enabledIndexers.map((x) => x.id) : selectedIndexers;
                  const next = v ? [...new Set([...base, i.id])] : base.filter((id) => id !== i.id);
                  setSelectedIndexers(next.length === enabledIndexers.length ? null : next);
                }}
              />
            );
          })}
          {enabledIndexers.length === 0 && <div className="py-3 text-sm text-muted">No enabled indexers</div>}
        </div>
      </Sheet>

      <ReleaseSheet service={service} release={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function ReleaseSheet({ service, release, onClose }: { service: Service; release: ProwlarrRelease | null; onClose: () => void }) {
  const run = useAction();
  const { push } = useToast();
  const [grabbing, setGrabbing] = useState(false);
  if (!release) return null;
  const link = release.magnetUrl ?? release.downloadUrl;
  return (
    <Sheet
      open
      onClose={onClose}
      title="Release"
      footer={
        <>
          {safeHref(release.infoUrl) && (
            <a href={safeHref(release.infoUrl)} target="_blank" rel="noreferrer" className="flex-1">
              <Button className="w-full">
                <ExternalLink className="size-4" /> Info
              </Button>
            </a>
          )}
          <Button
            className="flex-1"
            variant="primary"
            color="prowlarr"
            loading={grabbing}
            onClick={async () => {
              setGrabbing(true);
              const ok = await run(() => api.grab(service.id, release), "Sent to download client");
              setGrabbing(false);
              if (ok) onClose();
            }}
          >
            <Download className="size-4" /> Grab
          </Button>
        </>
      }
    >
      <div className="text-sm font-medium break-words">{release.title}</div>
      <div className="mt-3 card">
        <DetailRow label="Indexer" value={release.indexer} />
        <DetailRow label="Size" value={bytes(release.size)} />
        <DetailRow label="Age" value={releaseAge(release)} />
        <DetailRow label="Published" value={shortDateTime(release.publishDate)} />
        <DetailRow label="Protocol" value={release.protocol} />
        {release.protocol !== "usenet" && <DetailRow label="Seeders / leechers" value={`${release.seeders ?? 0} / ${release.leechers ?? 0}`} />}
        {typeof release.grabs === "number" && <DetailRow label="Grabs" value={release.grabs} />}
        <DetailRow label="Categories" value={(release.categories ?? []).map((c) => c.name ?? c.id).join(", ") || "—"} />
        {release.indexerFlags?.length ? <DetailRow label="Flags" value={release.indexerFlags.join(", ")} /> : null}
        {release.infoHash && <DetailRow label="Info hash" value={<span className="font-mono text-xs">{release.infoHash}</span>} />}
      </div>
      {link && (
        <Button
          className="mt-3 w-full"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              push("Link copied", "success");
            } catch {
              push("Couldn't access the clipboard", "error");
            }
          }}
        >
          {release.magnetUrl ? <Magnet className="size-4" /> : <Copy className="size-4" />} Copy {release.magnetUrl ? "magnet" : "download"} link
        </Button>
      )}
    </Sheet>
  );
}
