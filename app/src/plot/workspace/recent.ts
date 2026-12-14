import { useSyncExternalStore } from "react";

const KEY = "tm-plot-recent";
const MAX = 12;
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, MAX) : [];
  } catch {
    cache = [];
  }
  return cache;
}

/** Library keys of the plots opened in the workspace, newest first. */
export function recentPlots(): string[] {
  return read();
}

export function pushRecent(key: string) {
  const next = [key, ...read().filter((k) => k !== key)].slice(0, MAX);
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private mode: recents just don't persist
  }
  for (const l of listeners) l();
}

export function useRecentPlots(): string[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    read,
  );
}

/** Test hook: forget the in-memory copy. */
export function resetRecent() {
  cache = null;
}
