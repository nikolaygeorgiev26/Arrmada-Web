import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

/** Chrome / Edge / Samsung Internet fire this before showing their own install UI. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type Platform = "ios" | "android" | "desktop";

export interface PWAState {
  /** Running from the home screen / as an installed app. */
  installed: boolean;
  /** The browser offered a native install prompt we can trigger (Chromium only). */
  canPrompt: boolean;
  /** Where we are; decides which install instructions to show. */
  platform: Platform;
  /** Safari on iOS / iPadOS: install is manual via Share → Add to Home Screen. */
  needsManualInstall: boolean;
  /** Service worker is active (only on HTTPS or localhost). */
  offlineReady: boolean;
  /** A newer build is downloaded and waiting. */
  updateAvailable: boolean;
  online: boolean;
  /** Trigger the native install prompt. Resolves true if the user accepted. */
  promptInstall(): Promise<boolean>;
  /** Activate the waiting service worker and reload. */
  applyUpdate(): void;
  /** Ask the service worker to check for a new version now. */
  checkForUpdate(): Promise<void>;
}

const PWAContext = createContext<PWAState | null>(null);

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac but has touch.
  const iOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
  if (iOS) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function PWAProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState(isStandalone);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  // `offlineReady` from useRegisterSW only fires on the very first install; on later launches ask the browser.
  const [swActive, setSwActive] = useState(false);
  const platform = useMemo(detectPlatform, []);

  const {
    offlineReady: [offlineReady],
    needRefresh: [updateAvailable],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      setRegistration(reg);
      // Look for a new build every hour while the app stays open, and whenever it comes back to the foreground.
      const check = () => reg.update().catch(() => {});
      const timer = setInterval(check, 60 * 60 * 1000);
      const onVisible = () => document.visibilityState === "visible" && check();
      document.addEventListener("visibilitychange", onVisible);
      return () => {
        clearInterval(timer);
        document.removeEventListener("visibilitychange", onVisible);
      };
    },
  });

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.ready.then(() => setSwActive(true)).catch(() => {});
  }, []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const mq = window.matchMedia("(display-mode: standalone)");
    const onDisplayMode = () => setInstalled(isStandalone());

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    mq.addEventListener("change", onDisplayMode);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      mq.removeEventListener("change", onDisplayMode);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    return outcome === "accepted";
  }, [deferred]);

  const applyUpdate = useCallback(() => {
    void updateServiceWorker(true);
  }, [updateServiceWorker]);

  const checkForUpdate = useCallback(async () => {
    await registration?.update();
  }, [registration]);

  const value = useMemo<PWAState>(
    () => ({
      installed,
      canPrompt: !!deferred && !installed,
      platform,
      needsManualInstall: platform === "ios" && !installed,
      offlineReady: offlineReady || swActive,
      updateAvailable,
      online,
      promptInstall,
      applyUpdate,
      checkForUpdate,
    }),
    [installed, deferred, platform, offlineReady, swActive, updateAvailable, online, promptInstall, applyUpdate, checkForUpdate],
  );

  return <PWAContext.Provider value={value}>{children}</PWAContext.Provider>;
}

export function usePWA(): PWAState {
  const ctx = useContext(PWAContext);
  if (!ctx) throw new Error("usePWA must be used inside <PWAProvider>");
  return ctx;
}

const DISMISS_KEY = "arrmada:install-dismissed";

/** Remembers that the user closed the install hint, so we don't nag on every launch. */
export function useInstallHintDismissed(): [boolean, () => void] {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* private mode */
    }
  }, []);
  return [dismissed, dismiss];
}
