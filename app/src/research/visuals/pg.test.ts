// pg visuals against his unmodified pages and scripts: the demo list is derived from his HTML, every
// demo has a Visual, and every plotted number equals a direct call of his functions (in the page's own
// realm for the archive pages) or a read of his data, including the numbers his pages print.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab, readRepoFile } from "../lab-node";
import type { PageEval } from "../plot-def";
import { defaultParams, makeSpec, plotDefs } from "../plots";
import { defs, I3D, L8, ML, OF, OL, ORB, olClockRate, olRingProbes, ratioValue, TFL, visuals } from "./pg";

// biome-ignore lint/suspicious/noExplicitAny: his globals and jsdom are untyped
type A = any;
const { JSDOM } = createRequire(import.meta.url)("jsdom") as A;

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
const g = (n: string) => get<A>(n);
const page = (path: string) => get<PageEval>(`page:${path}`);
const json = <T = A>(path: string, expr: string): T =>
  JSON.parse(page(path)<string>(`JSON.stringify(${expr})`));
const def = (id: string) => {
  const d = defs.find((x) => x.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, params: Record<string, number> = {}, t = 0) => {
  const d = def(id);
  return d.series(get, { ...defaultParams(d), ...params }, t);
};
type XY = Extract<Series, { kind: "line" | "points" }>;
const xy = (s: Series | undefined) => {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line/points series");
  return s as XY;
};
const P3 = (s: Series | undefined, i: number) => {
  const q = xy(s);
  return [q.x[i], q.y[i], ...(q.z ? [q.z[i]] : [])];
};
const hline = (ss: Series[]) => {
  const h = ss.find((s) => s.kind === "hline");
  if (h?.kind !== "hline") throw new Error("no hline");
  return h;
};

function check(series: Series[]) {
  expect(series.length).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, s.label).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) expect(Number.isFinite(v), s.label).toBe(true);
    } else if (s.kind === "heatmap" || s.kind === "surface") {
      const v = s.kind === "heatmap" ? s.v : s.z;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter(Number.isFinite).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
}

// --- the demo list, read from his files (inventory section 0.5) ------------------------------------
const doc = (path: string) => new JSDOM(readRepoFile(path)).window.document as A;
const all = (d: A, sel: string): A[] => [...d.querySelectorAll(sel)];
const kebab = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const mapped = (map: Record<string, string>, key: string) => {
  const v = map[key];
  if (!v) throw new Error(`a demo of his that this group does not know: ${key}`);
  return v;
};

function expectedIds(): string[] {
  const ids: string[] = [];
  // orbital-levels/time_machine.html
  const ol = doc(OL);
  const study = { latticeStudyTab: "lattice", outerStudyTab: "outer-gap", shellStudyTab: "shell" };
  for (const o of all(ol, "select#level > option")) {
    if (o.value === "4")
      for (const b of all(ol, "#latticeStudyTab,#outerStudyTab,#shellStudyTab"))
        ids.push(`ol-level-4-${mapped(study, b.id)}`);
    else ids.push(`ol-level-${o.value}`);
  }
  expect(all(ol, "#latticeStudyTab,#outerStudyTab,#shellStudyTab").length).toBe(3);
  expect(ol.querySelector("section#orbitCalculator")).toBeTruthy();
  ids.push("ol-orbit-calculator");
  expect(ol.querySelector("section#clockComparison")).toBeTruthy();
  ids.push("ol-clock-comparison");
  expect(all(ol, "h3").filter((h) => h.textContent === "Near-zero clock-rate limit").length).toBe(1);
  ids.push("ol-near-zero-clock-limit");
  expect(ol.querySelector("select#focusTarget")).toBeTruthy();
  ids.push("ol-nested-inspection");
  // interplanetary-3d/index.html
  const i3d = doc(I3D);
  for (const b of all(i3d, "#mode-orbit,#mode-held,#mode-released")) ids.push(`i3d-${kebab(b.textContent)}`);
  expect(i3d.querySelector("select#inspect-select")).toBeTruthy();
  ids.push("i3d-inspection");
  // magnetic-lattice/index.html: its canvases
  const ml = doc(ML);
  const canvases = [
    ...all(ml, "canvas"),
    ...all(ml.querySelector("template#case-template").content, "canvas"),
  ];
  for (const c of canvases)
    ids.push(mapped({ ring: "ml-ring-cases", chart: "ml-spacing-drift-chart" }, c.id || c.className));
  // magnetic-lattice/outside-field.html
  for (const b of all(doc(OF), "#ring-mode,#array-mode")) ids.push(`of-${b.id.replace("-mode", "")}`);
  // temporal-field-lab/index.html
  const tfl = doc(TFL);
  for (const o of all(tfl, "select#level option")) ids.push(`tfl-level-${o.value}`);
  const panels = {
    waves: "wave-trace",
    ticking: "clock-race",
    comparison: "compare-levels",
    ledger: "ledger",
    tuner: "tuner",
    findings: "findings",
    "rate-experiments": "rate-experiments",
    research: "research-v2",
  };
  for (const h of all(tfl, "#lab-analyses h2[id$=-title]")) {
    const key = h.id.replace(/-title$/, "");
    if (key !== "notes") ids.push(`tfl-${mapped(panels, key)}`);
  }
  expect(tfl.querySelector("#lab-analyses #slow-clock-designs")).toBeTruthy();
  ids.push("tfl-slow-clock-designs");
  // temporal-field-lab/level-8.html
  const l8 = {
    clocks: "readings",
    ledger: "ledger",
    tuning: "tuning",
    alternate: "alternates",
    cluster: "hollow-cluster",
    scene: "scene-3d",
    tides: "tide-check",
    trace: "passing-well-trace",
  };
  for (const h of all(doc(L8), "h2[id$=-title]")) ids.push(`l8-${mapped(l8, h.id.replace(/-title$/, ""))}`);
  // temporal-field-lab/orbits.html
  const orb = doc(ORB);
  for (const b of all(orb, "button[data-mode]")) ids.push(`orb-${b.dataset.mode}`);
  expect(orb.querySelector("table#results")).toBeTruthy();
  ids.push("orb-formation-tests");
  return ids;
}

