// rc (rotating-chambers archive viewers): every demo of his eight HTML pages has a Visual, every def
// builds finite series from his unmodified pages / CSV, and the plotted values equal direct calls of
// his page functions (plus the numbers the inventory and his own result files record).
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { Series } from "@/plot/contract";
import { decodeParams } from "@/plot/workspace/url";
import { legacyPlot } from "../core";
import { nodeLab, readRepoFile } from "../lab-node";
import type { PageEval, PlotDef } from "../plot-def";
import { defaultParams, makeSpec } from "../plots";
import {
  ATLAS,
  atlasFrame,
  bits,
  CHAMBER_ROW,
  chamberRun,
  crIndex,
  crRun,
  defs,
  GAP_CONFIGS,
  GAP_CSV,
  GAP_QUANTITIES,
  gapTrace,
  K,
  RC,
  rxAt,
  rxRead,
  rxRun,
  singleFrame,
  svgPath,
  visuals,
  waveFrame,
} from "./rc";

// His pages and solvers run slowly when the whole suite shares the machine.
vi.setConfig({ testTimeout: 180_000 });

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
const P = (file: string) => get<PageEval>(`page:${RC}/${file}`);
const html = (file: string) => readRepoFile(`${RC}/${file}`);

type Params = Record<string, number> & {
  speed: number;
  scale: number;
  family: number;
  level: number;
  pattern: number;
  message: number;
  stepsPerCycle: number;
  T: number;
};
const params = (d: PlotDef, q: Record<string, number> = {}) => ({ ...defaultParams(d), ...q }) as Params;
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

function check(d: PlotDef, series: Series[]) {
  expect(series.length).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${d.id} ${s.label}`).toBeGreaterThan(0);
      expect(s.x.length).toBe(s.y.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      // a line may break at NaN (the engine starts a new run there); points may not
      let ok = true;
      if (s.kind === "points") for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) ok &&= Number.isFinite(v);
      else for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) ok &&= Number.isFinite(v) || Number.isNaN(v);
      if (s.kind === "line") ok &&= Array.from(s.x).some(Number.isFinite);
      expect(ok, `${d.id} ${s.label}`).toBe(true);
    } else if (s.kind === "vectors") {
      expect(s.origins.length).toBe(s.dirs.length);
      expect([...s.origins, ...s.dirs].every(Number.isFinite), `${d.id} ${s.label}`).toBe(true);
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
    else throw new Error(`${d.id}: unexpected series kind ${s.kind}`);
    expect(s.label).not.toMatch(/undefined|NaN/);
  }
}

// ---------------------------------------------------------------------------------------------
// the demo list, read from his files (inventory section 0.5)

const CANVAS_GROUP: Record<string, string> = {
  chamber: "chamber",
  phasor: "chamber",
  graph: "chamber",
  rxGraph: "receiver",
  rxModes: "receiver",
  procGraph: "processor",
  procSphere: "processor",
};
const canvasIds = (h: string) => [...h.matchAll(/<canvas id="([A-Za-z]+)"/g)].map((m) => m[1] as string);
const atlasDefs = () => {
  const h = html("multi_chamber_orbital_atlas.html");
  const block = h.slice(h.indexOf("const defs=["), h.indexOf("const cubeDirs"));
  return [...block.matchAll(/^\['([A-Za-z0-9]+)','([^']*)'/gm)].map((m) => [m[1], m[2]] as [string, string]);
};
/** The data array and the dropdown labels of his one Plotly.newPlot call. */
const plotly = () => {
  const h = html("nested_chamber_3d_viewer.html");
  const m = /Plotly\.newPlot\(\s*"[0-9a-f-]{36}",\s*\[/.exec(h);
  if (!m) throw new Error("no Plotly.newPlot call");
  const start = m.index + m[0].length - 1;
  const end = h.indexOf('{"template"', start);
  const data = JSON.parse(h.slice(start, end).replace(/,\s*$/, ""));
  const menus = h.slice(h.indexOf('"updatemenus"', end), h.indexOf('{"responsive"', end));
  const labels = [...menus.matchAll(/"label":("(?:[^"\\]|\\.)*")/g)].map((x) => JSON.parse(x[1] as string));
  return { data, labels: labels as string[] };
};
const f8 = (b: { bdata: string }) => {
  const buf = Buffer.from(b.bdata, "base64");
  return Array.from(new Float64Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)));
};

function expectedDemoIds() {
  const files = readdirSync(join(process.cwd(), "..", RC))
    .filter((f) => f.endsWith(".html"))
    .sort();
  const ids: string[] = [];
  for (const f of files) {
    const h = f === "nested_chamber_3d_viewer.html" ? "" : html(f);
    switch (f) {
      case "clock_reversal_simulator.html":
        expect(h.match(/<svg id="clockSvg"/g)?.length).toBe(1);
        ids.push("rc-clock-reversal");
        break;
      case "continuous_receiver_echo.html":
      case "continuous_receiver_processor.html": {
        const page = f.includes("echo") ? "echo" : "proc";
        const groups = canvasIds(h).map((c) => {
          if (!CANVAS_GROUP[c]) throw new Error(`${f}: canvas #${c} has no demo`);
          return CANVAS_GROUP[c];
        });
        expect(groups.length).toBe(page === "echo" ? 5 : 7);
        ids.push(...[...new Set(groups)].map((g) => `rc-${page}-${g}`));
        break;
      }
      case "nested_component_wave_lab_live_orbit.html":
        expect(canvasIds(h)).toEqual(["view"]);
        expect(h.match(/<section id="orbitCalculator"/g)?.length).toBe(1);
        ids.push("rc-wave-lab", "rc-wave-lab-orbit-calculator");
        break;
      case "single_chamber_3d_fixed.html":
        expect(canvasIds(h)).toEqual(["view"]);
        ids.push("rc-single-chamber");
        break;
      case "multi_chamber_orbital_atlas.html":
        expect(canvasIds(h)).toEqual(["view"]);
        ids.push(...atlasDefs().map(([k]) => `rc-atlas-${k}`));
        break;
      case "nested_chamber_3d_viewer.html":
        expect(plotly().labels.length).toBe(5);
        ids.push("rc-gap3d");
        break;
      case "rotating_chambers_temporal_fields_report.html":
        expect(h.match(/<svg /g)?.length).toBe(1);
        expect(h.match(/<script|<canvas|<input/g)).toBeNull();
        ids.push("rc-report-hierarchy-svg");
        break;
      default:
        throw new Error(`${RC}/${f}: an archive page with no demo mapping`);
    }
  }
  return ids;
}

