import { useState } from "react";
import { Download, RefreshCw, Share, SquarePlus, WifiOff, X, Check, Smartphone, MoreVertical } from "lucide-react";
import { usePWA, useInstallHintDismissed } from "@/lib/pwa";
import { Button, Card, Row, Sheet, cx } from "@/components/ui";

/** Slim bar under the status bar while the device has no network. */
export function OfflineBar() {
  const { online } = usePWA();
  if (online) return null;
  return (
    <div className="shrink-0 z-40 safe-top bg-amber-500/15 text-amber-200 border-b border-amber-400/30 backdrop-blur-xl">
      <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-1.5 text-xs font-medium">
        <WifiOff className="size-3.5" /> You're offline. Showing what was last loaded.
      </div>
    </div>
  );
}

/** Floating pill offering to reload when a new build is waiting. */
export function UpdateBanner() {
  const { updateAvailable, applyUpdate } = usePWA();
  const [hidden, setHidden] = useState(false);
  if (!updateAvailable || hidden) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4" style={{ top: "calc(var(--safe-top) + 8px)" }}>
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-border glass-strong pl-4 pr-1.5 py-1.5 shadow-lg shadow-black/40 animate-fade-up">
        <span className="text-sm">A new version is ready</span>
        <Button size="sm" variant="primary" onClick={applyUpdate}>
          <RefreshCw className="size-3.5" /> Update
        </Button>
        <button aria-label="Later" onClick={() => setHidden(true)} className="grid size-8 place-items-center rounded-full text-muted press">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** Card shown on the dashboard until the app is installed or the hint dismissed. */
export function InstallCard() {
  const pwa = usePWA();
  const [dismissed, dismiss] = useInstallHintDismissed();
  const [showHow, setShowHow] = useState(false);
  if (pwa.installed || dismissed) return null;
  if (!pwa.canPrompt && !pwa.needsManualInstall) return null;

  return (
    <>
      <Card className="relative mb-4 overflow-hidden">
        <button aria-label="Dismiss" onClick={dismiss} className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-muted press">
          <X className="size-4" />
        </button>
        <div className="flex items-center gap-3 p-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
            <Smartphone className="size-6" />
          </div>
          <div className="min-w-0 flex-1 pr-6">
            <div className="font-semibold">Add Arrmada to your home screen</div>
            <div className="text-xs text-muted">Full-screen, its own icon, opens instantly.</div>
          </div>
        </div>
        <div className="flex gap-2 px-4 pb-4">
          {pwa.canPrompt ? (
            <Button variant="primary" size="sm" onClick={() => pwa.promptInstall()}>
              <Download className="size-4" /> Install
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => setShowHow(true)}>
              <SquarePlus className="size-4" /> Show me how
            </Button>
          )}
          <Button size="sm" onClick={dismiss}>
            Not now
          </Button>
        </div>
      </Card>
      <InstallSheet open={showHow} onClose={() => setShowHow(false)} />
    </>
  );
}

/** Step-by-step instructions for browsers without a programmatic install prompt (Safari, Firefox). */
export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { platform } = usePWA();
  const steps =
    platform === "ios"
      ? [
          { icon: <Share className="size-5" />, text: "Tap the Share button at the bottom of Safari." },
          { icon: <SquarePlus className="size-5" />, text: "Scroll down and tap “Add to Home Screen”." },
          { icon: <Check className="size-5" />, text: "Tap Add. Arrmada now launches like a native app." },
        ]
      : platform === "android"
        ? [
            { icon: <MoreVertical className="size-5" />, text: "Open the browser menu (⋮)." },
            { icon: <SquarePlus className="size-5" />, text: "Tap “Add to Home screen” or “Install app”." },
            { icon: <Check className="size-5" />, text: "Confirm. Arrmada appears with the other apps." },
          ]
        : [
            { icon: <Download className="size-5" />, text: "Click the install icon at the right end of the address bar." },
            { icon: <Check className="size-5" />, text: "Confirm. Arrmada opens in its own window." },
          ];

  return (
    <Sheet open={open} onClose={onClose} title="Add to Home Screen">
      <ol className="flex flex-col gap-3">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent">{s.icon}</div>
            <div className="text-sm">
              <span className="mr-1.5 text-muted">{i + 1}.</span>
              {s.text}
            </div>
          </li>
        ))}
      </ol>
      {platform === "ios" && (
        <p className="mt-4 text-[11px] text-muted">Only Safari can add web apps to the Home Screen on iOS. If you opened this link in another app, tap the “open in Safari” button first.</p>
      )}
      <div className="mt-5">
        <Button variant="primary" className="w-full" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Sheet>
  );
}

/** Rows for the Settings → App section. */
export function InstallRows() {
  const pwa = usePWA();
  const [showHow, setShowHow] = useState(false);
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      await pwa.checkForUpdate();
    } finally {
      setTimeout(() => setChecking(false), 600);
    }
  };

  return (
    <>
      <Row>
        <div className="flex items-center justify-between text-sm">
          <span>Home screen app</span>
          <span className={cx("text-xs", pwa.installed ? "text-emerald-400" : "text-muted")}>{pwa.installed ? "Installed" : "Not installed"}</span>
        </div>
      </Row>
      {!pwa.installed && (pwa.canPrompt || pwa.needsManualInstall || pwa.platform !== "desktop") && (
        <Row onClick={pwa.canPrompt ? () => pwa.promptInstall() : () => setShowHow(true)} chevron>
          <div className="flex items-center gap-2 text-sm text-accent">
            <SquarePlus className="size-4" /> {pwa.canPrompt ? "Install Arrmada" : "Add to Home Screen…"}
          </div>
        </Row>
      )}
      <Row>
        <div className="flex items-center justify-between text-sm">
          <span>Offline shell</span>
          <span className="text-xs text-muted">{pwa.offlineReady || pwa.updateAvailable ? "Cached" : window.isSecureContext ? "Preparing…" : "Needs HTTPS"}</span>
        </div>
      </Row>
      <Row onClick={pwa.updateAvailable ? pwa.applyUpdate : check}>
        <div className="flex items-center gap-2 text-sm">
          <RefreshCw className={cx("size-4 text-muted", checking && "animate-spin")} />
          {pwa.updateAvailable ? <span className="text-accent">Update available – tap to reload</span> : <span>Check for updates</span>}
        </div>
      </Row>
      <InstallSheet open={showHow} onClose={() => setShowHow(false)} />
    </>
  );
}
