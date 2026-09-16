import { Clapperboard, MonitorPlay, Disc3 } from "lucide-react";
import { Badge, Row, Poster, Chips, cx } from "@/components/ui";
import { dayHeader } from "@/lib/format";
import type { MovieRelease, ReleaseDay, ReleaseKind } from "@/lib/releases";

export const RELEASE_KIND_META: Record<ReleaseKind, { label: string; short: string; color: string; icon: typeof Clapperboard }> = {
  cinema: { label: "In cinemas", short: "Cinema", color: "radarr", icon: Clapperboard },
  digital: { label: "Digital release", short: "Digital", color: "accent", icon: MonitorPlay },
  physical: { label: "Physical release", short: "Physical", color: "nzbget", icon: Disc3 },
};

export function ReleaseKindBadge({ kind, long }: { kind: ReleaseKind; long?: boolean }) {
  const meta = RELEASE_KIND_META[kind];
  return (
    <Badge color={meta.color} className="gap-1">
      <meta.icon className="size-3" /> {long ? meta.label : meta.short}
    </Badge>
  );
}

export function ReleaseRow({ release, onClick }: { release: MovieRelease; onClick?: () => void }) {
  return (
    <Row onClick={onClick} chevron={!!onClick}>
      <div className="flex items-center gap-3">
        <Poster src={release.posterUrl} className="w-10" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-medium truncate">{release.title}</span>
            {release.year && <span className="text-xs text-muted shrink-0">{release.year}</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <ReleaseKindBadge kind={release.kind} long />
            {release.status && <Badge color={release.status.color}>{release.status.label}</Badge>}
          </div>
        </div>
      </div>
    </Row>
  );
}

/** Releases grouped under day headers; meant to sit inside a Card with px-3. */
export function ReleaseDayList({ days, onOpen }: { days: ReleaseDay[]; onOpen: (r: MovieRelease) => void }) {
  return (
    <>
      {days.map((d, i) => (
        <div key={d.day.toISOString()} className={cx(i > 0 && "border-t border-border")}>
          <div className="pt-2 pb-1 text-xs font-semibold text-muted">{dayHeader(d.day)}</div>
          <div className="divide-y divide-border -mx-3">
            {d.items.map((r) => (
              <div key={r.key} className="px-3">
                <ReleaseRow release={r} onClick={() => onOpen(r)} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export type ReleaseFilter = "all" | ReleaseKind;

export function ReleaseKindFilter({ value, onChange }: { value: ReleaseFilter; onChange: (v: ReleaseFilter) => void }) {
  return (
    <Chips<ReleaseFilter>
      value={value}
      onChange={onChange}
      options={[
        { value: "all", label: "All" },
        { value: "cinema", label: <span className="flex items-center gap-1"><Clapperboard className="size-3.5" /> Cinema</span> },
        { value: "digital", label: <span className="flex items-center gap-1"><MonitorPlay className="size-3.5" /> Digital</span> },
        { value: "physical", label: <span className="flex items-center gap-1"><Disc3 className="size-3.5" /> Physical</span> },
      ]}
    />
  );
}
