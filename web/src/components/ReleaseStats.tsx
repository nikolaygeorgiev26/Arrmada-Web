/**
 * Shared bits for indexer release rows (the Radarr / Sonarr interactive search and Prowlarr search):
 * a fixed four-column stats grid so size, peers, age and indexer sit in the same spot on every row,
 * and a signed custom-format score chip.
 */
import type { ReactNode } from "react";
import { Clock, HardDrive, Newspaper, Radar } from "lucide-react";
import { bytes, releaseAge } from "@/lib/format";
import { cx } from "@/components/ui";

/** Column template shared by every row, so cells line up vertically down the list. Numeric columns are fixed, the indexer takes the rest. */
const GRID = "grid grid-cols-[4.25rem_4.75rem_3rem_minmax(0,1fr)] items-center gap-x-1.5";

function Cell({ icon, label, children, className }: { icon?: ReactNode; label: string; children: ReactNode; className?: string }) {
  return (
    <span title={label} aria-label={label} className={cx("flex min-w-0 items-center gap-1 whitespace-nowrap", className)}>
      {icon && <span className="shrink-0 text-muted/70 [&>svg]:size-3">{icon}</span>}
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

export function ReleaseStats({
  release,
  className,
}: {
  release: {
    size?: number;
    protocol?: string;
    seeders?: number | null;
    leechers?: number | null;
    age?: number;
    ageHours?: number;
    ageMinutes?: number;
    indexer?: string;
  };
  className?: string;
}) {
  const r = release;
  const seeders = r.seeders ?? 0;
  return (
    <div className={cx(GRID, "text-[11px] tabular-nums text-muted", className)}>
      <Cell icon={<HardDrive />} label="Size" className="font-medium text-text/85">
        {r.size ? bytes(r.size) : "—"}
      </Cell>
      {r.protocol === "usenet" ? (
        <Cell icon={<Newspaper />} label="Usenet" className="text-nzbget">
          Usenet
        </Cell>
      ) : (
        <Cell label="Seeders / leechers">
          <span className={cx("font-medium", seeders > 0 ? "text-green-400" : "text-red-400")}>↑{seeders}</span>
          {typeof r.leechers === "number" && <span className="ml-1">↓{r.leechers}</span>}
        </Cell>
      )}
      <Cell icon={<Clock />} label="Age">
        {releaseAge(r)}
      </Cell>
      <Cell icon={<Radar />} label="Indexer" className="text-text/75">
        {r.indexer || "—"}
      </Cell>
    </div>
  );
}

/** Custom-format score as a signed chip: green when positive, red when negative, muted at zero. */
export function ScoreChip({ score }: { score?: number }) {
  if (typeof score !== "number") return null;
  const tone = score > 0 ? "text-green-400 bg-green-400/12" : score < 0 ? "text-red-400 bg-red-400/12" : "text-muted bg-white/5";
  return (
    <span title="Custom format score" className={cx("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 tabular-nums", tone)}>
      <span className="text-[9px] font-bold uppercase tracking-wide opacity-70">Score</span>
      {score > 0 ? `+${score}` : score}
    </span>
  );
}
