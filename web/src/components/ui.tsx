import { type ReactNode, useEffect, useState, createContext, useContext, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Loader2, X, ChevronRight, ChevronDown, ImageOff, ArrowDownUp, ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";
import { errorMessage } from "@/lib/api";

// ---------------------------------------------------------------- Layout helpers

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Sticky page header that stays transparent while the page is at the top and turns to glass once content
 *  scrolls beneath it. A transparent header at rest means iOS rubber-banding reveals no hard edge above it. */
export function StickyHeader({ className, children }: { className?: string; children: ReactNode }) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div ref={sentinel} aria-hidden className="h-px -mb-px" />
      <div data-scrolled={scrolled} className={cx("sticky top-0 z-20 glass-header safe-top", className)}>
        {children}
      </div>
    </>
  );
}

export function Page({ title, children, right, subtitle }: { title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-full">
      {(title || right) && (
        <StickyHeader className="pb-4 -mb-4">
          <div className="flex items-center gap-3 px-4 pt-3 pb-2">
            <div className="min-w-0 flex-1">
              {typeof title === "string" ? <h1 className="text-2xl font-bold tracking-tight truncate">{title}</h1> : title}
              {subtitle && <div className="text-xs text-muted">{subtitle}</div>}
            </div>
            {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
          </div>
        </StickyHeader>
      )}
      <div className="px-4 pb-6 animate-fade-up">{children}</div>
    </div>
  );
}

export function Section({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("mt-5", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-2 px-0.5">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div className={cx("card", onClick && "press cursor-pointer", className)} onClick={onClick}>
      {children}
    </div>
  );
}

/** List container with dividers between rows. */
export function List({ children, className, dividers = true }: { children: ReactNode; className?: string; dividers?: boolean }) {
  return <div className={cx("card overflow-hidden", dividers && "divide-y divide-border", className)}>{children}</div>;
}

export function Row({ children, onClick, chevron, className }: { children: ReactNode; onClick?: () => void; chevron?: boolean; className?: string }) {
  return (
    <div
      className={cx("flex items-center gap-3 px-3 py-2.5 min-h-[52px]", onClick && "press cursor-pointer active:bg-surface-2", className)}
      onClick={onClick}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {chevron && <ChevronRight className="size-4 text-muted shrink-0" />}
    </div>
  );
}

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-2 text-sm">
      <span className="text-muted shrink-0">{label}</span>
      <span className="text-right break-all">{value ?? "—"}</span>
    </div>
  );
}

// ---------------------------------------------------------------- Bits

export function Badge({ children, color = "muted", filled, className }: { children: ReactNode; color?: string; filled?: boolean; className?: string }) {
  const style = filled
    ? { background: `var(--color-${color})`, color: "#fff" }
    : { background: `color-mix(in srgb, var(--color-${color}) 18%, transparent)`, color: `var(--color-${color})` };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap", className)} style={style}>
      {children}
    </span>
  );
}

export function ProgressBar({ value, color = "accent", className }: { value: number; color?: string; className?: string }) {
  const pct = Math.max(0, Math.min(1, value || 0)) * 100;
  return (
    <div className={cx("h-1.5 w-full rounded-full bg-white/10 overflow-hidden", className)}>
      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, background: `var(--color-${color})` }} />
    </div>
  );
}

export function StatTile({ label, value, icon, color = "accent" }: { label: string; value: ReactNode; icon?: ReactNode; color?: string }) {
  return (
    <div className="card p-3 min-w-0">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1 text-lg font-semibold truncate" style={{ color: `var(--color-${color})` }}>
        {value}
      </div>
    </div>
  );
}

/** Large number with icon + caption, for the transfer summary cards. Colour lights up only while `active`. */
export function HeroStat({ icon, label, value, sub, color, active }: { icon: ReactNode; label: string; value: string; sub: string; color: string; active: boolean }) {
  return (
    <div className="min-w-0 p-3.5">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <span className="flex size-5 items-center justify-center rounded-md" style={{ background: `color-mix(in srgb, var(--color-${color}) 18%, transparent)`, color: `var(--color-${color})` }}>
          {icon}
        </span>
        {label}
      </div>
      <div className={cx("mt-1.5 text-2xl font-bold tracking-tight tabular-nums truncate", !active && "text-text/60")} style={active ? { color: `var(--color-${color})` } : undefined}>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-muted truncate">{sub}</div>
    </div>
  );
}