describe("pg: his pages' demos", () => {
  it("index.html and temporal-mechanics.html hold no live sim", () => {
    for (const path of ["index.html", "temporal-mechanics.html"]) {
      const html = readRepoFile(path);
      expect(
        new JSDOM(html).window.document.querySelectorAll("canvas,svg,input,select,iframe").length,
        path,
      ).toBe(0);
      expect(/<(canvas|svg|input|select|iframe)\b/i.test(html), path).toBe(false);
    }
    // and nothing on the root pages loads the assets/sim scripts (they are copies of the archive's)
    for (const path of ["index.html", "temporal-mechanics.html", "time_machine.html"])
      expect(readRepoFile(path).includes("assets/sim/"), path).toBe(false);
  });

  it("every demo read from his HTML has a Visual, and nothing else is listed", () => {
    const expected = expectedIds();
    expect(expected.length).toBe(57);
    expect(new Set(expected).size).toBe(57);
    const have = visuals.map((v) => v.id);
    expect(new Set(have).size).toBe(have.length);
    for (const id of expected) expect(have, id).toContain(`archive-${id}`);
    expect([...have].sort()).toEqual(expected.map((id) => `archive-${id}`).sort());
  });

  it("Visuals are archive viewers that point at real plots and real files", () => {
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    const known = new Set(plotDefs.map((d) => d.id));
    const mine = new Set(defs.map((d) => d.id));
    const used = new Set<string>();
    for (const v of visuals) {
      expect(v.kind).toBe("archive-viewer");
      expect(v.status, v.id).toBe("live");
      expect(v.plots.length, v.id).toBeGreaterThan(0);
      expect(v.shows.length, v.id).toBeGreaterThan(20);
      expect(v.live?.length ?? 0, v.id).toBeGreaterThan(20);
      expect(v.differences?.length ?? 0, v.id).toBeGreaterThan(0);
      for (const p of v.plots) {
        expect(known.has(p), `${v.id}: ${p}`).toBe(true);
        used.add(p);
      }
      const [, file, line] = /^(.*):(\d+)$/.exec(v.where) ?? [];
      expect(file, v.id).toBeTruthy();
      expect(readRepoFile(file ?? "").split("\n").length, v.where).toBeGreaterThanOrEqual(Number(line));
    }
    for (const id of mine) expect(used.has(id), `${id} is not used by any Visual`).toBe(true);
    // the Temporal Field Lab copy is the toolkit's engine: its scripts are his lab scripts, byte for byte
    for (const f of [
      "model.js",
      "viewer.js",
      "orbit-model.js",
      "level8-model.js",
      "clock-designs.js",
      "lab-readings.js",
    ])
      expect(readRepoFile(`research-archive/temporal-field-tests/temporal-field-lab/${f}`), f).toBe(
        readRepoFile(`lab/${f}`),
      );
    for (const f of ["lattice-data.js", "inspection-data.js", "inspection.js"])
      expect(readRepoFile(`assets/sim/${f}`), f).toBe(
        readRepoFile(`research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/${f}`),
      );
  });

  it("choices are his menus: his option labels in his order, starting on his selected option", {
    timeout: 120_000,
  }, () => {
    // param id → his element id, where they differ
    const el: Record<string, string> = {
      triangle: "gravityShape",
      inertial: "orbit-frame",
      scope: "inspection-level",
      tide: "alternate-tide",
      core: "alternate-core",
      unit: "cluster-unit",
      window: "trace-window",
      kerr: "kerr-radius",
      axes: "axis-ratio",
      drive: "drive-ratio",
    };
    // the level menus also hold levels beyond the plot's (OL 4–7, level-8 scopes)
    const prefix = new Set(["level"]);
    let checked = 0;
    for (const d of defs.filter((x) => x.pages?.length))
      for (const q of d.params ?? []) {
        if (
          !q.options ||
          ["play", "motion", "outerPlay", "probeOrbit", "probeWobble", "run", "probe", "detail"].includes(
            q.id,
          )
        )
          continue;
        const id = el[q.id] ?? q.id;
        const his = json<A>(
          d.pages?.[0] ?? "",
          `(e=>e&&e.tagName==='SELECT'?{labels:[...e.options].map(o=>o.text.trim()),selected:Math.max(0,[...e.options].findIndex(o=>o.defaultSelected))}:null)(document.getElementById(${JSON.stringify(id)}))`,
        );
        expect(his, `${d.id}.${q.id} → #${id}`).toBeTruthy();
        const labels = q.options.map((o) => o.label);
        if (prefix.has(q.id)) expect(his.labels.slice(0, labels.length), `${d.id}.${q.id}`).toEqual(labels);
        else expect(his.labels, `${d.id}.${q.id}`).toEqual(labels);
        expect(q.options[his.selected]?.value, `${d.id}.${q.id} default`).toBe(q.value);
        checked++;
      }
    expect(checked).toBeGreaterThan(20);
    // the probe menu he builds per mode, and the case names of his three panels
    expect(json<string[]>(OF, "(setMode('ring'),[...$('probe').options].map(o=>o.text))")).toEqual(
      def("of-ring-profile")
        .params?.find((q) => q.id === "probe")
        ?.options?.map((o) => o.label),
    );
    expect(json<string[]>(OF, "(setMode('array'),[...$('probe').options].map(o=>o.text))")).toEqual(
      def("of-array-profile")
        .params?.find((q) => q.id === "probe")
        ?.options?.map((o) => o.label),
    );
    json(OF, "(setMode('ring'),1)");
    expect(json<string[]>(ML, "experiment.cases.map(c=>c.label)")).toEqual(
      def("ml-ring-case")
        .params?.find((q) => q.id === "run")
        ?.options?.map((o) => o.label),
    );
  });

  it("sliders only exist where his function or page takes that input", () => {
    for (const d of defs)
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(p.id === "beta" ? "β" : p.id);
  });

  for (const d of defs)
    it(`${d.id} builds finite series`, { timeout: 120_000 }, () => {
      const t0 = performance.now();
      const spec = makeSpec(d, get);
      const first = performance.now() - t0;
      check(spec.series);
      if (d.animate) {
        const t1 = performance.now();
        const frame = d.series(get, defaultParams(d), 1.7);
        const ms = performance.now() - t1;
        check(frame);
        console.log(`${d.id}: first build ${first.toFixed(0)} ms, frame ${ms.toFixed(1)} ms`);
      }
      for (const p of d.params ?? []) {
        // chamber mass 0 (his input allows it) zeroes every term: nothing to draw on the log axis
        if (d.id === "ol-orbit-delay" && p.id === "chamberMass")
          expect(d.series(get, { ...defaultParams(d), [p.id]: p.min }, 0.3)).toEqual([]);
        else check(d.series(get, { ...defaultParams(d), [p.id]: p.min }, 0.3));
        check(d.series(get, { ...defaultParams(d), [p.id]: p.max }, 0.3));
      }
    });
});

