// Group tka: every toolkit demo of levels 1-11 has a Visual, and every plot carries his numbers.
// The expected demo list is derived from his files (time_machine.html, lab/viewer.js,
// lab/toolkit.js); the plots run against his unmodified lab scripts in a node vm.
import { describe, expect, it } from "vitest";
import { sampleColormap } from "@/plot/colormap";
import type { Series } from "@/plot/contract";
import { hisClosure, hisProgram, hisText, topLevel } from "../his-source";
import { nodeLab, nodePage, readRepoFile } from "../lab-node";
import { defaultParams, makeSpec, plotDefs } from "../plots";
import { defs, fieldFrame, LEVEL_TITLES, lagText, visuals } from "./tka";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const slow = Boolean(process.env.TM_SLOW);
const def = (id: string) => {
  const d = defs.find((v) => v.id === id);
  if (!d) throw new Error(`no def ${id}`);
  return d;
};
const build = (id: string, params: Record<string, number> = {}, t = 0): Series[] =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);
type Line = Extract<Series, { kind: "line" | "points" }>;
const lp = (s: Series | undefined): { x: number[]; y: number[]; z: number[]; label: string } => {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line or points series");
  const l = s as Line;
  return { x: Array.from(l.x), y: Array.from(l.y), z: Array.from(l.z ?? []), label: l.label };
};
const labelled = (series: Series[], text: string) => {
  const s = series.find((v) => v.label.includes(text));
  if (!s) throw new Error(`no series labelled "${text}" in: ${series.map((v) => v.label).join(" | ")}`);
  return s;
};
/** Relative closeness to a number printed on his page (4 significant digits there). */
const near = (value: number | undefined, printed: number, rel = 6e-4) => {
  expect(value).toBeDefined();
  expect(Math.abs((value as number) / printed - 1)).toBeLessThan(rel);
};

