/**
 * URL scheme guards. Service responses (indexer results from Prowlarr, Plex/arr deep links, Seerr media info)
 * can contain attacker-influenceable URLs. Only http(s) is safe to put in an href or hand to window.open —
 * this blocks javascript:, data:, vbscript: and friends that would otherwise run script in our origin.
 */

export function safeHref(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url.trim(), window.location.origin);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** Open an external URL in a new tab, but only if it is a safe http(s) URL. */
export function openExternal(url: string | null | undefined): void {
  const safe = safeHref(url);
  if (safe) window.open(safe, "_blank", "noopener,noreferrer");
}