describe("pg: orbital-levels page", () => {
  const ev = <T = A>(expr: string) => json<T>(OL, expr);
  const ZERO = "Object.fromEntries(Object.keys(motions).map(k=>[k,0]))";

  it("ol-chamber-network draws his solids and prints 13.415, 14.174 and 40.316 as/h", () => {
    for (const [level, n, text] of [
      [1, 1, "13.415 as/h"],
      [2, 8, "14.174 as/h"],
      [3, 48, "40.316 as/h"],
    ] as const) {
      const s = at("ol-chamber-network", { level });
      const solids = ev<A[]>(
        `(ph=>chamberInstances(${level},ph).flatMap((c,i)=>worldSolids(c,i,'traveling',ph)).map(o=>({type:o.type,p:o.p})))(${ZERO})`,
      );
      expect(solids.length).toBe(10 * n);
      const spheres = solids.filter((o) => o.type === "gravity");
      expect(xy(s[0]).x.length).toBe(6 * n);
      spheres.forEach((o, i) => {
        expect(P3(s[0], i)).toEqual(o.p);
      });
      expect(P3(s[1], 0)).toEqual(solids.find((o) => o.type === "outer").p);
      expect(s[2]?.label).toContain(text);
    }
    // with every motion ticked the phases are his time, at his default playback speed
    const moving = at("ol-chamber-network", { level: 1, pattern: 1, motion: 1, play: 1 }, 4);
    const direct = ev<A[]>(
      "(ph=>worldSolids(chamberInstances(1,ph)[0],0,'sync',ph).map(o=>o.p))(Object.fromEntries(Object.keys(motions).map(k=>[k,0.2])))",
    );
    for (const i of [0, 3, 5]) expect(P3(moving[0], i)).toEqual(direct[i]);
    // none ticked (his opening state): nothing moves
    expect(P3(at("ol-chamber-network", { level: 1, pattern: 1 }, 4)[0], 3)).toEqual(
      P3(at("ol-chamber-network", { level: 1, pattern: 1 }, 0)[0], 3),
    );
    expect(P3(moving[0], 3)).not.toEqual(P3(at("ol-chamber-network", { level: 1, pattern: 1 })[0], 3));
    // his page loads paused: with every motion ticked the picture still waits for Play, at his time slider
    const paused = at("ol-chamber-network", { level: 1, pattern: 1, motion: 1, time: 0.2 }, 9);
    for (const i of [0, 3, 5]) expect(P3(paused[0], i)).toEqual(direct[i]);
  });

  it("ol-orbit-delay equals liveCalc along the orbit and leaves his inputs as they were", () => {
    const untouched = () =>
      ev(
        "[$('orbitHz').value,$('chamberMass').value,motions.probeOrbit.rate,motions.probeWobble.rate,motions.probeOrbit.input.checked,motions.probeWobble.input.checked]",
      );
    const calc = (level: number) =>
      ev<A>(
        `(ph=>{const s=chamberInstances(${level},ph).flatMap((c,i)=>worldSolids(c,i,$('pattern').value,ph));const c=liveCalc(${level},ph,orbitState(${level},ph,0),s);return {grav:c.grav,motion:c.motion,total:c.total};})(motionTimes(0))`,
      );
    // his opening state: nothing ticked, so only gravity and the (equal) combined delay have a line
    for (const level of [1, 2, 3]) {
      const s = at("ol-orbit-delay", { level });
      const still = calc(level);
      expect(still.motion).toBe(0);
      expect(s.length).toBe(2);
      expect(xy(s[1]).y).toEqual(Array(81).fill(still.grav));
      expect(xy(s[0]).y[40]).toBe(still.total);
    }
    expect(calc(1).grav).toBeCloseTo(6.061356e-18, 23);
    expect(at("ol-orbit-delay")[0]?.label).toContain("6.0614 as/h");
    expect(calc(3).grav).toBeCloseTo(2.734232586315993e-17, 30);
    // orbit ticked: the motion term is his srDeficit of the orbit speed 2π·R·f for R = 2.4, 8.5, 24.5 m
    for (const [level, radius, hz] of [
      [1, 2.4, 0.05],
      [2, 8.5, 0.05],
      [3, 24.5, 0.05],
      [3, 24.5, 2],
    ] as const) {
      const s = at("ol-orbit-delay", { level, probeOrbit: 1, orbitHz: hz });
      expect(s.length).toBe(3);
      const motion = ev<number>(`3600*srDeficit(${radius}*TAU*${hz})`);
      for (const i of [0, 33, 80]) expect(xy(s[2]).y[i]).toBe(motion);
      expect(xy(s[0]).y[0]).toBe(calc(level).grav + motion);
      expect(untouched()).toEqual(["0.05", "5050000", 0, 0, false, false]);
    }
    // the wobble makes the speed vary along the orbit, and mass scales gravity
    const wobble = xy(at("ol-orbit-delay", { level: 3, probeOrbit: 1, probeWobble: 1 })[2]).y;
    expect(new Set(wobble).size).toBeGreaterThan(10);
    const heavy = xy(at("ol-orbit-delay", { chamberMass: 50500000 })[1]).y[0] ?? 0;
    expect(heavy / calc(1).grav).toBeCloseTo(10, 9);
    expect(untouched()).toEqual(["0.05", "5050000", 0, 0, false, false]);
    expect(ev<number>("srDeficit(8000)")).toBeCloseTo(3.56048e-10, 15);
  });

  it("ol-lattice-potential equals latticePotential and prints 4.8756 and 4.5777 µs/h", () => {
    const s = at("ol-lattice-potential");
    const line = xy(s[0]);
    const direct = ev<A>(
      "(s=>({lag:[0,40,100,150].map(i=>3600*latticePotential(s,1.5*s.radius*i/150)),centerDelay:s.centerDelay,count:s.count,total:s.orbit.total,orbitRadius:s.orbitRadius}))(latticeState())",
    );
    [0, 40, 100, 150].forEach((i, k) => {
      expect(line.y[i]).toBe(direct.lag[k] * 1e6);
    });
    expect(hline(s).y).toBe(direct.centerDelay * 1e6);
    expect(direct.centerDelay).toBeCloseTo(4.875607e-6, 11);
    expect(hline(s).label).toContain("4.8756 µs/h");
    expect(direct.count).toBeCloseTo(1.507956e18, -13);
    const orbit = xy(s[3]);
    expect(orbit.y[0]).toBe(direct.total * 1e6);
    expect(orbit.x[0]).toBe(direct.orbitRadius / 1000);
    expect(orbit.label).toContain("4.5777 µs/h at 8.7287 km/s");
    // the network module is not offered; a wider pitch goes through his same function
    const wide = ev<number>(
      "latticeState({module:latticeModules.chamber,pitch:60,radius:6371008.399999999,cavity:.25,unitMass:latticeModules.chamber.mass,layerRatio:.6,altitude:3e5,circular:true,setSpeed:8000}).centerDelay",
    );
    expect(hline(at("ol-lattice-potential", { pitch: 60 })).y).toBe(wide * 1e6);
  });

  it("ol-outer-gap-* equal gapSnapshot and gapComparison, 4.48× and the archived 2.420 ns/h", () => {
    const cmp = ev<A>(
      "(g=>Object.fromEntries(Object.entries(g).map(([k,v])=>[k,{gravity:v.gravity,motion:v.motion,gap:v.gap,path:v.path}])))(gapComparison())",
    );
    expect(cmp.baseline.gravity).toBeCloseTo(1.485758e-21, 27);
    expect(cmp.baseline.motion).toBeCloseTo(2.42032e-9, 14);
    expect((cmp.candidate.gravity / cmp.baseline.gravity).toFixed(2)).toBe("4.48");
    // archive cross-check: the baseline row is the P-type prograde run of dual_orbit_family_1601.json
    const archive = JSON.parse(
      readRepoFile("research-archive/rotating_chambers_research_archive/dual_orbit_family_1601.json"),
    ).results["P-type prograde"][2];
    expect(archive.gap_mean_gravity * 3600).toBeCloseTo(cmp.baseline.gravity, 25);
    expect(archive.min_envelope_gap_m).toBeCloseTo(cmp.baseline.gap, 5);
    ["baseline", "candidate", "wide"].forEach((key, outerCase) => {
      const tr = at("ol-outer-gap-gravity", { outerCase });
      expect(hline(tr).y).toBe(cmp[key].gravity);
      const direct = ev<number[]>(
        `[0,137,400].map(i=>gapSnapshot(gapConfigurations.${key},10*i/400).gravity)`,
      );
      [0, 137, 400].forEach((i, k) => {
        expect(xy(tr[0]).y[i]).toBe(direct[k] ?? 0);
      });
      // his play button: outerTime advances 0.10 s per second through 10/rate, drawn at outerTime·rate
      const scene = at("ol-outer-gap-scene", { outerCase, outerPlay: 1 }, 20);
      const f = ev<A>(
        `(r=>(f=>({c:f.chambers.map(c=>c.c),probe:f.probe,n:f.solids.length}))(gapSnapshot(gapConfigurations.${key},((.10*20)%(10/r.rate))*r.rate)))(gapComparison().${key})`,
      );
      expect(P3(scene[3], 0)).toEqual(f.probe);
      expect(P3(scene[0], 2)).toEqual(f.c[2]);
      expect(xy(scene[1]).x.length + xy(scene[2]).x.length).toBe(f.n);
      expect(P3(scene[4], 7)).toEqual(cmp[key].path[7]);
      // page load: his preview pose, every motion unticked, the same at any time
      const still = at("ol-outer-gap-scene", { outerCase }, 20);
      const pre = ev<A>(
        `(f=>({probe:f.probe,c:f.chambers.map(c=>c.c)}))(gapPreview(gapConfigurations.${key},gapComparison().${key},0))`,
      );
      expect(P3(still[3], 0)).toEqual(pre.probe);
      expect(P3(still[0], 1)).toEqual(pre.c[1]);
      expect(P3(at("ol-outer-gap-scene", { outerCase }, 0)[3], 0)).toEqual(pre.probe);
    });
  });

  it("ol-hollow-shell-loss equals shellAt", () => {
    const s = xy(at("ol-hollow-shell-loss")[0]);
    const i = 60;
    for (const k of [0, 60, 110]) expect(s.y[k]).toBe(ev<number>(`shellAt(1000*6371.0084,${s.x[k]}).loss`));
    const big = xy(at("ol-hollow-shell-loss", { planetRadius: 50000 })[0]);
    expect(big.y[80]).toBe(ev<number>(`shellAt(1000*50000,${big.x[80]}).loss`));
    // his own shell: one Earth mass by default
    const own = xy(at("ol-hollow-shell-loss")[2]);
    expect(own.x[0]).toBe(ev<number>("earthMass"));
    expect(own.y[0]).toBe(ev<number>("planetaryState().shell.loss"));
    expect(xy(at("ol-hollow-shell-loss", { shellMass: 300 })[2]).y[0]).toBe(
      ev<number>("shellAt(1000*6371.0084,300*earthMass).loss"),
    );
    expect(hline(at("ol-hollow-shell-loss", { shellTarget: 25 })).y).toBe(0.25);
    const earth = ev<A>("shellAt(6371008.4,5.97217e24)");
    expect(earth.loss).toBeCloseTo(6.961267e-10, 15);
    expect(earth.pressureRatio).toBeCloseTo(1.740317e-10, 15);
    expect(ev<A>("shellAt(6371008.4,4e33)").lapse).toBeCloseTo(0.2598188, 6);
    const pressure = xy(at("ol-hollow-shell-loss")[1]);
    expect(pressure.y[i]).toBe(ev<number>(`shellAt(1000*6371.0084,${pressure.x[i]}).pressureRatio`));
  });

  it("ol-mutual-orbit equals his orbit and probe functions: 25.442 h, 1.3572 µs/h, 345.77 ns/h", () => {
    const s = at("ol-mutual-orbit");
    expect(s[0]?.label).toContain("period 25.442 h");
    expect(s[0]?.label).toContain("1.3572 µs/h");
    expect(s[2]?.label).toContain("345.77 ns/h");
    const direct = ev<A>(
      "(g=>({pos:gravityOrbitPositions(g,0.05*30),p:gravityProbeState(g,0.05*30).p,pos0:gravityOrbitPositions(g,0),total:gravityProbeState(g,0).total,period:g.period}))(gravityOrbitState(latticeState(),{triangle:false,massFactors:[1,1],separation:6e7}))",
    );
    // his Play mutual orbit: his time at his speed 0.05; before it the formation stays at phase 0
    const moved = at("ol-mutual-orbit", { play: 1 }, 30);
    expect(P3(at("ol-mutual-orbit", {}, 30)[0], 1)).toEqual([
      direct.pos0[1][0] / 1000,
      direct.pos0[1][2] / 1000,
    ]);
    expect(P3(moved[0], 1)).toEqual([direct.pos[1][0] / 1000, direct.pos[1][2] / 1000]);
    expect(P3(moved[2], 0)).toEqual([direct.p[0] / 1000, direct.p[2] / 1000]);
    expect(direct.total).toBeCloseTo(3.457723e-7, 12);
    expect(direct.period).toBeCloseTo(91590.16, 1);
    const tri = at("ol-mutual-orbit", { triangle: 1 });
    expect(xy(tri[0]).x.length).toBe(3);
    expect(tri[0]?.label).toContain(
      `period ${Number((ev<number>("gravityOrbitState(latticeState(),{triangle:true,massFactors:[1,1,1],separation:6e7}).period") / 3600).toPrecision(5))} h`,
    );
  });

  it("ol-near-zero-clock equals schwarzschildClockTarget", () => {
    const s = at("ol-near-zero-clock");
    const curve = xy(s[0]);
    for (const i of [0, 100, 249]) {
      expect(curve.y[i]).toBe(ev<number>(`schwarzschildClockTarget(${curve.x[i]}).orbitRadius`));
      expect(xy(s[1]).y[i]).toBe(ev<number>(`schwarzschildClockTarget(${curve.x[i]}).hoverGap`));
    }
    for (const rate of [0.5, 0.9]) {
      const got = xy(at("ol-near-zero-clock", { rate })[2]);
      expect(got.y).toEqual(
        ev<number[]>(`(s=>[s.orbitRadius,s.hoverGap])(schwarzschildClockTarget(${rate}))`),
      );
    }
    expect(xy(s[2]).y[0]).toBeCloseTo(1.50015, 5);
    expect(xy(s[2]).y[1]).toBeCloseTo(1.0001e-4, 8);
    expect(xy(s[3]).y[0]).toBeCloseTo(3, 12);
  });

  it("ol-ring-probe-clocks reads his Level 6 and 7 readouts and puts the page back", () => {
    const s = at("ol-ring-probe-clocks");
    const probes = olRingProbes(get);
    expect(probes["6"]?.probes.map((q) => q.id)).toEqual(["exterior6", "rider6", "core6"]);
    expect(probes["7"]?.probes.map((q) => q.id)).toEqual(["exterior7", "rider7", "ringcore7", "core7"]);
    expect(probes["6"]?.probes.map((q) => q.rate)).toEqual([
      "14.42 µs per distant hour",
      "23.95 µs per distant hour",
      "68.34 µs per distant hour",
    ]);
    expect(probes["7"]?.probes.map((q) => q.rate.replace(" per distant hour", ""))).toEqual([
      "19.91 µs",
      "46.01 µs",
      "90.4 µs",
      "12.04 ms",
    ]);
    expect(ratioValue("1 − 4.005×10⁻⁹")).toBe(4.005e-9);
    expect(probes["6"]?.probes[0]?.ratio).toBe("1 − 4.005×10⁻⁹");
    expect(probes["7"]?.probes[3]?.ratio).toBe("1 − 3.345×10⁻⁶");
    for (const [k, level] of ["6", "7"].entries())
      probes[level]?.probes.forEach((q, i) => {
        expect(xy(s[k]).y[i]).toBeCloseTo(3600e6 * ratioValue(q.ratio), 9);
      });
    expect(xy(s[0]).y[0]).toBeCloseTo(14.418, 3);
    expect(xy(s[1]).y[3]).toBeCloseTo(12042, 0);
    expect(probes["6"]?.facts.join(" ")).toContain("28.3 hours");
    expect(probes["7"]?.facts.join(" ")).toContain("3.01 years");
    // his page is back on its opening level with the chamber view
    expect(ev("[$('level').value,document.querySelector('main').dataset.level]")).toEqual(["1", "1"]);
  });

  it("ol-clock-comparison uses the rate each level hands his widget", () => {
    const printed: Record<number, string[]> = {
      1: ["6.061 as per distant hour"],
      4: ["4.876 µs per distant hour", "42.74 ms per year"],
      5: ["345.8 ns per distant hour", "3.031 ms per year"],
      6: ["14.42 µs per distant hour"],
      7: ["19.91 µs per distant hour"],
    };
    for (const [level, texts] of Object.entries(printed)) {
      const s = xy(at("ol-clock-comparison", { level: Number(level) })[0]);
      for (const text of texts) expect(s.label).toContain(text);
      expect(s.y.at(-1)).toBeCloseTo(olClockRate(get, Number(level)).lagPerHour, 25);
    }
    expect(olClockRate(get, 4).lagPerHour).toBe(ev<number>("latticeState().centerDelay"));
    expect(olClockRate(get, 5).lagPerHour).toBe(ev<number>("gravityProbeState(gravityOrbitState(),0).total"));
    expect(olClockRate(get, 2).lagPerHour).toBe(
      ev<number>(
        "(ph=>liveCalc(2,ph,orbitState(2,ph,0),chamberInstances(2,ph).flatMap((c,i)=>worldSolids(c,i,$('pattern').value,ph))).total)(motionTimes(0))",
      ),
    );
  });
});

