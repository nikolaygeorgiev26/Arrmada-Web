import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Segmented, Loading, StickyHeader } from "@/components/ui";
import { useInstance, NotConfigured } from "@/components/ServiceSwitch";
import { useServices } from "@/lib/services";
import SonarrView from "@/services/sonarr/SonarrView";
import RadarrView from "@/services/radarr/RadarrView";
import SeerrView from "@/services/seerr/SeerrView";
import type { ServiceKind } from "@/lib/kinds";

const SECTIONS = [
  { value: "tv", label: "TV", kind: "sonarr" as ServiceKind },
  { value: "movies", label: "Movies", kind: "radarr" as ServiceKind },
  { value: "requests", label: "Requests", kind: "seerr" as ServiceKind },
];

export default function LibraryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const services = useServices();
  // Land on Movies; if Radarr isn't set up yet, on Requests (Seerr), then TV.
  const defaultSection = services.has("radarr") ? "movies" : services.has("seerr") ? "requests" : "tv";
  const current = SECTIONS.find((s) => location.pathname.startsWith(`/library/${s.value}`))?.value ?? defaultSection;
  const isDetail = /\/(series|movie|media|request)\/[^/]+/.test(location.pathname);

  return (
    <div className="min-h-full">
      {!isDetail && (
        <StickyHeader className="px-4 pt-2 pb-5 -mb-4">
          <Segmented value={current} onChange={(v) => navigate(`/library/${v}`)} options={SECTIONS.map(({ value, label }) => ({ value, label }))} />
        </StickyHeader>
      )}
      <Routes>
        <Route path="tv/*" element={<Instance kind="sonarr" render={(s) => <SonarrView service={s} basePath="/library/tv" />} />} />
        <Route path="movies/*" element={<Instance kind="radarr" render={(s) => <RadarrView service={s} basePath="/library/movies" />} />} />
        <Route path="requests/*" element={<Instance kind="seerr" render={(s) => <SeerrView service={s} basePath="/library/requests" />} />} />
        <Route path="*" element={services.isLoading ? <Loading /> : <Navigate to={defaultSection} replace />} />
      </Routes>
    </div>
  );
}

export function Instance({ kind, render }: { kind: ServiceKind; render: (s: import("@/lib/kinds").Service, picker: React.ReactNode) => React.ReactNode }) {
  const { service, picker } = useInstance(kind);
  if (!service) return <NotConfigured kind={kind} />;
  return <div key={service.id}>{render(service, picker)}</div>;
}
