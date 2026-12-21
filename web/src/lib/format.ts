const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"];

export function bytes(n?: number | null): string {
  if (n === undefined || n === null || !Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${Math.round(n)} B`;
  let i = 0;
  let v = n;
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v)} ${UNITS[i]}`;
}

export function speed(bytesPerSec?: number | null): string {
  if (!bytesPerSec) return "0 B/s";
  return `${bytes(bytesPerSec)}/s`;
}

export function percent(fraction?: number | null, digits = 1): string {
  if (fraction === undefined || fraction === null || !Number.isFinite(fraction)) return "—";
  return `${(Math.max(0, Math.min(1, fraction)) * 100).toFixed(digits)}%`;
}

/** Seconds → "1h 23m" */
export function duration(seconds?: number | null): string {
  if (seconds === undefined || seconds === null || !Number.isFinite(seconds) || seconds < 0 || seconds >= 8_640_000) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Milliseconds → "1h 23m" */
export function durationMs(ms?: number | null): string {
  return ms === undefined || ms === null ? "—" : duration(ms / 1000);
}

/** Minutes → "1h 45m" */
export function minutes(min?: number | null): string {
  if (!min || min <= 0) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Sonarr-style "1.02:03:04" or "00:12:34" → seconds */
export function timespanSeconds(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  let days = 0;
  let rest = raw;
  const dot = raw.indexOf(".");
  if (dot > 0 && /^\d+$/.test(raw.slice(0, dot))) {
    days = Number(raw.slice(0, dot));
    rest = raw.slice(dot + 1);
  }
  const parts = rest.split(":").map(Number);
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) return undefined;
  return days * 86400 + parts[0] * 3600 + parts[1] * 60 + Math.floor(parts[2]);
}

export function toDate(value?: string | number | null): Date | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number") return new Date(value > 1e12 ? value : value * 1000);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto", style: "narrow" });

export function relative(value?: string | number | Date | null): string {
  const d = value instanceof Date ? value : toDate(value);
  if (!d) return "—";
  const diff = (d.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
  return rtf.format(Math.round(diff / (86400 * 365)), "year");
}

export function shortDate(value?: string | number | Date | null): string {
  const d = value instanceof Date ? value : toDate(value);
  if (!d) return "—";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function shortDateTime(value?: string | number | Date | null): string {
  const d = value instanceof Date ? value : toDate(value);
  if (!d) return "—";
  return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function time(value?: string | number | Date | null): string {
  const d = value instanceof Date ? value : toDate(value);
  if (!d) return "—";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export function dayHeader(d: Date): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
}

export function year(value?: string | number | null): string {
  const d = toDate(value);
  return d ? String(d.getFullYear()) : "";
}

/** ISO date (yyyy-mm-dd) in local time, for calendar queries. */
export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

export function pluralize(n: number, word: string, plural = word + "s"): string {
  return `${n} ${n === 1 ? word : plural}`;
}

/** "Moana.2026.2160p.WEB-DL.DDP5.1.H.265-GRP.mkv" → "Moana 2026 2160p WEB-DL DDP5.1 H.265-GRP" for list rows. */
export function releaseName(raw?: string | null): string {
  if (!raw) return "";
  return (
    raw
      .replace(/\.(mkv|mp4|avi|m4v|ts|iso|nzb|torrent|rar|zip|srt)$/i, "")
      .replace(/[._]/g, " ")
      // Restore the dots that are part of a token: audio channels (5.1, 7.1, 2.0) and video codecs (H.264, H.265).
      .replace(/(?<!\d)(\d) (\d)(?!\d)/g, "$1.$2")
      .replace(/\b([Hh]) (26[45])\b/g, "$1.$2")
      .replace(/\s{2,}/g, " ")
      .trim()
  );
}

/** Compact age of an indexer release ("45m", "12h", "30d") from the *arr / Prowlarr age fields. */
export function releaseAge(r: { age?: number; ageHours?: number; ageMinutes?: number }): string {
  if (typeof r.ageMinutes === "number" && r.ageMinutes < 60) return `${Math.max(0, Math.round(r.ageMinutes))}m`;
  if (typeof r.ageHours === "number" && r.ageHours < 48) return `${Math.max(0, Math.round(r.ageHours))}h`;
  if (typeof r.age === "number") return `${Math.max(0, Math.round(r.age))}d`;
  return "—";
}