describe("pg: interplanetary lattice and magnetic lattice data", () => {
  it("i3d-natural-orbit-* read latticeTest.natural: 15.979 and 10.114 µs/h", () => {
    const N = g("latticeTest").natural;
    const s = at("i3d-natural-orbit-scene");
    N.sites.forEach((q: number[], i: number) => {
      expect(P3(s[0], i)).toEqual(q.map((v) => v * N.radiusAU));
    });
    expect(s[3]?.label).toContain("near-outside probe 15.979 µs/h");
    expect(s[4]?.label).toContain("far probe 10.114 µs/h");
    // his drawFormation() probe positions: scale(sites[0], radiusAU + nearGapAU) and farPosition (co-rotating: rotateXY by −angle)
    expect(P3(s[3], 0)).toEqual(
      json<number[]>(I3D, "scale(natural.sites[0],natural.radiusAU+model.nearGapAU)"),
    );
    expect(P3(s[4], 0)).toEqual(json<number[]>(I3D, "rotateXY(model.farPosition,-0)"));
    const k = Math.floor((4 / 10.5) * 192);
    expect(P3(at("i3d-natural-orbit-scene", { play: 1 }, 4)[4], 0)).toEqual(
      json<number[]>(I3D, `rotateXY(model.farPosition,-${k}/192*tau)`),
    );
    expect(P3(at("i3d-natural-orbit-scene", { play: 1, inertial: 1 }, 4)[4], 0)).toEqual(
      json<number[]>(I3D, "model.farPosition"),
    );
    expect(P3(at("i3d-natural-orbit-scene", { play: 1, inertial: 1 }, 4)[3], 0)).toEqual(
      json<number[]>(I3D, `scale(rotateXY(natural.sites[0],${k}/192*tau),natural.radiusAU+model.nearGapAU)`),
    );
    // inertial view: his rotateXY by frame/192 of a turn
    const i = Math.floor((4 / 10.5) * 192);
    const turned = at("i3d-natural-orbit-scene", { inertial: 1, play: 1 }, 4);
    for (const k of [0, 5, 11])
      expect(P3(turned[0], k)).toEqual(
        json<number[]>(
          I3D,
          `rotateXY(latticeTest.natural.sites[${k}].map(v=>v*latticeTest.natural.radiusAU),${i}/192*tau)`,
        ),
      );
    expect(P3(turned[0], 0)).not.toEqual(P3(s[0], 0));
    for (const t of [2, 7]) {
      const f = N.frames[Math.floor((t / 10.5) * 192)];
      expect(at("i3d-natural-orbit-scene", { play: 1 }, t)[0]?.label).toContain(
        `${Number(f.years.toPrecision(3))} of`,
      );
    }
    // his tick() stops on the last frame; paused, his time slider picks the frame
    expect(at("i3d-natural-orbit-scene", { play: 1 }, 30)[0]?.label).toContain(
      `${Number(N.frames[192].years.toPrecision(3))} of`,
    );
    expect(at("i3d-natural-orbit-scene", { time: 96 }, 5)[0]?.label).toContain(
      `${Number(N.frames[96].years.toPrecision(3))} of`,
    );
    const lags = at("i3d-natural-orbit-lags");
    expect(xy(lags[0]).y).toEqual(N.frames.map((f: A) => f.nearNsHour / 1000));
    expect(xy(lags[1]).y).toEqual(N.frames.map((f: A) => f.farNsHour / 1000));
    expect(xy(lags[0]).y[0]).toBeCloseTo(15.97905, 5);
    expect(xy(lags[1]).y[0]).toBeCloseTo(10.11447, 5);
    expect(xy(lags[0]).x.length).toBe(193);
    // every edge of his is walked by the link line
    const link = xy(s[1]);
    const key = (k: number) => [link.x[k], link.y[k], link.z?.[k]].join();
    const drawn = new Set(
      Array.from({ length: link.x.length - 1 }, (_, k) => [key(k), key(k + 1)].sort().join("|")),
    );
    for (const [p, q] of N.edges)
      expect(drawn.has([P3(s[0], p).join(), P3(s[0], q).join()].sort().join("|"))).toBe(true);
    expect(drawn.size).toBe(N.edges.length);
  });

  it("i3d-held-stasis-scene reads latticeTest.frames[0]: 233.5 ns/h, 6.018 µs/h, 115.5 ns/h", () => {
    const T = g("latticeTest");
    const s = at("i3d-held-stasis-scene");
    for (const k of [0, 5, 11])
      expect(P3(s[0], k)).toEqual(T.sites[k].map((v: number) => v * T.frames[0].spacingAU));
    expect(s[2]?.label).toBe("Center 233.5 ns/h · near probe 6.018 µs/h · far probe 115.5 ns/h");
    expect(T.frames[0].centerNsHour).toBeCloseTo(233.5279, 4);
    expect(s[0]?.label).toContain("1.45e+22 N");
    // his drawFormation(): near probe at nearDirection × (spacing + nearGapAU), 2 AU probe, rings of model.ring
    const r = T.frames[0].spacingAU;
    const near = s.find((q) => q.label === "Near outside probe");
    expect(P3(near, 0)).toEqual(T.nearDirection.map((v: number) => v * (r + T.nearGapAU)));
    expect(
      P3(
        s.find((q) => q.label === "2 AU probe"),
        0,
      ),
    ).toEqual(T.farPosition);
    const lat = s.find((q) => q.label.startsWith("Lattices on each ring"));
    const k = Math.min(0.097, 0.15 * r);
    expect(P3(lat, 1)).toEqual([
      T.sites[0][0] * r + k * T.ring[1][0],
      T.sites[0][1] * r + k * T.ring[1][1],
      T.sites[0][2] * r,
    ]);
  });

  it("ml-ring-case shows his stored frames: 0.0501%, 247,588 km, 14.445 µs/h", () => {
    const R = g("ringExperiment");
    const s = at("ml-ring-case");
    expect(s[1]?.label).toBe("Gravity alone: 7 lattices · spacing error 0.0501%, closest gap 247588 km");
    expect(s[3]?.label).toContain("14.445 µs/h");
    expect(xy(s[0]).x).toEqual(R.nominal.map((q: number[]) => q[0]));
    expect(P3(s[3], 0)).toEqual(R.clock);
    // his getPose() at his time: play advances 0.75 orbits per second and stops at the longest run's end
    for (const [run, nudge, t, time] of [
      [0, 0, 0, 0],
      [1, 0, 4, 3],
      [2, 1, 3, 2.25],
      [2, 0, 9.5, 7.125],
      [0, 0, 40, 8.615613435705503],
    ] as const) {
      const c = (nudge ? R.smallerCases : R.cases)[run];
      const f = json<A>(
        ML,
        `(()=>{const t0=time;time=${time};const f=getPose(experiment.${nudge ? "smallerCases" : "cases"}[${run}]);time=t0;return f})()`,
      );
      const got = at("ml-ring-case", { run, nudge, play: 1 }, t);
      f.positions.slice(0, 7).forEach((q: number[], i: number) => {
        expect(P3(got[1], i)).toEqual(q);
      });
      expect(P3(got[2], 0)).toEqual(f.positions[7]);
      expect(got[1]?.label).toContain(c.label);
      expect(got[3]?.label).toContain(`${Number(f.lagUsPerHour.toPrecision(5))} µs/h`);
      // paused at that time on his slider: the same pose
      expect(P3(at("ml-ring-case", { run, nudge, time }, 7)[1], 2)).toEqual(f.positions[2]);
    }
    expect(R.cases.map((c: A) => c.frames.length)).toEqual([352, 352, 415]);
    expect(R.smallerCases.map((c: A) => c.frames.length)).toEqual([681, 681, 865]);
  });

  it("ml-spacing-drift is his errorPct against orbit for the three cases", () => {
    const R = g("ringExperiment");
    for (const [nudge, runs, id] of [
      [0, R.cases, "ml-spacing-drift"],
      [1, R.smallerCases, "ml-spacing-drift-30km"],
    ] as const) {
      const s = at(id);
      // his chart bounds for that nudge, from his own selectExperiment()
      const bounds = json<number[]>(
        ML,
        `(()=>{const n=nudgeSelect,k=n.value;n.value=${JSON.stringify(nudge ? "small" : "large")};selectExperiment();const b=[limit,minimumPct,maximumPct];n.value=k;selectExperiment();return b})()`,
      );
      expect(def(id).axes.x.range).toEqual([0, bounds[0]]);
      expect(def(id).axes.y.range).toEqual([bounds[1], bounds[2]]);
      expect(s.length).toBe(3);
      runs.forEach((run: A, k: number) => {
        expect(xy(s[k]).x).toEqual(run.frames.map((f: A) => f.orbit));
        expect(xy(s[k]).y).toEqual(run.frames.map((f: A) => Math.max(f.errorPct, 0.01)));
        expect(xy(s[k]).y[200]).toBe(run.frames[200].errorPct);
      });
    }
    expect(at("ml-spacing-drift").map((q) => q.label.split("ends at ")[1])).toEqual([
      "7.3021 orbits",
      "7.3021 orbits",
      "8.6156 orbits",
    ]);
    expect(R.smallerCases.map((c: A) => Number(c.summary.endOrbits.toFixed(4)))).toEqual([
      14.1662, 14.1662, 18,
    ]);
  });
});