/** Compact pill-shaped native select. */
export function PillSelect({ icon, value, onChange, options }: { icon: ReactNode; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }> }) {
  const current = options.find((o) => o.value === value)?.label ?? value;
  return (
    <label className="relative flex h-8 min-w-0 items-center gap-1.5 rounded-full bg-surface-2 border border-border pl-2.5 pr-7 text-xs font-medium text-text/90">
      <span className="text-muted">{icon}</span>
      <span className="truncate">{current}</span>
      <ChevronDown className="absolute right-2 size-3.5 text-muted" />
      <select value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 appearance-none opacity-0 w-full">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export type SortDir = "asc" | "desc";

/**
 * Compact sort control for lists: a pill select for the sort key plus a pill that flips the direction.
 * Keys listed in `fixed` have a single natural order (e.g. "Relevance"), so the direction pill is hidden for them.
 */
export function SortPicker<T extends string>({
  value,
  onChange,
  dir,
  onDirChange,
  options,
  fixed = [],
}: {
  value: T;
  onChange: (v: T) => void;
  dir: SortDir;
  onDirChange: (d: SortDir) => void;
  options: Array<{ value: T; label: string }>;
  fixed?: T[];
}) {
  const asc = dir === "asc";
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <PillSelect icon={<ArrowDownUp className="size-3.5" />} value={value} onChange={(v) => onChange(v as T)} options={options} />
      {!fixed.includes(value) && (
        <button
          type="button"
          onClick={() => onDirChange(asc ? "desc" : "asc")}
          aria-label={asc ? "Ascending, tap for descending" : "Descending, tap for ascending"}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 text-xs font-medium text-text/90 press"
        >
          {asc ? <ArrowUpNarrowWide className="size-3.5 text-muted" /> : <ArrowDownWideNarrow className="size-3.5 text-muted" />}
          {asc ? "Asc" : "Desc"}
        </button>
      )}
    </div>
  );
}

/** Fires once when the element first comes within `margin` of the viewport. Works inside nested scroll containers. */
function useNearViewport<T extends Element>(margin = "400px"): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          obs.disconnect();
        }
      },
      { rootMargin: margin },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [near, margin]);
  return [ref, near];
}

export function Poster({ src, alt = "", className, ratio = "2/3", rounded = "rounded-lg" }: { src?: string | null; alt?: string; className?: string; ratio?: string; rounded?: string }) {
  const [failed, setFailed] = useState(false);
  // Own lazy loading: the browser's loading="lazy" never triggers inside the app's fixed shell + scrolling <main>.
  const [ref, near] = useNearViewport<HTMLDivElement>();
  useEffect(() => setFailed(false), [src]);
  return (
    <div ref={ref} className={cx("relative overflow-hidden bg-surface-2 shrink-0 ring-1 ring-white/5", rounded, className)} style={{ aspectRatio: ratio }}>
      {src && !failed && near ? (
        <img src={src} alt={alt} decoding="async" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-muted/60">
          <ImageOff className="size-5" />
        </div>
      )}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("size-5 animate-spin text-muted", className)} />;
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted text-sm">
      <Spinner />
      {text}
    </div>
  );
}