function checkSeries(id: string, series: Series[]) {
  expect(series.length, id).toBeGreaterThan(0);
  let drawn = 0;
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${id} ${s.label}`).toBe(s.y.length);
      expect(s.x.length, `${id} ${s.label}`).toBeGreaterThan(0);
      // a line may break at an index where every coordinate is NaN (his contour segments)
      for (let k = 0; k < s.x.length; k++) {
        const q = [s.x[k], s.y[k], ...(s.z ? [s.z[k]] : [])] as number[];
        const gap = s.kind === "line" && q.every(Number.isNaN);
        if (!gap) for (const v of q) expect(Number.isFinite(v), `${id} ${s.label}`).toBe(true);
      }
      drawn += s.x.length;
    } else if (s.kind === "surface" || s.kind === "heatmap") {
      const v = s.kind === "surface" ? s.z : s.v;
      expect(v.length).toBe(s.nx * s.ny);
      expect(
        v.filter((w) => Number.isFinite(w)).length / v.length,
        `${id} ${s.label}`,
      ).toBeGreaterThanOrEqual(0.9);
      drawn += v.length;
    } else if (s.kind === "vectors") {
      expect(s.origins.length).toBe(s.dirs.length);
      for (const v of [...s.origins, ...s.dirs]) expect(Number.isFinite(v)).toBe(true);
      drawn += s.origins.length;
    } else if (s.kind === "hline") {
      expect(Number.isFinite(s.y)).toBe(true);
      drawn += 1;
    }
  }
  expect(drawn, id).toBeGreaterThan(1);
}

// --- The demo list, derived from his files -----------------------------------------------------
const html = readRepoFile("time_machine.html");
const viewer = readRepoFile("lab/viewer.js");
const toolkit = readRepoFile("lab/toolkit.js");
const select = (id: string) => {
  const m = html.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  if (!m?.[1]) throw new Error(`no select#${id}`);
  return [...m[1].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map((o) => ({
    value: o[1] as string,
    text: (o[2] as string).replace(/&amp;/g, "&"),
  }));
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const names: string[] = JSON.parse(
  (viewer.match(/const names = (\[[^\]]*\]);/)?.[1] ?? "[]").replace(/'/g, '"'),
);
const levels = select("level").filter((o) => Number(o.value) <= 11);

function expectedIds(): string[] {
  const ids: string[] = [];
  // level scenes: select#level options ≤ 11, slug of names[N] (viewer.js:6)
  for (const o of levels)
    ids.push(`tk-level-${o.value.padStart(2, "0")}-${slug(names[Number(o.value)] ?? "")}`);
  // views and field layers
  for (const o of select("view")) ids.push(`tk-view-${o.value}`);
  for (const m of html.matchAll(/<button type="button" data-field="([a-z]+)"/g)) ids.push(`tk-layer-${m[1]}`);
  // scene variants: the option of each level control that swaps the scene
  const has = (id: string, value: string) => select(id).some((o) => o.value === value);
  if (has("network-layout", "research/flipped")) ids.push("tk-level-03-research-network");
  if (select("planet-pulse").some((o) => Number(o.value) > 0)) ids.push("tk-level-04-breathing-planet");
  if (has("inner-layout", "alternate")) {
    // viewer.js: alternate layouts apply at level ≥ 6, and the control hides at level ≥ 8
    expect(viewer).toContain("level>=6&&element('inner-layout').value==='alternate'");
    expect(viewer).toContain("element('inner-layout-control').hidden=level>=8");
    ids.push("tk-level-06-tide-screened", "tk-level-07-tide-screened");
  }
  if (has("galactic-design", "kerr")) ids.push("tk-level-08-black-hole-comparison");
  if (/params\.get\('original'\)==='1'/.test(viewer)) ids.push("tk-level-01-archive-chamber");
  // shared controls and readout panels, by their element ids
  const element: Record<string, string> = {
    speed: "tk-chamber-speed",
    near: "tk-probe-clocks",
    component: "tk-nested-navigation",
    "rider-lag": "tk-rider-clock",
    "clock-cards": "tk-three-clock-readings",
  };
  for (const [id, demo] of Object.entries(element)) {
    expect(html, id).toContain(`id="${id}"`);
    ids.push(demo);
  }
  // analyses dock: every canvas and table body, plus the two trace modes and the definitions table
  const dock = html.slice(html.indexOf('id="lab-analyses"'), html.indexOf('id="notes-title"'));
  const panel: Record<string, string> = {
    waves: "tk-wave-trace",
    "clock-faces": "tk-ticking-clocks",
    "ticking-rows": "tk-ticking-clocks",
    "comparison-rows": "tk-compare-all-levels",
    "ledger-rows": "tk-one-clock-ledger",
    "tuner-rows": "tk-tuner",
    "findings-rows": "tk-planet-clock-findings",
    "beam-chart": "tk-beam-frequency-sweep",
    "beam-table": "tk-beam-frequency-sweep",
    "rate-designs": "tk-slow-clock-designs",
    "research-network": "tk-research-1-network-flip",
    "research-flip": "tk-research-1-network-flip",
    "research-planet": "tk-research-2-planet-of-cubes",
    "research-pulse": "tk-research-3-breathing-planet",
    "research-orbit": "tk-research-4-orbits",
  };
  for (const m of dock.matchAll(/<(?:canvas|tbody) id="([a-z0-9-]+)"/g)) {
    const demo = panel[m[1] as string];
    expect(demo, `dock element #${m[1]} has no demo id`).toBeDefined();
    ids.push(demo as string);
  }
  for (const o of select("trace"))
    ids.push(o.value === "wave" ? "tk-wave-trace" : `tk-${o.value}-sweep-trace`);
  if (dock.includes('<table class="definitions">')) ids.push("tk-research-definitions");
  // toolkit cards that open the Level 1 viewer path: view {charge:'chamber'…} or {charge:'hyper'} in GROUPS
  for (const m of toolkit.matchAll(/\{id:'([a-z0-9-]+)'[\s\S]*?view:\{([^}]*)\}/g))
    if (/charge:'(chamber|hyper)'/.test(m[2] as string)) ids.push(`kit-${m[1]}`);
  return [...new Set(ids)].map((id) => `toolkit-${id}`);
}

describe("tka covers every toolkit demo of levels 1-11", () => {
  const expected = expectedIds();

  it("derives the 50 demos from his files", () => {
    expect(levels.length).toBe(11);
    expect(expected.length).toBe(50);
    expect(expected.filter((id) => id.startsWith("toolkit-kit-")).sort()).toEqual([
      "toolkit-kit-base-chamber",
      "toolkit-kit-core-magnet",
      "toolkit-kit-hyper-cube",
      "toolkit-kit-mass-spheres",
      "toolkit-kit-orbit-magnets",
    ]);
  });

  it("has one Visual per demo and no others", () => {
    const have = visuals.map((v) => v.id);
    for (const id of expected) expect(have, id).toContain(id);
    expect([...have].sort()).toEqual([...expected].sort());
    expect(new Set(have).size).toBe(have.length);
  });

  it("every Visual is a toolkit entry with real plots, what it shows, and every difference written down", () => {
    const known = new Set(plotDefs.map((d) => d.id));
    for (const v of visuals) {
      expect(v.kind).toBe("toolkit");
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      expect(v.where, v.id).toMatch(/^(time_machine\.html|lab\/viewer\.js|lab\/toolkit\.js):\d+$/);
      expect(v.sources.length, v.id).toBeGreaterThan(0);
      for (const id of v.plots) expect(known.has(id), `${v.id} → ${id}`).toBe(true);
      if (v.plots.length) {
        expect(v.status, v.id).toBe("live");
        expect(v.live?.length ?? 0, v.id).toBeGreaterThan(40);
        expect(v.differences?.length ?? 0, v.id).toBeGreaterThan(0);
      } else {
        expect(v.status, v.id).toBe("not-converted");
        expect(v.reason?.length ?? 0, v.id).toBeGreaterThan(60);
      }
    }
    expect(visuals.filter((v) => v.status !== "live").map((v) => v.id)).toEqual([]);
    // every value difference that remains must be his material's
    for (const v of visuals)
      for (const d of v.differences ?? [])
        if (d.severity === "value") expect(d.text, v.id).toMatch(/^His material:/);
    // every plot of this group is used by some Visual
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) if (!d.unlisted) expect(used.has(d.id), d.id).toBe(true);
  });

  it("every slider opens on his page-load default", () => {
    const value = (id: string) => {
      const inner = html.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`))?.[1] ?? "";
      return inner.match(/<option value="([^"]*)" selected/)?.[1] ?? select(id)[0]?.value;
    };
    expect(value("level")).toBe("1");
    expect(value("view")).toBe("lattice");
    expect(value("wave-probe")).toBe("near");
    expect(value("network-layout")).toBe("diamond/flipped");
    expect(value("network-size")).toBe("56");
    expect(value("stack-step")).toBe("0.3");
    expect(value("einstein-size")).toBe("10");
    const want: Record<string, number> = {
      level: 1,
      beta: 0,
      source: 0,
      tesla: 1,
      near: 0,
      distance: 1,
      slice: 0,
      family: 0,
      original: 0,
      layout: 0,
      networkSize: 1,
      pulse: 0,
      inner: 0,
      primary: 0,
      design: 0,
      einsteinUnit: 2,
      einsteinSize: 10,
      hold: 0,
      size: 1,
      layers: 10,
      step: 0.3,
      turn: 0,
      frame: 0,
      probe: 1,
      region: 0,
      placement: 0,
      role: 0,
      rocking: 0,
      light: 0,
      limit: 0.75,
      // his view select opens on the warped lattice, his field on "both" (viewer.js:16)
      style: 0,
      layer: 3,
      detail: 1,
    };
    for (const d of defs)
      for (const p of d.params ?? []) {
        expect(want[p.id], `${d.id}.${p.id} has no expected default`).toBeDefined();
        // the held-structure plot starts at its lowest level (9); #beam-probe opens on the inside clock
        const own: Record<string, number> = {
          "toolkit-held-structure-scene.level": 9,
          // #einstein-size option values are the sizes themselves (10 × core selected)
          "toolkit-held-structure-scene.einsteinSize": 10,
          "toolkit-beam-frequency-sweep.probe": 0,
          // his "Ring stacks’ own field" button exists at levels 10-11 only (time_machine.html:220)
          "toolkit-layer-stacks-own-lag-well.level": 10,
          "toolkit-layer-stacks-own-lag-lattice.level": 10,
          "toolkit-layer-stacks-own-lag-slices-3d.level": 10,
          "toolkit-layer-stacks-own-lag-slice-map.level": 10,
          // a flat map shows one plane; "Three planes" is the 3D slices plot
          ...Object.fromEntries(
            ["gravity", "magnetic-energy", "magnetic-interference", "temporal-field", "stacks-own-lag"].map(
              (s) => [`toolkit-layer-${s}-slice-map.slice`, 1],
            ),
          ),
        };
        expect(p.value, `${d.id}.${p.id}`).toBe(own[`${d.id}.${p.id}`] ?? want[p.id]);
      }
    expect(html).toContain('id="tesla" type="number"');
  });
  it("titles and lines match his page", () => {
    for (const o of levels) expect(LEVEL_TITLES[Number(o.value)]).toBe(o.text);
    const lines = html.split("\n");
    // what the cited line of time_machine.html must carry for each demo
    const marker: [RegExp, (id: string) => string][] = [
      [
        /tk-level-(\d\d)-(chamber|cube|network|planet-lattice|binary|planet-ring|ring-formation|galactic-formation|einstein-cluster|held-well)/,
        (id) => LEVEL_TITLES[Number(id.match(/level-(\d\d)/)?.[1])] ?? "?",
      ],
      [/tk-level-03-research/, () => 'id="network-layout"'],
      [/tk-level-04-breathing/, () => 'id="planet-pulse"'],
      [/tide-screened/, () => 'id="inner-layout"'],
      [/black-hole/, () => 'id="galactic-design"'],
      [/tk-view-/, () => 'id="view"'],
      [/tk-layer-/, (id) => `data-field="${id.split("tk-layer-")[1]}"`],
      [/chamber-speed/, () => 'id="speed"'],
      [/probe-clocks/, () => 'id="near"'],
      [/nested-navigation/, () => 'id="component"'],
      [/rider-clock/, () => 'id="rider-title"'],
      [/three-clock/, () => "Three clock readings"],
      [/tk-wave-trace/, () => 'id="waves-title"'],
      [/speed-sweep/, () => 'id="trace"'],
      [/ticking/, () => 'id="ticking-title"'],
      [/compare-all/, () => 'id="comparison-title"'],
      [/ledger/, () => 'id="ledger-title"'],
      [/tk-tuner/, () => 'id="tuner-title"'],
      [/findings/, () => 'id="findings-title"'],
      [/beam-frequency/, () => "Level 12 chamber beam frequency sweep"],
      [/slow-clock/, () => "One second on your clock per 100 reference seconds"],
      [/definitions/, () => 'class="definitions"'],
      [/research-1/, () => "1 · The Level 3 network"],
      [/research-2/, () => "2 · A planet of breathing cubes"],
      [/research-3/, () => "3 · Moving the mass itself"],
      [/research-4/, () => "4 · Orbits"],
    ];
    for (const v of visuals.filter((w) => w.where.startsWith("time_machine.html"))) {
      const line = lines[Number(v.where.split(":")[1]) - 1] ?? "";
      const want = marker
        .filter(([re]) => re.test(v.id))
        .at(-1)?.[1](v.id);
      expect(want, v.id).toBeDefined();
      expect(line, `${v.id} at ${v.where}`).toContain(want);
    }
    expect(viewer.split("\n")[14]).toContain("params.get('original')");
    const kitLines = toolkit.split("\n");
    for (const v of visuals.filter((w) => w.where.startsWith("lab/toolkit.js")))
      expect(kitLines[Number(v.where.split(":")[1]) - 1]).toContain(
        `id:'${v.id.replace("toolkit-kit-", "")}'`,
      );
  });

  it("slider ids appear in each def's calls", () => {
    for (const d of defs)
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(({ beta: "β" } as Record<string, string>)[p.id] ?? p.id);
  });
});

describe("tka plots build from his functions", () => {
  for (const d of defs.filter((v) => !v.slowSeconds || slow))
    it(`${d.id} returns finite series`, { timeout: 60_000 }, () => {
      // The browser fetches viewer.js only for defs that list `his`; a def that reads "his:" without it fails there.
      const g = (
        d.his?.length
          ? get
          : (n: string) => {
              if (n.startsWith("his:")) throw new Error(`${d.id} reads ${n} but lists no his`);
              return get(n);
            }
      ) as typeof get;
      const t0 = performance.now();
      const spec = makeSpec(d, g);
      const first = performance.now() - t0;
      checkSeries(d.id, spec.series);
      if (d.animate) {
        const t1 = performance.now();
        checkSeries(d.id, d.series(get, defaultParams(d), 1.7));
        console.log(`${d.id}: first ${first.toFixed(0)} ms, frame ${(performance.now() - t1).toFixed(1)} ms`);
      }
    });

  const L = g("fieldLab");
  const R = g("labReadings");
  const T = g("temporalSources");
  const D = g("clockDesigns");
  const defaults = (level: number) =>
    level <= 7
      ? L.configuration(level, 0, false, "all")
      : level === 8
        ? R.galaxy("cluster", { suns: 1e12, hole: 0.01, radius: D.PC * 2639.728456, unit: 7 }, 0, "all")
        : level === 9
          ? R.einstein({ size: 10, unit: 2 })
          : R.stackWell({
              hold: "limit",
              size: 1,
              layers: 10,
              step: 0.3,
              family: "riding",
              frame: "cavity",
              turn: 0,
              layout: level === 10 ? "coaxial" : "shell",
            });
  const sideOf = (c: { viewExtent?: number; extent: number; near: number }) =>
    c.viewExtent || 1.06 * Math.max(c.extent, Math.min(1.35 * c.extent, c.near));

  it("toolkit-level-scene field styles: every style and layer draws, arrows and lines follow his own field", {
    timeout: 300_000,
  }, () => {
    const scene = (q: Record<string, number>, t = 0.9) => build("toolkit-level-scene", q, t);
    for (const [level, layers] of [
      [1, [0, 1, 2, 3]],
      [10, [4]],
    ] as const)
      for (const layer of layers)
        for (const style of [0, 1, 2, 3, 4]) {
          const s = scene({ level, layer, style });
          checkSeries(`toolkit-level-scene L${level} style ${style} layer ${layer}`, s);
          expect(s.some((v) => v.kind === "vectors" || v.kind === "surface" || v.kind === "line")).toBe(true);
        }
    // magnetic field lines: each sampled segment runs along his summed source field at its midpoint
    const p = { ...defaultParams(def("toolkit-level-scene")), level: 1, layer: 1, style: 2 };
    const f = fieldFrame(get, p, 0.9);
    const set = f.instant;
    const sources = set.list.filter((s: { smeared?: boolean }) => !s.smeared);
    const fieldB = (x: number[]) =>
      sources.reduce(
        (b: number[], s: { at?: unknown }) => {
          const v = s.at ? T.field({ list: [s], t: set.t }, x, true) : T.fieldOf(s, x);
          return b.map((u, i) => u + v[i]);
        },
        [0, 0, 0],
      );
    const lines = lp(labelled(scene({ level: 1, layer: 1, style: 2 }), "Field lines of his B"));
    let checked = 0;
    for (let k = 0; k + 1 < lines.x.length && checked < 40; k += 7) {
      const a = [lines.x[k], lines.y[k], lines.z[k]] as number[];
      const b = [lines.x[k + 1], lines.y[k + 1], lines.z[k + 1]] as number[];
      if (![...a, ...b].every(Number.isFinite)) continue;
      const d = b.map((v, i) => (v - (a[i] as number)) * f.side);
      const mid = a.map((v, i) => ((v + (b[i] as number)) / 2) * f.side);
      const bm = fieldB(mid);
      const cos =
        Math.abs(d.reduce((s, v, i) => s + v * (bm[i] as number), 0)) /
        (Math.hypot(...d) * Math.hypot(...bm));
      expect(cos, `segment ${k}`).toBeGreaterThan(0.99);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(20);
    // gravity arrows point toward slower clocks: his sampledField rises along each arrow
    const sample = get<(v: object) => (f: object, q: number[]) => number>("his:sampledField|field")({
      field: "gravity",
    });
    const fg = fieldFrame(get, { ...p, layer: 0, style: 1 }, 0.9);
    const arrows = scene({ level: 1, layer: 0, style: 1 }).find((v) => v.kind === "vectors");
    if (arrows?.kind !== "vectors") throw new Error("no arrows");
    let rising = 0;
    let total = 0;
    for (let k = 0; k < arrows.origins.length / 3; k += 11) {
      const o = [0, 1, 2].map((i) => (arrows.origins[3 * k + i] as number) * fg.side);
      const d = [0, 1, 2].map((i) => (arrows.dirs[3 * k + i] as number) * fg.side);
      if (Math.hypot(...d) < 1e-9 * fg.side) continue;
      const step = d.map((v) => (0.05 * v) / Math.hypot(...d));
      const before = sample(
        fg,
        o.map((v, i) => v - (step[i] as number)),
      );
      const after = sample(
        fg,
        o.map((v, i) => v + (step[i] as number)),
      );
      total++;
      if (after > before) rising++;
    }
    expect(total).toBeGreaterThanOrEqual(20);
    expect(rising / total).toBeGreaterThan(0.95);
  });

  it("toolkit-level-scene draws labReadings.frame bodies at every level, with his clock numbers", {
    timeout: 60_000,
  }, () => {
    const counts = [10, 80, 4480, 0, 2, 8, 13, 24, 216, 88, 264];
    for (let level = 1; level <= 11; level++)
      for (const t of [1.7, 0.4, 6.2, 9.5 + 3.1]) {
        const series = build("toolkit-level-scene", { level }, t);
        checkSeries(`scene L${level}`, series);
        const c = defaults(level);
        const period = c.kind === "chamber" ? Math.min(c.period, 4 / T.defaultSpin(c)) : c.period;
        const bodies: { p: number[]; type: string }[] = R.frame(c, ((t / 9.5) % 1) * period).bodies;
        expect(bodies.length).toBe(counts[level - 1]);
        const drawn = series
          .filter(
            (s) =>
              s.kind === "points" &&
              /^\d+ (heavy|central|orbiting e|planet|Level 6|orbiting u)/.test(s.label),
          )
          .map(lp);
        // a chamber's core and magnets are his cylinders (one mesh per kind, its count in the label)
        const cylinders = series.filter(
          (s) => s.kind === "mesh" && /^\d+ (central|orbiting e)/.test(s.label),
        );
        const asCylinders = cylinders.reduce((n, s) => n + Number(/^\d+/.exec(s.label)?.[0]), 0);
        expect(drawn.reduce((n, s) => n + s.x.length, 0) + asCylinders).toBe(bodies.length);
        const type = bodies[0]?.type;
        if (type && !(["core", "magnet"].includes(type) && cylinders.length)) {
          const first = drawn[0];
          const b = bodies.find((q) => q.type === type);
          expect(first?.x[0]).toBe((b?.p[0] ?? 0) / sideOf(c));
          expect(first?.z[0]).toBe((b?.p[2] ?? 0) / sideOf(c));
          // every drawn body of that kind, not just the first, sits at his frame's position
          const all = bodies.filter((q) => q.type === type);
          expect(first?.x).toEqual(all.map((q) => (q.p[0] ?? 0) / sideOf(c)));
          expect(first?.y).toEqual(all.map((q) => (q.p[1] ?? 0) / sideOf(c)));
        }
      }
    // printed on his page: Level 4 cavity 3.453 µs/h and nearby 2.308 µs/h; Level 9 2,250 s/h; Level 10 2,517 s/h
    expect(labelled(build("toolkit-level-scene", { level: 4 }), "Inner cavity surface").label).toContain(
      "3.453 µs/h",
    );
    expect(labelled(build("toolkit-level-scene", { level: 4 }), "Nearby held clock").label).toContain(
      "2.308 µs/h",
    );
    expect(labelled(build("toolkit-level-scene", { level: 9 }), "Held at the cavity center").label).toContain(
      "2,250 s/h",
    );
    expect(
      labelled(build("toolkit-level-scene", { level: 10 }), "Held at the cavity center").label,
    ).toContain("2,517 s/h");
    expect(labelled(build("toolkit-level-scene", { level: 1 }), "heavy spheres").label).toContain(
      "1 unit = 2.544 m",
    );
    // β > 0 at a chamber level draws the driven snapshot, as his frameState does
    const fast = lp(labelled(build("toolkit-level-scene", { level: 1, beta: 0.3 }, 0), "heavy spheres"));
    const c = L.configuration(1, 0.3, false, "all");
    expect(fast.x[0]).toBe(L.snapshot(c, 0, true).bodies[0].p[0] / sideOf(c));
    // his probe controls: near slider 50 → 12 m; far 365.25 light-days → 9.4607e15 m (1.43e-33 s/h)
    const probes = labelled(
      build("toolkit-level-scene", { level: 1, near: 50, distance: 365.25 }),
      "Nearby held clock",
    );
    expect(probes.label).toContain("Nearby held clock at 12 m");
    expect(probes.label).toContain("1.43e-33 s/h");
    expect(lp(probes).x[0]).toBeCloseTo(12 / sideOf(L.configuration(1, 0, false, "all")), 12);
    // pole field reaches the reading: 3 T against his direct call
    const c1 = L.configuration(1, 0, false, "all");
    const scene = R.frame(c1, 0);
    const direct = R.layers(c1, scene, R.sources(c1, 0, T.defaultSpin(c1), 3, scene, false), [
      c1.near,
      0,
      0,
    ]).total;
    expect(
      labelled(build("toolkit-level-scene", { level: 1, tesla: 3 }, 0), "Nearby held clock").label,
    ).toContain(`2.4 m: ${lagText(3600 * direct)}`);
  });

  it("toolkit-base-chamber-scene draws his sync clone for the four cards", () => {
    const c = { ...L.configuration(1, 0, false, "all"), pattern: "sync" };
    for (const t of [0, 1.7, 4.2, 7.9]) {
      const series = build("toolkit-base-chamber-scene", {}, t);
      const bodies: { p: number[]; type: string }[] = R.frame(c, ((t / 9.5) % 1) * 2).bodies;
      const spheres = lp(labelled(series, "heavy spheres"));
      const want = bodies.filter((b) => b.type === "body");
      expect(spheres.x).toEqual(want.map((b) => (b.p[0] ?? 0) / sideOf(c)));
      expect(spheres.z).toEqual(want.map((b) => (b.p[2] ?? 0) / sideOf(c)));
    }
    // all three pairs at the same distance from the center (in sync), unlike his research pattern
    const radii = (cfg: unknown) =>
      (R.frame(cfg, 0.4).bodies as { p: number[]; type: string }[])
        .filter((b) => b.type === "body")
        .map((b) => Math.hypot(...b.p).toFixed(6));
    expect(new Set(radii(c)).size).toBe(1);
    expect(new Set(radii(L.configuration(1, 0, false, "all"))).size).toBeGreaterThan(1);
    // each card lights its own part
    ["", "central magnets", "orbiting electromagnets", "heavy spheres"].forEach((name, light) => {
      const lit = build("toolkit-base-chamber-scene", { light }).filter((s) => s.label.includes("(lit)"));
      expect(lit.map((s) => s.label.replace(/^\d+ /, "").split(" (lit)")[0])).toEqual(name ? [name] : []);
    });
    expect(labelled(build("toolkit-base-chamber-scene"), "heavy spheres").label).toContain(
      "1 unit = 2.544 m",
    );
  });

  it("toolkit-level-variant-scene reproduces his variants and leaves fieldLab.network as it was", {
    timeout: 60_000,
  }, () => {
    const before = JSON.stringify(L.network);
    const research = build("toolkit-level-variant-scene", { level: 3, layout: 2 });
    expect(lp(labelled(research, "heavy spheres")).x.length).toBe(6 * 48);
    const inStep = build("toolkit-level-variant-scene", { level: 3, layout: 1, networkSize: 0 });
    expect(lp(labelled(inStep, "heavy spheres")).x.length).toBe(38 * 48);
    const breathing = build("toolkit-level-variant-scene", { level: 4, pulse: 0.01 });
    expect(labelled(breathing, "Inner cavity wall").label).toContain("×1.0100");
    expect(labelled(breathing, "Inner cavity wall").label).toContain("1,593 km");
    expect(JSON.stringify(L.network)).toBe(before);
    // the same configurations straight from his setNetwork path
    L.setNetwork({ layout: "research", mode: "flipped" });
    const direct = L.configuration(3, 0, false, "all");
    L.setNetwork(JSON.parse(before));
    expect(direct.cubes).toBe(6);
    expect(lp(labelled(research, "heavy spheres")).x[0]).toBe(
      R.frame(direct, 0).bodies[0].p[0] / sideOf(direct),
    );
    // archive chamber: fieldLab.configuration(1, 0, true)
    const archive = L.configuration(1, 0, true, "all");
    const drawn = lp(
      labelled(build("toolkit-level-variant-scene", { level: 1, original: 1 }), "heavy spheres"),
    );
    expect(drawn.y[0]).toBe(R.frame(archive, 0).bodies[0].p[1] / sideOf(archive));
    expect(archive.mass).toBeCloseTo(40.4, 6);
    // tide-screened rings: periods 6,417 s and 142,707 s
    const alt = D.alternatives(
      0,
      0.03,
      L.gravity(L.configuration(4, 0, false, "all"), null, 0.82 * 6371008.4, 0, 0),
      true,
      "all",
    );
    near(alt[0].alternate.period, 6417);
    near(alt[1].alternate.period, 142707);
    const six = build("toolkit-level-variant-scene", { level: 6, inner: 1 });
    expect(labelled(six, "loop =").label).toContain("loop = 1.78");
    expect(labelled(six, "Ring central-mass surface").label).toContain("51.96 µs/h");
    // black-hole comparison: 12 formations, core clock 15.61 s/h
    const kerr = build("toolkit-level-variant-scene", { level: 8, design: 1 });
    expect(lp(labelled(kerr, "orbiting units")).x.length).toBe(12);
    expect(labelled(kerr, "Clock on the orbiting Level 7 core").label).toContain("15.61 s/h");
    expect(labelled(kerr, "Horizon").label).toContain("177.7 AU");
  });

  it("toolkit-held-structure-scene follows stackWell and einstein inputs", { timeout: 60_000 }, () => {
    expect(
      lp(labelled(build("toolkit-held-structure-scene", { level: 10 }), "orbiting units")).x.length,
    ).toBe(88);
    expect(
      lp(labelled(build("toolkit-held-structure-scene", { level: 11 }), "orbiting units")).x.length,
    ).toBe(264);
    const twenty = build("toolkit-held-structure-scene", { level: 11, layers: 20 });
    expect(
      twenty.filter((s) => /rings turning/.test(s.label)).map((s) => Number.parseInt(s.label, 10)),
    ).toEqual([60, 60]);
    // half the limit: cavity clocks at 44.09% speed, core 2,013 s/h; mantle to 10×: 3,589 s/h
    expect(
      labelled(build("toolkit-held-structure-scene", { level: 10, hold: 1 }), "Held at the cavity").label,
    ).toContain("2,013 s/h");
    expect(
      labelled(build("toolkit-held-structure-scene", { level: 10, size: 10 }), "Held at the cavity").label,
    ).toContain("3,589 s/h");
    // Einstein cluster sizes: 1,200 / 2,250 / 2,841 / 3,173 s/h
    const core = [1, 10, 100, 1000].map(
      (einsteinSize) =>
        labelled(build("toolkit-held-structure-scene", { level: 9, einsteinSize }), "Held at the cavity")
          .label,
    );
    ["1,200 s/h", "2,250 s/h", "2,841 s/h", "3,173 s/h"].forEach((text, i) => {
      expect(core[i]).toContain(text);
    });
    // marker positions against his frame() for three different inputs
    for (const [params, make] of [
      [{ level: 9, einsteinUnit: 3 }, () => R.einstein({ size: 10, unit: 3 })],
      [
        { level: 10, step: 0.5, turn: 0.3 },
        () =>
          R.stackWell({
            hold: "limit",
            size: 1,
            layers: 10,
            step: 0.5,
            family: "riding",
            frame: "cavity",
            turn: 0.3,
            layout: "coaxial",
          }),
      ],
      [
        { level: 11, layers: 4, hold: 1 },
        () =>
          R.stackWell({
            hold: "half",
            size: 1,
            layers: 4,
            step: 0.3,
            family: "riding",
            frame: "cavity",
            turn: 0,
            layout: "shell",
          }),
      ],
    ] as const) {
      const c = make();
      const t = 3.1;
      const drawn = lp(labelled(build("toolkit-held-structure-scene", params, t), "orbiting units"));
      const bodies: { p: number[] }[] = R.frame(c, ((t / 9.5) % 1) * c.period).bodies;
      expect(drawn.x).toEqual(bodies.map((b) => (b.p[0] ?? 0) / sideOf(c)));
      expect(drawn.y).toEqual(bodies.map((b) => (b.p[1] ?? 0) / sideOf(c)));
    }
    const ball = build("toolkit-held-structure-scene", { level: 10, frame: 1 });
    expect(ball.some((s) => s.label.startsWith("Held ball edge"))).toBe(true);
  });

  // --- His field layers, through his own paint functions (his-source) -------------------------
  const hisPage = () => nodePage("time_machine.html");
  /** His page's own frame at a level and layer: setup() then frameState, unprojected and centred. */
  // biome-ignore lint/suspicious/noExplicitAny: his page's frame object
  const pageFrame = (level: number, field: string): any =>
    hisPage()(
      `element('level').value=${level};selectLevel(${level});field=${JSON.stringify(field)};phase=0;setup();(()=>{const f=frameState(800,600);f.project=p=>p;return f;})()`,
    );
  const LAYER_KEYS = [
    ["gravity", "gravity"],
    ["magnetic-energy", "magnetic"],
    ["magnetic-interference", "overlap"],
    ["temporal-field", "both"],
    ["stacks-own-lag", "stacks"],
  ] as const;

  it("his-source cuts his functions out of lab/viewer.js byte for byte and leaves his files unchanged", async () => {
    // his function, found by its own header line and the first closing brace in column 0 after it
    const lines = viewer.split("\n");
    const byLines = (name: string) => {
      const from = lines.findIndex((l) => l.startsWith(`function ${name}(`));
      const to = lines.findIndex((l, i) => i > from && l === "}");
      expect(from, name).toBeGreaterThanOrEqual(0);
      return lines.slice(from, to + 1).join("\n");
    };
    expect(hisText(viewer, "overlapDensity")).toBe(byLines("overlapDensity"));
    expect(hisText(viewer, "normalizer")).toBe(byLines("normalizer"));
    for (const d of topLevel(viewer).values()) expect(viewer.slice(d.start, d.end).trimEnd()).toBe(d.text);
    expect(hisClosure(viewer, "overlapDensity").map((d) => d.name)).toEqual(["sourcesLab", "overlapDensity"]);
    // the program is only his declarations plus the wrapper
    const program = hisProgram(viewer, "paintWell", ["field", "element"]);
    for (const d of hisClosure(viewer, "paintWell", ["field", "element"])) expect(program).toContain(d.text);
    expect(String(g("his:overlapDensity"))).toBe(hisText(viewer, "overlapDensity"));
    // @ts-expect-error plain .mjs module
    const { check } = await import("../../../scripts/math-integrity.mjs");
    expect(check().bad).toEqual([]);
  });

  it("his overlapDensity here equals his page's, at three levels and several points", {
    timeout: 120_000,
  }, () => {
    const mine = g("his:overlapDensity");
    for (const level of [1, 2, 3]) {
      const c = defaults(level);
      const scene = R.frame(c, 0);
      const instant = R.sources(c, 0, T.defaultSpin(c), 1, scene, false)[0];
      for (const q of [
        [0.3, 0.2, 0.1],
        [-0.7, 1.1, 0.4],
        [1.9, -0.2, -0.6],
      ]) {
        const x = q.map((v) => v * c.extent);
        const page = hisPage()(
          `(()=>{const c=lab.configuration(${level},0,false,'all');const s=readings.frame(c,0);return overlapDensity({instant:readings.sources(c,0,sourcesLab.defaultSpin(c),1,s,false)[0]},${JSON.stringify(x)});})()`,
        );
        expect(mine({ instant }, x), `L${level} ${q}`).toBe(page);
      }
    }
  });

  it("each layer's well is his paintWell surface, equal to his page's, with his legend", {
    timeout: 300_000,
  }, () => {
    for (const [slug, field] of LAYER_KEYS)
      for (const level of field === "stacks" ? [10, 11] : field === "overlap" ? [1, 2] : [1, 5, 9]) {
        const [s] = build(`toolkit-layer-${slug}-well`, { level }, 0);
        if (s?.kind !== "surface") throw new Error("no surface");
        const f = pageFrame(level, field);
        hisPage()("var __polys=[]");
        hisPage()(
          `paintWell({seg(){},poly(q){__polys.push(q)}},__f=${"frameState(800,600)"}) `.replace(
            "__f=frameState(800,600)",
            "(()=>{const f=frameState(800,600);f.project=p=>p;globalThis.__f=f;return f;})()",
          ),
        );
        const side = f.side;
        expect(s.nx).toBe(Math.round(Math.sqrt(hisPage()("__polys.length") as number)) + 1);
        // every node of his grid
        const want = JSON.parse(
          hisPage()(
            `JSON.stringify(Array.from({length:${s.nx * s.ny}},(_,k)=>__f.surface((-1+2*(k%${s.nx})/${s.nx - 1})*${side},(-1+2*Math.floor(k/${s.nx})/${s.ny - 1})*${side})/${side}))`,
          ) as string,
        ) as number[];
        want.forEach((w, k) => {
          expect(s.z[k], `${slug} L${level} node ${k}`).toBe(Math.fround(w));
        });
      }
    // his legend at Level 1 (inventory): temporal field 1.141e-21 … 3.985e-21, magnetic 2.118e-42 … 2.037e-41,
    // interference ±4.229 J/m³; Level 10 stacks 2.517e-18 … 6.566e-18
    const norm = (field: string, level: number) => {
      pageFrame(level, field);
      return hisPage()(
        "(()=>{const f=frameState(800,600);f.project=p=>p;const n=paintWell({seg(){},poly(){}},f);return [n.min,n.max];})()",
      ) as [number, number];
    };
    const legend = (slug: string, level: number) =>
      build(`toolkit-layer-${slug}-well`, { level })[0]?.label ?? "";
    const lagFn = g("his:lag");
    const [b0, b1] = norm("both", 1);
    near(b0, 1.141e-21, 1e-3);
    near(b1, 3.985e-21, 1e-3);
    expect(legend("temporal-field", 1)).toContain(`${lagFn(3600 * b0)} … ${lagFn(3600 * b1)}`);
    const [m0, m1] = norm("magnetic", 1);
    near(m0, 2.118e-42, 1e-3);
    near(m1, 2.037e-41, 1e-3);
    const [o0, o1] = norm("overlap", 1);
    near(o1, 4.229, 1e-3);
    expect(o0).toBe(-o1);
    expect(legend("magnetic-interference", 1)).toContain(
      "Interference energy · opposed ← → aligned: −4.2e+0 J/m³ … 4.2e+0 J/m³",
    );
    const [s0, s1] = norm("stacks", 10);
    near(s0, 2.517e-18, 1e-3);
    near(s1, 6.566e-18, 1e-3);
    expect(legend("stacks-own-lag", 10)).toContain(`${lagFn(3600 * s0)} … ${lagFn(3600 * s1)}`);
    expect(legend("stacks-own-lag", 1)).toContain("nothing to draw here");
  });

  it("each layer's contour slices are his paintSlices segments at his cuts", { timeout: 300_000 }, () => {
    for (const [slug, field] of LAYER_KEYS)
      for (const level of field === "stacks" ? [10] : [1, 4]) {
        const series = build(`toolkit-layer-${slug}-slices-3d`, { level }, 0);
        const f = pageFrame(level, field);
        hisPage()("element('slice').value='all'");
        const segs = hisPage()(
          "(()=>{const f=frameState(800,600);f.project=p=>p;f.tint=n=>n;const out=[];paintSlices({seg(a,b,v){out.push([...a,...b,v])},poly(){}},f);return JSON.stringify(out);})()",
        );
        const want: number[][] = JSON.parse(segs as string);
        const line = series.find((s) => s.kind === "line" && "c" in s && s.c);
        if (!want.length) {
          expect(line, `${slug} L${level}`).toBeUndefined();
          continue;
        }
        if (line?.kind !== "line") throw new Error(`${slug} L${level}: no contour line`);
        expect(line.x.length).toBe(3 * want.length);
        for (const k of [0, Math.floor(want.length / 2), want.length - 1]) {
          const w = want[k] as number[];
          expect(line.x[3 * k]).toBe((w[0] as number) / f.side);
          expect(line.z?.[3 * k + 1]).toBe((w[5] as number) / f.side);
          expect(line.c?.[3 * k]).toBe(w[6]);
        }
      }
    // his ten cuts (viewer.js:740)
    const map = build("toolkit-layer-gravity-slice-map", { level: 1 })[0];
    if (map?.kind !== "heatmap") throw new Error("no heatmap");
    expect(map.contours).toEqual([0.08, 0.2, 0.32, 0.44, 0.55, 0.65, 0.74, 0.82, 0.89, 0.95]);
    const signed = build("toolkit-layer-magnetic-interference-slice-map", { level: 1 })[0];
    if (signed?.kind !== "heatmap") throw new Error("no heatmap");
    expect(signed.contours).toEqual([-0.9, -0.7, -0.5, -0.3, -0.12, 0.12, 0.3, 0.5, 0.7, 0.9]);
    expect(signed.range).toEqual([-1, 1]);
    expect(signed.colormap).toBe("magenta-green");
    const well = build("toolkit-layer-magnetic-interference-well", { level: 1 })[0];
    expect(well?.kind === "surface" && [well.colormap, well.range]).toEqual(["magenta-green", [-0.6, 0.6]]);
    const lines = build("toolkit-layer-magnetic-interference-slices-3d", { level: 1 }).find(
      (s) => s.kind === "line" && "c" in s && s.c,
    );
    expect(lines?.kind === "line" && [lines.colormap, lines.cRange]).toEqual(["magenta-green", [-1, 1]]);
  });

  it("each layer's slice map is his normalizer over his sampledField on his planes", {
    timeout: 300_000,
  }, () => {
    for (const [slug, field] of LAYER_KEYS)
      for (const [level, slice] of (field === "stacks"
        ? [[10, 1]]
        : [
            [1, 1],
            [2, 2],
            [6, 3],
          ]) as [number, number][]) {
        const [s] = build(`toolkit-layer-${slug}-slice-map`, { level, slice }, 0);
        if (s?.kind !== "heatmap") throw new Error("no heatmap");
        const name = ["", "xy", "xz", "yz"][slice as number];
        const f = pageFrame(level as number, field);
        hisPage()(`element('slice').value=${JSON.stringify(name)}`);
        hisPage()(
          "globalThis.__f=(()=>{const f=frameState(800,600);f.project=p=>p;f.tint=n=>n;globalThis.__n=paintSlices({seg(){},poly(){}},f);return f;})()",
        );
        for (const [i, j] of [
          [3, 3],
          [20, 30],
          [40, 11],
        ] as const) {
          const a = (-1 + (2 * i) / 40) * f.side;
          const b = (-1 + (2 * j) / 40) * f.side;
          const want = hisPage()(
            `(()=>{if(!__n)return NaN;const w=sampledField(__f,labCamera.plane(${JSON.stringify(name)},${a},${b}));return Number.isFinite(w)?__n.f(w):NaN;})()`,
          ) as number;
          expect(s.v[j * 41 + i], `${slug} L${level} ${name} (${i},${j})`).toBe(Math.fround(want));
        }
      }
  });

  it("the magnetic term of planets and clusters is the same at every time (built once in the plots)", () => {
    for (const level of [4, 8, 9, 10, 11]) {
      const c = defaults(level);
      const p = [0.3 * c.extent, 0.2 * c.extent, 0.1 * c.extent];
      const at = (t: number) => {
        const scene = R.frame(c, t);
        const l = R.layers(c, scene, R.sources(c, t, T.defaultSpin(c), 1, scene, true), p);
        return [l.magnetic, l.overlap];
      };
      expect(at(0.37 * c.period)).toEqual(at(0));
      expect(at(0.81 * c.period)).toEqual(at(0));
    }
  });

  it("toolkit-magnetic-field-vectors is his paintLines: his segments, his moments, along his field", {
    timeout: 300_000,
  }, () => {
    for (const level of [1, 2, 3]) {
      const series = build("toolkit-magnetic-field-vectors", { level }, 0);
      const f = pageFrame(level, "both");
      const want: number[][] = JSON.parse(
        hisPage()(
          "(()=>{const f=frameState(800,600);f.project=p=>p;const out=[];paintLines({seg(a,b,v){out.push([...a,...b,...v])},poly(){}},f);return JSON.stringify(out);})()",
        ) as string,
      );
      const white = (w: number[]) => w[6] === 255 && w[7] === 255 && w[8] === 255;
      const lines = series.find((s) => s.label.includes("field lines"));
      const moments = series.find((s) => s.label === "Magnetic moments");
      if (lines?.kind !== "line" || moments?.kind !== "line") throw new Error(`L${level}: no lines`);
      const wl = want.filter((w) => !white(w));
      const wm = want.filter(white);
      expect(moments.x.length).toBe(3 * wm.length);
      // the joined runs, back into his segments: each finite pair is one, coloured at its end
      const segs: { k: number; i: number }[] = [];
      for (let i = 1; i < lines.x.length; i++)
        if (Number.isFinite(lines.x[i - 1] as number) && Number.isFinite(lines.x[i] as number))
          segs.push({ k: segs.length, i });
      expect(segs.length).toBe(wl.length);
      expect(lines.x.length).toBeLessThan(2 * wl.length);
      // his line counts: 58 at level 1, 146 at level 2, 96 at level 3
      expect(lines.label).toContain(`${[58, 146, 96][level - 1]} field lines`);
      const step = Math.max(1, Math.floor(wl.length / 25));
      for (let k = 0; k < wl.length; k += step) {
        const w = wl[k] as number[];
        // his colour for the segment, back out of the engine's field-magnetic map at our c
        expect(lines.colormap).toBe("field-magnetic");
        const j = (segs[k] as { i: number }).i;
        const rgb = sampleColormap("field-magnetic", lines.c?.[j] as number);
        for (const i of [0, 1, 2])
          expect(Math.abs((rgb[i] as number) * 255 - (w[6 + i] as number))).toBeLessThanOrEqual(2);
        expect(lines.x[j - 1]).toBe((w[0] as number) / f.side);
        expect(lines.y[j]).toBe((w[4] as number) / f.side);
        expect(lines.z?.[j]).toBe((w[5] as number) / f.side);
      }
    }
    // 24 segments of the level 1 lines run along his field at their midpoint (his midpoint rule)
    const c = defaults(1);
    const instant = R.sources(c, 0, T.defaultSpin(c), 1, R.frame(c, 0), false)[0];
    const sources = instant.list.filter((s: { smeared?: boolean }) => !s.smeared);
    const fieldAt = (x: number[]) =>
      sources.reduce(
        (b: number[], s: { at?: unknown }) => {
          const v = s.at ? T.field({ list: [s], t: instant.t }, x, true) : T.fieldOf(s, x);
          return b.map((u, i) => u + v[i]);
        },
        [0, 0, 0],
      );
    const lines = build("toolkit-magnetic-field-vectors", { level: 1 }, 0).find((s) =>
      s.label.includes("field lines"),
    );
    if (lines?.kind !== "line") throw new Error("no lines");
    const side = sideOf(c);
    const ends: number[] = [];
    for (let i = 1; i < lines.x.length; i++)
      if (Number.isFinite(lines.x[i - 1] as number) && Number.isFinite(lines.x[i] as number)) ends.push(i);
    const n = ends.length;
    let checked = 0;
    for (let k = 0; k < n && checked < 24; k += Math.floor(n / 24)) {
      const j = ends[k] as number;
      const a = [lines.x[j - 1], lines.y[j - 1], lines.z?.[j - 1]].map((v) => (v as number) * side);
      const b = [lines.x[j], lines.y[j], lines.z?.[j]].map((v) => (v as number) * side);
      const d = b.map((v, i) => v - (a[i] as number));
      const len = Math.hypot(...d);
      const ba = fieldAt(a);
      const mid = a.map((v, i) => v + (d[i] as number) / 2);
      const bm = fieldAt(mid);
      // either sign: lines are traced both ways from the golden-angle seeds
      const cos = Math.abs(d.reduce((s, v, i) => s + v * (bm[i] as number), 0)) / (len * Math.hypot(...bm));
      expect(cos, `segment ${k}`).toBeGreaterThan(0.98);
      expect(Math.hypot(...ba)).toBeGreaterThan(0);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(20);
    // his single-magnet field falls as 1/r³ far away (fieldOf is a dipole outside the magnet)
    const m = sources[0] as { p: number[]; m: number[]; r: number };
    const axis = m.m.map((v) => v / Math.hypot(...m.m));
    const at = (r: number) =>
      Math.hypot(
        ...T.fieldOf(
          m,
          m.p.map((v, i) => v + r * (axis[i] as number)),
        ),
      );
    const r0 = 50 * m.r;
    expect(at(2 * r0) / at(r0)).toBeCloseTo(1 / 8, 4);
    // above level 3 and at 0 T his view draws no lines
    expect(build("toolkit-magnetic-field-vectors", { level: 5 })[0]?.label).toContain(
      "No field lines at this scale",
    );
    expect(build("toolkit-magnetic-field-vectors", { tesla: 0 })[0]?.label).toContain(
      "No magnetic field at 0 T",
    );
  });

  it("the layer maps carry his values at 24 points: on-axis, equatorial, near a magnet, far, across the interference sign", {
    timeout: 300_000,
  }, () => {
    const c = defaults(1);
    const scene = R.frame(c, 0);
    const sets = R.sources(c, 0, T.defaultSpin(c), 1, scene, false);
    const instant = R.sources(c, 0, T.defaultSpin(c), 1, scene, false)[0];
    const od = g("his:overlapDensity");
    const plane = g("labCamera").plane;
    const side = sideOf(c);
    for (const [slug, field, key] of [
      ["gravity", "gravity", "gravity"],
      ["magnetic-energy", "magnetic", "magnetic"],
      ["magnetic-interference", "overlap", "overlap"],
      ["temporal-field", "both", "total"],
    ] as const)
      for (const slice of [1, 2]) {
        const name = ["", "xy", "xz"][slice] as string;
        const [s] = build(`toolkit-layer-${slug}-slice-map`, { level: 1, slice }, 0);
        if (s?.kind !== "heatmap") throw new Error("no heatmap");
        pageFrame(1, field);
        hisPage()(`element('slice').value=${JSON.stringify(name)}`);
        hisPage()(
          "(()=>{const f=frameState(800,600);f.project=p=>p;f.tint=n=>n;globalThis.__n=paintSlices({seg(){},poly(){}},f);})()",
        );
        const direct = (i: number, j: number) => {
          const x = plane(name, (-1 + (2 * i) / 40) * side, (-1 + (2 * j) / 40) * side);
          return field === "overlap" ? od({ instant }, x) : R.layers(c, scene, sets, x)[key];
        };
        // nodes: centre column (on-axis), centre row (equatorial), near each magnet, corners (far)
        const nodes: [number, number][] = [
          [20, 20],
          [20, 5],
          [20, 35],
          [20, 12],
          [20, 28],
          [5, 20],
          [35, 20],
          [12, 20],
          [28, 20],
          [0, 0],
          [40, 0],
          [0, 40],
          [40, 40],
        ];
        for (const b of instant.list) {
          const q = name === "xy" ? [b.p[0], b.p[1]] : [b.p[0], b.p[2]];
          nodes.push([
            Math.round((((q[0] as number) / side + 1) / 2) * 40),
            Math.round((((q[1] as number) / side + 1) / 2) * 40),
          ]);
        }
        // where the interference changes sign along the centre row
        if (field === "overlap")
          for (let i = 0; i < 40 && nodes.length < 30; i++)
            if (Math.sign(direct(i, 20)) !== Math.sign(direct(i + 1, 20))) nodes.push([i, 20], [i + 1, 20]);
        while (nodes.length < 24) nodes.push([nodes.length, 40 - nodes.length]);
        let sign = 0;
        for (const [i, j] of nodes.filter(([i, j]) => i >= 0 && j >= 0 && i <= 40 && j <= 40)) {
          const v = direct(i, j);
          const want = Number.isFinite(v) ? (hisPage()(`__n.f(${v})`) as number) : Number.NaN;
          expect(s.v[j * 41 + i], `${slug} ${name} (${i},${j})`).toBe(Math.fround(want));
          if (field === "overlap" && v) {
            expect(Math.sign(s.v[j * 41 + i] as number)).toBe(Math.sign(v));
            sign |= v > 0 ? 1 : 2;
          }
        }
        if (field === "overlap") expect(sign, "both signs sampled").toBe(3);
      }
  });

  it("toolkit-rider-clock is his riderMotion readout", { timeout: 120_000 }, () => {
    const series = build("toolkit-rider-clock");
    expect(series[0]?.label).toBe(
      "Clock riding a heavy sphere · 89.66 ps/h · Motion lag per local hour in one chamber · mean speed 65.29 m/s, peak 89.05 m/s",
    );
    const P0 = hisPage()("JSON.stringify(riderMotion(false))") as string;
    const rider = JSON.parse(P0);
    expect(lp(series[0]).y).toEqual([rider.speed, rider.speed]);
    expect(lp(series[1]).y).toEqual([rider.peak, rider.peak]);
    expect(build("toolkit-rider-clock", { source: 1 })[0]?.label).toContain(
      "Clock riding an orbiting electromagnet",
    );
    // his readout at 30% of c: 165.8 s/h
    expect(build("toolkit-rider-clock", { beta: 0.3 })[0]?.label).toContain(
      "165.8 s/h · Motion lag per local hour in one chamber · 30% of c",
    );
    // the charged sphere (Level 15 part 1): 62.59 s/h, mean 0.1668c, peak 0.262c
    expect(labelled(build("toolkit-base-chamber-scene"), "charged sphere").label).toContain(
      "Clock riding a charged sphere · 62.59 s/h · breathing ±0.25 m at 50 MHz, mean speed 0.1668c, peak 0.262c",
    );
  });

  it("toolkit-probe-wave-trace is his sampled() lanes, equal to his page's, with his card numbers", {
    timeout: 300_000,
  }, () => {
    const names = [
      "Gravity",
      "Magnetic field energy",
      "Magnetic interference",
      "Temporal field (all combined)",
    ];
    for (const [level, probe] of [
      [1, 1],
      [1, 0],
      [2, 2],
      [6, 1],
      [9, 0],
    ] as const) {
      const lanes = build("toolkit-probe-wave-trace", { level, probe }).map(lp);
      const key = ["core", "near", "far"][probe] as string;
      pageFrame(level, "both");
      const period = hisPage()("viewState.period") as number;
      const page = (expr: string) => hisPage()(expr) as number;
      const at = [0, 64, 129, 256];
      const want = [`data.${key}.gravity`, `data.${key}.magnetic`, `data.${key}.overlap`].map((ch) =>
        at.map((i) => page(`deviation(${ch},${(period * i) / 256})`)),
      );
      want.push(at.map((i) => page(`resolvedTotal(data.${key},${(period * i) / 256})`)));
      names.forEach((name, n) => {
        const l = lanes.find((v) => v.label.startsWith(name));
        if (n === 3 && !l) return;
        expect(l, `L${level} ${name}`).toBeDefined();
        const top = Math.max(...(l?.y ?? []).map(Math.abs));
        at.forEach((i, k) => {
          const w = want[n]?.[k] as number;
          // the lane is his δD scaled to its own largest |δD|, so ratios to the largest sample match
          if (top) expect(l?.x[2 * i]).toBe((period * i) / 256);
          if (!top) expect(l?.y[2 * i]).toBe(0);
          else expect(Math.sign(l?.y[2 * i] ?? 0)).toBe(Math.sign(w));
        });
      });
      const mean = page(`clockLoss(data.${key})`);
      const total = lanes.find((v) => v.label.startsWith("Temporal field"));
      if (total) expect(total.label).toContain(`mean ${g("his:lag")(3600 * mean)}`);
    }
    // his Level 1 card (inventory, 160 steps over 2 s): nearby gravity mean 5.717 as/h, swing 4.148 as/h
    const l1 = build("toolkit-probe-wave-trace", { level: 1, probe: 1 }).map(lp);
    expect(l1[0]?.label).toBe("Gravity · mean 5.717 as/h · swing 4.148 as/h");
    // distant clock: average only, 5.21e-31 s/h
    expect(build("toolkit-probe-wave-trace", { level: 1, probe: 2 }).map(lp)[0]?.label).toContain(
      "mean 5.21e-31 s/h",
    );
    for (const level of [3, 4, 5, 8, 11])
      checkSeries(`trace L${level}`, build("toolkit-probe-wave-trace", { level }));
  });

  it("toolkit-compare-levels-now is his comparison table (sampled + clockLoss, ± wobble)", {
    timeout: 120_000,
  }, () => {
    const series = build("toolkit-compare-levels-now").map(lp);
    const mean = (name: string) => series.find((s) => s.label.startsWith(`${name} (`));
    const at = (name: string, level: number) => mean(name)?.y[(mean(name)?.x ?? []).indexOf(level)];
    // his table at defaults (inventory): Level 1 8.551 as/h / 5.993 as/h / 5.21e-31 s/h; L2 17.81 / 11.47 as/h;
    // L4 3.453 µs/h / 2.308 µs/h / 594.5 fs/h; L5 2.743 µs/h; L6 51.68 / 10.29 µs/h; L7 9.107 ms/h;
    // L8 303.6 / 61.57 / 6.526 ms/h; L9 2,250 / 619.3 / 60.51 s/h; L10-11 2,517 / 1,817 / 8.592 s/h
    const printed: [string, number, number][] = [
      ["Surface / center", 1, 8.551e-18],
      ["Nearby", 1, 5.993e-18],
      ["Distant", 1, 5.21e-31],
      ["Surface / center", 2, 17.81e-18],
      ["Nearby", 2, 11.47e-18],
      ["Surface / center", 4, 3.453e-6],
      ["Nearby", 4, 2.308e-6],
      ["Distant", 4, 594.5e-15],
      ["Surface / center", 5, 2.743e-6],
      ["Surface / center", 6, 51.68e-6],
      ["Nearby", 6, 10.29e-6],
      ["Surface / center", 7, 9.107e-3],
      ["Surface / center", 8, 303.6e-3],
      ["Nearby", 8, 61.57e-3],
      ["Distant", 8, 6.526e-3],
      ["Surface / center", 9, 2250],
      ["Nearby", 9, 619.3],
      ["Distant", 9, 60.51],
      ["Surface / center", 10, 2517],
      ["Nearby", 11, 1817],
      ["Distant", 11, 8.592],
    ];
    for (const [name, level, v] of printed)
      near(at(name, level), v, name === "Distant" && level === 1 ? 2e-3 : 6e-4);
    // the same cells straight from his functions
    const sampled = g("his:sampled");
    const clockLoss = g("his:clockLoss");
    for (const level of [1, 5, 9]) {
      const c = defaults(level);
      const spin = T.defaultSpin(c);
      const far = g("his:farRadius")(c, c.near, 1);
      const val = sampled(c, c.near, far, 0, "surface", 1, 48, spin, c.period || 4 / Math.max(spin, 1e-9));
      expect(at("Nearby", level)).toBe(3600 * clockLoss(val.near));
    }
    // his wobble notes: Level 1 core "± 1.26e-20 s/h", Level 2 core "± 2.237 as/h", Level 5 near "± 404 ns/h"
    const wobble = (name: string, level: number) => {
      const s = series.find((v) => v.label.startsWith(`${name} ± wobble`));
      return s?.y[(s?.x ?? []).indexOf(level)];
    };
    near(wobble("Surface / center", 1), 1.26e-20, 3e-3);
    near(wobble("Surface / center", 2), 2.237e-18);
    near(wobble("Nearby", 5), 404e-9, 2e-3);
  });

  it("toolkit-speed-sweep is his added-lag lanes: 3.915 as/h at 0.75c", { timeout: 120_000 }, () => {
    const lanes = build("toolkit-speed-sweep").map(lp);
    expect(lanes[0]?.label).toBe("Surface / center: 3.915 as/h at 0.75c");
    expect(lanes[2]?.label).toBe("Distant clock: 2.66e-31 s/h at 0.75c");
    // against his page with the speed trace selected
    for (const level of [1, 2]) {
      hisPage()(
        `element('trace').value='speed';element('level').value=${level};selectLevel(${level});setup();`,
      );
      const page = ["core", "near", "far"].map(
        (k) => hisPage()(`viewState.limitData.${k}.gravity.mean-viewState.base.${k}.gravity.mean`) as number,
      );
      const mine = build("toolkit-speed-sweep", { level }).map(lp);
      page.forEach((m, i) => {
        expect(mine[i]?.label, `L${level} lane ${i}`).toContain(`${g("his:lag")(3600 * m)} at 0.75c`);
      });
      const L1 = g("fieldLab");
      for (const j of [0, 40, 97, 160])
        expect(mine[1]?.y[j]).toBeCloseTo(L1.load((0.75 * j) / 160, "all") / L1.load(0.75, "all"), 12);
    }
    hisPage()("element('trace').value='wave'");
  });

  it("toolkit-ticking-peaks equals labReadings.peak and his ticking table", { timeout: 60_000 }, () => {
    const series = build("toolkit-ticking-peaks").map(lp);
    const loss = series[0];
    expect(loss?.x).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const hosts = { six: defaults(6), seven: defaults(7) };
    for (const level of [1, 4, 5, 7, 10])
      expect(loss?.y[level - 1]).toBe(3600 * R.peak(defaults(level), 1, 2, false, hosts).loss);
    const printed = [
      89.73e-12, 103.7e-12, 97.97e-12, 3.453e-6, 3.774e-6, 51.68e-6, 9.107e-3, 303.6e-3, 2250, 3502, 3502,
    ];
    printed.forEach((v, i) => {
      near(loss?.y[i], v);
    });
    expect(loss?.label).toContain("Riding a heavy sphere");
    expect(loss?.label).toContain("Riding the top ring (γ = 11.1)");
    // his "What slows it" parts: gravity, motion, magnetic, interference
    for (const [name, k] of [
      ["Gravity", "gravity"],
      ["Motion", "motion"],
      ["Magnetic", "magnetic"],
      ["Interference", "overlap"],
    ] as const) {
      const part = series.find((s) => s.label.startsWith(`${name} part`));
      const want = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
        .map((level) => [
          level,
          3600 * R.peak(defaults(level), 1, T.defaultSpin(defaults(level)), false, hosts)[k],
        ])
        .filter(([, v]) => (v as number) > 0);
      expect(part?.x ?? [], name).toEqual(want.map((w) => w[0]));
      expect(part?.y ?? [], name).toEqual(want.map((w) => w[1]));
    }
  });

  it("toolkit-one-clock-ledger equals labReadings.ledger: this clock loses 142 ms/h", {
    timeout: 60_000,
  }, () => {
    const site = build("toolkit-one-clock-ledger").map((s) => (s.kind === "hline" ? s : lp(s)));
    const total = site[0] as ReturnType<typeof lp>;
    const local = site[1] as ReturnType<typeof lp>;
    const branch = site[2] as ReturnType<typeof lp>;
    expect(total.label).toContain("142 ms/h");
    near(local.y[0], 8.551e-18); // 1 · Chamber parts
    near(total.y[total.x.indexOf(4)], 19.71e-18); // after "2 · Other chambers in the cube"
    near(total.y.at(-1), 142e-3);
    expect(branch.x).toEqual([10, 14, 15, 16]);
    near(branch.y[0], 320.8e-9); // 5 · Binary host (alternate path)
    near(branch.y[1], 2250);
    expect(site[3]?.label).toContain("4.477 µs/h");
    expect(site[4]?.label).toContain("57.78 µs/h");
    const direct = R.ledger({
      placement: "cavity",
      beta: 0,
      source: "all",
      tesla: 1,
      spinHz: T.defaultSpin(T.block),
      six: defaults(6),
      seven: defaults(7),
      galaxyConfig: defaults(8),
      einsteinConfig: defaults(9),
      stackConfig: defaults(10),
      shellConfig: defaults(11),
    });
    const cavity = lp(build("toolkit-one-clock-ledger", { placement: 2 })[1]);
    const rows = direct.rows.filter(
      (r: { branch?: boolean; local: number | null }) => !r.branch && r.local !== null && r.local > 0,
    );
    expect(cavity.y).toEqual(rows.map((r: { local: number }) => 3600 * r.local));
    near(cavity.y[0], 3.453e-6); // 4 · Rest of the planet, at the hollow center
  });

  it("toolkit-tuner equals labReadings.tuner", { timeout: 60_000 }, () => {
    const series = build("toolkit-tuner").map(lp);
    const row = (name: string, level: number) => {
      const s = series.find((v) => v.label === name);
      return s?.y[s.x.indexOf(level)];
    };
    near(row("Baseline", 1), 8.551e-18);
    near(row("Wider", 2), 13.71e-18);
    near(row("Closer / denser", 5), 1.653e-6);
    near(row("Tide-screened", 7), 368e-3);
    near(row("Baseline", 8), 264e-3);
    near(row("Closer / denser", 8), 440e-3);
    expect(row("Closer / denser", 2)).toBeUndefined(); // "Not available" in his table
    const planet = L.configuration(4, 0, false, "all");
    const alternates = D.alternatives(
      0,
      0.03,
      L.gravity(planet, null, 0.82 * planet.extent, 0, 0),
      true,
      "all",
    );
    const clusterInputs = { suns: 1e12, hole: 0.01, radius: D.PC * 2639.728456, unit: 7 };
    (["held", "near"] as const).forEach((role, i) => {
      const direct = R.tuner({ beta: 0, source: "all", role, alternates, clusterInputs });
      const drawn = build("toolkit-tuner", { role: i }).map(lp);
      for (const r of direct)
        for (const item of r.items)
          if (item.loss > 0) {
            const name = {
              baseline: "Baseline",
              compact: "Closer / denser",
              wide: "Wider",
              alternate: "Tide-screened",
            }[item.preset as string];
            const s = drawn.find((v) => v.label === name);
            expect(s?.y[s.x.indexOf(r.level)], `${role} ${r.level} ${item.preset}`).toBe(3600 * item.loss);
          }
    });
  });

  it("toolkit-planet-clock-findings equals clockDesigns.alternatives", { timeout: 60_000 }, () => {
    const series = build("toolkit-planet-clock-findings").map(lp);
    const planet = L.configuration(4, 0, false, "all");
    const alt = D.alternatives(0, 0.03, L.gravity(planet, null, 0.82 * planet.extent, 0, 0), true, "all");
    expect(series[0]?.x).toEqual([6, 7]);
    ["basePlanet", "planet", "surface", "center"].forEach((k, i) => {
      expect(series[i]?.y).toEqual(alt.map((d: Record<string, number>) => 3600 * (d[k] as number)));
    });
    // Level 6: 18.51 | 32.53 | 51.96 | 103.3 µs/h; Level 7: 35.19 µs/h | 298.7 µs/h | 368 ms/h | 863.4 ms/h
    [18.51e-6, 32.53e-6, 51.96e-6, 103.3e-6].forEach((v, i) => {
      near(series[i]?.y[0], v);
    });
    [35.19e-6, 298.7e-6, 368e-3, 863.4e-3].forEach((v, i) => {
      near(series[i]?.y[1], v);
    });
    expect(series[2]?.label).toContain("0.3376% spacing drift");
    expect(series[2]?.label).toContain("1.767% nested drift");
    // original-radius primary: Level 7 core surface differs
    expect(lp(build("toolkit-planet-clock-findings", { primary: 1 })[2]).y[1]).not.toBe(series[2]?.y[1]);
  });

  it("toolkit-beam-frequency-sweep reads clockRateSweepData", () => {
    const study = g("clockRateSweepData");
    const series = build("toolkit-beam-frequency-sweep");
    const original = lp(series[0]);
    const reversed = lp(series[1]);
    expect(original.x.length).toBe(54);
    expect(original.y).toEqual(
      study.readings.map((r: { inside: { extraLagPerHour: number } }) => r.inside.extraLagPerHour),
    );
    const i = original.x.indexOf(0.32);
    // his table at 0.32 Hz: +1.84e-21 | +5.64e-21 s/h
    near(original.y[i], 1.84e-21, 3e-3);
    near(reversed.y[i], 5.64e-21, 3e-3);
    const control = lp(build("toolkit-beam-frequency-sweep", { rocking: 1, probe: 1 })[0]);
    expect(control.y).toEqual(
      study.without016HzRocking.map((r: { target: { extraLagPerHour: number } }) => r.target.extraLagPerHour),
    );
    expect(control.x.length).toBe(4);
  });

  it("toolkit-slow-clock-designs equals clockDesigns.heldStack", { timeout: 60_000 }, () => {
    for (const [hold, name] of [
      [0, "limit"],
      [1, "half"],
    ] as const) {
      const cavity = lp(build("toolkit-slow-clock-designs", { hold })[0]);
      cavity.x.forEach((size, i) => {
        if (i % 3 === 0) expect(cavity.y[i]).toBe(D.heldStack({ hold: name, size }).alpha);
      });
    }
    const cavity = lp(build("toolkit-slow-clock-designs")[0]);
    // his numbers: α = 0.300902 at the limit (30.09% speed), 0.440856 at half
    expect(cavity.y[0]).toBeCloseTo(0.300902, 6);
    expect(lp(build("toolkit-slow-clock-designs", { hold: 1 })[0]).y[0]).toBeCloseTo(0.440856, 6);
    // the 0.01 target is crossed either side of his solved mantle size 5.485×
    expect(cavity.y[cavity.x.indexOf(5)]).toBeGreaterThan(0.01);
    expect(cavity.y[cavity.x.indexOf(6)]).toBeLessThan(0.01);
  });

  it.runIf(slow)(
    "toolkit-research-network-flip equals temporalResearch.networkStudy",
    { timeout: 120_000 },
    () => {
      const lines = build("toolkit-research-network-flip").map(lp);
      const study = g("temporalResearch").networkStudy();
      expect(lines.length).toBe(6);
      study.forEach((r: { trace: { first: number[]; second: number[] } }, i: number) => {
        expect(lines[2 * i]?.y).toEqual(r.trace.first.map((v) => 3600 * v));
        expect(lines[2 * i + 1]?.y).toEqual(r.trace.second.map((v) => 3600 * v));
        expect(lines[2 * i]?.x.length).toBe(200);
      });
      // his table: correlations +1.000, +1.000, -0.975; center clocks 40.49, 186.2, 198.1 as/h
      ["+1.000", "+1.000", "-0.975"].forEach((text, i) => {
        expect(lines[2 * i]?.label).toContain(text);
      });
      ["40.49 as/h", "186.2 as/h", "198.1 as/h"].forEach((text, i) => {
        expect(lines[2 * i]?.label).toContain(text);
      });
    },
  );

  it("toolkit-research-planet-of-cubes equals temporalResearch.planetStudy", () => {
    const X = g("temporalResearch");
    const series = build("toolkit-research-planet-of-cubes").map(lp);
    const flipped = X.planetStudy("flipped", [8, 16, 32, 64]);
    expect(series[0]?.x).toEqual(flipped.map((r: { radius: number }) => r.radius));
    expect(series[0]?.y).toEqual(flipped.map((r: { mean: number }) => 3600 * r.mean));
    expect(series[1]?.y).toEqual(flipped.map((r: { swing: number }) => 3600 * r.swing));
    // his rows: flipped 135.5 m 1.559 fs/h ± 2.69e-21 s/h; 1.084 km 99.95 fs/h ± 5.97e-24; in step 93.99 fs/h at 1.153 km
    near(series[0]?.x[0], 135.5);
    near(series[0]?.y[0], 1.559e-15);
    near(series[1]?.y[0], 2.69e-21, 3e-3);
    near(series[0]?.y[3], 99.95e-15);
    near(series[1]?.y[3], 5.97e-24, 3e-3);
    near(series[2]?.y[3], 93.99e-15);
    expect(series[1]?.label).toContain("6.0e-11");
  });

  it("toolkit-research-breathing-planet equals his viewer expression", () => {
    const [steady, breathing] = build("toolkit-research-breathing-planet").map(lp);
    const base = L.configuration(4, 0);
    breathing?.y.forEach((v, i) => {
      expect(v).toBe(
        3600 *
          L.gravity(
            { ...base, pulse: 0.01, period: 86400 },
            { scale: 1 + 0.01 * Math.cos((L.TAU * i) / 96) },
            0,
            0,
            0,
          ),
      );
    });
    // his row: steady 3.453 µs/h; breathing ± 34.53 ns/h
    near(steady?.y[0], 3.453e-6);
    near((Math.max(...(breathing?.y ?? [])) - Math.min(...(breathing?.y ?? []))) / 2, 34.53e-9);
  });

  it("toolkit-research-orbits equals temporalResearch.orbitStudy", () => {
    const rows = g("temporalResearch").orbitStudy();
    const series = build("toolkit-research-orbits").map(lp);
    expect(series[0]?.x).toEqual([0, 0.5, 0.8]);
    (["mean", "swing", "peak", "held"] as const).forEach((k, i) => {
      expect(series[i]?.y).toEqual(rows.map((r: Record<string, number>) => 3600 * (r[k] as number)));
    });
    // his rows: mean 2.277 ms/h; wave 0 / ± 2.024 / ± 6.746; peaks 2.277 / 5.313 / 14.42; held 1.518 / 3.036 / 7.589 ms/h
    [2.277e-3, 2.277e-3, 2.277e-3].forEach((v, i) => {
      near(series[0]?.y[i], v);
    });
    expect(series[1]?.y[0]).toBe(0);
    near(series[1]?.y[1], 2.024e-3);
    near(series[1]?.y[2], 6.746e-3);
    [2.277e-3, 5.313e-3, 14.42e-3].forEach((v, i) => {
      near(series[2]?.y[i], v);
    });
    [1.518e-3, 3.036e-3, 7.589e-3].forEach((v, i) => {
      near(series[3]?.y[i], v);
    });
  });
});
