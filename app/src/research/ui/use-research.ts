import { useEffect, useState } from "react";
import { loadResearch, research, tmUrl } from "@/tm/runtime";
import { HIS_FILE, hisProgram, hisSpec } from "../his-source";
import type { LabGetter, PlotDef } from "../plot-def";
import { plotDefs } from "../plots";

// His data scripts outside the lab set (e.g. assets/sim/lattice-data.js), injected unmodified like
// loadResearch() does, once each.
const extras = new Map<string, Promise<void>>();
function injectExtra(src: string) {
  let p = extras.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = tmUrl(src);
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`failed to load ${src}`));
      document.head.appendChild(s);
    });
    extras.set(src, p);
  }
  return p;
}

// His archive HTML pages, run unmodified in hidden same-origin iframes so their own functions can
// be called. The iframe is laid out off screen at a real size (his code reads canvas sizes) and its
// animation loop is parked, since nothing of it is shown.
const pageWindows = new Map<string, Window>();
const pageLoads = new Map<string, Promise<void>>();
function loadPage(path: string) {
  let p = pageLoads.get(path);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const f = document.createElement("iframe");
      f.src = tmUrl(path);
      f.setAttribute("aria-hidden", "true");
      f.tabIndex = -1;
      f.style.cssText =
        "position:fixed;left:-20000px;top:0;width:1200px;height:800px;border:0;visibility:hidden;pointer-events:none";
      f.onload = () => {
        const w = f.contentWindow;
        if (!w) return reject(new Error(`failed to load ${path}`));
        w.requestAnimationFrame = () => 0;
        pageWindows.set(path, w);
        resolve();
      };
      f.onerror = () => reject(new Error(`failed to load ${path}`));
      document.body.appendChild(f);
    });
    pageLoads.set(path, p);
  }
  return p;
}

// His result files (JSON/CSV), fetched once and kept as the text he wrote.
const dataText = new Map<string, string>();
const dataLoads = new Map<string, Promise<void>>();
function loadData(path: string) {
  let p = dataLoads.get(path);
  if (!p) {
    p = fetch(tmUrl(path)).then(async (r) => {
      if (!r.ok) throw new Error(`failed to load ${path}`);
      dataText.set(path, await r.text());
    });
    dataLoads.set(path, p);
  }
  return p;
}

// lab/viewer.js as text, for his private functions (PlotDef.his), each evaluated once.
let hisText: string | null = null;
let hisLoad: Promise<void> | null = null;
const hisFns = new Map<string, unknown>();
function loadHis() {
  hisLoad ??= fetch(tmUrl(HIS_FILE)).then(async (r) => {
    if (!r.ok) throw new Error(`failed to load ${HIS_FILE}`);
    hisText = await r.text();
  });
  return hisLoad;
}

/** Reads his globals; "page:<path>" gives an evaluator for one of his loaded archive pages,
 * "data:<path>" the text of one of his result files, "his:<name>" a private viewer.js function. */
export const labGet: LabGetter = <T>(name: string) => {
  if (name.startsWith("his:")) {
    if (hisText == null) throw new Error(`${name} is not loaded`);
    const fn = name.slice(4);
    if (!hisFns.has(fn)) hisFns.set(fn, new Function(`return ${hisProgram(hisText, ...hisSpec(fn))}`)()); // global scope, like his scripts
    return hisFns.get(fn) as T;
  }
  if (name.startsWith("data:")) {
    const text = dataText.get(name.slice(5));
    if (text == null) throw new Error(`${name} is not loaded`);
    return text as T;
  }
  if (!name.startsWith("page:")) return research<T>(name);
  const w = pageWindows.get(name.slice(5)) as (Window & { eval: (s: string) => unknown }) | undefined;
  if (!w) throw new Error(`${name} is not loaded`);
  return ((expr: string) => w.eval(expr)) as T;
};

/** Everything the given plots need: the lab scripts, their extra data scripts and archive pages. */
export function loadFor(defs: PlotDef[]) {
  return loadResearch().then(() =>
    Promise.all([
      ...[...new Set(defs.flatMap((d) => d.extraScripts ?? []))].map(injectExtra),
      ...[...new Set(defs.flatMap((d) => d.pages ?? []))].map(loadPage),
      ...[...new Set(defs.flatMap((d) => d.data ?? []))].map(loadData),
      ...(defs.some((d) => d.his?.length) ? [loadHis()] : []),
    ]).then(() => undefined),
  );
}

let ready: Promise<void> | null = null;
/** Loads what every plot needs (several MB of his data and all archive pages); prefer loadFor. */
export function loadAll() {
  ready ??= loadFor(plotDefs);
  return ready;
}

/** Ready once the lab scripts and what `def` needs are loaded (the lab scripts alone without one). */
export function useResearch(def?: PlotDef): { ready: boolean; error: string | null } {
  const [state, setState] = useState<{ ready: boolean; error: string | null }>({ ready: false, error: null });
  useEffect(() => {
    let live = true;
    setState({ ready: false, error: null });
    loadFor(def ? [def] : []).then(
      () => live && setState({ ready: true, error: null }),
      (e: Error) => live && setState({ ready: false, error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [def]);
  return state;
}