describe("rc coverage: every demo of his archive pages has a Visual", () => {
  it("the id list derived from his files is exactly the Visual list", { timeout: 60_000 }, () => {
    const expected = expectedDemoIds();
    expect(expected.length).toBe(33);
    expect(atlasDefs().length).toBe(22);
    const have = visuals.map((v) => v.id);
    for (const id of expected) expect(have, id).toContain(`archive-${id}`);
    expect([...have].sort()).toEqual(expected.map((id) => `archive-${id}`).sort());
    expect(new Set(have).size).toBe(have.length);
  });

  it("ids are unique and every visual points at real defs", async () => {
    const { plotDefById, plotDefs } = await import("../plots");
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    for (const d of defs) expect(plotDefs.filter((x) => x.id === d.id).length, d.id).toBe(1);
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), `${d.id} is not shown by any visual`).toBe(true);
    for (const v of visuals) {
      expect(v.kind).toBe("archive-viewer");
      for (const id of v.plots) expect(plotDefById.has(id), `${v.id} -> ${id}`).toBe(true);
      expect(v.plots.length > 0).toBe(v.status === "live");
      if (v.status !== "live") expect(v.reason).toBeTruthy();
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      if (v.status === "live") {
        expect(v.live?.length ?? 0, v.id).toBeGreaterThan(40);
        expect(v.differences?.length ?? 0, v.id).toBeGreaterThan(0);
      }
      const [file, line] = [v.where.slice(0, v.where.lastIndexOf(":")), Number(v.where.split(":").pop())];
      expect(Number.isInteger(line) && line > 0, v.where).toBe(true);
      expect(file.startsWith(RC) && file.endsWith(".html"), v.where).toBe(true);
    }
    expect(visuals.filter((v) => v.status === "live").length).toBe(32);
    expect(visuals.filter((v) => v.status === "illustration-only").map((v) => v.id)).toEqual([
      "archive-rc-report-hierarchy-svg",
    ]);
  });

  it("the atlas keys and titles typed here are his defs", () => {
    expect(ATLAS).toEqual(atlasDefs());
    const lines = html("multi_chamber_orbital_atlas.html").split("\n");
    for (const v of visuals.filter((x) => x.id.startsWith("archive-rc-atlas-"))) {
      const key = v.id.slice("archive-rc-atlas-".length);
      expect(lines[Number(v.where.split(":").pop()) - 1]?.startsWith(`['${key}',`), v.where).toBe(true);
    }
  });
});

describe("rc defs build finite series from his pages", () => {
  for (const d of defs)
    it(d.id, { timeout: 120_000 }, () => {
      const t00 = performance.now();
      const spec = makeSpec(d, get);
      const first = performance.now() - t00;
      expect(spec.provenance).toBe("computed-from-austins-model");
      check(d, spec.series);
      if (d.animate) {
        d.series(get, defaultParams(d), 1.6);
        const t0 = performance.now();
        const frame = d.series(get, defaultParams(d), 1.7);
        console.log(
          `${d.id}: first build ${first.toFixed(0)} ms, ${(performance.now() - t0).toFixed(2)} ms/frame`,
        );
        check(d, frame);
      } else console.log(`${d.id}: build ${first.toFixed(0)} ms`);
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(({ beta: "β" } as Record<string, string>)[p.id] ?? p.id);
    });
});

describe("sliders are his controls at his page-load values", () => {
  for (const d of defs.filter((x) => x.pages?.length))
    it(d.id, () => {
      const page = get<PageEval>(`page:${d.pages?.[0]}`);
      for (const q of d.params ?? []) {
        if (q.id === "detail") continue; // the shared Resolution control is ours, not his
        const el = JSON.parse(
          page<string>(
            `(()=>{const e=document.getElementById(${JSON.stringify(q.id)});if(!e)return 'null';if(e.tagName==='SELECT'){const o=[...e.options];return JSON.stringify({select:o.map(x=>x.value),labels:o.map(x=>x.text.trim()),selected:o.findIndex(x=>x.defaultSelected)})}return JSON.stringify({tag:e.tagName,type:e.type,value:e.defaultValue,checked:e.defaultChecked,min:e.min,max:e.max,step:e.step})})()`,
          ),
        );
        if (!el) {
          // controls with no element of that id: his system list (defs), the 5-bit message (#message)
          expect(["family", "quantity", "view"], `${d.id}.${q.id}`).toContain(q.id);
          expect(q.options?.length).toBeGreaterThan(1);
          expect(q.value).toBe(0);
          continue;
        }
        if (el.select) {
          // a choice: his option labels in his order, starting on his selected one
          const labels = q.options?.map((o) => o.label) ?? [];
          expect(labels.length, `${d.id}.${q.id}`).toBeGreaterThan(1);
          expect(el.labels.slice(0, labels.length), `${d.id}.${q.id}`).toEqual(labels);
          // atlas phase: the hybrid-only mode is not offered
          if (q.id !== "phase") expect(labels.length).toBe(el.select.length);
          const first = Math.max(0, el.selected);
          expect(q.options?.[first]?.value, `${d.id}.${q.id}`).toBe(q.value);
        } else if (el.tag === "BUTTON") {
          // his button, not pressed at load
          expect(q.value, `${d.id}.${q.id}`).toBe(0);
          expect(q.options?.length).toBe(2);
        } else if (el.type === "checkbox") {
          expect(q.value).toBe(el.checked ? 1 : 0);
          expect([q.min, q.max]).toEqual([0, 1]);
          expect(q.options?.length).toBe(2);
        } else if (el.type === "text") {
          expect(bits(q.value)).toBe(el.value);
          expect(q.options?.[q.value]?.label).toBe(el.value);
        } else {
          expect(q.value, `${d.id}.${q.id}`).toBe(Number(el.value));
          expect(q.min, `${d.id}.${q.id} min`).toBe(Number(el.min));
          expect(q.max, `${d.id}.${q.id} max`).toBe(Number(el.max));
          expect(q.step, `${d.id}.${q.id} step`).toBe(Number(el.step));
        }
      }
    });
});

