// Feeds the workspace: the library index from the research registry, the agent's plot store and the
// local saved plots, the PlotSpec behind an entry, and row thumbnails.
import { useEffect, useMemo, useState } from "react";
import { listPlots as listAgentPlots, type PlotRecord } from "@/agent/api";
import { useBackend } from "@/lib/backend";
import { CORE_PLOTS } from "@/research/core";
import { groups, makeSpec, plotDefById, plotDefs, topics } from "@/research/registry";
import * as loader from "@/research/ui/use-research";
import { loadResearch, research } from "@/tm/runtime";
import type { PlotSpec } from "../contract";
import { defaultParams, revivePlotJSON } from "../data";
import { exportPlot } from "../export";
import { modelLookup } from "../formula/model";
import { formulaSpec } from "../formula/spec";
import { useUserFormulas } from "../formula/store";
import { getPlot, getThumb, putThumb, useSavedPlots } from "../store";
import { appTheme } from "../theme";
import { stashedSpec } from "./adhoc";
import { buildLibrary, type LibraryEntry, parseKey, type VisualLike } from "./library";

// The research session's loader grows with its plots: when it offers a per-plot loader and its own
// reader of his globals (archive pages, result files) those are used; otherwise the lab-wide ones.
type Def = NonNullable<ReturnType<typeof plotDefById.get>>;
const L = loader as typeof loader & {
  loadFor?: (defs: Def[]) => Promise<void>;
  labGet?: typeof research;
};
const loadDef = (def: Def) => (L.loadFor ? L.loadFor([def]) : L.loadAll());
const labGet = L.labGet ?? research;

// Its map from his GIFs, toolkit scenes, page sims and archive viewers to the plots that redraw them
// (research/visuals.ts). Resolves to nothing until that file exists.
const visualMods = import.meta.glob<{ visuals?: VisualLike[] }>("../../research/visuals.ts", { eager: true });
export const visuals: VisualLike[] = Object.values(visualMods)[0]?.visuals ?? [];

let agentCache: PlotRecord[] = [];

/** Plots the agent saved in the backend store; empty while the backend is down. */
export function useAgentPlots(): PlotRecord[] {
  const state = useBackend((s) => s.status.state);
  const [records, setRecords] = useState(agentCache);
  useEffect(() => {
    if (state !== "ready") return;
    let live = true;
    const load = () =>
      listAgentPlots().then(
        (r) => {
          agentCache = r;
          if (live) setRecords(r);
        },
        () => undefined,
      );
    void load();
    window.addEventListener("focus", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
    };
  }, [state]);
  return records;
}

export function useLibrary(): { entries: LibraryEntry[]; agent: PlotRecord[] } {
  const agent = useAgentPlots();
  const saved = useSavedPlots();
  const formulas = useUserFormulas((s) => s.formulas);
  const entries = useMemo(
    () =>
      buildLibrary({
        defs: plotDefs,
        topics,
        groups,
        agent,
        saved: saved ?? [],
        formulas,
        visuals,
        core: CORE_PLOTS,
      }),
    [agent, saved, formulas],
  );
  return { entries, agent };
}

export type SpecState =
  | { status: "loading" }
  | { status: "needs-compute" }
  | { status: "ready"; spec: PlotSpec; computedAt?: Record<string, number> }
  | { status: "error"; message: string };

// Promises, so two panes asking for the same solve share one run.
const specCache = new Map<string, Promise<PlotSpec>>();

/** Runs after the browser has painted, so a spinner shows before his heavier solves block the thread. */
const afterPaint = () => new Promise<void>((r) => setTimeout(r, 16));

export const isHeavy = (key: string) => {
  const { kind, id } = parseKey(key);
  const def =
    kind === "research" ? (plotDefById.get(id) as (Def & { slowSeconds?: number }) | undefined) : undefined;
  return !!def && (!!def.heavy || !!def.slowSeconds);
};

