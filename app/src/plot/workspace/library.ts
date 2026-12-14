// The Plot workspace's library: one flat index of everything plottable (Austin's models from the
// research registry, plots the agent saved, plots saved locally), searchable and grouped like the
// research topic tree. Pure functions; the hooks that feed it live in use-library.ts.
import { isFollower, STEP_ROLE } from "@/research/engineering";
import type { SourceRef } from "@/symbols/contract";
import type { Param, PlotJSON, PlotSpec, Series } from "../contract";
import { paramOptions } from "../options";

export type LibraryKind = "research" | "formula" | "agent" | "saved" | "adhoc";

export interface LibraryEntry {
  /** URL key: a research plot id, `agent:<record id>` or `saved:<n>`. */
  key: string;
  kind: LibraryKind;
  title: string;
  /** Topic group id for research plots; "agent" and "saved" for the other two. */
  group: string;
  /** Topic ids, the first being the one it is listed under. */
  topics: string[];
  topicTitle?: string;
  dims: 2 | 3;
  heavy?: boolean;
  provenance?: PlotSpec["provenance"];
  source?: SourceRef;
  params: Param[];
  createdAt?: number;
  thumbnail?: Blob;
  /** The demos of his original pages this plot redraws (empty for a plain model plot). */
  demos: DemoRef[];
  /** One of the core simulations (the default view); unset for readouts and variants. */
  core?: boolean;
  /** Lowercased haystack for search. */
  text: string;
}

/** His original pages, in the order the library lists them. */
export const PAGES = [
  { id: "explainer", title: "Explainer (index.html)", short: "Explainer" },
  { id: "paper", title: "Paper (temporal-mechanics.html)", short: "Paper" },
  { id: "toolkit", title: "Toolkit (time_machine.html)", short: "Toolkit" },
  { id: "archive", title: "Research archive viewers", short: "Archive" },
] as const;
export type PageId = (typeof PAGES)[number]["id"];

/** A GIF, toolkit scene, page sim or archive viewer of his that a plot redraws live. */
export interface DemoRef {
  id: string;
  title: string;
  page: PageId;
  /** Where it sits in his material, "file:line". */
  where: string;
  /** Position among that page's demos, in the order they appear in his page. */
  order: number;
}

/** The research registry's map from his visuals to the plots that redraw them. */
export interface VisualLike {
  id: string;
  kind: "gif" | "toolkit" | "page-sim" | "archive-viewer" | (string & {});
  title: string;
  where: string;
  plots: string[];
  status?: string;
}

export function pageOf(v: Pick<VisualLike, "kind" | "where">): PageId {
  if (v.kind === "toolkit" || v.where.startsWith("time_machine.html")) return "toolkit";
  if (v.kind === "archive-viewer" || v.where.startsWith("research-archive/")) return "archive";
  return v.where.startsWith("temporal-mechanics.html") ? "paper" : "explainer";
}

const whereKey = (where: string): [string, number] => {
  const m = /^(.*?):(\d+)/.exec(where);
  return m ? [m[1]!, Number(m[2])] : [where, 0];
};

/**
 * Each plot's demos. A page's demos are numbered in the order they appear in his page (file, then
 * line; the registry's own order breaks ties), which is the order the "by page" view shows.
 */
export function demoIndex(visuals: VisualLike[]): Map<string, DemoRef[]> {
  const byPage = new Map<PageId, { v: VisualLike; i: number }[]>();
  visuals.forEach((v, i) => {
    if (!v.plots.length) return;
    const page = pageOf(v);
    byPage.set(page, [...(byPage.get(page) ?? []), { v, i }]);
  });
  const out = new Map<string, DemoRef[]>();
  for (const [page, list] of byPage) {
    list.sort((a, b) => {
      const [fa, la] = whereKey(a.v.where);
      const [fb, lb] = whereKey(b.v.where);
      // Within one file by line; different files keep the registry's order.
      return fa === fb ? la - lb || a.i - b.i : a.i - b.i;
    });
    list.forEach(({ v }, order) => {
      const ref: DemoRef = { id: v.id, title: v.title, page, where: v.where, order };
      for (const p of v.plots) out.set(p, [...(out.get(p) ?? []), ref]);
    });
  }
  return out;
}

