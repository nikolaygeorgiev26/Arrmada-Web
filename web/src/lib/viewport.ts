/**
 * iOS home-screen web apps with a translucent status bar (seen on iOS 18.7 / Safari 26.x) can end up in a web view
 * that is shorter than the screen by the status-bar height: it starts under the status bar but stops short of the
 * bottom, leaving a band above the home indicator that no fixed element can reach. Inside that view `safe-area-inset-bottom` still
 * reports 34px even though the view's bottom edge is nowhere near the home indicator, so the tab bar wastes 34px.
 *
 * We detect the shortfall and zero the bottom inset in that case (`--safe-bottom`), so the bar sits flush with the
 * view's real bottom. Fixed elements cannot reach the band (tried extending #root below the layout viewport on
 * 2026-09-10), but the canvas background can: index.css paints the ambient gradient on `html` and gives it
 * `min-height: 100% + --viewport-fix`, so the taller document's background fills the band with the same blooms.
 */
function safeAreaTop(): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px)";
  document.body.appendChild(probe);
  const v = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return v;
}

function isStandalone(): boolean {
  return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function computeViewportFix(): number {
  if (!isStandalone()) return 0;
  const top = safeAreaTop();
  if (top <= 0) return 0; // opaque status bar: the view really does start below it
  const portrait = innerHeight >= innerWidth;
  const screenH = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  const shortfall = screenH - innerHeight;
  // Only trust a shortfall that matches the status bar (± a few px); anything else is something we don't understand.
  return shortfall > 0 && Math.abs(shortfall - top) <= 4 ? shortfall : 0;
}

let current = -1;
function apply() {
  const fix = computeViewportFix();
  if (fix === current) return;
  current = fix;
  const root = document.documentElement.style;
  root.setProperty("--viewport-fix", `${fix}px`);
  if (fix > 0) root.setProperty("--safe-bottom", "0px");
  else root.removeProperty("--safe-bottom");
}

export function installViewportFix() {
  apply();
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", () => setTimeout(apply, 50));
  // iOS occasionally corrects the viewport a moment after launch; re-check briefly.
  setTimeout(apply, 300);
  setTimeout(apply, 1500);
}