export function ErrorBox({ error, retry, compact }: { error: unknown; retry?: () => void; compact?: boolean }) {
  const msg = errorMessage(error);
  if (compact) {
    return (
      <div className="flex items-start gap-2 text-xs text-amber-400 py-2">
        <AlertTriangle className="size-4 shrink-0" />
        <span className="break-words">{msg}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 px-6 text-center">
      <AlertTriangle className="size-8 text-amber-400" />
      <div className="font-semibold">Something went wrong</div>
      <div className="text-sm text-muted break-words max-w-sm">{msg}</div>
      {retry && (
        <Button onClick={retry} variant="primary">
          Retry
        </Button>
      )}
    </div>
  );
}

export function Empty({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 px-6 text-center">
      {icon && <div className="text-muted/70 [&>svg]:size-10">{icon}</div>}
      <div className="font-semibold">{title}</div>
      {description && <div className="text-sm text-muted max-w-sm">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "default",
  size = "md",
  disabled,
  loading,
  className,
  type = "button",
  color,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  type?: "button" | "submit";
  color?: string;
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium press disabled:opacity-50 disabled:pointer-events-none";
  const sizes = { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base w-full" };
  const variants = {
    default: "bg-surface-2 border border-border text-text",
    primary: "text-white",
    danger: "bg-red-500/15 text-red-400",
    ghost: "text-accent",
  };
  const style = variant === "primary" ? { background: `var(--color-${color ?? "accent"})` } : undefined;
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} style={style} className={cx(base, sizes[size], variants[variant], className)}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function IconButton({ children, onClick, label, className, active }: { children: ReactNode; onClick?: () => void; label: string; className?: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx("inline-flex size-9 items-center justify-center rounded-full press", active ? "bg-accent text-white" : "bg-surface-2 text-text", className)}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; className?: string }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;
  return (
    <div className={cx("segmented relative flex rounded-full p-1", className)}>
      {/* Sliding glass thumb. */}
      <div
        aria-hidden
        className="segmented-thumb absolute inset-y-1 rounded-full"
        style={{ width: `calc((100% - 8px) / ${n})`, left: `calc(4px + (100% - 8px) / ${n} * ${index})` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            "relative flex-1 rounded-full px-2 py-1.5 text-sm font-medium transition-colors duration-200 whitespace-nowrap",
            o.value === value ? "text-text" : "text-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Horizontal chip strip, scrolls on overflow. */
export function Chips<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: ReactNode }>; className?: string }) {
  return (
    <div className={cx("flex gap-2 overflow-x-auto no-scrollbar py-1", className ?? "-mx-4 px-4")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border",
            o.value === value ? "bg-accent border-accent text-white" : "bg-surface border-border text-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = "Search", autoFocus, onSubmit }: { value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; onSubmit?: () => void }) {
  return (
    <form
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
        className="w-full h-10 rounded-xl bg-surface-2 border border-border px-3 pr-9 text-sm placeholder:text-muted outline-none focus:border-accent [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted">
          <X className="size-4" />
        </button>
      )}
    </form>
  );
}

// ---------------------------------------------------------------- Form controls

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs font-medium text-muted mb-1">{label}</div>
      {children}
      {hint && <div className="text-[11px] text-muted mt-1">{hint}</div>}
    </label>
  );
}

export const inputClass = "w-full h-11 rounded-xl bg-surface-2 border border-border px-3 text-sm outline-none focus:border-accent placeholder:text-muted/70";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputClass, props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputClass, "appearance-none", props.className)} />;
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-3 py-2 text-left">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {description && <div className="text-xs text-muted">{description}</div>}
      </div>
      <span className={cx("relative inline-block h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-green-500" : "bg-white/15")}>
        <span className={cx("absolute left-0 top-0.5 size-6 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- Sheet (bottom modal)

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  // Portal to <body>: a sheet opened from inside a scrolling strip would otherwise be clipped by it on iOS,
  // where overflow containers act as the containing block for fixed descendants.
  return createPortal(
    <div className="overlay-full z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[92dvh] flex flex-col glass-strong rounded-t-2xl sm:rounded-2xl border border-border animate-slide-up safe-bottom">
        <div className="flex items-center gap-3 px-4 pt-3 pb-2 shrink-0">
          <div className="mx-auto absolute left-1/2 -translate-x-1/2 top-1.5 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
          <div className="flex-1 font-semibold text-base truncate pt-1">{title}</div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-4 pb-4 flex-1">{children}</div>
        {footer && <div className="shrink-0 px-4 py-3 border-t border-border flex gap-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  danger,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => unknown;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            variant={danger ? "danger" : "primary"}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description && <p className="text-sm text-muted">{description}</p>}
      {children}
    </Sheet>
  );
}

// ---------------------------------------------------------------- Action menu (context menu replacement)

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => unknown;
  danger?: boolean;
  disabled?: boolean;
}

export function ActionSheet({ open, onClose, title, items }: { open: boolean; onClose: () => void; title?: ReactNode; items: MenuItem[] }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-1 pb-2">
        {items.map((item, i) => (
          <button
            key={i}
            type="button"
            disabled={item.disabled}
            onClick={async () => {
              onClose();
              await item.onClick();
            }}
            className={cx(
              "flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm press bg-surface-2 disabled:opacity-40",
              item.danger ? "text-red-400" : "text-text",
            )}
          >
            {item.icon && <span className="[&>svg]:size-4 text-muted">{item.icon}</span>}
            {item.label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- Toasts

interface Toast {
  id: number;
  message: string;
  kind: "info" | "error" | "success";
}

const ToastContext = createContext<{ push: (message: string, kind?: Toast["kind"]) => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(0);
  const push = useCallback((message: string, kind: Toast["kind"] = "info") => {
    const id = ++counter.current;
    setToasts((t) => [...t, { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 5000 : 2500);
  }, []);
  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-clearance)+8px)] z-[60] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              "pointer-events-auto max-w-sm rounded-full px-4 py-2 text-sm font-medium shadow-lg animate-fade-up backdrop-blur",
              t.kind === "error" ? "bg-red-500/90 text-white" : t.kind === "success" ? "bg-green-600/90 text-white" : "glass-strong text-text border border-border",
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/** Runs an async action, toasting success or failure. */
export function useAction() {
  const { push } = useToast();
  return useCallback(
    async (work: () => Promise<unknown>, success?: string) => {
      try {
        await work();
        if (success) push(success, "success");
        return true;
      } catch (e) {
        push(errorMessage(e), "error");
        return false;
      }
    },
    [push],
  );
}

// ---------------------------------------------------------------- Misc hooks

/** Re-runs a callback every `ms` while the tab is visible. */
export function useInterval(callback: () => void, ms: number | null) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);
  useEffect(() => {
    if (ms === null) return;
    const tick = () => {
      if (document.visibilityState === "visible") saved.current();
    };
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }, [ms]);
}

export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/** Calls onReach when the sentinel scrolls into view (infinite lists). */
export function LoadMore({ onReach, loading, hasMore }: { onReach: () => void; loading: boolean; hasMore: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hasMore || loading || !ref.current) return;
    const obs = new IntersectionObserver((entries) => entries[0].isIntersecting && onReach(), { rootMargin: "300px" });
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [onReach, loading, hasMore]);
  if (!hasMore) return null;
  return (
    <div ref={ref} className="flex justify-center py-4">
      {loading && <Spinner />}
    </div>
  );
}
