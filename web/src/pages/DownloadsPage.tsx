import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Segmented, StickyHeader } from "@/components/ui";
import { Instance } from "./LibraryPage";
import QBittorrentView from "@/services/qbittorrent/QBittorrentView";
import NZBGetView from "@/services/nzbget/NZBGetView";

export default function DownloadsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const current = location.pathname.startsWith("/downloads/usenet") ? "usenet" : "torrents";
  const isDetail = /\/(torrent|nzb)\/[^/]+/.test(location.pathname);

  return (
    <div className="min-h-full">
      {!isDetail && (
        <StickyHeader className="px-4 pt-2 pb-5 -mb-4">
          <Segmented
            value={current}
            onChange={(v) => navigate(`/downloads/${v}`)}
            options={[
              { value: "torrents", label: "Torrents" },
              { value: "usenet", label: "Usenet" },
            ]}
          />
        </StickyHeader>
      )}
      <Routes>
        <Route path="torrents/*" element={<Instance kind="qbittorrent" render={(s) => <QBittorrentView service={s} basePath="/downloads/torrents" />} />} />
        <Route path="usenet/*" element={<Instance kind="nzbget" render={(s) => <NZBGetView service={s} basePath="/downloads/usenet" />} />} />
        <Route path="*" element={<Navigate to="torrents" replace />} />
      </Routes>
    </div>
  );
}
