// The research registry: one import for the agent and LaTeX sessions and for the research pages.
//   topics          the topic tree (sections of his pages, GIFs, files, formulas, plots, archive)
//   symbols         SymbolDef[]: one meaning and one color per symbol across the app
//   formulas        Formula[] (origin "austin"): the paper's equations and his code's formulas
//   plotFactories   id -> (params) => PlotSpec, computed by his own functions (first await
//                   loadFor([plotDefById.get(id)]) from research/ui/use-research, or loadAll())
//   symbolColors    the app-wide color of every symbol
import { assignColors, type Formula, type SourceRef, type SymbolId } from "@/symbols/contract";
import { codeFormulas } from "./formulas-code";
import { paperFormulas } from "./formulas-paper";
import { makePlotFactories, plotDefs } from "./plots";
import { symbols } from "./symbols";
import { topics as baseTopics, groups, type Topic } from "./topics";
import { labGet } from "./ui/use-research";

export type { LabGetter, PlotDef } from "./plots";
export { makePlotFactories, makeSpec, plotDefById, plotDefs } from "./plots";
export type { Topic };
export { groups, symbols };

export const formulas: Formula[] = [...paperFormulas, ...codeFormulas];
export const formulaById = new Map(formulas.map((f) => [f.id, f]));

/** Archive studies that belong with a topic (paths under research-archive/). */
const ARCHIVE: Record<string, string[]> = {
  "time-chamber": [
    "research-archive/rotating_chambers_research_archive/README.txt",
    "research-archive/rotating_chambers_research_archive/central_magnet_spatial_results.json",
  ],
  "magnetic-sources": [
    "research-archive/rotating_chambers_research_archive/perpendicular_outer_magnets_results.json",
    "research-archive/temporal-field-tests/magnetic-lattice/simulate.py",
  ],
  "time-cube": ["research-archive/rotating_chambers_research_archive/nested_chamber_results.json"],
  "planetary-lattice": [
    "research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py",
  ],
  "ring-array": ["research-archive/temporal-field-tests/orbital-levels/orbital-levels.js"],
  "wells-and-waves": [
    "research-archive/rotating_chambers_research_archive/orbiting_gravity_sources_results.json",
    "research-archive/temporal-field-tests/temporal_mechanics_guide.pdf",
  ],
  "breathing-chamber": [
    "research-archive/temporal-field-tests/temporal-geometry.cjs",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/time-chamber-coupling.md",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/stroke-table.json",
  ],
  "temporal-charge": [
    "research-archive/temporal-field-tests/temporal-field-lab/studies/time-chamber-coupling.md",
    "research-archive/temporal-field-tests/temporal-field-lab/temporal-report-2026-12-12.md",
  ],
  "hyper-time-cube": [
    "research-archive/temporal-field-tests/temporal-field-lab/studies/emitter-geometry.cjs",
  ],
  "temporal-laser": [
    "research-archive/temporal-field-tests/temporal-field-lab/temporal-report.md",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/laser-real-size.cjs",
  ],
  "temporal-crystal": [
    "research-archive/temporal-field-tests/temporal-field-lab/designed-crystal-sites.json",
  ],
  "mantle-and-store": [
    "research-archive/temporal-field-tests/temporal-field-lab/designed-reflector-sites.json",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/gsculpt-g4.json",
  ],
  "temporal-balance": [
    "research-archive/temporal-field-tests/temporal-field-lab/studies/gr_static.py",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/radiation_ball.py",
  ],
  "load-bearing-crystal": [
    "research-archive/temporal-field-tests/temporal-field-lab/studies/stasis_envelope2.py",
  ],
  "time-stasis-chamber": [
    "research-archive/temporal-field-tests/temporal-field-lab/studies/final_chamber2.py",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/calm_export.py",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/ground-truth.md",
  ],
  "room-wall": ["research-archive/temporal-field-tests/temporal-field-lab/studies/room_wall.py"],
  passenger: ["research-archive/temporal-field-tests/temporal-field-lab/studies/passenger-survival.cjs"],
  "clock-result": ["research-archive/temporal-field-tests/temporal-field-lab/temporal-report-2026-12-12.md"],
  claims: [
    "research-archive/temporal-field-tests/temporal-field-lab/temporal-report-2026-12-12.md",
    "research-archive/temporal-field-tests/temporal-field-lab/studies/scalarization.cjs",
  ],
  "held-structures": [
    "research-archive/temporal-field-tests/temporal-field-lab/temporal-mechanics-report.md",
  ],
};

function filesOf(topicId: string, formulaIds: string[], plotIds: string[]): SourceRef[] {
  const seen = new Map<string, SourceRef>();
  const add = (s: SourceRef) => seen.has(`${s.file}:${s.lines}`) || seen.set(`${s.file}:${s.lines}`, s);
  for (const id of formulaIds) {
    const f = formulaById.get(id);
    if (f && f.source.file !== "temporal-mechanics.html") add(f.source);
  }
  for (const d of plotDefs) if (plotIds.includes(d.id)) add(d.source);
  void topicId;
  return [...seen.values()];
}

/** Topics with their plots, code formulas, files and archive studies filled in. */
export const topics: Topic[] = baseTopics.map((t) => {
  const plots = plotDefs.filter((d) => d.topics.includes(t.id)).map((d) => d.id);
  const formulaIds = [
    ...new Set([
      ...t.formulas,
      ...plotDefs.filter((d) => plots.includes(d.id)).flatMap((d) => d.formulas ?? []),
    ]),
  ];
  return {
    ...t,
    plots,
    formulas: formulaIds,
    files: [...t.files, ...filesOf(t.id, formulaIds, plots)],
    archive: [...t.archive, ...(ARCHIVE[t.id] ?? [])],
  };
});
export const topicById = new Map(topics.map((t) => [t.id, t]));

/** Browser factories: read his globals after loadResearch() has injected the lab scripts. */
export const plotFactories = makePlotFactories(labGet);

/**
 * App-wide symbol colors. Importance order is the registry order; symbols that meet in a formula or
 * a plot never share a color where 8 colors allow it.
 */
export const symbolColors: Record<SymbolId, string> = assignColors(
  symbols.map((s) => s.id),
  [
    ...formulas.map((f) => f.symbols),
    ...plotDefs.map((d) => [
      ...new Set(
        [d.axes.x.sym, d.axes.y.sym, ...(d.params ?? []).map((p) => p.sym)].filter((s): s is string => !!s),
      ),
    ]),
  ],
);
