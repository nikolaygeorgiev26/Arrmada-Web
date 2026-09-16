import { useEffect, useRef } from "react";
import { Routes, Route, Navigate, NavLink, useLocation, matchPath } from "react-router-dom";
import { Home, LibraryBig, ArrowDownCircle, Server, Settings as SettingsIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { usePWA } from "@/lib/pwa";
import { OfflineBar, UpdateBanner } from "@/components/pwa";
import { Loading, Button, cx } from "@/components/ui";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import DashboardPage from "@/pages/DashboardPage";
import LibraryPage from "@/pages/LibraryPage";
import DownloadsPage from "@/pages/DownloadsPage";
import ServicesPage from "@/pages/ServicesPage";
import SettingsPage from "@/pages/SettingsPage";
import CalendarPage from "@/pages/CalendarPage";

const TABS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/library", label: "Library", icon: LibraryBig },
  { to: "/downloads", label: "Downloads", icon: ArrowDownCircle },
  { to: "/services", label: "Services", icon: Server },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export default function App() {
  const auth = useAuth();
  const pwa = usePWA();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // The document never scrolls (see index.css); <main> is the scroll container. Jump to the top when
  // switching top-level tabs so a new tab never opens half-way down.
  const tab = location.pathname.split("/")[1] ?? "";
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  if (auth.isLoading) return <Loading text="Connecting…" />;
  if (auth.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="font-semibold">{pwa.online ? "Can't reach the Arrmada server" : "You're offline"}</div>
        <div className="text-sm text-muted">{pwa.online ? "Is the container running?" : "Connect to your network (or Tailscale) and try again."}</div>
        <Button size="sm" onClick={() => auth.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  if (auth.data?.needsSetup) return <RegisterPage />;
  if (auth.data?.required && !auth.data.authenticated) return <LoginPage />;

  // Detail pages hide the tab bar to give content the full screen.
  const hideTabs = /\/(series|movie|item|torrent|nzb|media|collection|section|request|release)\/[^/]+/.test(location.pathname);
  const activeTab = TABS.findIndex((t) => matchPath({ path: t.to, end: t.end ?? false }, location.pathname));

  return (
    <div className="flex h-full flex-col">
      <OfflineBar />
      <UpdateBanner />
      <main ref={mainRef} className={cx("app-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain", hideTabs ? "safe-bottom" : "pb-[var(--tabbar-clearance)]")}>
        <div className="mx-auto w-full max-w-xl min-h-full">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/library/*" element={<LibraryPage />} />
            <Route path="/downloads/*" element={<DownloadsPage />} />
            <Route path="/services/*" element={<ServicesPage />} />
            {/* Old bookmarks / home-screen icons. */}
            <Route path="/tools/*" element={<Navigate to="/services" replace />} />
            <Route path="/settings/*" element={<SettingsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
      {/* Content blurs out before the view's bottom edge while the ambient background (painted on html, which
          also extends below the view on the short-layout iOS builds, see lib/viewport.ts) stays visible. */}
      <div aria-hidden className={cx("tab-fade pointer-events-none absolute inset-x-0 bottom-0 z-20", hideTabs && "tab-fade-short")} />
      {!hideTabs && (
        <nav className="tabbar pointer-events-none absolute inset-x-0 bottom-0 z-30 px-3">
          <div className="tab-island pointer-events-auto relative mx-auto flex h-[62px] max-w-md items-stretch rounded-full p-1.5">
            {/* Sliding highlight behind the active tab. */}
            {activeTab >= 0 && (
              <div
                aria-hidden
                className="tab-island-pill absolute inset-y-1.5 rounded-full"
                style={{ width: `calc((100% - 12px) / ${TABS.length})`, left: `calc(6px + (100% - 12px) / ${TABS.length} * ${activeTab})` }}
              />
            )}
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cx(
                    "relative flex flex-1 flex-col items-center justify-center gap-1 rounded-full text-[11px] font-semibold leading-none press transition-colors duration-200",
                    isActive ? "tab-active" : "text-text/85",
                  )
                }
              >
                <t.icon className="size-6" strokeWidth={2} />
                {t.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