// Structural inputs, so the index can be built in tests without the registry or a backend.
export interface DefLike {
  id: string;
  title: string;
  topics: string[];
  source: SourceRef;
  calls?: string;
  formulas?: string[];
  params?: Param[];
  heavy?: boolean;
  /** Seconds his solve takes; such plots wait for a click like heavy ones. */
  slowSeconds?: number;
  axes: PlotSpec["axes"];
  dims?: 2 | 3;
  note?: string;
}
export interface TopicLike {
  id: string;
  title: string;
  group: string;
}
export interface GroupLike {
  id: string;
  title: string;
}
export interface AgentLike {
  id: string;
  created: number;
  exprs?: Record<string, string>;
  plot: PlotJSON;
}
export interface SavedLike {
  id: number;
  specId: string;
  title: string;
  json: PlotJSON;
  provenance?: PlotSpec["provenance"];
  source?: SourceRef;
  createdAt: number;
  thumbnail?: Blob;
}

/** A formula the user typed (the formula bar's "Your formulas"). */
export interface FormulaLike {
  id: string;
  title: string;
  expr: string;
  axes: string[];
  createdAt: number;
  updatedAt: number;
}

export const formulaKey = (id: string) => `formula:${id}`;
export const agentKey = (id: string) => `agent:${id}`;
export const savedKey = (id: number) => `saved:${id}`;

export function parseKey(key: string): { kind: LibraryKind; id: string } {
  if (key.startsWith("agent:")) return { kind: "agent", id: key.slice(6) };
  if (key.startsWith("saved:")) return { kind: "saved", id: key.slice(6) };
  if (key.startsWith("adhoc:")) return { kind: "adhoc", id: key.slice(6) };
  if (key.startsWith("formula:")) return { kind: "formula", id: key.slice(8) };
  return { kind: "research", id: key };
}

const hay = (...parts: (string | undefined | null)[]) => parts.filter(Boolean).join(" ").toLowerCase();
const axisText = (a: PlotSpec["axes"]) =>
  [a.x, a.y, a.z].map((x) => x && `${x.label} ${x.unit ?? ""}`).join(" ");
const seriesText = (s: Series[]) => s.map((x) => x.label).join(" ");

/** A row for a plot that is in no library (handed over by the PlotView that shows it). */
export function adhocEntry(key: string, spec: PlotSpec): LibraryEntry {
  return {
    key,
    kind: "adhoc",
    title: spec.title,
    group: "adhoc",
    topics: [],
    dims: spec.dims,
    provenance: spec.provenance,
    source: spec.source,
    params: spec.params ?? [],
    demos: [],
    text: hay(spec.title, spec.id),
  };
}

