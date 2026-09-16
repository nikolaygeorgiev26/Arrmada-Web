import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, RefreshCw } from "lucide-react";
import { Page, Card, Spinner, ErrorBox, Empty, Segmented, cx } from "@/components/ui";
import { useMovieReleases, groupByDay } from "@/lib/releases";
import { startOfDay, addDays } from "@/lib/format";
import { ReleaseDayList, ReleaseKindFilter, type ReleaseFilter } from "@/components/ReleaseCalendar";

type Span = "30" | "90" | "365";

export default function CalendarPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<ReleaseFilter>("all");
  const [span, setSpan] = useState<Span>("90");
  const today = useMemo(() => startOfDay(new Date()), []);
  const start = useMemo(() => addDays(today, -7), [today]);
  const end = useMemo(() => addDays(today, Number(span)), [today, span]);
  const { releases, loading, error, refetch, hasSource } = useMovieReleases(start, end);

  const days = useMemo(() => {
    const list = filter === "all" ? releases : releases.filter((r) => r.kind === filter);
    return groupByDay(list);
  }, [releases, filter]);
  const upcomingCount = releases.filter((r) => r.date >= today).length;

  return (
    <Page
      title="Movie Calendar"
      subtitle={hasSource ? `${upcomingCount} upcoming release${upcomingCount === 1 ? "" : "s"}` : undefined}
      right={
        <button type="button" onClick={refetch} aria-label="Refresh" className="flex size-9 items-center justify-center rounded-full bg-surface-2 press">
          <RefreshCw className={cx("size-4", loading && "animate-spin")} />
        </button>
      }
    >
      {!hasSource ? (
        <Empty icon={<CalendarDays />} title="No movie source" description="Add Radarr or Seerr in Settings to see upcoming releases." />
      ) : (
        <>
          <div className="flex flex-col gap-2 mb-3">
            <ReleaseKindFilter value={filter} onChange={setFilter} />
            <Segmented<Span>
              value={span}
              onChange={setSpan}
              options={[
                { value: "30", label: "30 days" },
                { value: "90", label: "3 months" },
                { value: "365", label: "Year" },
              ]}
            />
          </div>
          <Card className="px-3 py-1">
            {loading && days.length === 0 ? (
              <div className="flex justify-center py-8"><Spinner /></div>
            ) : error ? (
              <ErrorBox error={error} compact />
            ) : days.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted">No {filter === "all" ? "" : `${filter} `}releases in this period</div>
            ) : (
              <ReleaseDayList days={days} onOpen={(r) => navigate(r.to)} />
            )}
          </Card>
          <p className="mt-2 px-1 text-[11px] text-muted">
            Dates come from Radarr and, for movies requested in Seerr, from TMDB for your region. Digital and physical dates are often announced only a few weeks ahead.
          </p>
        </>
      )}
    </Page>
  );
}