describe("clock_reversal_simulator.html", () => {
  const page = P("clock_reversal_simulator.html");
  const snap = "JSON.stringify([playing,simTime,phaseCycles,count,els.ginf.value,els.speed.value])";
  const sets: Record<string, number>[] = [
    {},
    { tau: 1, ginf: 3 },
    { fc: -1, fr: 0, fa: 9, T: 8, stepsPerCycle: 7 },
  ];

  it("f_eff is his fEffOfG(gOfT(t)) along his own step() run, for three slider sets; his page is left as it was", () => {
    const before = page<string>(snap);
    for (const q of sets) {
      const d = def("clock-reversal-frequency");
      const p = params(d, q);
      const p0 = JSON.stringify(p);
      const fe = xy(d.series(get, p, 0)[0]);
      expect(fe.x.length).toBeGreaterThan(400);
      expect(fe.x.at(-1)).toBe(p.T);
      fe.x.forEach((t, i) => {
        expect(fe.y[i]).toBe(page(`fEffOfG(gOfT(${t},${p0}),${p0})`));
      });
      const r = crRun(get, p);
      r.t.forEach((t, i) => {
        expect(r.g[i]).toBe(page(`gOfT(${t},${p0})`));
      });
    }
    const fe = xy(at("clock-reversal-frequency")[0]);
    const r = crRun(get, defaultParams(def("clock-reversal-frequency")));
    // inventory: gOfT(16,p) -> 5.971032, fEffOfG(0,p) -> 1, fEffOfG(6,p) -> -0.661904
    expect(r.g.at(-1)).toBeCloseTo(5.971032, 6);
    expect(fe.y[0]).toBe(1);
    expect(page<number>("fEffOfG(6,{fc:1,fr:0,fa:21})")).toBeCloseTo(-0.661904, 6);
    // the run does reverse, yet his gCrit says there is no threshold (inconsistency kept, not fixed)
    expect(fe.y.at(-1)).toBeLessThan(0);
    expect(page("gCrit({fc:1,fr:0,fa:21})")).toBeNull();
    expect(fe.label).toContain("No real reversal threshold");
    // f_r between f_c and f_a makes his gCrit real, and his text is printed
    expect(xy(at("clock-reversal-frequency", 0, sets[2])[0]).label).toContain("g_crit = 3.0000 Hz");
    expect(page("gCrit({fc:-1,fr:0,fa:9})")).toBe(3);
    expect(page<string>(snap)).toBe(before);
  });

  it("the chart is the two paths his drawPaths() writes, for three slider sets", () => {
    for (const q of sets) {
      const d = def("clock-reversal-chart");
      const p = params(d, q);
      const his = JSON.parse(
        page<string>(
          `(()=>{const A=${JSON.stringify(p)},keep=Object.keys(A).filter(k=>els[k]).map(k=>[k,els[k].value]);for(const k in A)if(els[k])els[k].value=A[k];drawPaths();const o=[vals.freqPath.getAttribute('d'),vals.countPath.getAttribute('d')];for(const[k,v]of keep)els[k].value=v;drawPaths();return JSON.stringify(o)})()`,
        ),
      );
      const s = d.series(get, p, 0);
      const f = svgPath(his[0]);
      const c = svgPath(his[1]);
      expect(f.x.length).toBe(220);
      expect(xy(s[1]).x).toEqual(f.x);
      expect(xy(s[1]).y).toEqual(f.y.map((v) => -v));
      expect(xy(s[2]).y).toEqual(c.y.map((v) => -v));
      expect(f.x[0]).toBe(260);
      expect(f.x.at(-1)).toBe(710);
      expect(Math.min(...f.y)).toBeCloseTo(80, 1);
      expect(Math.max(...f.y)).toBeCloseTo(170, 1);
    }
    // his step() stops at T: the playhead stays on the last frame
    const p = defaultParams(def("clock-reversal-count"));
    const r = crRun(get, p);
    expect(crIndex(r, p, 40)).toBe(r.t.length - 1);
    expect(crIndex(r, p, 16)).toBe(r.t.length - 1);
  });

  it("the count is his countFromPhase of the phase his step() summed, for three slider sets", () => {
    for (const q of sets) {
      const d = def("clock-reversal-count");
      const p = params(d, q);
      const r = crRun(get, p);
      expect(xy(d.series(get, p, 0)[0]).y).toEqual(r.count);
      r.phase.forEach((ph, i) => {
        expect(r.count[i]).toBe(page<number>(`countFromPhase(${ph},${p.stepsPerCycle})`) + 0);
      });
    }
    const r = crRun(get, defaultParams(def("clock-reversal-count")));
    expect(Math.max(...r.count)).toBeGreaterThan(0);
    expect(r.count.at(-1)).toBeLessThan(0);
  });

  it("the hand, direction and 4-digit display are what his render() writes at that phase", () => {
    const d = def("clock-reversal-hand");
    const p = defaultParams(d);
    const r = crRun(get, p);
    expect(r.hub).toEqual([135, 120]);
    for (const t of [0, 1.3, 3.7, 6, 9.5, 15.2]) {
      const i = crIndex(r, p, t);
      const his = JSON.parse(
        page<string>(
          `(()=>{const k=[phaseCycles,count,prevCount,simTime];phaseCycles=${r.phase[i]};count=${r.count[i]};prevCount=${r.count[Math.max(0, i - 1)]};simTime=${r.t[i]};render();const h=vals.clockHand,o=[+h.getAttribute('x2'),+h.getAttribute('y2'),vals.bigCount.textContent,vals.dirStat.textContent];[phaseCycles,count,prevCount,simTime]=k;render();return JSON.stringify(o)})()`,
        ),
      );
      const s = xy(d.series(get, p, t)[0]);
      expect([s.x[1], s.y[1]]).toEqual([his[0], -his[1]]);
      expect([s.x[0], s.y[0]]).toEqual([135, -120]);
      expect(s.label).toContain(`count ${his[2]}`);
      expect(r.dir[i]).toBe(his[3]);
      expect(xy(at("clock-reversal-count", t)[0]).label).toContain(`display ${his[2]}`);
    }
    expect(new Set(r.dir)).toContain("backward");
    expect(new Set(r.dir)).toContain("forward");
  });
});

