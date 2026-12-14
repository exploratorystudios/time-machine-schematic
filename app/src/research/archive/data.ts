// Turns an archive results file (CSV or JSON) into PlotSpecs when the shape is obvious. The values
// are his, untouched; long series are thinned for drawing only (every k-th row, endpoints kept).
import type { PlotSpec, Series } from "@/plot/contract";
import manifest from "../../../math-integrity.json";

export const ARCHIVE_FILES = Object.keys(manifest as Record<string, string>)
  .filter((f) => f.startsWith("research-archive/"))
  .sort();

const MAX_POINTS = 2000;
const MAX_SERIES = 8;
const X_NAMES =
  /^(t|time|x|r|radius|s|step|steps|frequency|freq|f|omega|w|phase|angle|theta|n|k|mass|m|level|d|distance|z)(_.*)?$/i;

function thin(n: number) {
  const k = Math.max(1, Math.ceil(n / MAX_POINTS));
  const idx: number[] = [];
  for (let i = 0; i < n; i += k) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  return idx;
}

export interface Table {
  columns: string[];
  rows: number[][];
  /** Per row, the values of its text columns joined ("case", "configuration · level"), if any. */
  groups?: string[];
}

export function parseCsv(text: string): Table | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 3) return null;
  const columns = (lines[0] ?? "").split(",").map((c) => c.trim());
  const raw = lines.slice(1).map((l) => l.split(","));
  const rows = raw.map((r) => r.map(Number));
  const textCols = columns
    .map((_, i) => i)
    .filter((i) => raw.some((r) => r[i] !== undefined && r[i] !== "" && Number.isNaN(Number(r[i]))));
  const groups = textCols.length ? raw.map((r) => textCols.map((i) => r[i]).join(" · ")) : undefined;
  return { columns, rows, ...(groups ? { groups } : {}) };
}

function numericCols(t: Table) {
  return t.columns.map((c, i) => ({ c, i })).filter(({ i }) => t.rows.every((r) => Number.isFinite(r[i])));
}

function isMonotone(v: number[]) {
  let up = true;
  for (let i = 1; i < v.length; i++) if ((v[i] ?? 0) < (v[i - 1] ?? 0)) up = false;
  return up;
}

const MAX_GROUPS = 12;

export function tableToPlots(id: string, title: string, t: Table): PlotSpec[] {
  // Stacked cases (a text column such as "case") get one plot each, in file order.
  if (t.groups) {
    const keys = [...new Set(t.groups)];
    if (keys.length > 1 && keys.length <= MAX_GROUPS)
      return keys.flatMap((k) =>
        tableToPlots(`${id}:${k}`, `${title} · ${k}`, {
          columns: t.columns,
          rows: t.rows.filter((_, i) => t.groups?.[i] === k),
        }),
      );
  }
  const cols = numericCols(t);
  if (cols.length < 2 || t.rows.length < 3) return [];
  const xCol =
    cols.find(({ c, i }) => X_NAMES.test(c) && isMonotone(t.rows.map((r) => r[i] ?? 0))) ??
    cols.find(({ i }) => isMonotone(t.rows.map((r) => r[i] ?? 0))) ??
    cols[0];
  if (!xCol) return [];
  const idx = thin(t.rows.length);
  const x = idx.map((j) => t.rows[j]?.[xCol.i] ?? 0);
  const ys = cols.filter((c) => c !== xCol).slice(0, MAX_SERIES);
  const series: Series[] = ys.map(({ c, i }) => ({
    kind: "line",
    label: c,
    x,
    y: idx.map((j) => t.rows[j]?.[i] ?? 0),
  }));
  return [
    {
      id,
      title,
      dims: 2,
      axes: { x: { label: xCol.c }, y: { label: ys.length === 1 ? (ys[0]?.c ?? "") : "value" } },
      series,
      provenance: "computed-from-austins-model",
      note:
        (cols.length - 1 > MAX_SERIES ? `First ${MAX_SERIES} of ${cols.length - 1} numeric columns. ` : "") +
        (idx.length < t.rows.length ? `Drawn from ${idx.length} of ${t.rows.length} rows.` : ""),
    },
  ];
}

type J = unknown;
const isNumArr = (v: J): v is number[] =>
  Array.isArray(v) && v.length >= 3 && v.every((n) => typeof n === "number" && Number.isFinite(n));
const isRecords = (v: J): v is Record<string, J>[] =>
  Array.isArray(v) &&
  v.length >= 3 &&
  v.every((o) => o && typeof o === "object" && !Array.isArray(o)) &&
  Object.values(v[0] as object).filter((n) => typeof n === "number").length >= 2;

function records(v: Record<string, J>[]): Table {
  const columns = Object.keys(v[0] ?? {}).filter((k) => v.every((o) => typeof o[k] === "number"));
  return { columns, rows: v.map((o) => columns.map((k) => o[k] as number)) };
}

/** Finds plottable shapes: arrays of records, and groups of equal-length number arrays. */
export function jsonToPlots(id: string, title: string, data: J, path = "", depth = 0): PlotSpec[] {
  if (depth > 4 || !data || typeof data !== "object") return [];
  const out: PlotSpec[] = [];
  if (isRecords(data))
    return tableToPlots(`${id}:${path}`, `${title}${path ? ` · ${path}` : ""}`, records(data));
  if (Array.isArray(data)) return out;
  const obj = data as Record<string, J>;
  const byLen = new Map<number, string[]>();
  for (const [k, v] of Object.entries(obj)) {
    if (isNumArr(v)) byLen.set(v.length, [...(byLen.get(v.length) ?? []), k]);
  }
  for (const [, keys] of byLen) {
    if (keys.length < 2) continue;
    const t: Table = {
      columns: keys,
      rows: (obj[keys[0] ?? ""] as number[]).map((_, j) =>
        keys.map((k) => (obj[k] as number[])[j] ?? Number.NaN),
      ),
    };
    out.push(...tableToPlots(`${id}:${path}`, `${title}${path ? ` · ${path}` : ""}`, t));
  }
  for (const [k, v] of Object.entries(obj))
    if (v && typeof v === "object")
      out.push(...jsonToPlots(id, title, v, path ? `${path}.${k}` : k, depth + 1));
  return out.slice(0, 12);
}