describe("pg: clocks outside the lattice (lagAt)", () => {
  const ev = <T = A>(expr: string) => json<T>(OF, expr);
  // his raster's cell centres (drawMap: ((col + .5)/count·2 − 1)·visualRadius)
  const cell = (i: number, j: number) => [((i + 0.5) / 97) * 6.5 - 3.25, ((j + 0.5) / 97) * 6.5 - 3.25];

  it("of-ring-map is lagAt at his 97 × 97 cell centres on his linear scale to his cap, blank inside the ring", {
    timeout: 120_000,
  }, () => {
    expect(ev<number>("raster.width")).toBe(97);
    for (const [sources, key, cap] of [
      [0, "total", 10500],
      [1, "lattices", 900],
    ] as const) {
      const s = at("of-ring-map", { sources, play: 1 }, 5);
      const frame = Math.round(4 * 48);
      const map = s[0];
      if (map?.kind !== "heatmap") throw new Error("no heatmap");
      for (const [i, j] of [
        [0, 0],
        [80, 48],
        [30, 90],
      ] as const) {
        const [x, y] = cell(i, j);
        expect(map.v[j * 97 + i]).toBe(
          Math.fround(ev<number>(`lagAt(${x},${y},ringViews[${frame}],radiusM).${key}`)),
        );
      }
      expect(Number.isNaN(map.v[48 * 97 + 48])).toBe(true);
      expect(P3(s[1], 3)).toEqual(ev<number[]>(`ringViews[${frame}][3].slice(0,2)`));
      expect(map.label).toContain("4.00 orbits");
      expect(map.range).toEqual([0, cap]);
      expect(map.x[0]).toBeCloseTo(cell(0, 0)[0] ?? 0, 12);
      // page load: paused at orbit 0
      const still = at("of-ring-map", { sources }, 5)[0];
      if (still?.kind !== "heatmap") throw new Error("no heatmap");
      const [x, y] = cell(80, 48);
      expect(still.v[48 * 97 + 80]).toBe(
        Math.fround(ev<number>(`lagAt(${x},${y},ringViews[0],radiusM).${key}`)),
      );
    }
    // his caps are what his drawMap writes into #ramp-max
    expect(
      ev<string>(
        "(()=>{const m0=mode;mode='array';drawMap(arrayBodies,'lattices',2,'t');const r=$('ramp-max').textContent;mode=m0;lastMapKey=null;draw();return r})()",
      ),
    ).toBe("19+ ns/h");
    expect(ev<number>("coefficient")).toBeCloseTo(20358553253.7, 1);
  });

  it("of-ring-profile prints 4,870.403 and 255.799 ns/h at two ring radii", { timeout: 120_000 }, () => {
    const s = at("of-ring-profile");
    expect(s[2]?.label).toBe(
      "Clock at 2 R (600,000 km from center): 4,870.403 ns/h, of which lattices 255.799 ns/h",
    );
    // his decade bounds at orbit 0 and his start at the outer edge
    const b = ev<number[]>(
      "(()=>{const s=Array.from({length:120},(_,i)=>lagAt(outerEdge+(3.25-outerEdge)*i/119,0,ringViews[0],radiusM));return [10**Math.floor(Math.log10(Math.min(...s.map(r=>r.lattices)))),10**Math.ceil(Math.log10(Math.max(...s.map(r=>r.total)))),outerEdge]})()",
    );
    expect(def("of-ring-profile").axes.y.range).toEqual([b[0], b[1]]);
    expect(def("of-ring-profile").axes.x.range?.[0]).toBeCloseTo(b[2] ?? 0, 4);
    const line = xy(s[0]);
    expect(line.x[0]).toBe(ev<number>("outerEdge"));
    expect(line.y[77]).toBe(ev<number>(`lagAt(${line.x[77]},0,ringViews[0],radiusM).total`));
    expect(xy(s[1]).y[77]).toBe(ev<number>(`lagAt(${line.x[77]},0,ringViews[0],radiusM).lattices`));
    expect(xy(s[2]).y).toEqual(ev<number[]>("(v=>[v.total,v.lattices])(lagAt(2,0,ringViews[0],radiusM))"));
    expect(at("of-ring-profile", { probe: 3 })[2]?.label).toContain("Clock at 3 R");
  });

  it("of-ring-profile y axis follows his per-frame decade bounds", { timeout: 120_000 }, () => {
    const d = def("of-ring-profile");
    const seen = new Set<string>();
    for (const time of [0, 0.1, 0.25, 0.4, 3.6]) {
      at("of-ring-profile", { time });
      const f = Math.min(864, Math.round(time * 48));
      const b = ev<number[]>(
        `(()=>{const s=Array.from({length:120},(_,i)=>lagAt(outerEdge+(3.25-outerEdge)*i/119,0,ringViews[${f}],radiusM));return [10**Math.floor(Math.log10(Math.min(...s.map(r=>r.lattices)))),10**Math.ceil(Math.log10(Math.max(...s.map(r=>r.total))))]})()`,
      );
      expect(d.axisRange?.({ ...defaultParams(d), time }, 0).y).toEqual(b);
      seen.add(b.join());
    }
    // played: time 0.25 + 0.8·t orbits
    at("of-ring-profile", { time: 0.25, play: 1 }, 0.5);
    const b = ev<number[]>(
      "(()=>{const s=Array.from({length:120},(_,i)=>lagAt(outerEdge+(3.25-outerEdge)*i/119,0,ringViews[Math.round(0.65*48)],radiusM));return [10**Math.floor(Math.log10(Math.min(...s.map(r=>r.lattices)))),10**Math.ceil(Math.log10(Math.max(...s.map(r=>r.total))))]})()",
    );
    expect(d.axisRange?.({ ...defaultParams(d), time: 0.25, play: 1 }, 0.5).y).toEqual(b);
    expect(seen.size).toBeGreaterThan(1);
  });

  it("of-array-* print 233.53 and 115.46 ns/h, the same as the interplanetary page's data", {
    timeout: 120_000,
  }, () => {
    const s = at("of-array-profile");
    expect(s[2]?.label).toContain("115.458 ns/h, of which lattices 5.652 ns/h");
    expect(s[2]?.label).toContain(" km from center");
    const center = at("of-array-profile", { probe: 0 });
    expect(center[2]?.label).toBe(
      "Clock at 0 AU (Empty center): 233.528 ns/h, of which lattices 11.431 ns/h",
    );
    const T = g("latticeTest");
    expect(xy(center[2]).y[0]).toBeCloseTo(T.frames[0].centerNsHour, 3);
    expect(xy(s[2]).y[0]).toBeCloseTo(T.frames[0].farNsHour, 3);
    const line = xy(s[0]);
    expect(line.y[50]).toBe(ev<number>(`lagAt(${line.x[50]},0,arrayBodies,AU).total`));
    const map = at("of-array-map")[0];
    if (map?.kind !== "heatmap") throw new Error("no heatmap");
    expect(map.v[48 * 97 + 48]).toBe(Math.fround(ev<number>("lagAt(0,0,arrayBodies,AU).total")));
    expect(map.range).toEqual([0, 360]);
    const [x, y] = cell(11, 70);
    const lattices = at("of-array-map", { sources: 1 })[0];
    if (lattices?.kind !== "heatmap") throw new Error("no heatmap");
    expect(lattices.v[70 * 97 + 11]).toBe(
      Math.fround(ev<number>(`lagAt(${x},${y},arrayBodies,AU).lattices`)),
    );
    expect(lattices.range).toEqual([0, 19]);
    expect(def("of-array-profile").axes.y.range).toEqual([1, 1000]);
    // his drawMap marks in array mode: the 12 arrayCenters only, filled on the z = 0 slice, hollow off it
    const am = at("of-array-map");
    const centers = ev<number[][]>("arrayCenters");
    expect(xy(am[1]).x).toEqual(centers.filter((c) => c[2] === 0).map((c) => c[0]));
    expect(xy(am[2]).x).toEqual(centers.filter((c) => c[2] !== 0).map((c) => c[0]));
    expect(xy(am[1]).x.length + xy(am[2]).x.length).toBe(12);
    expect(am.find((q) => q.label.startsWith("Clock at"))?.label).toBe("Clock at 2 AU");
    expect(xy(am.find((q) => q.label.startsWith("Clock at"))).x).toEqual([2]);
    expect(xy(at("of-array-map", { probe: 0 }).find((q) => q.label.startsWith("Clock at"))).x).toEqual([0]);
    expect(am.some((q) => q.label.startsWith("Ring radius"))).toBe(false);
    const rm = at("of-ring-map");
    const circle = xy(rm.find((q) => q.label === "Ring radius (1 R)"));
    expect(Math.hypot(circle.x[10] ?? 0, circle.y[10] ?? 0)).toBeCloseTo(1, 12);
    expect(xy(rm.find((q) => q.label.startsWith("Clock at"))).x).toEqual([2]);
    expect(xy(at("of-ring-map", { probe: 3 }).find((q) => q.label.startsWith("Clock at"))).x).toEqual([3]);
  });
});