for (const [file, prefix] of [
  ["continuous_receiver_echo.html", "receiver-echo"],
  ["continuous_receiver_processor.html", "receiver-processor"],
] as const)
  describe(file, () => {
    const page = P(file);
    const path = `${RC}/${file}`;
    const id = (s: string) => `${prefix}-${s}`;
    /** His observe() row after n of his steps, by a direct loop over his functions. */
    const direct = (over: string, n: number): number[] =>
      JSON.parse(
        page<string>(
          `(()=>{const p=Object.assign({},defaults,${over}),s=initial();let o=observe(s,p);for(let i=0;i<${n};i++)o=stepState(s,p);return JSON.stringify(${CHAMBER_ROW})})()`,
        ),
      );
    const cases: [Record<string, number>, string][] = [
      [{ ginf: 8 }, "{ginf:8,geom:'overlap',center:'co',dropout:false}"],
      [{}, "{geom:'overlap',center:'co',dropout:false}"],
      [
        { ginf: 2.5, geom: 1, center: 2, mass: 40, tau: 1 },
        "{ginf:2.5,geom:'perp',center:'counter',mass:40,tau:1,dropout:false}",
      ],
      [{ ginf: 8, center: 7, dropout: 1 }, "{ginf:8,geom:'overlap',center:'off',dropout:true}"],
    ];
    const times = [0, 2, 4, 8, 16];

    it("every chamber plot shows his observe() rows at the playhead, for four slider sets and five times", () => {
      for (const [q, over] of cases) {
        const d = def(id("rate-history"));
        const p = params(d, q);
        const r = chamberRun(get, path, p);
        expect(r.rows.length).toBe(1501);
        for (const t of times) {
          const row = direct(over, Math.round(t / 0.0005));
          expect(r.rows[Math.round(t / 0.02)]).toEqual(row);
          const v = (k: keyof typeof K) => row[K[k]] as number;
          const drawn = (name: string) => def(id(name)).series(get, p, t);
          // top view
          const top = drawn("chamber-top-view");
          const m = xy(top[0]);
          expect(m.x).toEqual([v("rx"), -v("rx"), 0, 0]);
          expect(m.y).toEqual([0, 0, v("ry"), -v("ry")]);
          const wave = xy(top[1]);
          expect(Math.atan2(wave.y[1] as number, wave.x[1] as number)).toBeCloseTo(
            Math.atan2(Math.sin(v("a")), Math.cos(v("a"))),
            9,
          );
          const coil = xy(top[4]);
          expect(
            Math.atan2(
              (coil.y[0] as number) + (coil.y[1] as number),
              (coil.x[0] as number) + (coil.x[1] as number),
            ),
          ).toBeCloseTo(Math.atan2(Math.sin(v("o")), Math.cos(v("o"))), 9);
          const arrow = top.find((s) => s.kind === "vectors");
          if (arrow?.kind !== "vectors") throw new Error("no arrow");
          expect(Math.atan2(arrow.dirs[1] as number, arrow.dirs[0] as number)).toBeCloseTo(
            Math.atan2(v("by"), v("bx")),
            5,
          );
          expect(arrow.label).toContain(`g = ${v("g").toFixed(3)} Hz`);
          expect(top.some((s) => s.label.startsWith("CENTRAL MAGNET"))).toBe(q.center !== 7);
          // I/Q plane: arrow tip at 2·z, trail ends there
          const iq = drawn("iq-plane").map((s) => xy(s));
          expect([iq[3]?.x[1], iq[3]?.y[1]]).toEqual([2 * v("zr"), 2 * v("zi")]);
          expect([iq[2]?.x.at(-1), iq[2]?.y.at(-1)]).toEqual([2 * v("zr"), 2 * v("zi")]);
          expect(iq[2]?.x.length).toBe(Math.min(Math.round(t / 0.02), 55) + 1);
          expect(iq[3]?.label).toContain(`count ${v("count")}`);
          // the three history strips: trace and dashed comparison end at his current values
          for (const [name, key, other] of [
            ["phase-history", "phase", "control"],
            ["rate-history", "rate", "eig"],
            ["count-history", "count", "controlCount"],
          ] as const) {
            const s = drawn(name);
            const a = xy(s[0]);
            const b = xy(s[1]);
            expect(a.x.length).toBe(Math.round(t / 0.02) + 1);
            expect(a.x.at(-1)).toBe(v("t"));
            expect(a.y.at(-1)).toBe(v(key));
            expect(b.y.at(-1)).toBe(v(other));
            expect(a.y).toEqual(r.rows.slice(0, a.x.length).map((x) => x[K[key]]));
            expect(xy(s[3]).y).toEqual([v(key)]);
          }
        }
      }
    });

    it("his reversal-demo numbers (inventory) and his page-load run", () => {
      const p = defaultParams(def(id("rate-history")));
      expect(p.ginf).toBe(0);
      const still = chamberRun(get, path, p);
      expect(still.firstReverse).toBeNull();
      expect(still.rows.every((q) => q[K.g] === 0 && (q[K.rate] as number) > 0)).toBe(true);
      const r = chamberRun(get, path, { ...p, ginf: 8 });
      const row = (t: number) => r.rows[Math.round(t / 0.02)] as number[];
      expect(row(2)[K.phase]).toBeCloseTo(1.534, 3);
      expect(row(2)[K.count]).toBe(6);
      expect(row(2)[K.rate]).toBeCloseTo(0.027, 3);
      expect(row(2)[K.g]).toBeCloseTo(4.503, 3);
      expect(row(4)[K.count]).toBe(6);
      expect(row(4)[K.rate]).toBeCloseTo(-1.116, 3);
      expect(row(8)[K.count]).toBe(-5);
      expect(row(16)[K.phase]).toBeCloseTo(-10.711, 3);
      expect(row(16)[K.count]).toBe(-43);
      expect(row(16)[K.rate]).toBeCloseTo(-2.595, 3);
      expect(row(16)[K.g]).toBeCloseTo(9.209, 3);
      expect(row(16)[K.eig]).toBeCloseTo(-2.594, 3);
      expect(r.firstReverse).toBeCloseTo(2.59, 2);
      expect(r.peak).toBe(7);
      expect(row(0)[K.rx]).toBeCloseTo(0.25, 12);
      expect(row(0)[K.ry]).toBeCloseTo(0.15, 12);
    });

    it("page load: nothing sent, coupling target 0; his Send bit train keeps the target in force", () => {
      const d = def(id("transmit-recover"));
      const p = defaultParams(d);
      expect([p.rxTarget, p.echoDemo, p.send]).toEqual([0, 0, 0]);
      const idle = rxRun(get, path, p);
      expect(idle.rows.every((q) => q[1] === 0 && q[2] === 0)).toBe(true);
      expect(idle.read.sentBits).toBe("—");
      expect(idle.read.txNode).toBe("Transmitter OFF");
      const sent = rxRun(get, path, { ...p, send: 1 });
      expect(sent.sent).toBe("10110");
      expect(sent.off).toBeCloseTo(3.5, 9);
      // coupling stays 0, so q = rq(0) = 1 throughout and nothing is echoed
      expect(sent.rows.every((q) => q[4] === 1)).toBe(true);
      expect(rxRead(sent, 100, "txNode")).toBe("Transmitter ON");
      expect(rxRead(sent, sent.rows.length - 1, "txNode")).toBe("Transmitter OFF");
      const label = xy(d.series(get, { ...p, send: 1 }, 2)[0]).label;
      expect(label).toContain("Transmitter ON");
      expect(label).toContain("Storing incoming field");
    });

    it("the time axis is his rxRender window, max(0, now − window) to max(window, now), at the shown row", () => {
      const src = html(file);
      const m =
        /function rxRender\(\)[\s\S]*?t0=(Math\.max\(0,state\.t-p\.window\)),t1=(Math\.max\(p\.window,state\.t\))/.exec(
          src,
        );
      if (!m) throw new Error("rxRender window not found");
      const his = (now: number, win: number) =>
        page<number[]>(`((state,p)=>[${m[1]},${m[2]}])({t:${now}},{window:${win}})`);
      // his history window: defaults.window at load, $('window').value=10 in his echo demo
      expect(src).toMatch(/\$\('echoDemo'\)\.onclick=\(\)=>\{[^}]*\$\('window'\)\.value=10/);
      const ids = [
        id("transmit-recover"),
        ...(prefix === "receiver-processor" ? ["receiver-processor-fidelity"] : []),
      ];
      for (const [q, win] of [
        [{ send: 1 }, page<number>("defaults.window")],
        [{ echoDemo: 1 }, 10],
      ] as const) {
        const d0 = def(id("transmit-recover"));
        const p = { ...defaultParams(d0), ...q };
        const r = rxRun(get, path, p);
        expect(r.win).toBe(win);
        for (const t of [0.5, 3.6, 7.69]) {
          const { i, row } = rxAt(r, p, t);
          // his state.t when his rxRender drew row i: within one step of the row's time
          expect(Math.abs((r.ts[i] ?? 0) - (row[0] as number))).toBeLessThanOrEqual(
            page<number>("DT") + 1e-12,
          );
          for (const k of ids) {
            const d = def(k);
            d.series(get, { ...defaultParams(d), ...q }, t);
            expect(d.axisRange?.({ ...defaultParams(d), ...q }, t).x).toEqual(his(r.ts[i] ?? 0, win));
          }
        }
      }
    });

    it("his echo demo is his runCase recipe and leaves his page state as it was", () => {
      const snap =
        "JSON.stringify([playing,state.t,state.steps,rx.rows.length,run.rows.length,p.ginf,p.tau,$('ginf').value,$('tau').value,$('window').value,$('rxLoss').value,$('message').value,$('time').textContent])";
      const before = page<string>(snap);
      const d = def(id("transmit-recover"));
      const r = rxRun(get, path, { ...defaultParams(d), echoDemo: 1 });
      // his strip range max(1.15, largest |field|) is the plot's ±1.15
      expect(
        Math.max(...r.rows.map((q) => Math.max(Math.abs(q[1] as number), Math.abs(q[2] as number)))),
      ).toBeLessThan(1.15);
      expect(d.axes.y?.range).toEqual([-1.15, 1.15]);
      expect(page<string>(snap)).toBe(before);
      expect(r.sent).toBe("10110");
      expect(r.decoded).toBe("01101");
      expect(r.read.sentBits).toBe("10110");
      expect(r.read.echoBits).toBe("01101");
      expect(r.read.rxOutEnergy).toBe("99.67%");
      expect(r.off).toBeCloseTo(3.5, 9);
      // receiver_processor_test_results.json cases[0].postEnergy (the echo page: same equations)
      expect(r.postE / r.inE).toBeCloseTo(0.9967489843354911, 13);
      // his rq: q(b) = 11 − hypot(10, b); the run ends at rq(target)
      expect(page("rq(0)")).toBe(1);
      expect(page<number>("rq(Math.sqrt(44))")).toBeCloseTo(-1, 12);
      // his setTarget writes the target with three decimals: √44 → 6.633
      expect(r.rows.at(-1)?.[4]).toBeCloseTo(page<number>("rq(6.633)"), 9);
      // his readouts are live: before the train ends the sequence is still being sent
      expect(rxRead(r, 100, "rxOutEnergy")).toBe("—");
      expect(rxRead(r, r.rows.length - 1, "rxOutEnergy")).toBe("99.67%");
    });

    it("transmit → recover shows his rx.rows up to the playhead; the incoming field is his drive(t)", () => {
      const d = def(id("transmit-recover"));
      for (const q of [
        { echoDemo: 1 },
        { send: 1, message: 5, rxTarget: 6.633 },
        { echoDemo: 1, message: 31, rxLoss: 0.1 },
      ] as Record<string, number>[]) {
        const p = params(d, q);
        const r = rxRun(get, path, p);
        const msg = bits(p.message);
        for (const t of [0.9, 1.25, 2.7, 3.49, 5.1, 7.6]) {
          const s = d.series(get, p, t);
          const { i, row } = rxAt(r, p, t);
          const a = xy(s[0]);
          const b = xy(s[1]);
          expect(a.x.length).toBe(i + 1);
          expect(a.y).toEqual(r.rows.slice(0, i + 1).map((x) => x[1]));
          expect(b.y).toEqual(r.rows.slice(0, i + 1).map((x) => x[2]));
          const drive = page<number>(
            `(()=>{const k=rx.tx;rx.tx={bits:${JSON.stringify(msg)},start:.5,end:.5+${msg.length}*RSLOT};const v=drive(${row[0]});rx.tx=k;return v})()`,
          );
          if ((row[0] as number) < 3.5) expect(a.y.at(-1)).toBe(drive);
          else expect(a.y.at(-1)).toBe(0);
          expect(s.some((x) => x.label === "TX off")).toBe((row[0] as number) >= 3.5);
        }
      }
    });

    it("memory modes are his rx.a at that moment of a direct run of his functions (three moments)", () => {
      const stops = [101, 301, 601];
      const directA: Record<string, number[]> = JSON.parse(
        page<string>(
          `(()=>{const hasProc=typeof processorInitial==='function',keep=[p,state,rx,current,playing,hasProc?proc:null],out={};playing=false;
for(const[k,v]of Object.entries(defaults))$(k).value=v;$('tau').value=.12;$('ginf').value=0;$('rxLoss').value=0;liveChange();state=initial();rx=receiverInitial();if(hasProc)proc=processorInitial();
rx.tx={bits:'10110',start:.5,end:.5+5*RSLOT};let sw=false;
while(state.t<7.7){const t=state.t,b=state.b,m=b+(p.ginf-b)*(-Math.expm1(-DT/(2*p.tau)));stepState(state,p,DT);rxStep(t,b,m,state.b,DT);if(!sw&&rx.off!==null){sw=true;setTarget(Math.sqrt(44))}
if(${JSON.stringify(stops)}.includes(rx.rows.length)&&!out[rx.rows.length])out[rx.rows.length]=Array.from(rx.a)}
[p,state,rx,current,playing]=keep;if(hasProc)proc=keep[5];return JSON.stringify(out)})()`,
        ),
      );
      const d = def(id("memory-modes"));
      const p = { ...defaultParams(d), echoDemo: 1 };
      for (const n of stops) {
        const a = directA[n] as number[];
        expect(a.length).toBe(642);
        let peak = 0.01;
        for (let j = 0; j < 321; j++)
          peak = Math.max(peak, Math.hypot(a[2 * j] as number, a[2 * j + 1] as number));
        // row n − 1 (rows start at DT): rxAt picks it for t in [(n − 1)·0.01, n·0.01)
        const s = xy(d.series(get, p, (n - 1) * 0.01 + 0.002).at(-1));
        expect(s.x.length).toBe(162);
        for (let j = 0; j < 81; j++) {
          expect([s.x[2 * j], s.y[2 * j]]).toEqual([0, 0]);
          expect(s.x[2 * j + 1]).toBe((a[8 * j] as number) / peak);
          expect(s.y[2 * j + 1]).toBe((a[8 * j + 1] as number) / peak);
        }
        expect(s.label).toContain(`Plot amplitude scale ${peak.toFixed(3)} · 81 of 321 shown`);
      }
      expect(xy(d.series(get, p, 7.6).at(-1)).label).toContain("negative detuning rate");
      expect(xy(d.series(get, p, 1).at(-1)).label).toContain("positive detuning rate");
    });
  });

