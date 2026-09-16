import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sheet, Button, Field, Select, Toggle, Poster, Spinner, ErrorBox, useAction } from "@/components/ui";
import * as api from "./api";
import type { SeerrMediaType, SeerrSeason } from "./types";

export interface RequestTarget {
  mediaType: SeerrMediaType;
  tmdbId: number;
  title: string;
  year?: string;
  posterUrl?: string;
  /** TV only: the seasons available to request. */
  seasons?: SeerrSeason[];
}

/**
 * Request a movie or series through Seerr with a chosen quality profile (plus root folder / 4K server / language
 * profile when there is a choice, and a season picker for TV). Defaults mirror what Seerr itself would pick.
 */
export function RequestSheet({ open, onClose, serviceId, media, onRequested }: { open: boolean; onClose: () => void; serviceId: string; media: RequestTarget; onRequested?: () => void }) {
  const qc = useQueryClient();
  const run = useAction();
  const isTv = media.mediaType === "tv";
  const kind = isTv ? "sonarr" : "radarr";
  const seasons = media.seasons ?? [];

  const [is4k, setIs4k] = useState(false);
  const [serverId, setServerId] = useState<number | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [rootFolder, setRootFolder] = useState<string | null>(null);
  const [languageId, setLanguageId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(seasons.map((s) => s.seasonNumber)));
  const [busy, setBusy] = useState(false);

  const servers = useQuery({
    queryKey: ["seerr", serviceId, "servers", kind],
    queryFn: () => api.getServers(serviceId, kind),
    enabled: open,
    staleTime: 30 * 60_000,
  });
  const list = servers.data ?? [];
  const has4k = list.some((s) => s.is4k);
  const candidates = useMemo(() => list.filter((s) => s.is4k === is4k), [list, is4k]);
  const server = candidates.find((s) => s.id === serverId) ?? candidates.find((s) => s.isDefault) ?? candidates[0];

  const details = useQuery({
    queryKey: ["seerr", serviceId, "server", kind, server?.id],
    queryFn: () => api.getServer(serviceId, kind, server!.id),
    enabled: open && !!server,
    staleTime: 30 * 60_000,
  });

  // Reset the picks to the server's defaults whenever the server changes (or the sheet opens).
  useEffect(() => {
    if (!server) return;
    setProfileId(server.activeProfileId ?? null);
    setRootFolder(server.activeDirectory ?? null);
    setLanguageId(server.activeLanguageProfileId ?? null);
  }, [server?.id, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const profiles = details.data?.profiles ?? [];
  const folders = details.data?.rootFolders ?? [];
  const languages = details.data?.languageProfiles ?? [];
  const effectiveProfile = profiles.find((p) => p.id === profileId)?.id ?? profiles[0]?.id;
  const effectiveFolder = folders.find((f) => f.path === rootFolder)?.path ?? folders[0]?.path;
  const effectiveLanguage = languages.find((l) => l.id === languageId)?.id ?? languages[0]?.id;

  const toggleSeason = (n: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  const submit = async () => {
    setBusy(true);
    const ok = await run(
      () =>
        api.createRequest(serviceId, {
          mediaType: media.mediaType,
          mediaId: media.tmdbId,
          seasons: isTv ? [...selected].sort((a, b) => a - b) : undefined,
          is4k,
          serverId: server?.id,
          profileId: effectiveProfile,
          rootFolder: effectiveFolder,
          languageProfileId: isTv ? effectiveLanguage : undefined,
        }),
      `Requested ${media.title}`,
    );
    setBusy(false);
    if (ok) {
      qc.invalidateQueries({ queryKey: ["seerr", serviceId] });
      onRequested?.();
      onClose();
    }
  };

  const loading = servers.isLoading || (!!server && details.isLoading);
  const error = servers.error ?? details.error;
  const serverLabel = isTv ? "Sonarr" : "Radarr";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isTv ? "Request series" : "Request movie"}
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button className="flex-1" variant="primary" color="seerr" loading={busy} disabled={loading || !!error || !server || (isTv && selected.size === 0)} onClick={submit}>
            Request{isTv && selected.size ? ` ${selected.size} season${selected.size === 1 ? "" : "s"}` : ""}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center gap-3">
          <Poster src={media.posterUrl} className="w-14" />
          <div className="min-w-0">
            <div className="font-semibold leading-tight">{media.title}</div>
            {media.year && <div className="text-sm text-muted">{media.year}</div>}
          </div>
        </div>

        {isTv && seasons.length > 0 && (
          <div className="card divide-y divide-border overflow-hidden">
            <button type="button" className="flex w-full items-center justify-between px-3 py-2.5 text-sm" onClick={() => setSelected(selected.size === seasons.length ? new Set() : new Set(seasons.map((s) => s.seasonNumber)))}>
              <span className="font-medium">All seasons</span>
              <span className="text-xs text-accent">{selected.size === seasons.length ? "Clear" : "Select all"}</span>
            </button>
            {seasons.map((s) => (
              <label key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <input type="checkbox" className="size-4 accent-[var(--color-seerr)]" checked={selected.has(s.seasonNumber)} onChange={() => toggleSeason(s.seasonNumber)} />
                <span className="flex-1">{s.name || `Season ${s.seasonNumber}`}</span>
                <span className="text-xs text-muted">{s.episodeCount ? `${s.episodeCount} ep` : ""}</span>
              </label>
            ))}
          </div>
        )}

        {error ? (
          <ErrorBox error={error} compact />
        ) : loading ? (
          <div className="flex justify-center py-4">
            <Spinner />
          </div>
        ) : !server ? (
          <div className="text-sm text-muted">
            Seerr has no {is4k ? "4K " : ""}
            {serverLabel} server configured.
          </div>
        ) : (
          <>
            {candidates.length > 1 && (
              <Field label={`${serverLabel} server`}>
                <Select value={server.id} onChange={(e) => setServerId(Number(e.target.value))}>
                  {candidates.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.isDefault ? " (default)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Quality profile" hint={server.activeProfileName ? `Seerr default: ${server.activeProfileName}` : undefined}>
              <Select value={effectiveProfile ?? ""} onChange={(e) => setProfileId(Number(e.target.value))}>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name.trim()}
                    {p.id === server.activeProfileId ? " (default)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            {folders.length > 1 && (
              <Field label="Root folder">
                <Select value={effectiveFolder ?? ""} onChange={(e) => setRootFolder(e.target.value)}>
                  {folders.map((f) => (
                    <option key={f.id} value={f.path}>
                      {f.path}
                      {f.path === server.activeDirectory ? " (default)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {isTv && languages.length > 1 && (
              <Field label="Language profile">
                <Select value={effectiveLanguage ?? ""} onChange={(e) => setLanguageId(Number(e.target.value))}>
                  {languages.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                      {l.id === server.activeLanguageProfileId ? " (default)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {has4k && (
              <div className="card px-3">
                <Toggle checked={is4k} onChange={setIs4k} label="Request in 4K" description={`Uses the 4K ${serverLabel} server configured in Seerr`} />
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
