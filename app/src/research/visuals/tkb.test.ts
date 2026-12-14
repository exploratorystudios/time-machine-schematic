// tkb (toolkit levels 12-15 + the toolkit's reflector scene): every demo his page offers has a Visual,
// every def builds finite series against his unmodified lab scripts, and plotted values equal direct
// calls of his functions (plus the numbers his demos print).
import { describe, expect, it, vi } from "vitest";
import type { Series } from "@/plot/contract";
import { decodeParams } from "@/plot/workspace/url";
import { legacyPlot } from "../core";
import { nodeLab, readRepoFile } from "../lab-node";
import type { PlotDef } from "../plot-def";
import { defaultParams, makeSpec } from "../plots";
import {
  CALM_PARTS,
  CALM_PROBE_LABELS,
  CHARGE_KEYS,
  CHARGE_LABELS,
  chargeConfig,
  defs,
  LABELS,
  OPTIONS,
  PRESET_KEYS,
  PRESET_LABELS,
  STASIS_BASE,
  SWEEP_HZ,
  stasisCandidates,
  stasisPresetConfig,
  stasisPresets,
  visuals,
} from "./tkb";

// His pages and solvers run slowly when the whole suite shares the machine.
vi.setConfig({ testTimeout: 180_000 });

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
type Any = any;
const g = (n: string) => get<Any>(n);
const lab = g("fieldLab");
const study = g("clockRateSweepData");
const SLOW = Boolean(process.env.TM_SLOW);

/** A def by id; a retired id resolves through legacyPlot to its plot with the redirect's menu values. */
const def = (id: string): PlotDef => {
  const moved = legacyPlot(id);
  const d = defs.find((x) => x.id === (moved?.id ?? id));
  if (!d) throw new Error(id);
  const q = decodeParams(moved?.p);
  return moved
    ? { ...d, params: d.params?.map((x) => (x.id in q ? { ...x, value: q[x.id] as number } : x)) }
    : d;
};
const at = (id: string, t = 0, params: Record<string, number> = {}) => {
  const d = def(id);
  return d.series(get, { ...defaultParams(d), ...params }, t);
};
function xy(s: Series | undefined) {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line/points series");
  return { x: Array.from(s.x), y: Array.from(s.y), z: Array.from(s.z ?? []), label: s.label };
}
function heat(s: Series | undefined) {
  if (s?.kind !== "heatmap") throw new Error("not a heatmap");
  return s;
}
const labelled = (series: Series[], text: string) => {
  const s = series.find((q) => q.label.includes(text));
  if (!s) throw new Error(`no series labelled "${text}" in: ${series.map((q) => q.label).join(" | ")}`);
  return s;
};