describe("the two receiver pages run the same receiver", () => {
  it("rx.rows are identical on both pages", () => {
    const p = { ...defaultParams(def("receiver-echo-transmit-recover")), echoDemo: 1 };
    const a = rxRun(get, `${RC}/continuous_receiver_echo.html`, p);
    const b = rxRun(get, `${RC}/continuous_receiver_processor.html`, p);
    expect(a.rows).toEqual(b.rows);
    expect(a.modes).toEqual(b.modes);
    expect(a.procRows).toEqual([]);
  });
});

describe("continuous_receiver_processor.html: the processor", () => {
  const cases = JSON.parse(readRepoFile(`${RC}/receiver_processor_test_results.json`)).cases;
  const path = `${RC}/continuous_receiver_processor.html`;
  const d = () => def("receiver-processor-fidelity");
  const echo = () => ({ ...defaultParams(d()), echoDemo: 1 });
  const run = (q: Record<string, number> = {}) => rxRun(get, path, { ...echo(), ...q });
  const pc = (v: number, n: number) => `${(100 * v).toFixed(n)}%`;

  it("his own runCase(), taken from receiver_processor_browser_test.py and run on his page, gives the plotted rows", () => {
    const py = readRepoFile(`${RC}/receiver_processor_browser_test.py`);
    const src = /const (runCase=.*?);return \[runCase/s.exec(py)?.[1];
    if (!src) throw new Error("runCase not found in his test");
    const page = P("continuous_receiver_processor.html");
    const his = JSON.parse(
      page<string>(
        `(()=>{const keep=[p,state,rx,current,playing,proc];playing=false;const ${src};const res=runCase('10110');
const o={res,rows:rx.rows.map(r=>[r.t,r.input,r.outR,r.outI,r.q,r.phase,r.energy,r.incident,r.outgoing]),procRows:proc.rows.map(r=>[r.t,r.f,r.energy])};
[p,state,rx,current,playing,proc]=keep;return JSON.stringify(o)})()`,
      ),
    );
    const r = run();
    expect(r.rows).toEqual(his.rows);
    expect(r.procRows).toEqual(his.procRows);
    expect(his.res.finalF).toBeCloseTo(cases[0].finalF, 12);
    for (const t of [0.6, 2, 3.4, 3.6, 5, 7.69]) {
      const s = d().series(get, echo(), t);
      const i = rxAt(r, echo(), t).i;
      expect(xy(s[0]).y).toEqual(his.procRows.slice(0, i + 1).map((x: number[]) => 100 * (x[1] as number)));
      expect(xy(s[1]).y).toEqual(his.procRows.slice(0, i + 1).map((x: number[]) => 100 * (x[2] as number)));
      expect(xy(s[0]).label).toContain(`fidelity to identity ${rxRead(r, i, "procFidelity")}`);
      expect(xy(s[0]).x.at(-1)).toBe(his.procRows[i][0]);
      expect(s.some((x) => x.label === "transmitter shutdown")).toBe(his.procRows[i][0] >= 3.5);
    }
  });

  it("the default run is cases[0] of his receiver_processor_test_results.json, in his readouts", () => {
    const r = run();
    expect(bits(22)).toBe(cases[0].msg);
    expect(r.decoded).toBe(cases[0].decoded);
    expect(r.read.procFidelity).toBe(pc(cases[0].finalF, 4));
    expect(r.read.procFidelity).toBe("99.9926%");
    expect(r.read.procStateFidelity).toBe(pc(cases[0].stateF, 4));
    expect(r.read.procMin).toBe(pc(cases[0].minF, 2));
    expect(r.read.procResidual).toBe(pc(cases[0].residual, 5));
    expect(r.minF).toBeCloseTo(cases[0].minF, 14);
    expect(r.energy / r.inE).toBeCloseTo(cases[0].residual, 14);
    expect(r.procRows.at(-1)?.[1]).toBeCloseTo(cases[0].finalF, 6);
    const f = xy(at("receiver-processor-fidelity", 7.69, { echoDemo: 1 })[0]);
    expect(f.label).toContain(`fidelity to identity ${rxRead(r, rxAt(r, echo(), 7.69).i, "procFidelity")}`);
    expect(rxRead(r, r.rows.length - 1, "procFidelity")).toBe("99.9926%");
    expect(Math.min(...f.y) / 100).toBeCloseTo(cases[0].minF, 2);
  });

  it("his control cases through his controls: disconnected input (1), loss (4), drift (5)", () => {
    expect(cases[1].mode).toBe("input");
    expect(run({ processorMode: 1 }).read.procFidelity).toBe(pc(cases[1].finalF, 4));
    expect(run({ processorMode: 1 }).read.procStateFidelity).toBe(pc(cases[1].stateF, 4));
    expect(cases[5].drift).toBe(0.1);
    expect(run({ procDrift: 0.1 }).read.procFidelity).toBe(pc(cases[5].finalF, 4));
    expect(cases[4].loss).toBe(0.1);
    expect(run({ rxLoss: 0.1 }).read.procFidelity).toBe(pc(cases[4].finalF, 4));
    expect(run({ rxLoss: 0.1 }).read.procResidual).toBe(pc(cases[4].residual, 5));
    // uncoupled processor: procStep returns at once, fidelity stays 1
    expect(run({ processorMode: 2 }).procRows.every((q) => q[1] === 1)).toBe(true);
  });
});

describe("nested_component_wave_lab_live_orbit.html", () => {
  const page = P("nested_component_wave_lab_live_orbit.html");
  const pd = (q: Record<string, number> = {}) => params(def("wave-lab-orbit-calculator"), q);

  it("delays are his liveCalc at the inventory's values, and the readouts are his delayFormat of them", () => {
    const want = [
      {
        level: 1,
        n: "1",
        central: 1.34151e-17,
        grav: 6.061356e-18,
        motion: 1.283777e-14,
        total: 1.284383e-14,
      },
      { level: 2, n: "8", central: 1.417439e-17, total: 1.442766e-13, orbit: "144.28 fs/h" },
      {
        level: 3,
        n: "48",
        central: 4.031574e-17,
        total: 1.187967e-12,
        orbit: "1.1880 ps/h",
        center: "40.316 as/h",
      },
    ];
    for (const w of want) {
      const f = waveFrame(get, pd({ level: w.level }), 0, "orbit");
      expect(f.read.chamberCount).toBe(w.n);
      expect(f.solids.length).toBe(10 * Number(w.n));
      expect(f.calc.total / w.total).toBeCloseTo(1, 6);
      expect(f.calc.central / w.central).toBeCloseTo(1, 6);
      if (w.grav) expect(f.calc.grav / w.grav).toBeCloseTo(1, 6);
      if (w.motion) expect(f.calc.motion / w.motion).toBeCloseTo(1, 6);
      if (w.orbit) expect(f.read.liveTotal).toBe(w.orbit);
      if (w.center) expect(f.read.centerRead).toBe(w.center);
    }
    expect(waveFrame(get, pd(), 0, "orbit").calc.speed).toBeCloseTo(0.8006251, 7);
    expect(waveFrame(get, pd({ level: 3 }), 0, "orbit").calc.speed).toBeCloseTo(7.701611, 6);
    expect(waveFrame(get, pd(), 0, "orbit").calc.mean / 1.211165e-14).toBeCloseTo(1, 6);
  });

  it("both plots, at six (level, time, slider) samples: bodies = chamberState, probe = orbitState, labels = his readouts", () => {
    const samples: [Record<string, number>, number][] = [
      [{}, 0],
      [{}, 1.7],
      [{ level: 2 }, 0.4],
      [{ level: 3, pattern: 1 }, 3.3],
      [{ level: 2, orbitHz: 1.5, chamberMass: 505000 }, 6],
      [{ level: 3, orbitHz: 0.2 }, 11.9],
    ];
    for (const [q, t] of samples) {
      const p = pd(q);
      const play = t / p.speed;
      const f = waveFrame(get, p, t, "orbit");
      // direct calls of his functions with the inputs the frame left set
      const d = JSON.parse(
        page<string>(
          `(()=>{const t0=t,f0=focusMode;focusMode='orbit';t=${t};const L=${p.level},pat=${JSON.stringify(["fixed", "sync", "alternating", "traveling"][p.pattern])},ch=chamberInstances(L),first=chamberState(t,ch[0].s,pat,true,true,ch[0].psi).out.map(o=>add(o.p,ch[0].c)),k=ch.length-1,last=chamberState(t+k*.017,ch[k].s,pat,true,true,ch[k].psi).out.map(o=>add(o.p,ch[k].c)),O=orbitState(L,t),fit=fitRadius(L,'all');t=t0;focusMode=f0;return JSON.stringify({first,last,O,n:ch.length,fit})})()`,
        ),
      );
      expect(f.fit).toBe(d.fit);
      expect(f.probe).toEqual(d.O.p);
      expect(f.calc.speed).toBe(Math.hypot(...(d.O.v as number[])));
      expect(f.calc.motion).toBe(page(`3600*srDeficit(${f.calc.speed})`));
      for (const [key, id] of [
        ["total", "liveTotal"],
        ["grav", "liveGravity"],
        ["motion", "liveMotion"],
        ["mean", "liveMeanMotion"],
        ["central", "centerRead"],
      ] as const)
        expect(f.read[id], id).toBe(page(`delayFormat(${f.calc[key]})`));
      expect(f.read.liveDifference).toBe(page(`delayFormat(${f.calc.total}-${f.calc.central})`));
      expect(f.calc.total).toBe(f.calc.grav + f.calc.motion);
      expect(f.solids.slice(0, 10).map((o) => o.slice(1))).toEqual(d.first);
      expect(f.solids.slice(-10).map((o) => o.slice(1))).toEqual(d.last);

      const orbit = def("wave-lab-orbit-calculator").series(get, p, play);
      const g = xy(orbit[0]);
      expect(g.x.length).toBe(6 * d.n);
      expect(g.x[0] as number).toBeCloseTo(d.first[0][0], 12);
      expect(g.z[1] as number).toBeCloseTo(d.first[1][2], 12);
      const probe = xy(orbit.at(-1));
      expect(probe.x[0] as number).toBeCloseTo(d.O.p[0], 9);
      expect(probe.y[0] as number).toBeCloseTo(d.O.p[1], 9);
      for (const k of [
        "liveRadius",
        "liveSpeed",
        "liveGravity",
        "liveMotion",
        "liveTotal",
        "liveMeanMotion",
      ] as const)
        expect(probe.label).toContain(f.read[k]);

      // the level/pattern plot uses his default orbit inputs
      const centre = def("wave-lab-network").series(
        get,
        { level: p.level, pattern: p.pattern, speed: p.speed },
        play,
      );
      const c0 = waveFrame(get, { level: p.level, pattern: p.pattern }, t, "center");
      expect(xy(centre[0]).x.length).toBe(6 * d.n);
      expect(xy(centre[0]).x[0] as number).toBeCloseTo(d.first[0][0], 12);
      expect(xy(centre[0]).label).toContain(`his fit radius ${c0.fit.toFixed(2)} m`);
      expect(xy(centre[2]).x.length).toBe(d.n);
      expect(xy(centre.at(-1)).label).toContain(`center ${c0.read.centerRead}, orbit ${c0.read.orbitRead}`);
      expect([xy(centre.at(-1)).x, xy(centre.at(-1)).y, xy(centre.at(-1)).z]).toEqual([[0], [0], [0]]);
    }
    expect(page<number[]>("orbitState(1,0).p")[0]).toBe(2.4);
  });

  it("trails are his chamberState over the last 0.12 s, sampled at 4×/2×/2× his steps; shells are his circle3", () => {
    const d = def("wave-lab-network");
    for (const [level, t, n] of [
      [1, 0.9, 104],
      [2, 4.2, 52],
      [3, 7.7, 24],
    ] as const) {
      const p: Record<string, number> = { ...defaultParams(d), level };
      const speed = Number(p.speed);
      const s = d.series(get, p, t / speed);
      const tr = xy(s.find((q) => q.label.startsWith("Gravity sphere trails")));
      expect(tr.x.length).toBe((n + 2) * 6 * (level === 1 ? 1 : level === 2 ? 8 : 48));
      expect(Number.isNaN(tr.x[n + 1])).toBe(true);
      const T = ((t / speed) * speed) % 20;
      for (const [k, j] of [
        [0, 0],
        [1, 13],
        [2, n],
      ] as const) {
        const want = page<number[]>(
          `(()=>{const t0=t;t=${T};const ch=chamberInstances(${level})[0],q=add(chamberState(t-.12*(1-${j}/${n}),ch.s,'traveling',true,true,ch.psi).out[${k}].p,ch.c);t=t0;return q})()`,
        );
        const i = k * (n + 2) + j;
        expect([tr.x[i], tr.y[i], tr.z?.[i]]).toEqual(want);
      }
      const sh = xy(s.find((q) => q.label === "Chamber shells"));
      const w = page<number[]>(
        `(()=>{const t0=t;t=${T};const ch=chamberInstances(${level})[0],q=circle3(.4+a,X,Y,ch.s,p=>add(p,ch.c))[10];t=t0;return q})()`,
      );
      expect([sh.x[10], sh.y[10], sh.z?.[10]]).toEqual(w);
    }
  });
});

describe("single_chamber_3d_fixed.html", () => {
  const page = P("single_chamber_3d_fixed.html");
  it("the ten bodies, axes and trails are chamberState(t).out, at six (time, slider) samples", () => {
    const d = def("single-rotating-chamber");
    const f0 = singleFrame(get, defaultParams(d), 0);
    expect(f0.out.map((o) => o.id)).toEqual([
      "G1−",
      "G1+",
      "G2−",
      "G2+",
      "G3−",
      "G3+",
      "C",
      "E1",
      "E2",
      "E3",
    ]);
    expect(f0.out[0]?.p[0]).toBeCloseTo(-0.4, 12);
    expect(f0.out[0]?.r).toBeCloseTo(0.0611506, 7);
    expect(f0.out[0]?.m).toBeCloseTo(6.666667, 6);
    expect(f0.out[0]?.spin).toBe(-100);
    const samples: [Record<string, number>, number, string][] = [
      [{}, 0, "1,'traveling',true,true,0"],
      [{}, 1.7, "1,'traveling',true,true,0"],
      [{}, 55, "1,'traveling',true,true,0"],
      [{ pattern: 1, phase: 90 }, 12, "1,'alternating',true,true,Math.PI/2"],
      [{ scale: 5, pattern: 3, global: 0, extra: 0 }, 30, "5,'fixed',false,false,0"],
      [{ scale: 5, pattern: 2, extra: 0 }, 7, "5,'sync',false,true,0"],
    ];
    // his page loads paused at t = 0: every frame is t = 0 until Play
    expect(xy(d.series(get, defaultParams(d), 9)[0])).toEqual(xy(d.series(get, defaultParams(d), 0)[0]));
    const still = d.series(get, params(d, { time: 4.2 }), 9);
    const his42 = JSON.parse(page<string>("JSON.stringify(chamberState(4.2,1,'traveling',true,true,0).out)"));
    expect(xy(still[0]).x[0]).toBeCloseTo(his42[0].p[0], 12);
    for (const [q0, t, args] of samples) {
      const q = { ...q0, play: 1 };
      const p = params(d, q);
      const s = d.series(get, p, t);
      const scale = p.scale;
      const his = JSON.parse(page<string>(`JSON.stringify(chamberState(${t * p.speed},${args}).out)`));
      const g = xy(s[0]);
      const c = xy(s[1]);
      const e = xy(s[2]);
      for (let i = 0; i < 6; i++)
        [g.x[i], g.y[i], g.z[i]].forEach((v, k) => {
          expect((v as number) * scale).toBeCloseTo(his[i].p[k], 12);
        });
      expect([c.x, c.y, c.z]).toEqual([[0], [0], [0]]);
      for (let i = 0; i < 3; i++)
        [e.x[i], e.y[i], e.z[i]].forEach((v, k) => {
          expect((v as number) * scale).toBeCloseTo(his[7 + i].p[k], 12);
        });
      const axes = s.find((x) => x.kind === "vectors");
      if (axes?.kind !== "vectors") throw new Error("no axes");
      for (let i = 0; i < 10; i++) {
        const n = Math.hypot(
          axes.dirs[3 * i] as number,
          axes.dirs[3 * i + 1] as number,
          axes.dirs[3 * i + 2] as number,
        );
        for (let k = 0; k < 3; k++) expect((axes.dirs[3 * i + k] as number) / n).toBeCloseTo(his[i].n[k], 5);
      }
      expect(axes.label).toContain(scale === 5 ? "5,050 kg" : "40.4 kg");
      // a trail ends at the body and starts 0.12·s earlier
      const tr = xy(s.find((x) => x.label === "G1− trail"));
      expect(tr.x.length).toBe(56);
      expect((tr.x.at(-1) as number) * scale).toBeCloseTo(his[0].p[0], 12);
      const start = JSON.parse(
        page<string>(`JSON.stringify(chamberState(${t * p.speed}-.12*${scale},${args}).out[0].p)`),
      );
      expect((tr.x[0] as number) * scale).toBeCloseTo(start[0], 12);
      expect(s.filter((x) => x.label.endsWith("trail")).length).toBe(9);
    }
    expect(
      JSON.parse(page<string>("JSON.stringify(chamberState(0,5,'fixed',false,false,0).out[0].p)"))[0],
    ).toBeCloseTo(-1.75, 12);
  });
});

const c0Label = (s: Series[]) => xy(s[0]).label;
describe("multi_chamber_orbital_atlas.html", () => {
  const page = P("multi_chamber_orbital_atlas.html");
  const d = () => def("orbital-atlas");
  const pd = (q: Record<string, number> = {}) => params(d(), q);

  it("opens on his first system, the single chamber", () => {
    expect(defaultParams(d()).family).toBe(0);
    const s = at("orbital-atlas");
    expect(xy(s[0]).label).toContain("Single chamber: 1 chamber, 10 solid sources, total mass 40.4 kg");
    expect(xy(s[1]).x.length).toBe(6);
  });

  it("centres are orbitalGeometry(...).C and bodies are viewerBodies(...), at the inventory's values", () => {
    const f = atlasFrame(get, pd({ family: 4 }), 0.1);
    expect(f.title).toBe("Circular binary");
    expect(f.parameters).toBe("6 m radius per chamber; 2 Hz.");
    expect(f.C).toEqual(JSON.parse(page<string>("JSON.stringify(orbitalGeometry('binary',0.1,1,0).C)")));
    expect(f.C[0]?.[0]).toBeCloseTo(1.8541, 4);
    expect(f.C[0]?.[1]).toBeCloseTo(5.7063, 4);
    expect(f.C[1]?.[0]).toBeCloseTo(-1.8541, 4);
    const b0 = JSON.parse(page<string>("JSON.stringify(viewerBodies('binary',0)[0][0])"));
    expect(b0.p[0]).toBeCloseTo(4, 12);
    expect(b0.r).toBeCloseTo(0.30575, 5);
    expect(b0.spin).toBe(-20);
    const f0 = atlasFrame(get, pd({ family: 4 }), 0);
    expect(f0.bodies.length).toBe(20);
    expect(f0.bodies[0]?.slice(1)).toEqual(b0.p);
    expect(f0.mass).toBe("10,100 kg");
  });

  it("the plot at eight (family, time, slider) samples equals direct calls", () => {
    const samples: [Record<string, number>, number, string][] = [
      [{ family: 4 }, 1.7, "'binary',T,1,0"],
      [{ family: 4 }, 33, "'binary',T,1,0"],
      [{ family: 5 }, 12, "'ecc',T,1,0"],
      [{ family: 6, orbit: 2 }, 2, "'triangle',T,1,2"],
      [{ family: 8, orbit: 1 }, 77, "'hier',T,1,1"],
      [{ family: 20 }, 9, "'eight',T,1,0"],
      [{ family: 21, pattern: 2, phase: 2 }, 41, "'hybrid',T,1,0"],
      [{ family: 0, scale: 5 }, 5, "'single',T,5,0"],
    ];
    for (const [q0, t, args] of samples) {
      const q = { ...q0, play: 1 };
      const p = pd(q);
      const T = t * p.speed;
      const s = d().series(get, p, t);
      const key = (ATLAS[p.family] as [string, string])[0];
      // his exported functions, called directly (viewerBodies reads the controls the frame set)
      const his = JSON.parse(
        page<string>(
          `(()=>{const T=${T},g=orbitalGeometry(${args}),old=orbitalGeometry(${args.replace("T,", "T-1,")});return JSON.stringify({C:g.C,old:old.C,bodies:viewerBodies(${JSON.stringify(key)},T).flat().map(o=>[o.type,...o.p]),extent})})()`,
        ),
      );
      const E = 1;
      expect(c0Label(s)).toContain(`his view extent ${his.extent.toFixed(2)} m`);
      const c = xy(s[0]);
      his.C.forEach((q3: number[], i: number) => {
        expect((c.x[i] as number) * E).toBeCloseTo(q3[0] as number, 10);
        expect((c.y[i] as number) * E).toBeCloseTo(q3[1] as number, 10);
        expect((c.z[i] as number) * E).toBeCloseTo(q3[2] as number, 10);
      });
      const grav = his.bodies.filter((b: [string]) => b[0] === "gravity");
      const g = xy(s[1]);
      expect(g.x.length).toBe(grav.length);
      for (const i of [0, grav.length - 1]) {
        expect((g.x[i] as number) * E).toBeCloseTo(grav[i][1], 10);
        expect((g.z[i] as number) * E).toBeCloseTo(grav[i][3], 10);
      }
      const paths = s.filter((x) => x.label.includes("center path"));
      expect(paths.length).toBe(his.C.length === 1 ? 0 : his.C.length);
      if (paths.length) {
        const path = xy(paths[0]);
        expect(path.x.length).toBe(141);
        expect((path.x.at(-1) as number) * E).toBeCloseTo(his.C[0][0], 10);
        expect((path.x[0] as number) * E).toBeCloseTo(his.old[0][0], 10);
        expect((path.y[0] as number) * E).toBeCloseTo(his.old[0][1], 10);
      }
    }
    // readouts are his draw()'s: mass of the large single chamber
    expect(atlasFrame(get, pd({ family: 0, scale: 5 }), 0).mass).toBe("5,050 kg");
    expect(atlasFrame(get, pd({ family: 0, scale: 5 }), 0).sc).toEqual([5]);
  });

  it("all 22 families build, with his chamber counts", { timeout: 120_000 }, () => {
    const counts = [1, 2, 2, 3, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 5, 6, 8, 3, 11];
    ATLAS.forEach(([key, title], family) => {
      d().series(get, pd({ family }), 2.9);
      const t0 = performance.now();
      const s = d().series(get, pd({ family }), 3);
      const ms = performance.now() - t0;
      check(d(), s);
      const c = xy(s[0]);
      expect(c.x.length, key).toBe(counts[family]);
      expect(c.x.length).toBe(page(`orbitalGeometry(${JSON.stringify(key)},0,1,0).C.length`));
      expect(c.label).toContain(title);
      expect(xy(s[1]).x.length).toBe(6 * (counts[family] as number));
      if (key === "hybrid") console.log(`orbital-atlas hybrid frame: ${ms.toFixed(1)} ms`);
    });
    expect(page("figure.length")).toBe(1601);
  });
});

describe("nested_chamber_3d_viewer.html = nested_chamber_3d_grid.csv", () => {
  it("the five quantities are his dropdown buttons and the ten traces are the CSV columns × his factors", {
    timeout: 60_000,
  }, () => {
    const { data, labels } = plotly();
    expect(GAP_QUANTITIES.map((q) => q[0])).toEqual(labels);
    expect(data.length).toBe(10);
    const h = html("nested_chamber_3d_viewer.html");
    for (const [, name] of GAP_CONFIGS) expect(h).toContain(`"text":"${name}"`);
    for (const axis of ["Along centerline (m)", "Transverse (m)", "Height (m)"]) {
      expect(h).toContain(`"title":{"text":"${axis}"}`);
      expect(Object.values(def("chamber-gap-3d-fixed").axes).map((a) => a?.label)).toContain(axis);
    }
    const close = (a: number[], b: number[]) => {
      expect(a.length).toBe(b.length);
      a.forEach((v, i) => {
        expect(Math.abs(v - (b[i] as number))).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(v)));
      });
    };
    for (let q = 0; q < 5; q++)
      for (let c = 0; c < 2; c++) {
        const tr = gapTrace(get, q, c);
        const his = data[2 * q + c];
        expect(his.name).toBe(tr.label);
        expect(his.scene).toBe(c === 0 ? "scene" : "scene2");
        expect(tr.x.length).toBe(343);
        close(tr.x, f8(his.x));
        close(tr.y, f8(his.y));
        close(tr.z, f8(his.z));
        close(tr.value, f8(his.marker.color));
        close([tr.cmin, tr.cmax], [his.marker.cmin, his.marker.cmax]);
        // the plot draws exactly those points, split by value band
        const s = at(c === 0 ? "chamber-gap-3d-fixed" : "chamber-gap-3d-orbiting", 0, { quantity: q });
        const pts = s.flatMap((x) =>
          x.kind === "points" ? Array.from(x.x, (v, i) => `${v},${x.y[i]},${x.z?.[i]}`) : [],
        );
        expect(pts.length).toBe(343);
        expect([...pts].sort()).toEqual(tr.x.map((v, i) => `${v},${tr.y[i]},${tr.z[i]}`).sort());
        expect(s.every((x) => x.label.startsWith(tr.label))).toBe(true);
        const only = s[0];
        if (only?.kind !== "points") throw new Error("not points");
        expect(Array.from(only.c ?? [])).toEqual(tr.value);
        expect(only.cRange).toEqual([tr.cmin, tr.cmax]);
        expect(only.cRange?.[0]).toBeCloseTo(his.marker.cmin, 12);
        expect(only.cRange?.[1]).toBeCloseTo(his.marker.cmax, 12);
        expect(only.colormap).toBe("viridis");
        expect(his.marker.colorscale[0][1]).toBe("#440154");
      }
  });

  it("the rows are his CSV rows", () => {
    const rows = get<string>(`data:${GAP_CSV}`).trim().split(/\r?\n/);
    expect(rows.length).toBe(687);
    for (const n of [1, 200, 343, 344, 500, 686]) {
      const c = (rows[n] ?? "").split(",");
      const cfg = c[0] === "large_fixed" ? 0 : 1;
      const i = n - 1 - 343 * cfg;
      for (let q = 0; q < 5; q++) {
        const tr = gapTrace(get, q, cfg);
        const colIndex = (rows[0] ?? "")
          .split(",")
          .indexOf((GAP_QUANTITIES[q] as [string, string, number])[1]);
        expect(tr.x[i]).toBe(Number(c[1]));
        expect(tr.z[i]).toBe(Number(c[3]));
        expect(tr.value[i]).toBe(Number(c[colIndex]) * (GAP_QUANTITIES[q] as [string, string, number])[2]);
      }
    }
    // first CSV row: peak_gravity 2.2980585504210634e-24 -> ×1e24
    expect(gapTrace(get, 0, 0).value[0]).toBeCloseTo(2.29805855042106, 12);
  });
});
