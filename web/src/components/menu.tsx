/**
 * ContextMenu: an iOS-style popover anchored under the floating "More" button on the media detail pages.
 * The first level lists sections (Radarr, Bazarr, …); tapping one stacks its items in a second card over the
 * dimmed section list, the way nested iOS context menus do. Tapping a dimmed section row switches sections,
 * tapping the sub-card's header collapses back to the list.
 */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cx } from "./ui";

export interface MenuEntry {
  label: string;
  icon?: ReactNode;
  /** Secondary text under the label. */
  hint?: string;
  onClick?: () => unknown;
  danger?: boolean;
  disabled?: boolean;
}

export interface MenuSection {
  key: string;
  label: string;
  icon: ReactNode;
  items: MenuEntry[];
  /** Destructive items, shown below a divider. */
  footer?: MenuEntry[];
}

export function ContextMenu({ open, onClose, sections }: { open: boolean; onClose: () => void; sections: MenuSection[] }) {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setActive(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const idx = sections.findIndex((s) => s.key === active);
  const current = idx >= 0 ? sections[idx] : undefined;
  // Rows that stay visible (dimmed) above the stacked sub-card.
  const above = current ? sections.slice(0, idx) : sections;

  const fire = async (item: MenuEntry) => {
    if (item.disabled || !item.onClick) return;
    onClose();
    await item.onClick();
  };

  return createPortal(
    <div className="overlay-full z-50" role="menu">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="menu-pop absolute right-3 w-[min(21rem,calc(100vw-1.5rem))]" style={{ top: "calc(var(--safe-top) + 4.25rem)" }}>
        <div className="glass-strong rounded-[1.6rem] border border-white/15 p-1.5">
          {above.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setActive(s.key)}
              className={cx("flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3.5 text-left text-[17px] font-medium press", current ? "opacity-40" : "text-text")}
            >
              <span className="[&>svg]:size-6 shrink-0">{s.icon}</span>
              <span className="flex-1 truncate">{s.label}</span>
              <ChevronRight className="size-5 opacity-80" strokeWidth={2.5} />
            </button>
          ))}
          {!current && sections.length === 0 && <div className="px-4 py-3 text-sm text-muted">Nothing to do here.</div>}
        </div>

        {current && (
          <div className="menu-pop glass-strong -mt-2 max-h-[calc(100dvh-var(--safe-top)-9rem)] overflow-y-auto rounded-[1.6rem] border border-white/15 p-1.5 shadow-2xl">
            <button type="button" onClick={() => setActive(null)} className="flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3.5 text-left text-[17px] font-semibold text-text press">
              <span className="[&>svg]:size-6 shrink-0">{current.icon}</span>
              <span className="flex-1 truncate">{current.label}</span>
              <ChevronDown className="size-5 opacity-80" strokeWidth={2.5} />
            </button>
            <div className="mx-3 my-1 border-t border-white/12" />
            <Group items={current.items} onFire={fire} />
            {current.footer && current.footer.length > 0 && (
              <>
                <div className="mx-3 my-1 border-t border-white/12" />
                <Group items={current.footer} onFire={fire} />
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Group({ items, onFire }: { items: MenuEntry[]; onFire: (item: MenuEntry) => void }) {
  return (
    <div className="flex flex-col">
      {items.map((item, i) => (
        <button
          key={i}
          type="button"
          disabled={item.disabled || !item.onClick}
          onClick={() => onFire(item)}
          className={cx(
            "flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left text-[17px] press disabled:pointer-events-none",
            item.danger ? "text-red-400" : "text-text",
            item.disabled && "opacity-45",
          )}
        >
          <span className="[&>svg]:size-6 shrink-0">{item.icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{item.label}</span>
            {item.hint && <span className="block truncate text-[12px] text-muted">{item.hint}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Square monogram icon for external sites (IMDb, TMDB, …), sized like a lucide icon. */
export function LetterIcon({ children }: { children: string }) {
  return <span className="flex size-6 items-center justify-center rounded-md bg-white text-[13px] font-bold leading-none text-black">{children}</span>;
}