async function makeResolved(key: string, agent: PlotRecord[], heavyParams?: Record<string, number>) {
  const { kind, id } = parseKey(key);
  if (kind === "research") {
    const def = plotDefById.get(id);
    if (!def) throw new Error(`No research plot called "${id}".`);
    await loadDef(def);
    await afterPaint();
    return makeSpec(def, labGet, isHeavy(key) ? heavyParams : undefined);
  }
  if (kind === "adhoc") {
    const s = stashedSpec(key);
    if (!s)
      throw new Error(
        "That plot was opened from another page and is gone after a reload. Open it there again.",
      );
    return s;
  }
  if (kind === "formula") {
    const f = useUserFormulas.getState().formulas.find((x) => x.id === id);
    if (!f) throw new Error("That formula is no longer in Your formulas.");
    if (/\b[A-Za-z_$][\w$]*\s*\.\s*[A-Za-z_$]/.test(f.expr)) await loadResearch();
    return formulaSpec(f, modelLookup());
  }
  if (kind === "agent") {
    const rec = agent.find((r) => r.id === id) ?? agentCache.find((r) => r.id === id);
    if (!rec) throw new Error("That agent plot is not in the backend store (is the backend running?).");
    return revivePlotJSON({ ...rec.plot, provenance: rec.plot.provenance ?? "agent-generated" });
  }
  const row = await getPlot(Number(id));
  if (!row) throw new Error("That saved plot no longer exists.");
  return row.json as PlotSpec;
}

function resolveSpec(
  key: string,
  agent: PlotRecord[],
  heavyParams?: Record<string, number>,
): Promise<PlotSpec> {
  // A formula is edited in place, so its version is part of the key.
  const ck = isHeavy(key) ? `${key}|${JSON.stringify(heavyParams ?? {})}` : `${key}|${formulaVersion(key)}`;
  let p = specCache.get(ck);
  if (!p) {
    p = makeResolved(key, agent, heavyParams);
    specCache.set(ck, p);
    p.catch(() => specCache.delete(ck));
  }
  return p;
}

/** A research plot (or any library key) at its default settings; PlotDeck uses it for bare ids. */
export const specFor = (key: string) => resolveSpec(key, agentCache);

const formulaVersion = (key: string) => {
  const { kind, id } = parseKey(key);
  return kind === "formula"
    ? (useUserFormulas.getState().formulas.find((f) => f.id === id)?.updatedAt ?? 0)
    : "";
};

type Tracked = SpecState & { sig: string };

/**
 * The specs behind some library keys. Heavy research plots (the registry marks his full solver
 * runs) wait until `compute[key]` holds the slider values to run at; the rest resolve by themselves.
 */
export function useSpecs(
  keys: string[],
  agent: PlotRecord[],
  compute: Record<string, Record<string, number> | undefined>,
): Record<string, SpecState> {
  const [states, setStates] = useState<Record<string, Tracked>>({});
  useUserFormulas((s) => s.formulas);
  const sigs = keys.map((k) => `${k}|${isHeavy(k) ? JSON.stringify(compute[k] ?? null) : formulaVersion(k)}`);
  const dep = `${sigs.join("\n")}|${agent.length}`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content of keys and compute
  useEffect(() => {
    let live = true;
    const put = (key: string, next: Tracked) =>
      live &&
      setStates((s) => {
        const cur = s[key];
        if (
          cur &&
          cur.sig === next.sig &&
          cur.status === next.status &&
          (cur.status !== "ready" || (next.status === "ready" && cur.spec === next.spec))
        )
          return s;
        // A redraw of the same plot keeps the old picture up until the new one is ready.
        if (next.status === "loading" && cur?.status === "ready" && cur.sig === next.sig) return s;
        return { ...s, [key]: next };
      });
    keys.forEach((key, i) => {
      const sig = sigs[i]!;
      const heavy = isHeavy(key);
      if (heavy && !compute[key]) {
        put(key, { status: "needs-compute", sig });
        return;
      }
      put(key, { status: "loading", sig });
      const def = plotDefById.get(parseKey(key).id);
      const p = heavy ? { ...defaultParams(def?.params), ...compute[key] } : undefined;
      resolveSpec(key, agent, p).then(
        (spec) => {
          put(key, { status: "ready", spec, computedAt: p, sig });
          // A heavy plot's row gets its picture from the first run the user asks for.
          if (heavy) void keepThumb(key, spec);
        },
        (e: Error) => put(key, { status: "error", message: e.message, sig }),
      );
    });
    return () => {
      live = false;
    };
  }, [dep]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the content of keys and compute
  return useMemo(() => {
    const out: Record<string, SpecState> = {};
    keys.forEach((k, i) => {
      const s = states[k];
      out[k] =
        s && s.sig === sigs[i] ? s : { status: isHeavy(k) && !compute[k] ? "needs-compute" : "loading" };
    });
    return out;
  }, [states, dep]);
}

// Thumbnails: rendered off screen one at a time, kept as object URLs for the session.
const thumbs = new Map<string, string>();
const waiting = new Map<string, Set<(url: string) => void>>();
/** Each job resolves to true when it had to draw (so the loop yields to the page before the next). */
const queue: (() => Promise<boolean>)[] = [];
let running = false;

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const drew = await queue.shift()!().catch(() => false);
    if (drew) await new Promise((r) => setTimeout(r, 8));
  }
  running = false;
}