function check(d: PlotDef, series: Series[]) {
  expect(series.length, d.id).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${d.id} ${s.label}`).toBeGreaterThan(0);
      expect(s.x.length).toBe(s.y.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      // a line may break into runs at NaN (the engine starts a new run there); points may not
      const xs = [...s.x];
      const ys = [...s.y];
      const zs = [...(s.z ?? [])];
      const good = (i: number) =>
        Number.isFinite(xs[i]) && Number.isFinite(ys[i]) && (!zs.length || Number.isFinite(zs[i]));
      const gap = (i: number) =>
        Number.isNaN(xs[i]) && Number.isNaN(ys[i]) && (!zs.length || Number.isNaN(zs[i]));
      const ok = xs.every((_, i) => good(i) || (s.kind === "line" && gap(i))) && xs.some((_, i) => good(i));
      expect(ok, `${d.id} ${s.label}`).toBe(true);
    } else if (s.kind === "heatmap" || s.kind === "surface") {
      const v = s.kind === "heatmap" ? s.v : s.z;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter((n) => Number.isFinite(n)).length, `${d.id} ${s.label}`).toBeGreaterThanOrEqual(
        0.9 * v.length,
      );
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
}

// ---- his files, read mechanically ------------------------------------------------------------------

const page = readRepoFile("time_machine.html");
const kitSrc = readRepoFile("lab/toolkit.js");
const experiments = readRepoFile("lab/clock-rate-experiments.js");
const viewer = readRepoFile("lab/viewer.js");

function select(id: string): string[] {
  const m = page.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  if (!m) throw new Error(`no select#${id}`);
  return [...(m[1] as string).matchAll(/<option value="([^"]*)"/g)].map((o) => o[1] as string);
}
/** His option texts of a select, in order (entities as he wrote them). */
function optionTexts(id: string): Record<string, string> {
  const m = page.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  if (!m) throw new Error(`no select#${id}`);
  return Object.fromEntries(
    [...(m[1] as string).matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((o) => [
      o[1] as string,
      o[2] as string,
    ]),
  );
}
const canvases = new Set([...page.matchAll(/<canvas id="([a-z-]+)"/g)].map((m) => m[1]));
const hasButton = (id: string) => page.includes(`<button type="button" id="${id}"`);
const chargeDemo = (value: string) => (value.startsWith("calm-") ? value : `l15-${value}`);
type View = { charge?: string; level?: number; preset?: string; scene?: string; display?: string };
const kitIds = [...kitSrc.matchAll(/^\s*\{id:'([a-z-]+)'/gm)].map((m) => m[1] as string);
const kitViews = [...kitSrc.matchAll(/view:\{([^}]*)\}/g)].map((m) => {
  const view: View = {};
  for (const pair of (m[1] as string).split(",")) {
    const [k, v] = pair.split(":") as [keyof View, string];
    (view as Record<string, unknown>)[k] = k === "level" ? Number(v) : v.replace(/'/g, "");
  }
  return view;
});
// Each GROUPS item has one id and, a few lines down, one view (toolkit.js:9-123).
const kitSteps = kitIds.map((id, i) => ({ id, view: kitViews[i] as View }));
/** showLab (toolkit.js:191-210): which demo a toolkit step opens. */
const kitDemo = (v: View) =>
  v.charge
    ? chargeDemo(v.charge)
    : v.scene
      ? `kit-${v.scene}`
      : v.level === 14
        ? `l14-preset-${v.preset}`
        : v.level === 13
          ? "l13-crystal-map"
          : `l12-beam-${v.display === "pulse" ? "pulse" : "sustained"}`;

/** Every demo levels 12-15 offer, from his option values, canvases and buttons (inventory section 1). */
function expectedDemos(): string[] {
  const out: string[] = [];
  const levels = [...page.matchAll(/<option value="(1[2-5])"/g)].map((m) => Number(m[1]));
  const trace = canvases.has("waves");
  for (const level of levels) {
    if (level === 12)
      for (const mode of select("beam-mode")) {
        if (mode === "near") {
          out.push("l12-chamber-icosahedron");
          if (trace) out.push("l12-near-trace");
          if (canvases.has("beam-chart")) out.push("l12-frequency-sweep");
        } else {
          for (const display of select("pulse-display"))
            out.push(display === "beam" ? "l12-beam-sustained" : `l12-beam-${display}`);
          if (trace) out.push("l12-pulse-trace");
        }
      }
    if (level === 13) {
      out.push("l13-crystal-map");
      if (trace) out.push("l13-crystal-spectrum");
      if (hasButton("crystal-optimize")) out.push("l13-crystal-optimize");
    }
    if (level === 14)
      for (const model of select("stasis-model")) {
        if (model === "wave") {
          out.push("l14-stasis-wave");
          if (trace) out.push("l14-stasis-spectrum");
          if (hasButton("crystal-optimize")) out.push("l14-stasis-ranking");
          // The preset the page marks as its best, and the presets the toolkit steps open.
          out.push(`l14-preset-${select("stasis-preset")[0]}`);
          for (const s of kitSteps) if (s.view.level === 14) out.push(kitDemo(s.view));
        } else {
          out.push(`l14-${model}`);
          if (model === "shells" && trace) out.push("l14-shell-trace");
        }
      }
    if (level === 15) {
      const parts = select("charge-geometry");
      out.push(...parts.map(chargeDemo));
      if (trace && parts.some((v) => v.startsWith("calm-"))) out.push("calm-trace");
    }
  }
  if (canvases.has("beam-clocks")) out.push("receiver-clocks");
  if (canvases.has("kit-canvas")) out.push("kit-reflector");
  return out;
}

describe("tkb covers every toolkit demo of levels 12-15", () => {
  const expected = expectedDemos();
  const have = new Set(visuals.map((v) => v.id));

  it("derives the 37 demos from his page and toolkit", () => {
    expect(new Set(expected).size).toBe(expected.length);
    expect(expected.length).toBe(37);
    expect(select("charge-geometry").length).toBe(14);
    expect(kitSteps.length).toBe(21);
    expect(kitViews.length).toBe(kitIds.length);
  });
  it("has a Visual for each, and nothing else", () => {
    for (const id of expected) expect(have.has(`toolkit-${id}`), id).toBe(true);
    expect(visuals.length).toBe(expected.length);
    expect(have.size).toBe(visuals.length);
  });
  it("every toolkit step opens a demo that has a Visual", () => {
    for (const s of kitSteps)
      expect(have.has(`toolkit-${kitDemo(s.view)}`), `${s.id} -> ${kitDemo(s.view)}`).toBe(true);
  });
  it("visuals are toolkit entries that point at real defs", async () => {
    const { plotDefById } = await import("../plots");
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), `${d.id} is not used by a visual`).toBe(true);
    for (const v of visuals) {
      expect(v.kind).toBe("toolkit");
      expect(v.where).toMatch(/^(time_machine\.html|lab\/toolkit\.js):\d+$/);
      for (const id of v.plots) expect(plotDefById.has(id), `${v.id} -> ${id}`).toBe(true);
      expect(v.plots.length > 0).toBe(v.status === "live");
      if (v.status !== "live") expect(v.reason).toBeTruthy();
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      expect(v.live?.length ?? 0, v.id).toBeGreaterThan(40);
      expect(v.differences?.length ?? 0, v.id).toBeGreaterThan(0);
      for (const d of v.differences ?? []) {
        expect(["cosmetic", "missing-feature", "value"]).toContain(d.severity);
        // A value difference may remain only when its cause is in his own material.
        if (d.severity === "value") expect(d.text, v.id).toMatch(/^His material: /);
      }
    }
  });
  it("slider options are his select options, in his order", () => {
    for (const [id, mine] of Object.entries(OPTIONS)) expect(select(id), id).toEqual([...mine]);
    // Every choice is a menu with his own option texts.
    for (const [id, texts] of Object.entries(LABELS)) {
      const his = optionTexts(id);
      expect(
        select(id).map((v) => his[v]),
        id,
      ).toEqual([...texts]);
    }
    const presetText = optionTexts("stasis-preset");
    expect(PRESET_KEYS.map((k) => presetText[k])).toEqual([...PRESET_LABELS]);
    const chargeText = optionTexts("charge-geometry");
    expect(CHARGE_KEYS.map((k) => chargeText[k])).toEqual([...CHARGE_LABELS]);
    expect(study.readings.map((r: Any) => r.frequencyHz)).toEqual(SWEEP_HZ);
    expect(g("calmChamber").probes.map((q: Any) => q.label)).toEqual(CALM_PROBE_LABELS);
    for (const d of defs)
      for (const q of d.params ?? [])
        if (q.step === 1 && q.min === 0 && q.max > 0 && !["innerRadius"].includes(q.id))
          expect(q.options?.length, `${d.id}.${q.id} is a menu`).toBe(q.max + 1);
    expect(defaultParams(def("l14-preset-S-clock")).preset).toBe(PRESET_KEYS.indexOf("S"));
    expect(defaultParams(def("l14-preset-R-spectrum")).preset).toBe(PRESET_KEYS.indexOf("R"));
    expect(defaultParams(def("l15-charge-shifted-clock")).design).toBe(2);
    expect(defaultParams(def("l15-charge-reflectors-scene")).design).toBe(1);
    const presets = select("stasis-preset");
    expect(presets.filter((k) => (PRESET_KEYS as readonly string[]).includes(k))).toEqual([...PRESET_KEYS]);
    expect(select("charge-geometry").filter((v) => v.startsWith("charge-"))).toEqual([...CHARGE_KEYS]);
    expect(select("charge-geometry").filter((v) => v.startsWith("calm-"))).toEqual(
      Object.keys(g("calmChamber").parts),
    );
    expect(Object.keys(g("temporalCrystal").patterns)).toEqual([...OPTIONS["crystal-pattern"]]);
    expect([...CALM_PARTS]).toEqual(Object.keys(g("calmChamber").parts));
    // one profile plot; each part's old id opens it with that part picked
    expect(defs.filter((d) => d.id.endsWith("-profile")).map((d) => d.id)).toEqual(["calm-all-profile"]);
    CALM_PARTS.forEach((part, i) => {
      expect(defaultParams(def(`${part}-profile`)).part).toBe(i);
    });
    // Page-load defaults of his controls.
    const selected = (id: string) => {
      const m = page.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`));
      const body = (m as RegExpMatchArray)[1] as string;
      return body.match(/<option value="([^"]*)" selected/)?.[1] ?? select(id)[0];
    };
    const index = (id: keyof typeof OPTIONS) =>
      (OPTIONS[id] as readonly string[]).indexOf(selected(id) as string);
    expect(defaultParams(def("l12-icosahedron-scene"))).toEqual({
      array: index("beam-array"),
      frequency: 15,
      phase: index("beam-phase"),
      rocking: index("beam-rocking"),
    });
    expect(defaultParams(def("l12-icosahedron-lag-map")).layer).toBe(index("beam-layer"));
    expect(defaultParams(def("l12-beam-sustained"))).toEqual({
      geometry: index("pulse-geometry"),
      timing: index("pulse-timing"),
      frequency: index("pulse-frequency"),
      cancel: index("pulse-cancel"),
      coupling: index("pulse-coupling"),
      field: 0, // his beam field buttons open on "Wave energy" (beamField = 'energy', viewer.js:1615)
    });
    expect(defaultParams(def("l13-crystal-map"))).toMatchObject({
      pattern: index("crystal-pattern"),
      unit: index("crystal-unit"),
      strength: index("crystal-strength"),
      geometry: index("crystal-geometry"),
      cancel: index("crystal-cancel"),
      coupling: index("crystal-coupling"),
      spacing: 3.16,
      radius: 11,
      cavity: 1.24,
      frequency: 50,
    });
    for (const [id, value] of [
      ["crystal-spacing", "3.16"],
      ["crystal-radius", "11"],
      ["crystal-cavity", "1.24"],
      ["crystal-frequency", "50"],
      ["stasis-focus", "7.78"],
      ["stasis-focus-zone", "1"],
      ["stasis-focus-storage", "5.15"],
      ["stasis-inner-radius", "1"],
      ["stasis-power", "47"],
    ])
      expect(page, id).toMatch(new RegExp(`id="${id}"[^>]*value="${value}"`));
    expect(PRESET_KEYS[defaultParams(def("l14-stasis-scene")).preset as number]).toBe(
      selected("stasis-preset"),
    );
    expect(defaultParams(def("l14-shells"))).toEqual({
      preset: index("stasis-shell-preset"),
      innerRadius: 1,
    });
    expect(defaultParams(def("l14-shell-trace"))).toEqual({
      preset: index("stasis-shell-preset"),
      innerRadius: 1,
      detail: 1,
    });
    expect(defaultParams(def("l14-focus"))).toEqual({ L: 7.78, zone: 1, storage: 5.15, detail: 1 });
    expect(defaultParams(def("kit-reflector"))).toEqual({ layers: 1, tuning: -1.2, spacing: 0, detail: 1 });
    expect(study.readings.length).toBe(54);
    expect(study.readings[15].frequencyHz).toBe(0.32);
    for (const v of ["3", "4.5", "2"]) expect(kitSrc).toContain(`<option value="${v}"`);
    expect(kitSrc).toContain('min="-3" max="3" step="0.02" value="-1.2"');
  });
  it("the copied preset table and candidate list equal his text, evaluated", () => {
    const from = experiments.indexOf("const designedBase=");
    const to = experiments.indexOf("function crystalSelection");
    const his = new Function(
      `${experiments.slice(from, to)}; return {stasisPresets, stasisPresetConfig, stasisCandidates};`,
    )();
    expect(stasisPresets).toEqual(his.stasisPresets);
    for (const key of PRESET_KEYS)
      expect(stasisPresetConfig(STASIS_BASE, stasisPresets[key])).toEqual(
        his.stasisPresetConfig(STASIS_BASE, his.stasisPresets[key]),
      );
    const theirs = his
      .stasisCandidates(STASIS_BASE)
      .filter(([label]: [string]) => label !== "Current design");
    expect(stasisCandidates(STASIS_BASE)).toEqual(theirs);
    expect(theirs.length).toBe(22);
    // Level 15's crystal object and Level 13's probes, as written in his files.
    expect(experiments).toContain(
      "const crystal={pattern:'sc',unit:'point',spacing:1.4,radius:11,cavity:.5,strength:'5',frequency:50e6,geometry:'disk',cancel:'off',coupling:'energy',",
    );
    expect(experiments).toContain("lasers:'mirror',");
    expect(experiments).toContain(
      "stasis:{set:'cube8',phasing:'bright',outer:'none',arms:'off',outerDistance:21,",
    );
    expect(chargeConfig("charge-crystal")).toMatchObject({
      spacing: 1.4,
      lasers: "mirror",
      design: "charge-crystal",
    });
    for (const p of ["p:CRYSTAL_CENTER}", "p:[8,0,0]}", "p:[44,0,0]}", "p:[24,18,0]}", "p:[-24,0,0]}"])
      expect(viewer).toContain(p);
    expect(viewer).toContain("STASIS_WEAK_LAG=.05, STASIS_ANALYSIS_RADIUS=46");
  });
});

describe("tkb defs build finite series from his code", () => {
  for (const d of defs)
    it(d.id, { timeout: 1_800_000 }, () => {
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(
          ({ L: "focus" } as Record<string, string>)[p.id] ?? p.id,
        );
      if (d.slowSeconds && !SLOW) return;
      const t0 = performance.now();
      const spec = makeSpec(d, get);
      const built = performance.now() - t0;
      expect(spec.provenance).toBe("computed-from-austins-model");
      check(d, spec.series);
      if (d.animate) {
        d.series(get, defaultParams(d), 1.6);
        const t1 = performance.now();
        const frame = d.series(get, defaultParams(d), 1.7);
        console.log(`${d.id}: first ${built.toFixed(0)} ms, ${(performance.now() - t1).toFixed(2)} ms/frame`);
        check(d, frame);
      } else console.log(`${d.id}: ${built.toFixed(0)} ms`);
    });
});

describe("tkb plotted values are his numbers", () => {
  const sel = {
    lengthScale: 1,
    mass: study.massKg,
    control: false,
    channel: "phaseReversedExtraLagPerHour",
    selected: study.readings.find((r: Any) => r.frequencyHz === 0.32),
  };
  const hyperSel = { ...sel, pattern: "sync", radiusM: 7, cornerStroke: 0.25 };
  // His play pace for the near-field scene (viewer.js:2671): drive seconds per second of play.
  const pace = (t: number) => (t * 1000 * Math.min(1 / 9500, 0.8 / (1000 * 0.32 * 50)) * 50) % 50;

  it("icosahedron scene and map are chamberBeam.frame at the same time", () => {
    const one = g("chamberBeam").frame(lab, study, sel, 1.0);
    expect(one.radius).toBeCloseTo(4.826014443886569, 12);
    expect(one.differenceScale).toBeCloseTo(1.712142053301232e-23, 35);
    expect(one.sample(one.probes[0].p, true)).toBeCloseTo(-4.676012013545248e-24, 36);
    const f = g("chamberBeam").frame(lab, study, sel, 0);
    const scene = at("l12-icosahedron-scene");
    const centers = xy(labelled(scene, "chamber centres"));
    expect(centers.label).toContain("4.826 m");
    f.chambers.forEach((c: Any, i: number) => {
      expect(centers.x[i]).toBe(c.center[0]);
      expect(centers.z[i]).toBe(c.center[2]);
    });
    const spheres = xy(labelled(scene, "mass spheres"));
    expect(spheres.x.length).toBe(72);
    expect(spheres.x[0]).toBe(f.chambers[0].sources[0].on[0]);
    expect(xy(labelled(scene, "icosahedron edges")).x.length).toBe(61); // 30 edges, each walked out and back
    expect(labelled(scene, "Inside clock").label).toContain(f.sample(f.probes[0].p, true).toExponential(3));
    const inside = xy(labelled(scene, "Inside clock"));
    expect([inside.x[0], inside.y[0], inside.z[0]]).toEqual([2.0751862108712245, 0, 0]);
    // Later frames, the bench array and another frequency: still his frame at his pace.
    for (const t of [1.7, 6.3]) {
      const ft = g("chamberBeam").frame(lab, study, sel, pace(t));
      const later = at("l12-icosahedron-scene", t);
      const c = xy(labelled(later, "chamber centres"));
      ft.chambers.forEach((ch: Any, i: number) => void expect([c.x[i], c.y[i], c.z[i]]).toEqual(ch.center));
      expect(labelled(later, "Outside clock").label).toContain(
        ft.sample(ft.probes[1].p, true).toExponential(3),
      );
      const m = heat(at("l12-icosahedron-lag-map", t)[0]);
      const h = 1.08 * Math.hypot(...(ft.probes[1].p as number[]));
      for (const [i, j] of [
        [10, 10],
        [5, 9],
        [20, 18],
      ] as const) {
        const d = ft.sample([-h + (2 * h * i) / 20, -h + (2 * h * j) / 20, 0], true);
        expect(m.v[j * 21 + i]).toBeCloseTo(
          d == null ? Number.NaN : Math.max(-8, Math.min(8, d / ft.differenceScale)),
          5,
        );
      }
    }
    const bench = g("chamberBeam").frame(
      lab,
      study,
      {
        ...sel,
        lengthScale: study.benchLengthScale,
        mass: study.benchMassKg,
        channel: "extraLagPerHour",
        selected: study.readings[29],
      },
      0,
    );
    const b = xy(
      labelled(at("l12-icosahedron-scene", 0, { array: 1, phase: 0, frequency: 29 }), "chamber centres"),
    );
    bench.chambers.forEach((ch: Any, i: number) => void expect([b.x[i], b.y[i], b.z[i]]).toEqual(ch.center));

    const map = heat(at("l12-icosahedron-lag-map")[0]);
    const half = 1.08 * Math.hypot(...(f.probes[1].p as number[]));
    expect(map.x[1]).toBeCloseTo(10.42, 2);
    const cell = (i: number, j: number) => [-half + (2 * half * i) / 20, -half + (2 * half * j) / 20, 0];
    for (const [i, j] of [
      [10, 10],
      [3, 19],
      [18, 7],
    ] as const) {
      const direct = f.sample(cell(i, j), true);
      const want = direct == null ? Number.NaN : Math.max(-8, Math.min(8, direct / f.differenceScale));
      expect(map.v[j * 21 + i]).toBeCloseTo(want, 5);
    }
    const total = heat(at("l12-icosahedron-lag-map", 0, { layer: 1 })[0]);
    expect(total.v[10 * 21 + 10]).toBeCloseTo(Math.log10(f.sample([0, 0, 0], false)), 5);
  });

  it("Hyper Time Cube scene and map use his Level 15 selection", () => {
    const one = g("chamberBeam").frame(lab, study, hyperSel, 0.5);
    expect(one.radius).toBe(7);
    expect(one.differenceScale).toBeCloseTo(1.9133729264821054e-23, 35);
    expect(one.chambers[0].center[1]).toBeCloseTo(-3.4691, 4);
    expect(one.sample(one.probes[0].p, true)).toBeCloseTo(-1.8727e-22, 25);
    const f = g("chamberBeam").frame(lab, study, hyperSel, 0);
    const centers = xy(labelled(at("l15-hyper-scene"), "chamber centres"));
    expect(centers.label).toContain("7.000 m");
    f.chambers.forEach(
      (ch: Any, i: number) => void expect([centers.x[i], centers.y[i], centers.z[i]]).toEqual(ch.center),
    );
    expect(Math.hypot(centers.x[0] as number, centers.y[0] as number, centers.z[0] as number)).toBeCloseTo(
      7,
      12,
    );
    for (const t of [0, 1.7, 6.3]) {
      const ft = g("chamberBeam").frame(lab, study, hyperSel, t ? pace(t) : 0);
      const c = xy(labelled(at("l15-hyper-scene", t), "chamber centres"));
      ft.chambers.forEach((ch: Any, i: number) => void expect([c.x[i], c.y[i], c.z[i]]).toEqual(ch.center));
      const map = heat(at("l15-hyper-lag-map", t)[0]);
      const h = 1.08 * Math.hypot(...(ft.probes[1].p as number[]));
      for (const [i, j] of [
        [10, 10],
        [4, 19],
        [19, 6],
      ] as const) {
        const d = ft.sample([-h + (2 * h * i) / 20, -h + (2 * h * j) / 20, 0], true);
        expect(map.v[j * 21 + i]).toBeCloseTo(
          d == null ? Number.NaN : Math.max(-8, Math.min(8, d / ft.differenceScale)),
          5,
        );
      }
    }
  });

  it("near trace is frame.sample at the two probes; the run's mean is his sweep reading", () => {
    const series = at("l12-near-trace");
    const inside = xy(series[0]);
    const outside = xy(series[1]);
    expect(inside.x.length).toBe(961);
    expect((inside.x[960] as number) - (inside.x[0] as number)).toBeCloseTo(5, 12);
    for (const i of [0, 37, 296, 960]) {
      const f = g("chamberBeam").frame(lab, study, sel, inside.x[i]);
      expect(inside.y[i]).toBe(f.sample(f.probes[0].p, true));
      expect(outside.y[i]).toBe(f.sample(f.probes[1].p, true));
    }
    // His timeline over the whole 50 s run reproduces the sweep's stored inside reading (per second).
    const count = Math.ceil(50 * Math.max(48, 16 * 0.32));
    expect(count).toBe(2400);
    const tl = g("emittedPulse").timeline(50, count, [{}, {}]);
    tl.advance((u: number) => {
      const f = g("chamberBeam").frame(lab, study, sel, u);
      return f.probes.map((q: Any) => f.sample(q.p, true));
    }, count + 1);
    expect(tl.read(0, 50).lag / 50 / 1.5663642884927857e-24).toBeCloseTo(1, 3);
    expect(inside.label).toContain("accumulated 0.000e+0 s");
    const later = xy(at("l12-near-trace", 6.3)[0]);
    expect(later.label).toContain(`accumulated ${tl.read(0, pace(6.3)).lag.toExponential(3)} s`);
    for (const i of [3, 60, 481, 959]) {
      const f = g("chamberBeam").frame(lab, study, sel, later.x[i]);
      expect(later.y[i]).toBe(f.sample(f.probes[0].p, true));
    }
  });

  it("base chamber: his ten solids with the pairs in step", () => {
    // His view's clock: phase 0 → 1 in 9.5 s over his 2 s window (min of the 5 s cycle and 4 spins).
    const cfg = { ...lab.configuration(1, 0, false, "all"), pattern: "sync" };
    expect(Math.min(cfg.period, 4 / g("temporalSources").defaultSpin(cfg))).toBe(2);
    for (const [play, near] of [
      [0, 0],
      [0.59375, 0.125],
      [8.075, 1.7],
      [9.5 + 2.375, 0.5],
    ] as const) {
      const t = ((play / 9.5) % 1) * 2;
      expect(t).toBeCloseTo(near, 12);
      const parts = lab.chamberLocal(t, lab.research.s, "sync");
      const series = at("l15-chamber-scene", play);
      const bodies = xy(series[0]);
      const want = parts.filter((q: Any) => q.type === "body");
      expect(bodies.x.length).toBe(6);
      want.forEach((q: Any, i: number) => void expect([bodies.x[i], bodies.y[i], bodies.z[i]]).toEqual(q.p));
      const magnets = xy(series[1]);
      const m = parts.filter((q: Any) => q.type === "magnet");
      expect([magnets.x[2], magnets.y[2], magnets.z[2]]).toEqual(m[2].p);
      // In step: all six spheres are the same distance out (2 m at t = 0, 1.997 m at t = 0.125).
      const radii = want.map((q: Any) => Math.hypot(...(q.p as number[])));
      for (const r of radii) expect(r).toBeCloseTo(radii[0], 9);
      if (t === 0) expect(radii[0]).toBeCloseTo(2, 9);
      if (t === 0.125) expect(radii[0]).toBeCloseTo(1.997, 3);
      // trails end on his snapshot now and start 0.45 s back; the springs are his paintChargeChamber's
      const spheres = xy(labelled(series, "Sphere trails"));
      [spheres.x[144], spheres.y[144], spheres.z[144]].forEach(
        (v, k) => void expect(v).toBeCloseTo(want[0].p[k], 12),
      );
      const back = lab
        .chamberLocal(t - 0.45, lab.research.s, "sync")
        .filter((q: Any) => q.type === "body")[0].p;
      [spheres.x[0], spheres.y[0], spheres.z[0]].forEach((v, k) => void expect(v).toBeCloseTo(back[k], 12));
      expect(xy(labelled(series, "volume spring")).x.length).toBe(6 * 22 * 3);
    }
  });

  it("frequency sweep is his data file", () => {
    const series = at("l12-frequency-sweep");
    const original = xy(series[0]);
    const reversed = xy(series[1]);
    expect(original.x.length).toBe(54);
    study.readings.forEach((r: Any, i: number) => {
      expect(original.x[i]).toBe(r.frequencyHz);
      expect(original.y[i]).toBe(r.inside.extraLagPerHour);
      expect(reversed.y[i]).toBe(r.inside.phaseReversedExtraLagPerHour);
    });
    expect(original.y[15]).toBe(1.843512654040581e-21);
    expect(reversed.y[15]).toBe(5.638911438574029e-21);
    expect(reversed.label).toContain("1.566e-24");
    const target = xy(at("l12-frequency-sweep", 0, { probe: 1 })[1]);
    expect(target.y[15]).toBe(-1.1844839293099362e-21);
    const control = xy(at("l12-frequency-sweep", 0, { rocking: 1 })[0]);
    expect(control.x).toEqual([0.16, 0.32, 0.6, 2]);
  });

  const model = (geometry: string, timing = "focus", cancel = "off") =>
    g("emittedPulse").model({ geometry, timing, frequency: 50e6, coupling: "square", cancel }, lab.C);

  // His sustainedBeam (viewer.js:1112-1134), run as he wrote it, and his cell value written out.
  const hisBeam = (m: Any) => g("his:sustainedBeam|beamRunState")({ beamRunState: {} })(m);
  const db = (w: Any, If: number) => 10 * Math.log10(Math.max(1e-9, (w[0] ** 2 + w[1] ** 2) / If));
  const F = {
    rounded: g("his:rounded"),
    distanceText: g("his:distanceText"),
    sci: g("his:sci"),
    lag: g("his:lag"),
  };

  it("sustained beam: his sustainedBeam on his 0.5 m grid, with his note's numbers", () => {
    const m = model("disk");
    const fw = m.steadyWave(m.focus);
    const If = fw[0] ** 2 + fw[1] ** 2;
    const B = hisBeam(m);
    const series = at("l12-beam-sustained");
    const map = heat(series[0]);
    expect([map.nx, map.ny]).toEqual([169, 73]);
    expect([map.x, map.y]).toEqual([
      [-32, 52],
      [-18, 18],
    ]);
    expect(map.v[36 * 169 + 112]).toBeCloseTo(0, 6); // the focus [24, 0, 0]
    for (const [i, j] of [
      [40, 10],
      [70, 30],
      [150, 60],
    ] as const) {
      expect(map.v[j * 169 + i]).toBeCloseTo(db(m.steadyWave([-32 + 0.5 * i, -18 + 0.5 * j, 0]), If), 4);
      expect(map.v[j * 169 + i]).toBeCloseTo(B.axial.at(i, j).db, 5);
    }
    expect(map.contours).toEqual([-3, -10]);
    const A = m.steady(m.focus);
    expect(A).toBeCloseTo(0.018466, 6);
    expect(B.A).toBeCloseTo(A, 12);
    expect(m.steadyLag(A)).toBeCloseTo(8.5272e-5, 9);
    expect(B.width).toBeCloseTo(12.5, 6);
    expect(map.label).toContain("Width at the focus: 12.5 m");
    expect(map.label).toContain(`loses ${F.lag(3600 * m.steadyLag(A))}`);
    const f = g("his:temporalEnergyFactor|element")({ element: () => ({ value: "scalar" }) })();
    expect(f).toBe(320012);
    expect(map.label).toContain(`the beam carries ≈ ${F.sci(B.power * f)} W`);
    expect(map.label).toContain("113 emitters");
    expect(xy(labelled(series.slice(1), "113 emitters")).x.length).toBe(113);
    // The back-wave canceller: 226 emitters, 0.17% behind.
    const cancel = at("l12-beam-sustained", 0, { cancel: 1 });
    const mc = model("disk", "focus", "endfire");
    expect(hisBeam(mc).back).toBeCloseTo(0.00172, 5);
    expect(heat(cancel[0]).label).toContain(`behind the array ${F.rounded(100 * hisBeam(mc).back)}%`);
    expect(xy(labelled(cancel, "rear-layer")).x.length).toBe(113);

    const cross = heat(at("l12-beam-cross-section")[0]);
    expect(cross.v[24 * 49 + 24]).toBeCloseTo(0, 6);
    for (const [i, j] of [
      [30, 9],
      [4, 40],
      [24, 31],
    ] as const) {
      expect(cross.v[j * 49 + i]).toBeCloseTo(db(m.steadyWave([24, -12 + 0.5 * i, -12 + 0.5 * j]), If), 4);
      expect(cross.v[j * 49 + i]).toBeCloseTo(B.cross.at(i, j).db, 5);
    }
    expect(cross.range).toEqual([-30, 3]);
    expect(map.range).toEqual([-30, 3]);
  });

  it("Temporal Laser: the dish's 48 emitters on his 0.6 m grid, 2.6 m spot, 11.13% behind", () => {
    const m = model("dish");
    const B = hisBeam(m);
    const series = at("l15-laser-beam");
    const map = heat(series[0]);
    expect(m.steady(m.focus)).toBeCloseTo(0.0093555, 7);
    expect([map.nx, map.ny]).toEqual([138, 168]);
    expect(map.label).toContain("Width at the focus: 2.6 m");
    expect(F.rounded(100 * B.back)).toBe("11.13");
    expect(map.label).toContain("behind the array 11.13%");
    const em = xy(labelled(series.slice(1), "48 emitters"));
    expect(em.x[0]).toBe(m.emitters[0].p[0]);
    const fw = m.steadyWave(m.focus);
    for (const [i, j] of [
      [20, 60],
      [54, 50],
      [120, 150],
    ] as const) {
      expect(map.v[j * 138 + i]).toBeCloseTo(
        db(m.steadyWave([-30 + 0.6 * i, -50 + 0.6 * j, 0]), fw[0] ** 2 + fw[1] ** 2),
        4,
      );
      expect(map.v[j * 138 + i]).toBeCloseTo(B.axial.at(i, j).db, 5);
    }
    const cross = heat(at("l15-laser-cross-section")[0]);
    expect(cross.v[24 * 49 + 24]).toBeCloseTo(0, 6);
    expect(cross.v[10 * 49 + 30]).toBeCloseTo(B.cross.at(30, 10).db, 5);
  });

  it("pulse cloud dots are his envelope over compareScale", () => {
    const m = model("disk");
    expect(m.period).toBeCloseTo(2.966485496610375e-7, 20);
    expect(m.compareScale).toBe(0.01875);
    // A still is his phase 0, before firing: no dots, every emitter idle.
    const still = at("l12-beam-pulse");
    expect(still.some((q) => q.label.includes("grid points"))).toBe(false);
    expect(xy(labelled(still, "113 emitters idle")).x.length).toBe(113);
    // Mid-pulse at the focus, at his play pace (phase = t / 9.5 s).
    const now = m.at(m.focus).earliest + m.pulseWidth / 2;
    const series = at("l12-beam-pulse", (9.5 * now) / m.period);
    const strong = xy(labelled(series, "over 50%"));
    strong.x.forEach((x, i) => {
      const n = m.at([x, strong.y[i], strong.z[i]]).sample(now, true) / m.compareScale;
      expect(n).toBeGreaterThanOrEqual(0.5);
    });
    let count = 0;
    for (let i = 0; i <= 30; i++)
      for (let j = -5; j <= 5; j++)
        for (let k = -5; k <= 5; k++) {
          const a = m.at([-12 + 2 * i, 1.8 * j, 1.8 * k]);
          if (a && a.sample(now, true) / m.compareScale >= 0.5) count++;
        }
    expect(strong.x.length).toBe(count);
    expect(labelled(series, "Focus").label).toContain(m.lag(m.at(m.focus).sample(now)).toExponential(2));

    const single = model("single", "flat");
    expect(single.steady(single.focus)).toBeCloseTo(0.01875, 12);
    const t = single.at(single.focus).earliest + single.pulseWidth / 2;
    const one = at("l15-emitter-pulse", (9.5 * t) / single.period);
    expect(labelled(one, "Focus").label).toContain(
      single.lag(single.at(single.focus).sample(t)).toExponential(2),
    );
    const idle = xy(labelled(at("l15-emitter-pulse"), "1 emitters idle"));
    expect([idle.x[0], idle.y[0], idle.z[0]]).toEqual([0, 0, 0]);
    for (const play of [2, 3.1, 5, 12]) {
      const now = Math.min(1, play / 9.5) * single.period;
      const frame = at("l15-emitter-pulse", play);
      single.probes.forEach(
        (q: Any) =>
          void expect(labelled(frame, q.label).label).toContain(
            single.lag(single.at(q.p).sample(now)).toExponential(2),
          ),
      );
    }
  });

  it("pulse trace is model.lag of the wave at his five probes", () => {
    const m = model("disk");
    const series = at("l12-pulse-trace");
    expect(series.length).toBe(7);
    m.probes.forEach((q: Any, j: number) => {
      const s = xy(series[j]);
      expect(s.label).toContain(q.label);
      for (const i of [60, 128, 200])
        expect(s.y[i]).toBe(m.lag(m.at(q.p).sample(((s.x[i] as number) / 1e9) as number)));
    });
    expect(xy(series[1]).label).toContain("2.44×");
    expect(series[6]).toMatchObject({ kind: "hline", y: 0 });
    // His clock cards (viewer.js:2566-2568): exact integral of the linear part + his timeline of the excess.
    const paths = m.probes.map((q: Any) => m.at(q.p));
    const excess = g("emittedPulse").timeline(m.period, 1536, m.probes);
    excess.advance((u: number) => paths.map((a: Any) => m.nonlinearLag(a.sample(u))), 1537);
    const card = (i: number, u: number) => paths[i].integral(u) + (excess.read(i, u)?.lag ?? 0);
    expect(xy(series[1]).label).toContain(`accumulated ${card(1, 0).toExponential(2)} s`);
    for (const t of [3, 6.2, 9.5]) {
      const u = Math.min(1, t / 9.5) * m.period;
      const frame = at("l12-pulse-trace", t);
      m.probes.forEach(
        (_: Any, i: number) =>
          void expect(xy(frame[i]).label).toContain(`accumulated ${card(i, u).toExponential(2)} s`),
      );
    }
    expect(card(1, m.period)).toBeGreaterThan(0);
  });

  // crystalSolve (viewer.js:1268-1277), called directly.
  const solve13 = (frequency = 50e6, spacing = 3.16, cavity = 1.24) => {
    const beam = g("emittedPulse").model(
      { geometry: "disk", timing: "focus", frequency, coupling: "square", cancel: "off" },
      lab.C,
    );
    const k = (lab.TAU * frequency) / lab.C;
    const sites = g("temporalCrystal").build({
      pattern: "sc",
      spacing,
      radius: 11,
      cavity,
      unit: "point",
      center: [24, 0, 0],
    });
    const sol = g("temporalCrystal").solve(sites, k, 5, beam.steadyWave);
    const inten = (p: number[]) => {
      const v = sol.field(p);
      return v[0] ** 2 + v[1] ** 2;
    };
    const inten0 = (p: number[]) => {
      const v = beam.steadyWave(p);
      return v[0] ** 2 + v[1] ** 2;
    };
    return { beam, sites, sol, I: inten, I0: inten0, core: inten([24, 0, 0]) / inten0([24, 0, 0]) };
  };

  it("Level 13 map: core × 217, 178 sites, his probe lags", () => {
    const r = solve13();
    expect(r.core).toBeCloseTo(216.55971021495887, 6);
    const series = at("l13-crystal-map");
    const map = heat(series[0]);
    // His note prints the core with his four-digit format (viewer.js:1400).
    expect(F.rounded(r.core)).toBe("216.6");
    expect(map.label).toContain("Core intensity × 216.6");
    expect(labelled(series, "178 sites").label).toContain("Bragg spacing 2.998 m");
    expect(g("temporalCrystal").braggSpacing("sc", lab.C / 50e6)).toBeCloseTo(2.99792458, 9);
    // His crystalMap axial plane: x −6…42, y −16…16, every 0.5 m (viewer.js:1333).
    expect(map.x).toEqual([-6, 42]);
    expect(map.y).toEqual([-16, 16]);
    expect([map.nx, map.ny]).toEqual([97, 65]);
    expect(map.v[32 * 97 + 60]).toBeCloseTo(10 * Math.log10(r.core), 4); // the core [24, 0, 0]
    const hisMap = g("his:crystalMap")({ run: { solution: r.sol, I0: r.I0 }, crystal: { radius: 11 } });
    for (const [i, j] of [
      [22, 4],
      [10, 40],
      [88, 33],
    ] as const) {
      expect(map.v[j * 97 + i]).toBeCloseTo(
        10 * Math.log10(Math.max(1e-9, r.I([-6 + 0.5 * i, -16 + 0.5 * j, 0]) / r.I0([24, 0, 0]))),
        4,
      );
      expect(map.v[j * 97 + i]).toBeCloseTo(hisMap.axial.at(i, j).db, 5);
    }
    expect(map.contours).toEqual([0, 10]);
    expect(map.range?.[0]).toBe(-25);
    // Top of his colour scale: max(6, the brightest cell within the crystal radius), viewer.js:1348.
    const inside = hisMap.axial.cells.filter(
      (c: Any) => c.db !== null && Math.hypot(c.p[0] - 24, c.p[1]) < 11,
    );
    expect(map.range?.[1]).toBeCloseTo(Math.max(6, ...inside.map((c: Any) => c.db)), 4);
    const A = Math.hypot(...(r.sol.field([24, 0, 0]) as number[]));
    expect(A).toBeCloseTo(0.27174, 5);
    expect(r.beam.steadyLag(A)).toBeCloseTo(0.019937, 6);
    expect(labelled(series, "Crystal core").label).toContain(g("his:fractionText")(r.beam.steadyLag(A)));
    expect(map.label).toContain(`loses ${F.lag(3600 * r.beam.steadyLag(A))}`);
    // Twelve chambers per site is more than his 900-scatterer limit.
    expect(at("l13-crystal-map", 0, { unit: 1 })[0]?.label).toContain("2136 scatterers: too many");
    // Other strengths (inventory): 1 → 0.0722.
    expect(heat(at("l13-crystal-map", 0, { strength: 3 })[0]).label).toContain("Core intensity × 0.07219");
  });

  it("Level 13 spectrum: his 49 solves over ±18%", () => {
    const series = at("l13-crystal-spectrum");
    const core = xy(series[0]);
    const past = xy(series[1]);
    expect(core.x.length).toBe(49);
    expect(core.x[0]).toBeCloseTo(41, 9);
    expect(core.y[24]).toBeCloseTo(216.55971021495887, 6);
    expect(core.y[0]).toBeCloseTo(0.0464, 4);
    expect(past.y[0]).toBeCloseTo(0.0575, 4);
    expect(past.y[24]).toBeCloseTo(0.0504, 4);
    const r = solve13(50e6 * (1 - 0.18 + (2 * 0.18 * 29) / 48));
    expect(core.x[29]).toBeCloseTo(51.875, 9);
    expect(core.y[29]).toBeCloseTo(r.core, 9);
    expect(core.y[29]).toBeCloseTo(3.544, 3);
    expect(past.y[29]).toBeCloseTo(r.I([44, 0, 0]) / r.I0([44, 0, 0]), 9);
    // His crystalQuality on the same 49 solves, printed as his note prints it.
    const sweep = core.x.map((_, i) => ({
      f: 50e6 * (1 - 0.18 + (0.36 * i) / 48),
      core: core.y[i],
      past: past.y[i],
    }));
    expect(sweep[29]?.f).toBeCloseTo(51.875e6, 3);
    const q = g("his:crystalQuality")(sweep, 50e6);
    const marker = xy(series[2]).label;
    if (q) expect(marker).toContain(`Q ≈ ${F.rounded(q.q)}`);
    else expect(marker).toContain("no core resonance");
    // Values under ×0.01 sit on his axis floor.
    for (const v of [...core.y, ...past.y]) expect(v).toBeGreaterThanOrEqual(0.01);
  });

  it("Level 13 search: each dot is his solve at that spacing and hollow core", () => {
    const series = at("l13-crystal-optimize");
    const coarse = series[0];
    if (coarse?.kind !== "points") throw new Error("not points");
    const bragg = g("temporalCrystal").braggSpacing("sc", lab.C / 50e6);
    const tries: [number, number][] = [];
    for (let a = bragg * 0.82; a <= bragg * 1.25; a += bragg * 0.02)
      for (const f of [0.45, 0.55, 0.62, 0.7, 0.8, 0.92]) tries.push([a, f * bragg]);
    expect(coarse.x.length).toBe(tries.length);
    expect(coarse.label).toContain(`${tries.length} layouts`);
    for (const i of [0, 13, 77, tries.length - 1]) {
      const [a, cav] = tries[i] as [number, number];
      expect(coarse.x[i]).toBe(a);
      expect(coarse.y[i]).toBe(cav);
      expect(coarse.c?.[i]).toBeCloseTo(Math.log10(solve13(50e6, a, cav).core), 6);
    }
    expect(xy(series[1]).x.length).toBe(25);
    const best = labelled(series, "Best:");
    const m = best.label.match(/spacing ([\d.]+) m, core ([\d.]+) m → core intensity × ([\d.,]+)\./);
    if (!m) throw new Error(best.label);
    const top = Math.max(...Array.from(coarse.c ?? []).map((v) => 10 ** v));
    expect(Number((m[3] as string).replace(/,/g, ""))).toBeGreaterThanOrEqual(
      Number(top.toPrecision(4)) * 0.9999,
    );
    const bx = xy(best);
    expect(bx.x[0]?.toFixed(2)).toBe(m[1]);
    expect(bx.y[0]?.toFixed(2)).toBe(m[2]);
    expect(F.rounded(solve13(50e6, bx.x[0], bx.y[0]).core)).toBe(m[3]);
    expect(labelled(series, "Bragg spacing").label).toContain("Bragg spacing 2.998 m");
  });

  const sww = g("createStasisWave")(
    { C: lab.C, G: lab.G, TAU: lab.TAU },
    g("createEmittedPulse")(),
    g("createTemporalCrystal")(),
    600,
  );
  const preset = (key: string) => stasisPresetConfig(STASIS_BASE, stasisPresets[key]);

  it("Level 14 scene: preset A is 250 cubes with core × 373.06", () => {
    const run = sww.solve(preset("A"));
    expect(run.core).toBeCloseTo(373.0643, 3);
    const series = at("l14-stasis-scene");
    const cubes = xy(labelled(series, "250 crystal cubes"));
    expect([cubes.x[7], cubes.y[7], cubes.z[7]]).toEqual(run.sites[7]);
    expect(labelled(series, "beam lines").label).toContain(`× ${Number(run.core).toPrecision(6)}`);
    expect(labelled(series, "beam lines").label).toContain("8 beam lines");
    const em = xy(labelled(series, "laser emitters"));
    expect(em.x.length).toBe(8 * 48);
    expect([em.x[0], em.y[0], em.z[0]]).toEqual(run.frames[0].toWorld(run.beam.emitters[0].p));
    // Mantle (S): 712 cubes, of which 250 are Crystal A; T has 168 arm cubes.
    for (const i of [0, 100, 249]) expect([cubes.x[i], cubes.y[i], cubes.z[i]]).toEqual(run.sites[i]);
    const s = at("l14-preset-S-scene");
    expect(at("l14-stasis-scene", 0, { preset: 2 }).map((q) => q.label)).toEqual(s.map((q) => q.label));
    const mirror = sww.solve(preset("M"));
    const me = xy(labelled(at("l14-preset-M-scene"), "mirror-symmetric laser emitters"));
    expect(me.x.length).toBe(2696);
    for (const i of [0, 1000, 2695]) expect([me.x[i], me.y[i], me.z[i]]).toEqual(mirror.emitters[i].p);
    expect(labelled(at("l14-preset-P-scene"), "beam lines").label).toContain("× 456.175");
    expect(labelled(s, "250 Crystal A cubes")).toBeTruthy();
    expect(labelled(s, "462 Temporal Mantle")).toBeTruthy();
    expect(labelled(s, "beam lines").label).toContain("× 8340.27");
    expect(labelled(at("l14-stasis-scene", 0, { preset: 6 }), "168 crystal-arm cubes")).toBeTruthy();
  });

  it("Level 14 clock: analyze(A) gives lag per watt 1.0614e-51 and 0.999894 s/s at 10^47 W", {
    timeout: 120_000,
  }, () => {
    const m = sww.analyze(preset("A"), { radius: 46, radial: 36 });
    expect(m.lagPerW / 1.06141e-51).toBeCloseTo(1, 4);
    expect(m.power / 2.5555e50).toBeCloseTo(1, 3);
    const series = at("l14-stasis-clock");
    const lag = xy(series[0]);
    const tide = xy(series[1]);
    for (const i of [0, 60, 170, 220]) {
      expect(lag.y[i]).toBe(m.lagPerW * 10 ** (lag.x[i] as number));
      expect(tide.y[i]).toBe(m.tidePerW * 10 ** (tide.x[i] as number));
    }
    expect(lag.x[170]).toBeCloseTo(47, 9);
    expect(tide.y[170]).toBe(m.tidePerW * 10 ** (tide.x[170] as number));
    expect((tide.y[170] as number) / 8.025e11).toBeCloseTo(1, 3);
    const dot = xy(series[3]);
    expect(dot.x[0]).toBe(47);
    expect(1 - (dot.y[0] as number)).toBeCloseTo(0.99989386, 8);
    expect(dot.label).toContain("held core runs 0.999894 s/s");
  });

  it("Level 14 resonance: his 25 re-solves, peak 392 at 49.917 MHz", () => {
    const series = at("l14-stasis-spectrum");
    const core = xy(series[0]);
    expect(core.x.length).toBe(25);
    expect(core.x[0]).toBeCloseTo(49.5, 9);
    expect(core.y[0]).toBeCloseTo(147.8, 1);
    expect(core.y[12]).toBeCloseTo(373.0643, 3);
    expect(core.y[10]).toBeCloseTo(392.1, 1);
    expect(core.y[24]).toBeCloseTo(61.61, 2);
    expect(core.y[17]).toBe(sww.solve(preset("A"), 50e6 * (1 - 0.01 + (0.02 * 17) / 24)).core);
    expect(core.label).toContain("at 49.917 MHz");
  });

  it.skipIf(!SLOW)(
    "slow: reflector and Mantle clocks, the ranking and the charge designs",
    { timeout: 1_800_000 },
    () => {
      const p = sww.analyze(preset("P"), { radius: 46, radial: 36 });
      const s = sww.analyze(preset("S"), { radius: 46, radial: 36 });
      const r = sww.analyze(preset("R"), { radius: 46, radial: 36 });
      expect(s.lagPerW / p.lagPerW).toBeCloseTo(38.3, 0);
      expect(r.lagPerW / p.lagPerW / 12519).toBeCloseTo(1, 2);
      const dot = xy(at("l14-stasis-clock", 0, { preset: 1 })[3]);
      expect(dot.x[0]).toBe(45.6);
      expect(dot.y[0]).toBe(r.lagPerW * 10 ** 45.6);
      expect(dot.label).toContain("held core runs 0.952319 s/s");
      expect(dot.label).toContain("tide 3.852e+14");
      const best = xy(at("l14-stasis-clock", 0, { preset: 0 })[3]);
      expect(best.y[0]).toBe(dot.y[0]);

      const ranking = at("l14-stasis-ranking");
      expect(ranking.length).toBe(23);
      const first = xy(ranking[0]);
      expect(first.label).toContain("1 · Temporal reflectors");
      expect(first.y[0]).toBe(3600 * r.lagPerW * 10 ** 47);
      expect(xy(ranking[1]).label).toContain("2 · Matched shell");

      const flat = [3.4501e-52, 3.3666e-52, 6.8221e-50];
      const rate = [0.99999585, 0.99999595, 0.99933332];
      CHARGE_KEYS.forEach((name, i) => {
        const m = sww.analyze(chargeConfig(name), { radius: 46, radial: 36 });
        expect(m.lagPerW / (flat[i] as number)).toBeCloseTo(1, 3);
        const id = i === 0 ? "l15-charge-clock" : `l15-${name}-clock`;
        expect(defaultParams(def(id)).design).toBe(i);
        const d = xy(at(id)[3]);
        if (i < 2) {
          expect(d.y[0]).toBe(m.lagPerW * 10 ** (d.x[0] as number));
          expect(1 - (d.y[0] as number)).toBeCloseTo(rate[i] as number, 7);
        } else {
          // His default Wave solve (gravity at 1/1000): lagPerW becomes study.ratio × CHARGE_FLAT_LAG_PER_W.
          const want = sww.designs[name].study.ratio * g("his:CHARGE_FLAT_LAG_PER_W");
          expect(g("his:CHARGE_FLAT_LAG_PER_W")).toBe(4.008e-48);
          expect((d.y[0] as number) / (want * 10 ** (d.x[0] as number))).toBeCloseTo(1, 12);
        }
      });
    },
  );

  it("shells: his staircase, means 0.009511 and 0.008645", () => {
    const S = g("stasisShells");
    const nested = S.create("nested", 1, lab.C, lab.G);
    expect(nested.mean).toBe(0.009511404036138845);
    const series = at("l14-shells");
    const rate = xy(series[0]);
    const fr = nested.frame(0);
    for (const i of [0, 100, 250, 319]) expect(rate.y[i]).toBe(fr.rateAt(rate.x[i]));
    const dots = xy(series[1]);
    expect(dots.x).toEqual(nested.radii);
    expect(dots.x[15]).toBe(32768);
    expect(dots.label).toContain("16 shells");
    // His note: mass in solar masses (levelEight.SUN), his four-digit format.
    expect(dots.label).toContain(`mass ${F.rounded(nested.mass / g("levelEight").SUN)} solar masses`);
    expect(nested.mass).toBeCloseTo(1.324e31, -28);
    expect(dots.label).toContain(`Outer radius ${F.distanceText(32768)}`);
    expect(dots.label).toContain("The assumed shell material passed the local radial stability screen.");
    expect(rate.label).toContain(`ticks for ${g("his:duration")(3600 * nested.mean)} per distant hour`);
    expect(xy(at("l14-shells", 0, { preset: 1 })[1]).x.length).toBe(63);
    const light = S.create("light", 1, lab.C, lab.G);
    expect(light.mean).toBeCloseTo(0.0062136, 7);
    expect(xy(at("l14-shells", 0, { preset: 4 })[1]).label).toContain("Radially unstable equilibrium.");
    // The breathing arrangement at three phases.
    const moving = S.create("breathing", 1, lab.C, lab.G);
    for (const t of [2, 4, 7]) {
      const frame = moving.frame(t / 9.5);
      const live = xy(at("l14-shells", t, { preset: 2 })[0]);
      for (const i of [10, 200, 300]) expect(live.y[i]).toBe(frame.rateAt(live.x[i]));
      expect(xy(at("l14-shells", t, { preset: 2 })[1]).x[15]).toBe(frame.radius);
    }

    const breathing = S.create("breathing", 1, lab.C, lab.G);
    expect(breathing.mean).toBe(0.008644838933233498);
    const trace = at("l14-shell-trace", 0, { preset: 2 });
    const line = xy(trace[0]);
    expect(line.x.length).toBe(181);
    expect(line.x[180]).toBe(breathing.period);
    expect(line.x[90]).toBeCloseTo(breathing.period / 2, 15);
    expect(xy(at("l14-shells", 0, { preset: 2 })[0]).label).toContain(
      `Rate swings from ${breathing.range[0].toPrecision(4)} to ${breathing.range[1].toPrecision(4)} s/s`,
    );
    for (const i of [0, 45, 90, 180]) expect(line.y[i]).toBe(breathing.frame(i / 180).rate);
    expect(line.y[0]).toBeCloseTo(0.010527, 6);
    expect(line.y[90]).toBeCloseTo(0.0062912, 7);
    expect(trace[2]).toMatchObject({ kind: "hline", y: 0.01 });
    expect(line.label).toContain(`cycle mean ${breathing.mean.toPrecision(5)} s/s`);
    expect(xy(trace[0]).label).toContain(`0 s to ${g("his:duration")(breathing.period)}`);
    // The cursor: a still is his phase 0; then his pace, phase = t / 9.5 s.
    expect(xy(trace[1]).x).toEqual([0, 0]);
    expect(xy(at("l14-shell-trace", 4.75, { preset: 2 })[1]).x[0]).toBeCloseTo(breathing.period / 2, 15);
    // A stationary arrangement: one hour, 34.241 s on the centre clock.
    expect(nested.frame(1).elapsed).toBeCloseTo(34.241, 3);
    const flat = at("l14-shell-trace");
    expect(new Set(xy(flat[0]).y)).toEqual(new Set([nested.mean]));
    expect(xy(flat[0]).x[180]).toBe(3600);
    expect(xy(flat[0]).label).toContain(`Center clock rate ${nested.frame(0).rate.toPrecision(5)} s/s`);
  });

  it("focus: his well at 10^7.78, mean 0.0085778", () => {
    const F = g("stasisFocus").create({ focus: 10 ** 7.78, zone: 1, storage: 5.15e-3 }, lab.C, lab.G);
    expect(F.mean).toBeCloseTo(0.008577791198031898, 12);
    const series = at("l14-focus");
    const well = xy(series[0]);
    F.samples.forEach((s: Any, i: number) => {
      expect(well.x[i]).toBe(s.r);
      expect(well.y[i]).toBe(s.rate);
    });
    const outside = xy(series[1]);
    expect(outside.y[30]).toBe(F.rateAt(outside.x[30]));
    expect(outside.label).toContain(`power ${F.power.toExponential(3)} W`);
    expect(F.power / 1.0442e50).toBeCloseTo(1, 3);
    expect(well.label).toContain(`core ${F.mean.toPrecision(5)} s/s`);
    for (const i of [0, 30, 59]) expect(outside.y[i]).toBe(F.rateAt(outside.x[i]));
    const stable = g("stasisFocus").create({ focus: 10 ** 1.34, zone: 1, storage: 5.15e-3 }, lab.C, lab.G);
    expect(stable.mean).toBeCloseTo(0.3293545189073928, 10);
    const sw = xy(at("l14-focus", 0, { L: 1.34 })[0]);
    stable.samples.forEach((q: Any, i: number) => void expect([sw.x[i], sw.y[i]]).toEqual([q.r, q.rate]));
    const deep = g("stasisFocus").create({ focus: 1e12, zone: 2, storage: 0.1 }, lab.C, lab.G);
    const dw = xy(at("l14-focus", 0, { L: 12, zone: 2, storage: 100 })[0]);
    deep.samples.forEach((q: Any, i: number) => void expect([dw.x[i], dw.y[i]]).toEqual([q.r, q.rate]));
    expect(xy(at("l14-focus", 0, { L: 1.34 })[0]).label).toContain("inside his radial stability screen");
  });

  it("Level 15 charge scene: 36 chambers, core × 8.7209", () => {
    const run = sww.solve(chargeConfig("charge-crystal"));
    expect(run.sites.length).toBe(36);
    expect(run.core).toBeCloseTo(8.7209, 3);
    const series = at("l15-charge-scene");
    const inner = xy(labelled(series, "36 inner chambers"));
    for (const i of [0, 5, 35]) expect([inner.x[i], inner.y[i], inner.z[i]]).toEqual(run.sites[i]);
    const big = sww.solve(chargeConfig("charge-reflectors"));
    const outer = at("l15-charge-scene", 0, { design: 1 });
    expect(big.sites.length).toBe(5058);
    expect(labelled(outer, "beam lines").label).toContain(`× ${Number(big.core).toPrecision(6)}`);
    expect(big.core).toBeCloseTo(26.4937, 3);
    expect(labelled(series, "beam lines").label).toContain(`× ${Number(run.core).toPrecision(6)}`);
    const em = xy(labelled(series, "mirror-symmetric laser emitters"));
    expect(em.x.length).toBe(run.emitters.length);
    expect(em.x[3]).toBe(run.emitters[3].p[0]);
    expect(def("l15-charge-clock").slowSeconds).toBeGreaterThan(0);
  });

  it("calm chamber: his rates at his probes, and the fill trace", () => {
    const CC = g("calmChamber");
    const all = CC.create("calm-all");
    // Full chamber: the end of his play (phase 1, t ≥ 9.5 s).
    const series = at("calm-all-profile", 9.5);
    const profile = xy(series[0]);
    const radii: number[] = g("calmChamberData").radii;
    expect(profile.x).toEqual(radii);
    for (const i of [0, 80, 235]) expect(profile.y[i]).toBe(all.rateAt(radii[i], 1));
    const want = [0.0085899, 0.00868, 0.039586, 0.17401, 0.56397, 0.87337];
    CC.probes.forEach((q: Any, i: number) => {
      const dot = xy(series[1 + i]);
      expect(dot.y[0]).toBe(all.rateAt(q.r, 1));
      expect((dot.y[0] as number) / (want[i] as number)).toBeCloseTo(1, 3);
      expect(dot.label).toContain(q.label);
    });
    expect(xy(series[1]).y[0]).toBeCloseTo(CC.inventory.room_clock, 7);
    // Each part alone (inventory: calm-waves room 0.071791, calm-wall 0.60286; core and lasers are 1).
    expect(xy(at("calm-waves-profile")[1]).y[0]).toBeCloseTo(0.071791, 6);
    expect(xy(at("calm-wall-profile")[1]).y[0]).toBeCloseTo(0.60286, 5);
    expect(new Set(xy(at("calm-core-profile")[0]).y)).toEqual(new Set([1]));
    // A still is his phase 0: the empty store. Half-way through the fill is phase 1/4 of his period.
    expect(xy(at("calm-all-profile")[1]).y[0]).toBe(all.rateAt(0, all.fillAt(0)));
    expect(all.period).toBeCloseTo(2 * all.inv.fill_seconds, 9);
    const mid = xy(at("calm-all-profile", 9.5 / 4)[1]);
    expect(mid.y[0]).toBe(all.rateAt(0, all.fillAt(all.period / 4)));
    expect(mid.y[0]).toBeCloseTo(0.13298, 5);

    const trace = at("calm-trace", 9.5);
    const passenger = xy(trace[0]);
    expect(passenger.x.length).toBe(161);
    expect(passenger.x[160]).toBeCloseTo(15.0729, 4);
    expect(passenger.y[0]).toBeCloseTo(0.55173, 5);
    expect(passenger.y[160]).toBeCloseTo(0.0085899, 7);
    for (const i of [0, 40, 80, 160])
      expect(passenger.y[i]).toBe(all.rateAt(0, all.fillAt((all.period * i) / 160)));
    // His default probe is the passenger: only its line; another probe adds its own line.
    expect(trace.filter((q) => q.kind === "line" && !q.label.startsWith("cursor")).length).toBe(1);
    const withMid = at("calm-trace", 9.5, { probe: 3 });
    expect(withMid[0]?.label).toContain(`Mid crystal (250 m) ${all.rateAt(250, 1).toPrecision(4)} s/s`);
    const mid250 = xy(withMid[1]);
    expect(mid250.label).toBe("Mid crystal (250 m)");
    expect(mid250.y[100]).toBe(all.rateAt(250, all.fillAt((all.period * 100) / 160)));
    expect(all.elapsed(0, all.period)).toBeCloseTo(1.4435, 4);
    expect(labelled(trace, "passenger has aged").label).toContain(
      `aged ${all.elapsed(0, all.period).toPrecision(4)} s`,
    );
  });

  it("toolkit reflector: his sheet solve; 0.11% passes and 96.4% is thrown back", () => {
    const k = (2 * Math.PI * 50e6) / 299792458;
    const direct = (layers: number, tuning: number, d: number) => {
      const sites: number[][] = [];
      for (let L = 0; L < layers; L++)
        for (let i = 0; i < 13; i++)
          for (let j = 0; j < 13; j++) sites.push([L * d, (i - 6) * d, (j - 6) * d]);
      const inc = (p: number[]) => [Math.cos(k * (p[0] as number)), -Math.sin(k * (p[0] as number))];
      const sol = g("createTemporalCrystal")().solve(sites, k, tuning, inc);
      const back = (layers - 1) * d;
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      const behind = [back + 4, back + 6, back + 9].map((x) =>
        Math.hypot(...(sol.field([x, d / 2, d / 2]) as number[])),
      );
      const echo = [-6, -8, -10].map((x) => {
        const v = sol.field([x, d / 2, d / 2]);
        const i = inc([x, d / 2, d / 2]);
        return Math.hypot(v[0] - (i[0] as number), v[1] - (i[1] as number));
      });
      return {
        sol,
        behind,
        echo,
        through: 100 * mean(behind) ** 2,
        back: 100 * Math.min(1, mean(echo) ** 2),
      };
    };
    const one = direct(1, -1.2, 3);
    expect(one.through).toBeCloseTo(0.1106, 4);
    expect(one.back).toBeCloseTo(96.43, 2);
    const series = at("kit-reflector");
    const map = heat(series[0]);
    expect(map.label).toContain(one.behind.map((v) => v.toPrecision(3)).join(", "));
    expect(map.label).toContain(one.echo.map((v) => v.toPrecision(3)).join(", "));
    expect(map.label).toContain("169 chambers");
    // His 168 × 104 cells (toolkit.js:240-249), at their centres, on his fixed ±1.6 scale.
    expect([map.nx, map.ny]).toEqual([168, 104]);
    expect(map.range).toEqual([-1.6, 1.6]);
    const cell = (i: number, j: number) => [-21 + (42 * (i + 0.5)) / 168, 1.5, -13 + (26 * (j + 0.5)) / 104];
    for (const [i, j] of [
      [10, 20],
      [50, 5],
      [140, 90],
    ] as const) {
      const v = one.sol.field(cell(i, j)) || [0, 0];
      expect(map.v[j * 168 + i]).toBeCloseTo(v[0], 6); // phase 0: the real part
    }
    // A quarter of his 1.6 s cycle later the picture is minus the imaginary part.
    const later = heat(at("kit-reflector", 0.4)[0]);
    const v = one.sol.field(cell(10, 20));
    expect(later.v[20 * 168 + 10]).toBeCloseTo(-v[1], 6);
    // His chambers inside the picture: |z| ≤ 13 m (nine of each column of 13 at 3 m).
    expect(xy(series[1]).x).toEqual(new Array(9).fill(0));
    // Two layers, and the wider spacing (inventory: 0.1808% / 99.08%, and 89.34% / 13.12%).
    const two = direct(2, -1.2, 3);
    expect(two.through).toBeCloseTo(0.1808, 4);
    expect(two.back).toBeCloseTo(99.08, 2);
    expect(heat(at("kit-reflector", 0, { layers: 2 })[0]).label).toContain(
      two.behind.map((x) => x.toPrecision(3)).join(", "),
    );
    const wide = direct(1, -1.2, 4.5);
    expect(wide.through).toBeCloseTo(89.34, 2);
    expect(heat(at("kit-reflector", 0, { spacing: 1 })[0]).label).toContain(
      wide.behind.map((x) => x.toPrecision(3)).join(", "),
    );
  });
});