describe("pg: level-8 lab (lab globals + level8-checks.js)", () => {
  const lev = () => g("levelEight");
  const data = (o: Record<string, number> = {}) =>
    lev().setup({
      mass: 1e10,
      spin: 0.6,
      inclination: 12,
      limit: 0.006,
      margin: 1,
      hover: 2.2,
      near: 0.5,
      far: 365.25,
      rider: 0,
      ...o,
    });

  it("l8-black-hole-readings equals levelEight.readings joined with the galaxy", () => {
    const r = lev().readings(data(), 0);
    expect(r.core).toBeCloseTo(0.0043374, 7);
    expect(r.hover).toBeCloseTo(0.69849, 5);
    expect(r.probe8).toBeCloseTo(0.19803, 5);
    const bg = lev().galaxy(0).potential;
    const s = at("l8-black-hole-readings");
    expect(s.length).toBe(9);
    expect(xy(s[0]).y[0]).toBe(lev().join(r.edge, bg));
    expect(xy(s[2]).y[0]).toBe(lev().join(r.hover, bg));
    expect(xy(s[6]).y[0]).toBe(lev().join(r.nearby, bg));
    expect(xy(s[7]).y[0]).toBe(r.whiteDwarf);
    expect(xy(s[8]).y[0]).toBe(r.neutron);
    expect(r.whiteDwarf).toBeCloseTo(9.845e-5, 8);
    const slow = at("l8-black-hole-readings", { spin: 0.2, mass: 3 });
    expect(xy(slow[1]).y[0]).toBe(lev().join(lev().readings(data({ mass: 3e9, spin: 0.2 }), 0).core, bg));
  });

  it("l8-level-readings equals levelEight.inspection: 3.420e-22 s/h on the magnet surface", () => {
    const s = at("l8-level-readings");
    expect(s[0]?.label).toBe("Central magnet surface 3.420e-22 s/h");
    for (const level of [1, 4, 7]) {
      const insp = lev().inspection(level, 0, "baseline", data().far, true, 1, undefined);
      const got = at("l8-level-readings", { level });
      expect(xy(got[0]).y[0]).toBe(3600 * insp.clocks[0].loss);
      expect(xy(got[1]).y[0]).toBe(3600 * insp.clocks[1].loss);
    }
    expect(lev().inspection(1, 0, "baseline", data().far, true, 1).clocks[1].loss).toBeCloseTo(
      6.0875e-26,
      29,
    );
  });

  it("l8-ledger equals levelEight.embedded: 8.5513 as/h for the chamber parts", { timeout: 60_000 }, () => {
    const s = at("l8-ledger");
    const e = lev().embedded(data(), "site", 0, true);
    // his opening scope (Level 1): the rows before row 8; the black-hole scope: every row
    const upTo8 = e.ledger.findIndex((row: A) => row.name.startsWith("8"));
    expect(upTo8).toBeGreaterThan(0);
    expect(xy(s[0]).y).toEqual(e.ledger.slice(0, upTo8).map((row: A) => 3600 * row.total));
    expect(xy(at("l8-ledger", { scope: 8 })[0]).y).toEqual(e.ledger.map((row: A) => 3600 * row.total));
    expect(xy(s[0]).y[0]).toBeCloseTo(8.5513e-18, 21);
    expect(xy(s[0]).y[2]).toBeCloseTo(19.706e-18, 20);
    expect(e.ledger[0].name).toBe("1 · Chamber parts");
    const cavity = at("l8-ledger", { placement: 1, scope: 8 });
    expect(xy(cavity[0]).y.at(-1)).toBe(3600 * lev().embedded(data(), "cavity", 0, true).total);
  });

  it("l8-tuning equals levelEight.tuning: 17.82 as/h for the baseline cube", { timeout: 60_000 }, () => {
    const s = at("l8-tuning");
    const base = xy(s[0]);
    expect(base.x).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(xy(at("l8-tuning", { scope: 8 })[0]).x).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(base.y[1]).toBe(3600 * lev().tuning(data(), 2, 0, "baseline", "held", true).loss);
    expect(base.y[1]).toBeCloseTo(17.82e-18, 20);
    expect(base.y[0]).toBeCloseTo(3.42e-22, 24);
    const wide = xy(s[2]);
    expect(wide.y[2]).toBe(3600 * lev().tuning(data(), 3, 0, "wide", "held", true).loss);
    expect(lev().tuning(data(), 2, 0, "compact", "held", true)).toBeNull();
    expect(xy(s[1]).x).not.toContain(2);
  });

  it("l8-alternates equals clockDesigns.alternatives: 18.505 → 32.532 µs/h, 35.187 → 298.72 µs/h", {
    timeout: 60_000,
  }, () => {
    const s = at("l8-alternates");
    const planet = lev()
      .embedded(data(), "site", 0, true)
      .ledger.find((row: A) => row.name.startsWith("4")).total;
    const d = g("clockDesigns").alternatives(0, 0.03, planet, true);
    expect(xy(s[0]).y).toEqual(d.map((q: A) => q.basePlanet * 3600e6));
    expect(xy(s[1]).y).toEqual(d.map((q: A) => q.planet * 3600e6));
    expect(xy(s[4]).y).toEqual(d.map((q: A) => q.center * 3600e6));
    expect(s[0]?.label).toBe("Baseline planet clock: L6 18.505, L7 35.187");
    expect(s[1]?.label).toBe("Alternate planet clock: L6 32.532, L7 298.72");
    expect(s[2]?.label).toContain("L6 51.681");
    expect(s[3]?.label).toContain("L6 51.965");
    expect(s[4]?.label).toContain("L6 103.34");
    expect(d[0].own.fine.drift).toBeCloseTo(0.0033761, 7);
  });

  it("l8-hollow-cluster equals clockDesigns.cluster(...).loss(r)", () => {
    const D = g("clockDesigns");
    const c = D.cluster({ suns: 1e12, radius: D.PC * 15000, hole: 0.01, unit: 7, beta: 0 });
    const s = at("l8-hollow-cluster");
    const line = xy(s[0]);
    for (const i of [0, 60, 159]) expect(line.y[i]).toBeCloseTo(c.loss((line.x[i] ?? 0) * D.PC) * 3600e3, 9);
    expect(hline(s).y).toBe(c.atCenter * 3600e3);
    expect(xy(s[2]).y).toEqual([c.outer * 3600e3, c.far * 3600e3]);
    expect(xy(s[2]).x).toEqual([15000, 150000]);
    expect(c.loss(c.inner / 3)).toBeCloseTo(c.atCenter, 12);
    expect(c.loss(D.PC * 15000)).toBeCloseTo(c.outer, 12);
    const small = at("l8-hollow-cluster", { unit: 1, hole: 5, radius: 30000 });
    const c2 = D.cluster({ suns: 1e12, radius: D.PC * 30000, hole: 0.05, unit: 1, beta: 0 });
    expect(hline(small).y).toBe(c2.atCenter * 3600e3);
  });

  it("l8-scene-3d equals levelEight.centers", () => {
    const s = at("l8-scene-3d", { play: 1 }, 2.5);
    const d = data();
    const LD = g("fieldLab").LIGHT_DAY;
    const now = lev().centers(d, 0.25 * d.geodesic.cycle);
    const dotsNow = s[12];
    now.forEach((p: number[], i: number) => {
      expect(P3(dotsNow, i)).toEqual(p.map((v) => v / LD));
    });
    const track = lev().centers(d, (120 / 360) * d.geodesic.cycle);
    expect(P3(s[4], 120)).toEqual(track[4].map((v: number) => v / LD));
    expect(xy(s[4]).x.length).toBe(361);
    for (const t of [0.4, 3.3, 8.8]) {
      const q = lev().centers(d, (t / 10) * d.geodesic.cycle);
      expect(P3(at("l8-scene-3d", { play: 1 }, t)[12], 7)).toEqual(q[7].map((v: number) => v / LD));
    }
    expect(P3(s[14], 0)).toEqual(
      g("orbitLab")
        .scale(d.nearDirection, d.nearDistance)
        .map((v: number) => v / LD),
    );
    expect(s.filter((q) => q.kind === "line").length).toBe(12);
    // page load: paused at his phase slider
    const still = at("l8-scene-3d", { phase: 250 }, 7);
    now.forEach((p: number[], i: number) => {
      expect(P3(still[12], i)).toEqual(p.map((v) => v / LD));
    });
  });

  it("l8-tide-check* read his six stored runs", () => {
    const rows = g("levelEightChecks");
    expect(rows.map((r: A) => r.limit)).toEqual([0.003, 0.004, 0.005, 0.006, 0.007, 0.01]);
    expect(rows.map((r: A) => lev().retained(r.result))).toEqual([true, true, true, true, false, false]);
    const s = at("l8-tide-check");
    expect(xy(s[1]).y).toEqual(rows.map((r: A) => 100 * r.result.fine.worstSpacing));
    expect(xy(s[0]).y).toEqual(rows.map((r: A) => 100 * r.result.coarse.worstSpacing));
    expect(xy(s[2]).x.length).toBe(4);
    expect(xy(s[3]).x.length).toBe(2);
    const lag = at("l8-tide-check-lag");
    expect(xy(lag[0]).y).toEqual(rows.map((r: A) => 3600 * r.lag));
    expect(rows[3].lag).toBeCloseTo(0.004758575, 9);
    expect(rows[3].radius).toBeCloseTo(4.665e15, -12);
    // his stored radius and levelEight.setup() with the same inputs do not agree (kept as stored)
    expect(data().radius).toBeCloseTo(5.1199e15, -12);
  });

  it("l8-passing-well-trace is his page's sampleTrace(), which equals the lab calls it makes", () => {
    const d = data();
    const O = g("orbitLab");
    const p = O.scale(d.nearDirection, d.nearDistance);
    const bg = lev().surfaceLoss(d, p);
    const s = xy(at("l8-passing-well-trace")[0]);
    const width = -2 * 3600 * (s.x[0] ?? 0);
    expect(s.x.length).toBe(513);
    expect(width).toBeCloseTo(361937.01224011986, 6);
    for (const i of [0, 100, 256, 512])
      expect(s.y[i]).toBe(
        3600 *
          (1 - bg) *
          lev().localContribution(d, lev().centers(d, -width / 2 + (width * i) / 512), p) *
          1e6,
      );
    expect(Math.max(...s.y)).toBeCloseTo(8.84012, 5);
    expect(s.label).toContain("The black hole itself contributes 10.397 s/h");
    const orbit = xy(at("l8-passing-well-trace", { window: 1 })[0]);
    expect(orbit.x.at(-1)).toBe(d.geodesic.cycle / lev().YEAR);
    for (const i of [0, 100, 400])
      expect(orbit.y[i]).toBe(
        3600 * (1 - bg) * lev().localContribution(d, lev().centers(d, (d.geodesic.cycle * i) / 512), p) * 1e6,
      );
    // his page is left on its own window
    expect(json(L8, "[el('trace-window').value,trace.short]")).toEqual(["pass", true]);
  });
});

