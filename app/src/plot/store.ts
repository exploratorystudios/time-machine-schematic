import Dexie, { type EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import type { SourceRef } from "@/symbols/contract";
import type { Look, PlotJSON, PlotSpec } from "./contract";
import { revivePlotJSON, toPlotJSON } from "./data";
import { exportPlot } from "./export";

export interface SavedPlot {
  id: number;
  specId: string;
  title: string;
  json: PlotJSON;
  params: Record<string, number>;
  provenance?: PlotSpec["provenance"];
  source?: SourceRef;
  createdAt: number;
  thumbnail?: Blob;
}

/** Saved plots live in their own IndexedDB database, next to the app's. */
/** A file the user exported from a plot, kept so the gallery can hand it out again. */
export interface PlotExport {
  id: number;
  specId: string;
  title: string;
  format: "png" | "svg" | "pdf";
  createdAt: number;
  blob: Blob;
}

/** A library row's picture, kept between sessions; `sig` changes when the plot's definition does. */
export interface PlotThumb {
  key: string;
  sig: string;
  blob: Blob;
}

export const plotDb = new Dexie("time-machine-lab-plots") as Dexie & {
  plots: EntityTable<SavedPlot, "id">;
  exports: EntityTable<PlotExport, "id">;
  thumbs: EntityTable<PlotThumb, "key">;
};
plotDb.version(1).stores({ plots: "++id, specId, createdAt" });
plotDb.version(2).stores({ plots: "++id, specId, createdAt", exports: "++id, specId, createdAt" });

plotDb.version(3).stores({
  plots: "++id, specId, createdAt",
  exports: "++id, specId, createdAt",
  thumbs: "key",
});

const MAX_EXPORTS = 40;

/**
 * Saves a spec (its `build` baked at `params`) or an already baked PlotJSON, with its provenance
 * and a 320×200 PNG thumbnail. Returns the new id.
 */
export async function savePlot(
  plot: PlotSpec | PlotJSON,
  opts: { params?: Record<string, number>; t?: number; thumbnail?: Blob | false; look?: Look } = {},
): Promise<number> {
  const json = toPlotJSON(plot as PlotSpec, opts.params, opts.t, opts.look);
  let thumbnail: Blob | undefined;
  if (opts.thumbnail instanceof Blob) thumbnail = opts.thumbnail;
  else if (opts.thumbnail !== false)
    thumbnail = await exportPlot(json, {
      width: 320,
      height: 200,
      format: "png",
      scale: 1,
      title: false,
    }).catch(() => undefined);
  const params = Object.fromEntries((json.params ?? []).map((p) => [p.id, p.value]));
  return plotDb.plots.add({
    specId: json.id,
    title: json.title,
    json,
    params,
    provenance: json.provenance,
    source: json.source,
    createdAt: Date.now(),
    thumbnail,
  } as SavedPlot);
}

export async function listPlots(): Promise<SavedPlot[]> {
  return plotDb.plots.orderBy("createdAt").reverse().toArray();
}

export async function getPlot(id: number): Promise<SavedPlot | undefined> {
  const p = await plotDb.plots.get(id);
  return p && { ...p, json: revivePlotJSON(p.json) };
}

export function deletePlot(id: number) {
  return plotDb.plots.delete(id);
}

export function useSavedPlots(): SavedPlot[] | undefined {
  return useLiveQuery(() => listPlots(), []);
}

/** Remembers an exported file (the newest 40 are kept). */
export async function recordExport(
  spec: Pick<PlotSpec, "id" | "title">,
  format: PlotExport["format"],
  blob: Blob,
): Promise<number> {
  const id = await plotDb.exports.add({
    specId: spec.id,
    title: spec.title,
    format,
    createdAt: Date.now(),
    blob,
  } as PlotExport);
  const old = await plotDb.exports.orderBy("createdAt").reverse().offset(MAX_EXPORTS).primaryKeys();
  if (old.length) await plotDb.exports.bulkDelete(old);
  return id;
}

export async function listExports(): Promise<PlotExport[]> {
  return plotDb.exports.orderBy("createdAt").reverse().toArray();
}

export function deleteExport(id: number) {
  return plotDb.exports.delete(id);
}

export function usePlotExports(): PlotExport[] | undefined {
  return useLiveQuery(() => listExports(), []);
}

export async function getThumb(key: string, sig: string): Promise<Blob | undefined> {
  const t = await plotDb.thumbs.get(key).catch(() => undefined);
  return t && t.sig === sig ? t.blob : undefined;
}

export function putThumb(key: string, sig: string, blob: Blob) {
  return plotDb.thumbs.put({ key, sig, blob }).catch(() => undefined);
}
