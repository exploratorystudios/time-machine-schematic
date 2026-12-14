// The Plot workspace's selection lives in the URL, so any page can deep-link "Open in Plot" to the
// same plot at the same slider values: /plot?id=<key>&p=<id:value,...>&cmp=<key,key>&layout=overlay
import type { Param } from "../contract";

export type CompareLayout = "side" | "overlay";

export interface PlotSearch {
  /** Library key of the focused plot: a research plot id, `agent:<id>` or `saved:<n>`. */
  id?: string;
  /** Slider values of the focused plot that differ from their defaults, `id:value,id:value`. */
  p?: string;
  /** Pinned plots (2 to 4 turn compare mode on), comma separated library keys. */
  cmp?: string;
  layout?: CompareLayout;
  /** Linked cameras in compare mode. */
  link?: boolean;
  /** Library search text. */
  q?: string;
  /** Library filter: a topic group id, `agent` / `saved`, or `page:<id>`. */
  g?: string;
  /** Library grouping: by machine part (default), by topic, or by his original pages. */
  by?: "page" | "topic";
}

export const MAX_PINNED = 4;

const num = (v: number) => String(Number(v.toPrecision(10)));

/** `id:value` pairs; with `defs`, values equal to their default are left out and unknown ids dropped. */
export function encodeParams(params: Record<string, number> | undefined, defs?: Param[]): string | undefined {
  if (!params) return undefined;
  const byId = defs && new Map(defs.map((d) => [d.id, d]));
  const out: string[] = [];
  for (const [id, v] of Object.entries(params)) {
    if (!Number.isFinite(v)) continue;
    if (byId) {
      const d = byId.get(id);
      if (!d || num(d.value) === num(v)) continue;
    }
    out.push(`${id}:${num(v)}`);
  }
  return out.length ? out.join(",") : undefined;
}

/** The inverse; with `defs`, values are clamped to each slider's range and unknown ids dropped. */
export function decodeParams(text: string | undefined, defs?: Param[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!text) return out;
  const byId = defs && new Map(defs.map((d) => [d.id, d]));
  for (const part of text.split(",")) {
    const i = part.lastIndexOf(":");
    if (i <= 0) continue;
    const id = part.slice(0, i);
    const v = Number(part.slice(i + 1));
    if (!Number.isFinite(v) || part.slice(i + 1).trim() === "") continue;
    const d = byId?.get(id);
    if (byId && !d) continue;
    out[id] = d ? Math.min(d.max, Math.max(d.min, v)) : v;
  }
  return out;
}

export function parsePinned(cmp: string | undefined): string[] {
  return [...new Set((cmp ?? "").split(",").filter(Boolean))].slice(0, MAX_PINNED);
}

export const formatPinned = (keys: string[]) =>
  keys.length ? keys.slice(0, MAX_PINNED).join(",") : undefined;

/** Pins or unpins a key; a full board (4) drops its oldest pin to make room. */
export function togglePinned(keys: string[], key: string): string[] {
  if (keys.includes(key)) return keys.filter((k) => k !== key);
  return [...keys, key].slice(-MAX_PINNED);
}

const str = (v: unknown) => (typeof v === "string" && v ? v : typeof v === "number" ? String(v) : undefined);

/** The route's validateSearch: keeps what it knows, drops the rest. */
export function parsePlotSearch(raw: Record<string, unknown>): PlotSearch {
  const cmp = formatPinned(parsePinned(str(raw.cmp)));
  return {
    id: str(raw.id),
    p: str(raw.p),
    cmp,
    layout: raw.layout === "overlay" ? "overlay" : undefined,
    link: raw.link === true || raw.link === "true" || raw.link === 1 ? true : undefined,
    q: str(raw.q),
    g: str(raw.g),
    by: raw.by === "page" ? "page" : raw.by === "topic" ? "topic" : undefined,
  };
}