/** Changes when the registry's definition of a plot does, so a kept thumbnail is redrawn. */
function thumbSig(key: string): string {
  const { kind, id } = parseKey(key);
  if (kind === "formula") return String(formulaVersion(key));
  if (kind !== "research") return "1";
  const d = plotDefById.get(id);
  const text = d ? `${d.series.toString()}${JSON.stringify([d.axes, d.params, d.title])}` : "";
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return String(h);
}

const thumbTheme = () => {
  const theme = appTheme(document.documentElement);
  return { theme, sig: (key: string) => `${thumbSig(key)}|${theme.bg}${theme.ink}` };
};

async function keepThumb(key: string, spec: PlotSpec) {
  if (thumbs.has(key)) return;
  const { theme, sig } = thumbTheme();
  const blob = await exportPlot(spec, {
    width: 240,
    height: 150,
    format: "png",
    scale: 1,
    title: false,
    theme,
    forceWebGL: true,
  }).catch(() => undefined);
  if (!blob) return;
  thumbs.set(key, URL.createObjectURL(blob));
  void putThumb(key, sig(key), blob);
}

function requestThumb(entry: LibraryEntry, agent: PlotRecord[], done: (url: string) => void) {
  const set = waiting.get(entry.key);
  if (set) {
    set.add(done);
    return;
  }
  waiting.set(entry.key, new Set([done]));
  queue.push(async () => {
    try {
      // Drawn in the app's own colors, so a dark theme doesn't get white tiles.
      const { theme, sig } = thumbTheme();
      let blob = await getThumb(entry.key, sig(entry.key));
      const drew = !blob;
      if (!blob) {
        // Heavy plots are never run just for a picture; theirs comes from the user's own Compute.
        if (entry.heavy) return false;
        const spec = await resolveSpec(entry.key, agent);
        blob = await exportPlot(spec, {
          width: 240,
          height: 150,
          format: "png",
          scale: 1,
          title: false,
          theme,
          forceWebGL: true,
        });
        void putThumb(entry.key, sig(entry.key), blob);
      }
      const url = URL.createObjectURL(blob);
      thumbs.set(entry.key, url);
      for (const f of waiting.get(entry.key) ?? []) f(url);
      return drew;
    } finally {
      waiting.delete(entry.key);
    }
  });
  void pump();
}

/**
 * A small picture of the plot for its library row. Saved plots carry their own; research and agent
 * plots are drawn off screen when `visible`. Heavy plots never are (that would run his solver);
 * they show the picture kept from the last time the user computed them.
 */
export function useThumb(entry: LibraryEntry, agent: PlotRecord[], visible: boolean): string | undefined {
  const [url, setUrl] = useState(() => thumbs.get(entry.key));
  useEffect(() => {
    if (thumbs.has(entry.key)) {
      setUrl(thumbs.get(entry.key));
      return;
    }
    if (entry.thumbnail) {
      const u = URL.createObjectURL(entry.thumbnail);
      thumbs.set(entry.key, u);
      setUrl(u);
      return;
    }
    if (!visible) return;
    let live = true;
    requestThumb(entry, agent, (u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [entry, agent, visible]);
  return url;
}
