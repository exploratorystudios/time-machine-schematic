// Bridges to the plot engine (src/plot) and the research registry (src/research), which other
// branches own. import.meta.glob resolves to nothing until those files exist, so this compiles
// and degrades to "no plots" on its own.
import type { PlotJSON, PlotSpec } from "@/plot/contract";

export interface PlotEngine {
  exportPlot: (
    spec: PlotSpec | PlotJSON,
    opts: { width: number; height: number; format: "png" | "pdf" | "svg" },
  ) => Promise<Blob>;
  listPlots: () => Promise<(PlotJSON & { savedAt?: number })[]>;
  getPlot: (id: string) => Promise<PlotJSON | undefined>;
}

export interface PlotFactory {
  id: string;
  title: string;
  build: () => PlotSpec | Promise<PlotSpec>;
}

const engineMods = import.meta.glob<PlotEngine>("../plot/index.ts");
const registryMods = import.meta.glob<{ plotFactories?: unknown }>("../research/registry.ts");

export async function plotEngine(): Promise<PlotEngine | null> {
  const load = Object.values(engineMods)[0];
  if (!load) return null;
  const mod = await load();
  return typeof mod.exportPlot === "function" ? mod : null;
}

/** Austin's plot factories, whatever shape the registry exports them in (array or record). */
export async function plotFactories(): Promise<PlotFactory[]> {
  const load = Object.values(registryMods)[0];
  if (!load) return [];
  const raw = (await load()).plotFactories;
  const entries: [string, unknown][] = Array.isArray(raw)
    ? raw.map((f, i) => [String((f as { id?: string }).id ?? i), f])
    : Object.entries((raw ?? {}) as Record<string, unknown>);
  return entries.flatMap(([id, f]) => {
    if (typeof f === "function") return [{ id, title: id, build: f as PlotFactory["build"] }];
    const o = f as Partial<PlotFactory> & { make?: PlotFactory["build"]; create?: PlotFactory["build"] };
    const build = o?.build ?? o?.make ?? o?.create;
    return build ? [{ id: o.id ?? id, title: o.title ?? id, build }] : [];
  });
}

export function plotComment(p: Pick<PlotJSON, "id" | "title" | "provenance" | "source">): string {
  const src = p.source ? `${p.source.file}${p.source.lines ? `:${p.source.lines.join("-")}` : ""}` : "";
  const day = new Date().toISOString().slice(0, 10);
  return [`plot: ${p.id}`, p.title, p.provenance ?? "unknown", src, `exported ${day}`]
    .filter(Boolean)
    .join(" | ")
    .replace(/\n/g, " ");
}

/** Pushes PDF/PNG exports of the stored plots so the backend agent can insert them by id. */
export async function syncPlotExports(
  push: (id: string, title: string, prov: string, pdf: Blob) => Promise<unknown>,
  have: Set<string>,
) {
  const eng = await plotEngine();
  if (!eng) return 0;
  let n = 0;
  for (const p of await eng.listPlots()) {
    if (have.has(p.id)) continue;
    try {
      await push(
        p.id,
        p.title,
        p.provenance ?? "",
        await eng.exportPlot(p, { width: 1200, height: 800, format: "pdf" }),
      );
      n++;
    } catch {
      // one bad plot shouldn't stop the rest
    }
  }
  return n;
}
