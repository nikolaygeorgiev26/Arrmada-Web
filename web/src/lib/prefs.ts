import { useCallback, useState } from "react";

/**
 * A boolean preference kept in this browser's localStorage, so a choice (like "search on add") is remembered for
 * next time. Falls back to `fallback` when storage is empty or unavailable (private mode, blocked site data).
 */
export function useStoredBoolean(key: string, fallback: boolean): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? fallback : stored === "1";
    } catch {
      return fallback;
    }
  });
  const set = useCallback(
    (v: boolean) => {
      setValue(v);
      try {
        localStorage.setItem(key, v ? "1" : "0");
      } catch {
        /* private mode */
      }
    },
    [key],
  );
  return [value, set];
}