export function buildLibrary(input: {
  defs: DefLike[];
  topics: TopicLike[];
  groups: GroupLike[];
  agent?: AgentLike[];
  saved?: SavedLike[];
  formulas?: FormulaLike[];
  visuals?: VisualLike[];
  /** Ids of the core simulations. */
  core?: string[];
}): LibraryEntry[] {
  const demosOf = demoIndex(input.visuals ?? []);
  const core = new Set(input.core ?? []);
  const topicById = new Map(input.topics.map((t) => [t.id, t]));
  const groupById = new Map(input.groups.map((g) => [g.id, g]));
  const groupOrder = new Map(input.groups.map((g, i) => [g.id, i]));
  const topicOrder = new Map(input.topics.map((t, i) => [t.id, i]));

  const research: LibraryEntry[] = input.defs.map((d) => {
    const known = d.topics.filter((t) => topicById.has(t));
    const topic = known[0] ? topicById.get(known[0]) : undefined;
    const group = topic?.group ?? "other";
    return {
      key: d.id,
      kind: "research",
      core: core.has(d.id) || undefined,
      title: d.title,
      group,
      topics: known,
      topicTitle: topic?.title,
      dims: d.dims ?? 2,
      heavy: d.heavy || !!d.slowSeconds || undefined,
      provenance: "computed-from-austins-model",
      source: d.source,
      params: d.params ?? [],
      demos: demosOf.get(d.id) ?? [],
      text: hay(
        d.title,
        d.id,
        d.calls,
        d.source.file,
        d.note,
        axisText(d.axes),
        ...(d.params ?? []).flatMap((p) => [p.label, ...(paramOptions(p) ?? []).map((o) => o.label)]),
        ...(d.formulas ?? []),
        ...known.map((t) => topicById.get(t)?.title),
        groupById.get(group)?.title,
        ...(demosOf.get(d.id) ?? []).flatMap((v) => [v.title, v.id, v.where, v.page]),
        "austin research model",
      ),
    };
  });
  // Stable: registry group order, then topic order, then the registry's own plot order.
  const pos = new Map(input.defs.map((d, i) => [d.id, i]));
  research.sort(
    (a, b) =>
      (groupOrder.get(a.group) ?? 99) - (groupOrder.get(b.group) ?? 99) ||
      (topicOrder.get(a.topics[0] ?? "") ?? 999) - (topicOrder.get(b.topics[0] ?? "") ?? 999) ||
      (pos.get(a.key) ?? 0) - (pos.get(b.key) ?? 0),
  );

  const agent: LibraryEntry[] = [...(input.agent ?? [])]
    .sort((a, b) => b.created - a.created)
    .map((r) => ({
      key: agentKey(r.id),
      kind: "agent",
      title: r.plot.title,
      group: "agent",
      topics: [],
      dims: r.plot.dims,
      provenance: r.plot.provenance ?? "agent-generated",
      source: r.plot.source,
      params: r.plot.params ?? [],
      demos: [],
      createdAt: r.created * (r.created < 1e11 ? 1000 : 1),
      text: hay(
        r.plot.title,
        r.plot.id,
        r.id,
        r.plot.note,
        axisText(r.plot.axes),
        seriesText(r.plot.series),
        ...Object.values(r.exprs ?? {}),
        "agent plot",
      ),
    }));

  const saved: LibraryEntry[] = [...(input.saved ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((s) => ({
      key: savedKey(s.id),
      kind: "saved",
      title: s.title,
      group: "saved",
      topics: [],
      dims: s.json.dims,
      provenance: s.provenance,
      source: s.source,
      params: [],
      demos: [],
      createdAt: s.createdAt,
      thumbnail: s.thumbnail,
      text: hay(
        s.title,
        s.specId,
        s.json.note,
        axisText(s.json.axes),
        seriesText(s.json.series),
        "saved plot",
      ),
    }));

  const formulas: LibraryEntry[] = [...(input.formulas ?? [])]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((f) => ({
      key: formulaKey(f.id),
      kind: "formula",
      title: f.title || f.expr,
      group: "formula",
      topics: [],
      dims: f.axes.length > 1 ? 3 : 2,
      params: [],
      demos: [],
      createdAt: f.createdAt,
      text: hay(f.title, f.expr, ...f.axes, "your formula typed"),
    }));

  return [...research, ...formulas, ...agent, ...saved];
}

export interface LibraryFilter {
  q?: string;
  /** A topic group id, "agent" / "saved", or `page:<PageId>` / `page:models`. */
  group?: string;
}

const inGroup = (e: LibraryEntry, group: string) => {
  if (!group.startsWith("page:")) return e.group === group;
  const page = group.slice(5);
  if (page === "models") return e.kind === "research" && e.demos.length === 0;
  return e.demos.some((d) => d.page === page);
};

/** Every word of the query must appear; title matches come first, the library order breaks ties. */
export function searchLibrary(entries: LibraryEntry[], f: LibraryFilter = {}): LibraryEntry[] {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const pool = f.group ? entries.filter((e) => inGroup(e, f.group!)) : entries;
  if (!words.length) return pool;
  const scored: { e: LibraryEntry; s: number; i: number }[] = [];
  pool.forEach((e, i) => {
    if (!words.every((w) => e.text.includes(w))) return;
    const title = e.title.toLowerCase();
    const s = words.reduce((n, w) => n + (title.startsWith(w) ? 3 : title.includes(w) ? 2 : 0), 0);
    scored.push({ e, s, i });
  });
  return scored.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.e);
}

export interface LibrarySection {
  id: string;
  title: string;
  /** One line under the heading: what this build step does to the room clock. */
  note?: string;
  /** Runs of entries under one heading: a topic, or a demo of his page (none for agent and saved plots). */
  runs: { topic?: string; title?: string; where?: string; entries: LibraryEntry[] }[];
  count: number;
}

/**
 * Entries grouped by the original page their demo is on, demos in the order they appear in his
 * page, then the model plots that redraw no demo, then agent and saved plots. A plot that redraws
 * demos on two pages is listed under each.
 */
export function pageSections(entries: LibraryEntry[]): LibrarySection[] {
  const out: LibrarySection[] = [];
  for (const page of PAGES) {
    const runs = new Map<string, { ref: DemoRef; entries: LibraryEntry[] }>();
    for (const e of entries)
      for (const d of e.demos) {
        if (d.page !== page.id) continue;
        const run = runs.get(d.id) ?? { ref: d, entries: [] };
        run.entries.push(e);
        runs.set(d.id, run);
      }
    if (!runs.size) continue;
    const sorted = [...runs.values()].sort((a, b) => a.ref.order - b.ref.order);
    out.push({
      id: `page:${page.id}`,
      title: page.title,
      runs: sorted.map((r) => ({
        topic: r.ref.id,
        title: r.ref.title,
        where: r.ref.where,
        entries: r.entries,
      })),
      count: sorted.reduce((n, r) => n + r.entries.length, 0),
    });
  }
  const rest = (id: string, title: string, list: LibraryEntry[]) =>
    list.length && out.push({ id, title, runs: [{ entries: list }], count: list.length });
  rest(
    "page:models",
    "Model plots (no original demo)",
    entries.filter((e) => e.kind === "research" && e.demos.length === 0),
  );
  rest(
    "formula",
    "Your formulas",
    entries.filter((e) => e.kind === "formula"),
  );
  rest(
    "agent",
    "Agent plots",
    entries.filter((e) => e.kind === "agent"),
  );
  rest(
    "saved",
    "Saved plots",
    entries.filter((e) => e.kind === "saved"),
  );
  return out;
}

/** Filter chips for the by-page view. */
export function pageChips(entries: LibraryEntry[]): { id: string; label: string; count: number }[] {
  const n = (f: (e: LibraryEntry) => boolean) => entries.filter(f).length;
  return [
    ...PAGES.map((p) => ({
      id: `page:${p.id}`,
      label: p.short,
      count: n((e) => e.demos.some((d) => d.page === p.id)),
    })),
    { id: "page:models", label: "Models", count: n((e) => e.kind === "research" && e.demos.length === 0) },
    { id: "formula", label: "Yours", count: n((e) => e.kind === "formula") },
    { id: "agent", label: "Agent", count: n((e) => e.kind === "agent") },
    { id: "saved", label: "Saved", count: n((e) => e.kind === "saved") },
  ].filter((c) => c.count > 0);
}

/** Entries grouped for the tree, keeping their order: group → topic → plots. */
export function librarySections(entries: LibraryEntry[], groups: GroupLike[]): LibrarySection[] {
  const titles = new Map([
    ...groups.map((g) => [g.id, g.title] as const),
    ["formula", "Your formulas"] as const,
    ["agent", "Agent plots"] as const,
    ["saved", "Saved plots"] as const,
    ["other", "Other models"] as const,
  ]);
  const out: LibrarySection[] = [];
  for (const e of entries) {
    let sec = out.find((s) => s.id === e.group);
    if (!sec) {
      sec = { id: e.group, title: titles.get(e.group) ?? e.group, runs: [], count: 0 };
      out.push(sec);
    }
    const topic = e.kind === "research" ? e.topics[0] : undefined;
    let run = sec.runs.find((r) => r.topic === topic);
    if (!run) {
      run = { topic, title: e.topicTitle, entries: [] };
      sec.runs.push(run);
    }
    run.entries.push(e);
    sec.count++;
  }
  return out;
}

/** The machine's parts as the library lists them: build groups, each part with its plots, best first. */
export interface PartGroupLike {
  title: string;
  parts: { id: string; name: string; plots: string[] }[];
}

/**
 * Entries grouped by the machine part they show, in build order: one section per build group, one run
 * per part; a plot is listed once, under the first part that claims it. Research plots no part claims follow, grouped
 * by topic as in the topic view (the earlier designs, foundations and readouts), then the user's own,
 * the agent's and saved plots.
 */
export function partSections(
  entries: LibraryEntry[],
  machine: PartGroupLike[],
  groups: GroupLike[],
): LibrarySection[] {
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const claimed = new Set<string>();
  const out: LibrarySection[] = [];
  machine.forEach((g, i) => {
    const runs = g.parts
      .map((p) => {
        const seen = new Set<string>();
        const list = p.plots
          .map((id) => byKey.get(id))
          .filter(
            (e): e is LibraryEntry => !!e && !claimed.has(e.key) && !seen.has(e.key) && !!seen.add(e.key),
          );
        for (const e of list) claimed.add(e.key);
        // A figure's later views are claimed by their part but listed once, as the figure's first view.
        const shown = list.filter((e) => !isFollower(e.key));
        return { topic: `part:${p.id}`, title: p.name, entries: shown };
      })
      .filter((r) => r.entries.length > 0);
    if (runs.length)
      out.push({
        id: `machine:${i + 1}`,
        title: `${i + 1} · ${g.title}`,
        note: STEP_ROLE[i + 1],
        runs,
        count: runs.reduce((n, r) => n + r.entries.length, 0),
      });
  });
  const rest = librarySections(
    // A figure's later views stay out of "Other plots" too, even when their part was filtered out.
    entries.filter((e) => e.kind === "research" && !claimed.has(e.key) && !isFollower(e.key)),
    groups,
  ).map((s) => ({ ...s, title: `Other plots · ${s.title}` }));
  const own = librarySections(
    entries.filter((e) => e.kind !== "research"),
    groups,
  );
  return [...out, ...rest, ...own];
}

/** Filter chips for the by-part view: its sections. */
export const partChips = (sections: LibrarySection[]) =>
  sections.map((s) => ({ id: s.id, label: s.title.replace(/^Other plots · /, "Other: "), count: s.count }));

/** The order the tree shows, which is the order up/down and [ ] walk. */
export const flatOrder = (sections: LibrarySection[]) =>
  sections.flatMap((s) => s.runs.flatMap((r) => r.entries));

/** The entry `step` places from `key`, wrapping; the first (or last) one when `key` isn't listed. */
export function neighbour(
  order: LibraryEntry[],
  key: string | undefined,
  step: 1 | -1,
): LibraryEntry | undefined {
  if (!order.length) return undefined;
  const i = order.findIndex((e) => e.key === key);
  if (i < 0) return step > 0 ? order[0] : order[order.length - 1];
  return order[(i + step + order.length) % order.length];
}

/** Filter chips: every group that has plots, with a short label and its count. */
export function libraryChips(
  entries: LibraryEntry[],
  groups: GroupLike[],
): { id: string; label: string; count: number }[] {
  const count = new Map<string, number>();
  for (const e of entries) count.set(e.group, (count.get(e.group) ?? 0) + 1);
  const short = (g: GroupLike) => g.id.charAt(0).toUpperCase() + g.id.slice(1);
  return [
    ...groups.map((g) => ({ id: g.id, label: short(g), count: count.get(g.id) ?? 0 })),
    { id: "formula", label: "Yours", count: count.get("formula") ?? 0 },
    { id: "agent", label: "Agent", count: count.get("agent") ?? 0 },
    { id: "saved", label: "Saved", count: count.get("saved") ?? 0 },
  ].filter((c) => c.count > 0);
}

const clip = (t: string, n = 26) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

type AxesOf = Pick<PlotSpec, "axes" | "dims">;
const sameAxis = (a?: PlotSpec["axes"]["x"], b?: PlotSpec["axes"]["x"]) =>
  !a || !b
    ? a === b
    : (a.sym && b.sym ? a.sym === b.sym : a.label.trim().toLowerCase() === b.label.trim().toLowerCase()) &&
      (a.unit ?? "") === (b.unit ?? "");

/** Two plots can share one set of axes: same dimensions and the same quantity on each axis. */
export function axesMatch(a: AxesOf, b: AxesOf): boolean {
  return (
    a.dims === b.dims &&
    sameAxis(a.axes.x, b.axes.x) &&
    sameAxis(a.axes.y, b.axes.y) &&
    (a.dims === 2 || sameAxis(a.axes.z, b.axes.z))
  );
}

export const allAxesMatch = (specs: AxesOf[]) =>
  specs.length > 1 && specs.every((s) => axesMatch(specs[0]!, s));

/**
 * Several plots on one set of axes. Each plot's series are taken as given (already resolved at
 * their slider values) and labelled with their plot; symbols are dropped so every curve takes its
 * own color instead of two plots' curves of one symbol sharing it.
 */
export function overlaySpec(parts: { spec: PlotSpec; series: Series[] }[]): PlotSpec {
  const first = parts[0]!.spec;
  const series = parts.flatMap(({ spec, series: ss }) =>
    ss.map((s) => {
      const label = `${clip(spec.title)}: ${s.label}`;
      if (s.kind === "hline") return { ...s, label };
      const { sym: _sym, ...rest } = s;
      return { ...rest, label } as Series;
    }),
  );
  const all = (k: "provenance") => (parts.every((p) => p.spec[k] === first[k]) ? first[k] : undefined);
  return {
    id: `overlay-${parts.map((p) => p.spec.id).join("+")}`,
    title: parts.map((p) => p.spec.title).join("  vs  "),
    dims: first.dims,
    axes: first.axes,
    series,
    provenance: all("provenance"),
    note: "Overlay of pinned plots on shared axes.",
  };
}