describe("pg: orbit lab page", () => {
  const ev = <T = A>(expr: string) => json<T>(ORB, expr);

  it("orb-gravity-scene equals orbitLab.integrateFrame on his saved samples", () => {
    const s = at("orb-gravity-scene", { play: 1 }, 3.6);
    const pts = ev<number[][]>("O.integrateFrame(O.system(6),'wide',0.3).points");
    expect(pts.length).toBe(7);
    pts.slice(1).forEach((p, i) => {
      expect(P3(s[0], i)).toEqual(p.map((v) => v * 1e-3));
    });
    // positions at several play times are his integrateFrame at u = t/12 (continuous, not stepped)
    for (const t of [0.37, 2.9, 7.25, 11.6]) {
      const q = ev<number[][]>(`O.integrateFrame(O.system(6),'wide',${t / 12}).points`);
      expect(P3(at("orb-gravity-scene", { play: 1 }, t)[0], 3)).toEqual(q[4]?.map((v) => v * 1e-3));
    }
    // a trail for every body, his integrateFrame at j/384 (his 97 samples are every 4th)
    const trails = s.filter((q) => q.label.startsWith("Path of body"));
    expect(trails.length).toBe(6);
    expect(xy(trails[0]).x.length).toBe(385);
    expect(P3(trails[0], 160)).toEqual(
      ev<number[]>("O.integrateFrame(O.system(6),'wide',40/96).points[1]").map((v) => v * 1e-3),
    );
    expect(P3(trails[5], 7)).toEqual(
      ev<number[]>("O.integrateFrame(O.system(6),'wide',7/384).points[6]").map((v) => v * 1e-3),
    );
    expect(xy(at("orb-gravity-scene", { detail: 2 })[4]).x.length).toBe(769);
    // his surface and nearby probe clocks at his state.near
    const probes = ev<number[][]>(
      "(sys=>{const p=O.integrateFrame(sys,'wide',0.3).points;return O.probes(sys,p,fieldLab.LIGHT_DAY,state.near).slice(0,2).map(q=>q.p)})(O.system(6))",
    );
    expect(P3(s[2], 0)).toEqual(probes[0]?.map((v) => v * 1e-3));
    expect(P3(s[3], 0)).toEqual(probes[1]?.map((v) => v * 1e-3));
    const nested = at("orb-gravity-scene", { system: 2, layout: 3 });
    expect(xy(nested[0]).x.length).toBe(12);
    expect(P3(nested[0], 4)).toEqual(
      ev<number[]>("O.integrateFrame(O.system(12),'nested',0).points[5]").map((v) => v * 1e-3),
    );
    // "nested" exists for 12 rings only; for 6 planets he falls back to the staggered layout
    expect(P3(at("orb-gravity-scene", { layout: 3, play: 1 }, 3.6)[0], 2)).toEqual(P3(s[0], 2));
    // page load: paused at his phase slider
    expect(P3(at("orb-gravity-scene", { phase: 300 }, 9)[0], 2)).toEqual(P3(s[0], 2));
  });

  it("orb-gravity-trace is his setup(): 51.667 µs/h, 1.1617 µs/h, 122.47 ps/h, 554 ps/h swing", () => {
    const s = at("orb-gravity-trace");
    // the page is back on its own defaults after the read
    expect(
      ev("[el('system').value,el('layout').value,el('distance').value,state.sys.count,state.kind]"),
    ).toEqual(["6", "wide", "1", 6, "wide"]);
    const st = ev<A>(
      "({rows:state.gravity.map(r=>({mean:r.mean,span:r.span,v:r.values&&[r.values[0],r.values[333]]})),base:state.baselineNear})",
    );
    expect(st.rows[0].mean).toBeCloseTo(5.16671e-5, 10);
    expect(st.rows[1].mean).toBeCloseTo(1.16171e-6, 11);
    expect(st.rows[2].mean).toBeCloseTo(1.22466e-10, 15);
    expect(st.rows[1].span).toBeCloseTo(5.54e-10, 12);
    expect(st.base).toBeCloseTo(6.286e-13, 15);
    expect(xy(s[0]).y[333]).toBe((st.rows[0].v[1] - st.rows[0].mean) * 1e9);
    expect(xy(s[1]).y[0]).toBe((st.rows[1].v[0] - st.rows[1].mean) * 1e9);
    expect(xy(s[0]).x.length).toBe(481);
    expect(xy(s[0]).x.at(-1)).toBe(ev<number>("state.orbit.duration*state.sys.timeUnit") / 3600);
    expect(hline(s).label).toContain("1.2247e-10 s/h");
    expect(s[0]?.label).toContain("mean 5.1667e-5 s/h");
  });

  it("orb-kerr-scene equals his kerrPoints on orbitLab.radialBench", () => {
    const s = at("orb-kerr-scene", { play: 1 }, 3);
    const direct = ev<A>(
      "(sys=>{const g=O.radialBench(sys,.6,Math.PI*12/180).physical;return {pts:kerrPoints(g,sys,g.cycle*.25),loss:g.meanLoss,stable:g.stable,same:g.cycle===state.geodesic.cycle};})(O.system(6))",
    );
    expect(direct.same).toBe(true); // the choice his own setup() makes for the default "formation" radius
    direct.pts.slice(1).forEach((p: number[], i: number) => {
      expect(P3(s[0], i)).toEqual(p.map((v) => v * 1e-3));
    });
    for (const t of [0.5, 4.4, 10.1]) {
      const q = ev<number[][]>(
        `(sys=>{const g=O.radialBench(sys,.6,Math.PI*12/180).physical;return kerrPoints(g,sys,g.cycle*${t / 12})})(O.system(6))`,
      );
      expect(P3(at("orb-kerr-scene", { play: 1 }, t)[0], 2)).toEqual(q[3]?.map((v) => v * 1e-3));
    }
    const tracks = s.filter((q) => q.label.startsWith("Track of body"));
    expect(tracks.length).toBe(6);
    expect(P3(tracks[3], 100)).toEqual(
      ev<number[]>(
        "(sys=>{const g=O.radialBench(sys,.6,Math.PI*12/180).physical;return kerrPoints(g,sys,g.cycle*100/384)[4]})(O.system(6))",
      ).map((v) => v * 1e-3),
    );
    expect(s[0]?.label).toContain(`${(3600 * direct.loss).toExponential(4)} s/h`);
    const compact = at("orb-kerr-scene", { kerr: 1, spin: 0.9 }, 0);
    expect(P3(compact[0], 0)).toEqual(
      ev<number[]>(
        "(sys=>kerrPoints(O.radialBench(sys,.9,Math.PI*12/180).compact,sys,0)[1])(O.system(6))",
      ).map((v) => v * 1e-3),
    );
    const five = at("orb-kerr-scene", { kerr: 2 }, 0);
    expect(P3(five[0], 0)).toEqual(
      ev<number[]>(
        "(sys=>kerrPoints(O.kerr(5,.6,Math.PI*12/180,sys.primaryMass),sys,0)[1])(O.system(6))",
      ).map((v) => v * 1e-3),
    );
  });

  it("orb-driven-* equal orbitLab.rateExperiment and drivenPoint", () => {
    const d = ev<A>(
      "(d=>({m:[d.motion[0],d.motion[999],d.motion.length],g:[d.magnetic[5],d.magnetic.length],mean:d.mean,span:d.span,window:d.settings.window,same:d.mean===state.driven.mean}))(O.rateExperiment(O.system(6),.75,.35,1,1,1,'formation',.5))",
    );
    expect(d.same).toBe(true); // the run his own setup() makes at the page defaults
    const tr = at("orb-driven-trace");
    expect(xy(tr[0]).y[999]).toBe(d.m[1]);
    expect(xy(tr[0]).y.length).toBe(d.m[2]);
    expect(xy(tr[0]).x.at(-1)).toBe(d.window);
    expect(hline(tr).y).toBe(d.mean);
    const dip = at("orb-driven-dipole");
    expect(xy(dip[0]).y[5]).toBe(d.g[0]);
    const scene = at("orb-driven-scene", { play: 1 }, 3);
    const pts = ev<number[][]>(
      "(sys=>{const d=O.rateExperiment(sys,.75,.35,1,1,1,'formation',.5);return Array.from({length:sys.count},(_,i)=>O.drivenPoint(sys,d.settings,.25*d.settings.window,i).orbit.p)})(O.system(6))",
    );
    pts.forEach((p, i) => {
      expect(P3(scene[0], i)).toEqual(p.map((v) => v * 1e-3));
    });
    const trails = scene.filter((q) => q.label.startsWith("Path of body"));
    expect(trails.length).toBe(6);
    expect(P3(trails[2], 50)).toEqual(
      ev<number[]>(
        "(sys=>{const d=O.rateExperiment(sys,.75,.35,1,1,1,'formation',.5);return O.drivenPoint(sys,d.settings,d.settings.window*50/384,2).orbit.p})(O.system(6))",
      ).map((v) => v * 1e-3),
    );
    // his Preview clock "Outer rotation": one turn of the faster outer axis
    const turn = at("orb-driven-scene", { timescale: 1, phase: 500 });
    expect(P3(turn[0], 1)).toEqual(
      ev<number[]>(
        "(sys=>{const d=O.rateExperiment(sys,.75,.35,1,1,1,'formation',.5),s=d.settings;return O.drivenPoint(sys,s,.5*L.TAU/Math.max(s.a.z,s.a.x),1).orbit.p})(O.system(6))",
      ).map((v) => v * 1e-3),
    );
    const other = at("orb-driven-trace", { system: 1, outer: 50, axes: 4, drive: 0 });
    expect(hline(other).y).toBe(
      ev<number>("O.rateExperiment(O.system(7),.5,.35,4,.25,1,'formation',.5).mean"),
    );
  });

  it("orb-formation-tests reads the ten saved runs", () => {
    const s = at("orb-formation-tests");
    expect(s.length).toBe(10);
    expect(ev<string[]>("Object.keys(integratedOrbits)")).toEqual([
      "6-flat",
      "6-tilted",
      "6-wide",
      "7-flat",
      "7-tilted",
      "7-wide",
      "12-flat",
      "12-tilted",
      "12-wide",
      "12-nested",
    ]);
    const first = ev<A>(
      "(r=>({orbits:r.orbits,radial:r.radial,contact:r.contact,frames:r.frames.length}))(integratedOrbits['6-flat'])",
    );
    expect(P3(s[0], 0)).toEqual([first.orbits, 100 * first.radial]);
    expect(first.frames).toBe(481);
    expect(s[0]?.label).toBe("6 planets · one plane · contact · 13.4 periods · 11.52%");
    expect(s[1]?.label).toBe("6 planets · inclined, equal radii · contact · 16.99 periods · 162.6%");
    expect(s[9]?.label).toContain("97 bodies");
  });
});
