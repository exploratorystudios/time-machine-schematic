// g4 (Time Stasis Chamber GIFs): every def builds finite series against his unmodified lab scripts,
// and its plotted values equal direct calls of his functions (plus the numbers his GIFs print).
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import type { PlotDef } from "../plot-def";
import { defaultParams, makeSpec } from "../plots";
import envelope from "./data/g4-stasis-envelope.json";
import { defs, GIF_FRAMES, gifClock, gifFrame, visuals } from "./g4";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const inv = g("calmChamber").inventory;
const all = g("calmChamber").create("calm-all");
const C: number = g("fieldLab").C;

/** The start of frame k of one of his GIFs, where the continuous clock is exactly k. */
const tOf = (durs: number[], k: number) => durs.slice(0, k).reduce((a, b) => a + b, 0);
const smooth = (u: number) => 3 * u * u - 2 * u * u * u;

const def = (id: string) => {
  const d = defs.find((x) => x.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, t = 0, params: Record<string, number> = {}) => {
  const d = def(id);
  return d.series(get, { ...defaultParams(d), ...params }, t);
};
function xy(s: Series | undefined) {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line/points series");
  return { x: Array.from(s.x), y: Array.from(s.y), label: s.label };
}

function check(d: PlotDef, series: Series[]) {
  expect(series.length).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${d.id} ${s.label}`).toBeGreaterThan(0);
      expect(s.x.length).toBe(s.y.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])])
        expect(Number.isFinite(v), `${d.id} ${s.label}`).toBe(true);
    } else if (s.kind === "heatmap" || s.kind === "surface") {
      const v = s.kind === "heatmap" ? s.v : s.z;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter((n) => Number.isFinite(n)).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "mesh") {
      for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
}

describe("g4 defs build finite series from his code", () => {
  for (const d of defs)
    it(d.id, { timeout: 60_000 }, () => {
      const spec = makeSpec(d, get);
      expect(spec.provenance).toBe("computed-from-austins-model");
      check(d, spec.series);
      if (d.animate) {
        const t0 = performance.now();
        const frame = d.series(get, defaultParams(d), 1.7);
        console.log(`${d.id}: ${(performance.now() - t0).toFixed(2)} ms/frame`);
        check(d, frame);
      }
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(
          ({ L: "focus" } as Record<string, string>)[p.id] ?? p.id,
        );
    });

  it("the only control is the shared Resolution: a GIF has no controls", () => {
    for (const d of defs) for (const p of d.params ?? []) expect(p.id, d.id).toBe("detail");
  });

  it("ids are unique and every visual points at real defs", async () => {
    const { plotDefById } = await import("../plots");
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    for (const v of visuals) {
      for (const id of v.plots) expect(plotDefById.has(id), `${v.id} -> ${id}`).toBe(true);
      expect(v.plots.length > 0).toBe(v.status === "live");
      if (v.status !== "live") expect(v.reason).toBeTruthy();
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      if (v.plots.length) {
        expect(v.live, v.id).toBeTruthy();
        expect(v.differences?.length, v.id).toBeGreaterThan(0);
      }
    }
  });
});

describe("g4 plotted values are his numbers", () => {
  const G: number = g("fieldLab").G;
  // the def's own step grid: play second → core density of the profile shown
  const BALL_LG = [-4, ...Array.from({ length: 24 }, (_, i) => -1.5 + ((6.23 + 1.5) * i) / 23)];
  const ballT = (k: number) => ((k + 0.5) * 8) / BALL_LG.length;

  it("radiation-ball-balance equals stasisFocus.create samples at each step's focus", {
    timeout: 60_000,
  }, () => {
    const F = g("stasisFocus");
    for (const k of [0, 7, 15, 24]) {
      const p = F.profile(10 ** (BALL_LG[k] ?? 0));
      const m = F.create({ focus: p.rc / p.edge }, C, G);
      const series = at("radiation-ball-balance", ballT(k));
      expect(series.length).toBe(1);
      const rate = xy(series[0]);
      expect(rate.x.length).toBe(161);
      m.samples.forEach((s: { r: number; rate: number }, i: number) => {
        expect(rate.x[i]).toBe(s.r / m.radius);
        expect(rate.y[i]).toBe(s.rate / m.edgeRate);
      });
      expect(rate.label).toContain(`Room clock vs. edge clock ÷ ${(m.edgeRate / m.mean).toFixed(1)}`);
      // "one over the fourth root of the focus. Exact."
      expect(m.edgeRate / m.mean).toBeCloseTo(m.focusRatio ** 0.25, 3);
    }
    expect(at("radiation-ball-balance", 0)[0]?.label).toContain(
      "Focus: room wall ÷ edge ×1 · Room clock vs. edge clock ÷ 1.0",
    );
    expect(at("radiation-ball-balance", ballT(24))[0]?.label).toContain("Focus: room wall ÷ edge ×10^8.0");
    // the GIF prints ×66,426 then ×10^5.0: whole numbers below 10⁵, powers from there
    for (const k of [13, 14, 15, 16]) {
      const p = F.profile(10 ** (BALL_LG[k] ?? 0));
      const f = F.create({ focus: p.rc / p.edge }, C, G).focusRatio;
      expect(at("radiation-ball-balance", ballT(k))[0]?.label).toContain(
        f < 1e5
          ? `÷ edge ×${Math.round(f).toLocaleString("en-US")} ·`
          : `÷ edge ×10^${Math.log10(f).toFixed(1)} ·`,
      );
    }
    // the GIF's printed frames, straight from his function
    const div = (focus: number) => {
      const m = F.create({ focus }, C, G);
      return m.edgeRate / m.mean;
    };
    expect(div(1e4)).toBeCloseTo(10.0, 2); // "At focus ×10,000 … one tenth of the edge rate"
    expect(div(25890).toFixed(1)).toBe("12.7"); // "×25,890 → ÷ 12.7"
    expect(div(31).toFixed(1)).toBe("2.4"); // "×31 → ÷ 2.4"
  });

  it("radiation-ball-wave-energy equals profile().rhos / edge", { timeout: 60_000 }, () => {
    const F = g("stasisFocus");
    for (const k of [0, 7, 15, 24]) {
      const p = F.profile(10 ** (BALL_LG[k] ?? 0));
      const e = xy(at("radiation-ball-wave-energy", ballT(k))[0]);
      expect(e.x[0]).toBe(p.rs[0]);
      expect(e.y[0]).toBe(p.rhos[0] / p.edge);
      expect(e.y[0]).toBeCloseTo(p.rc / p.edge, 6); // the focus: core ÷ edge
      for (const j of [1, 5, 50, 200]) {
        expect(e.x[j]).toBe(p.rs[40 * j]);
        expect(e.y[j]).toBe(p.rhos[40 * j] / p.edge);
      }
      expect(e.x.at(-1)).toBe(1);
      expect(e.y.at(-1)).toBe(1);
    }
    expect(at("radiation-ball-wave-energy", ballT(24))[0]?.label).toContain("×10^8.0");
  });

  it("three-sevenths-compactness equals 2·profile().mass and settles at 3/7", { timeout: 60_000 }, () => {
    const F = g("stasisFocus");
    const s = at("three-sevenths-compactness", 8.5);
    expect(s.length).toBe(4);
    const curve = xy(s[0]);
    expect(xy(at("three-sevenths-compactness", 0)[0]).x).toEqual([curve.x[0]]); // drawn behind the dot
    const lgs = [-4, ...Array.from({ length: 205 }, (_, i) => -2 + (10.2 * i) / 204)];
    expect(curve.x.length).toBe(lgs.length);
    for (const i of [0, 1, 40, 101, 160, 205]) {
      const p = F.profile(10 ** (lgs[i] ?? 0), 8e-3);
      expect(curve.x[i]).toBe(p.rc / p.edge);
      expect(curve.y[i]).toBe(2 * p.mass);
    }
    expect(curve.x[0]).toBeCloseTo(1, 2); // GIF starts at "×10^0.0 → 0.000"
    expect(curve.y[0]).toBeCloseTo(0, 2);
    expect(Math.max(...curve.y)).toBeCloseTo(0.493, 3); // page: "peaks at about 0.493"
    expect(Math.max(...curve.y)).toBeCloseTo(F.stableLimit().compactness, 3);
    expect(curve.y.at(-1)).toBeCloseTo(3 / 7, 3);
    const near = (lg: number) =>
      curve.y[
        curve.x.reduce(
          (b, v, k) => (Math.abs(Math.log10(v) - lg) < Math.abs(Math.log10(curve.x[b] ?? 1) - lg) ? k : b),
          0,
        )
      ];
    expect(near(5.3)).toBeCloseTo(0.43, 3); // GIF "×10^5.3 → 0.430"
    expect(near(8.7)).toBeCloseTo(0.429, 3); // GIF "×10^8.7 → 0.429"
    expect(s[1]).toMatchObject({ kind: "hline", label: "3/7", y: 3 / 7 });
    expect(s[2]).toMatchObject({ kind: "hline", label: "1 = black hole", y: 1 });
    // the dot rides the curve
    for (const t of [0, 2.9, 5.5, 8.4]) {
      const f = at("three-sevenths-compactness", t);
      const dot = xy(f[3]);
      const i = curve.x.indexOf(dot.x[0] ?? -1);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(xy(f[0]).x).toEqual(curve.x.slice(0, i + 1));
      expect(dot.y[0]).toBe(curve.y[i]);
      expect(dot.label).toBe(
        `Focus ×10^${Math.log10(curve.x[i] ?? 1).toFixed(1)} · Compactness ${(curve.y[i] ?? 0).toFixed(3)}`,
      );
    }
    expect(xy(at("three-sevenths-compactness", 0)[3]).label).toBe("Focus ×10^0.0 · Compactness 0.001");
  });

  it("load-bearing-crystal-to-scale carries his stasis_envelope2.run output", () => {
    const s = at("load-bearing-crystal-to-scale").map((v) => xy(v));
    expect(s.length).toBe(2);
    const [w, b] = envelope.map((e) => e.result);
    expect(envelope.map((e) => e.args)).toEqual([
      [1.0, 0, 0, 0.088, 0.0086],
      [0.8, -0.9, 0.9, 0.088, 0.0086],
    ]);
    const R = [((w?.Ro ?? 0) * inv.room_radius) / 1e3, ((b?.Ro ?? 0) * inv.room_radius) / 1e3];
    for (const [k, r] of R.entries()) {
      expect(s[k]?.x[0]).toBe(r); // angle 0
      expect(s[k]?.y[45]).toBeCloseTo(r, 12); // a quarter turn
      for (const i of [0, 17, 90, 133])
        expect(Math.hypot(s[k]?.x[i] ?? 0, s[k]?.y[i] ?? 0)).toBeCloseTo(r, 12);
    }
    // ground-truth.md:263-269: 15.3 km / 2.52 Suns, 0.80 km / 0.168 Suns
    expect(R[0]).toBeCloseTo(15.27, 2);
    expect(R[1]).toBeCloseTo(0.8, 2);
    // the GIF's own readouts
    expect(s[0]?.label).toBe("Waves alone: 31 km across · 2.5 Suns");
    expect(s[1]?.label).toBe(
      "80% waves + 20% load-bearing crystal: 1.6 km across · 0.17 Suns, about 19× smaller, 15× lighter · Crystal stress: 90% of relativity’s limit · Price: with the waves off, the room still runs 0.55 s/s",
    );
    expect(inv.off_clock).toBeCloseTo(0.55, 2);
  });

  it("stasis-core-flat-clock equals rateAt and is one value across the room", () => {
    const [full, room, waves] = at("stasis-core-flat-clock").map(xy);
    expect(full?.x.length).toBe(201);
    expect(full?.x[0]).toBe(0);
    expect(full?.x.at(-1)).toBe(inv.room_radius); // the GIF shows the room only
    full?.x.forEach((r, i) => {
      expect(full.y[i]).toBe(all.rateAt(r, 1));
    });
    expect(full?.y[0]).toBeCloseTo(0.0086, 4); // GIF "Clock, chamber full 0.0086 s/s"
    expect(full?.label).toBe("Clock, chamber full 0.0086 s/s");
    for (const v of full?.y ?? []) expect(Math.abs(v / (full?.y[0] ?? 1) - 1)).toBeLessThan(1e-14);
    expect(room?.x).toEqual([inv.room_radius, inv.room_radius]);
    expect(room?.label).toBe("the room wall · Radius 5 m"); // GIF "Radius 5 m"
    expect(waves?.x).toEqual([inv.waves_start, inv.waves_start]);
    expect(waves?.label).toBe("stored waves beyond it");
    expect(room?.y).toEqual([0, 1]);
  });

  it("room-wall-shielding-budget draws the inventory's two ends and ~50 layers", () => {
    const [target, layers, face, floor] = at("room-wall-shielding-budget").map(xy);
    expect(target?.x).toEqual([inv.wall_inner, inv.waves_start]);
    expect(target?.y[1]).toBe(inv.face_swing);
    expect(target?.y[0]).toBe(inv.face_swing * Math.exp(-inv.block_efolds));
    expect((target?.y[0] ?? 0) / 1e-16).toBeCloseTo(1, 9); // "target ≈ 10⁻¹⁶"
    expect(target?.label).toBe("wave swing, log scale: 25 e-folds · A 2.3 m reflector");
    expect(face?.x[0]).toBe(inv.waves_start);
    expect(face?.y[0]).toBe(inv.face_swing);
    expect(face?.label).toBe("stored waves, 3.28 GHz here · swing 9.4 × 10⁻⁶");
    expect(floor?.x[0]).toBe(inv.wall_inner);
    expect(floor?.y[0]).toBe(target?.y[0]);
    expect(floor?.label).toBe("target ≈ 10⁻¹⁶");
    expect(layers?.x.length).toBe(50); // "~50 layers"
    const cell = C / (inv.face_GHz * 1e9) / 2;
    for (const k of [0, 1, 20, 49]) expect(layers?.x[k]).toBe(inv.waves_start - k * cell);
    expect(cell * 100).toBeCloseTo(4.57, 2); // "Inner cells span 4.57 cm"
    expect(Math.min(...(layers?.x ?? []))).toBeGreaterThanOrEqual(inv.wall_inner);
    expect(layers?.label).toBe(
      "room wall · ~50 layers · 320,000 chambers face the waves · Modeled wall mass: 522 Earths",
    );
  });

  it("local-wave-frequency equals far_MHz / rateAt: 50 MHz at the outer wall, 3.28 GHz at the face", () => {
    const s = at("local-wave-frequency");
    const curve = xy(s[0]);
    expect(curve.x[0]).toBe(inv.waves_start);
    expect(curve.x.at(-1)).toBe(inv.outer_radius);
    curve.x.forEach((r, i) => {
      expect(curve.y[i]).toBe(inv.far_MHz / all.rateAt(r, 1));
    });
    expect(curve.y.at(-1)).toBeCloseTo(50.0, 0);
    // at the face his grid interpolation reads 3.25 GHz; the wall's own 3.28 GHz is inventory.face_GHz
    expect(curve.y[0]).toBeCloseTo(3245.9, 0);
    expect(inv.far_MHz / inv.room_clock / 1e3).toBeCloseTo(inv.face_GHz, 6);
    // all 67 readouts of the GIF, frame by frame
    const gif =
      "50 50 51 51 52 53 55 57 59 61 64 67 71 75 80 85 91 98 105 114 123 133 144 157 170 185 202 220 241 264 291 321 354 389 427 465 505 548 595 649 711 785 871 967 1.07 1.16 1.24 1.32 1.39 1.46 1.53 1.60 1.69 1.78 1.88 2.00 2.14 2.29 2.45 2.62 2.79 2.94 3.06 3.16 3.21 3.24 3.25"
        .split(" ")
        .map((v) => (v.includes(".") ? `${v} GHz` : `${v} MHz`));
    expect(gif.length).toBe(GIF_FRAMES.walls.length);
    gif.forEach((label, k) => {
      const dot = xy(at("local-wave-frequency", tOf(GIF_FRAMES.walls, k))[1]);
      expect(dot.x[0]).toBe(inv.outer_radius * (inv.waves_start / inv.outer_radius) ** smooth(k / 66));
      expect(dot.y[0]).toBe(inv.far_MHz / all.rateAt(dot.x[0], 1));
      expect(dot.label, `frame ${k}`).toBe(label);
    });
    const [room, outer] = [xy(s[2]), xy(s[3])];
    expect(room.x).toEqual([inv.waves_start, inv.waves_start]);
    expect(outer.x).toEqual([inv.outer_radius, inv.outer_radius]);
    expect(room.y).toEqual([inv.outer_MHz, inv.face_GHz * 1e3]);
    expect(room.label).toBe(
      "room wall · 3.28 GHz · 320,000 units on the inner face · Modeled room wall: 2.3 m thick. Inner cells span 4.57 cm; outer cells span 3 m.",
    );
    expect(outer.label).toBe("outer wall · 50 MHz · 1.5 million units, 3 m across");
  });

  it("graded-crystal-cell-size reproduces the GIF's curve and readouts", () => {
    const mhz = (r: number) => inv.far_MHz / all.rateAt(r, 1);
    expect(def("graded-crystal-cell-size").axes.x.reverse).toBe(true); // outer wall left, room face right
    const curve = xy(at("graded-crystal-cell-size")[0]);
    curve.x.forEach((r, i) => {
      expect(curve.y[i]).toBe(mhz(r));
    });
    // GIF frame 1
    expect(xy(at("graded-crystal-cell-size", 0)[2]).label).toBe(
      "1042.58 m from center · 49.9 MHz locally · 300.10 cm per cell · 28.17 MHz far away",
    );
    // GIF: "275.81 m · 149.6 MHz · 100.21 cm", "72.96 m · 448.5 MHz · 33.42 cm"
    for (const [k, r, f, cell] of [
      [1, 954.13, 53.8, 278.8],
      [15, 275.81, 149.6, 100.21],
      [27, 95.19, 361.4, (C / 361.4e6 / 2) * 100],
      [30, 72.96, 448.5, 33.42],
      [45, 19.3, 1334.2, 11.24],
      [55, 7.95, 2903.0, (C / 2903.0e6 / 2) * 100],
      [56, 7.28, 3245.9, (C / 3245.9e6 / 2) * 100],
    ] as const) {
      const s = at("graded-crystal-cell-size", tOf(GIF_FRAMES.graded, k));
      const dot = xy(s[2]);
      expect(dot.x[0]).toBe(inv.outer_radius * (inv.waves_start / inv.outer_radius) ** (k / 56));
      expect(dot.x[0]).toBeCloseTo(r, 2);
      expect(dot.y[0]).toBe(mhz(dot.x[0] ?? 0));
      expect(dot.y[0]).toBeCloseTo(f, 1);
      expect((C / ((dot.y[0] ?? 0) * 1e6) / 2) * 100).toBeCloseTo(cell, 1);
      expect(dot.label).toMatch(
        new RegExp(
          `^${r.toFixed(2)} m from center · ${f.toFixed(1)} MHz locally · [0-9.]+ cm per cell · 28.17 MHz far away$`,
        ),
      );
      if (k < 50) expect(dot.label).toContain(`${cell.toFixed(2)} cm per cell`);
      const stem = xy(s[1]);
      expect(stem.x).toEqual([dot.x[0], dot.x[0]]);
      expect(stem.y).toEqual([mhz(inv.outer_radius), dot.y[0]]);
    }
  });

  it("outer-wall-units are half a 50 MHz wavelength apart", () => {
    const [units] = at("outer-wall-units").map(xy);
    const gap = C / (inv.outer_MHz * 1e6) / 2;
    expect(units?.x).toEqual([0, 0, 0, 0, 0, 0, 0]);
    for (const k of [0, 1, 3, 6]) expect(units?.y[k]).toBe((k - 3) * gap);
    expect(gap).toBeCloseTo(2.998, 3); // "Wall units 3 m apart"
    expect(units?.label).toBe(
      "Wall units 3 m apart · 1.5 million Time Chambers on the outer boundary, at 50 MHz",
    );
    expect(inv.outer_chambers).toBeCloseTo(1519803, 0);
  });

  it("stored-waves-clock-profile equals rateAt at the GIF's 51 fills", () => {
    const rs = (g("calmChamberData").radii as number[]).filter((r) => r >= 0.5 && r <= 3000);
    const room = [
      0.5517, 0.5503, 0.5463, 0.5396, 0.5305, 0.519, 0.5052, 0.4896, 0.4729, 0.4544, 0.4345, 0.4143, 0.3927,
      0.3711, 0.3489, 0.3268, 0.3046, 0.2829, 0.2612, 0.2406, 0.2201, 0.2011, 0.1825, 0.165, 0.1487, 0.133,
      0.1191, 0.1058, 0.0937, 0.0828, 0.0726, 0.0639, 0.0557, 0.0487, 0.0424, 0.0369, 0.0321, 0.028, 0.0243,
      0.0214, 0.0186, 0.0165, 0.0147, 0.013, 0.0118, 0.0109, 0.0101, 0.0094, 0.009, 0.0087, 0.0086,
    ];
    const earths = [0, 9416, 29765, 49204, 56163]; // frames 0, 13, 26, 39, 50
    expect(room.length).toBe(GIF_FRAMES.stored.length);
    room.forEach((rate, k) => {
      const fill = smooth(k / 50);
      const s = at("stored-waves-clock-profile", tOf(GIF_FRAMES.stored, k));
      expect(s[0]?.label, `frame ${k}`).toContain(`Room clock ${rate.toFixed(4)} s/s`);
      if (k % 13 === 0 || k === 50) {
        const now = xy(s[0]);
        expect(now.x).toEqual(rs);
        rs.forEach((r, i) => {
          expect(now.y[i]).toBe(all.rateAt(r, fill));
          expect(xy(s[1]).y[i]).toBe(all.rateAt(r, 0));
        });
        const n = Number(/Waves stored ([\d,]+) Earths/.exec(s[0]?.label ?? "")?.[1]?.replace(/,/g, ""));
        expect(n).toBe(Math.round(fill * inv.wave_earths));
        expect(Math.abs(n - (earths[k === 50 ? 4 : k / 13] ?? 0))).toBeLessThanOrEqual(1.2); // his material
      }
    });
    const s = at("stored-waves-clock-profile", 0).map(xy);
    expect(s.slice(2).map((v) => [v.label, v.x[0]])).toEqual([
      ["room", inv.room_radius],
      ["crystal + waves", inv.waves_start],
      ["crystal + waves (outer edge)", inv.outer_radius],
    ]);
  });

  it("fill-the-chamber-clock equals rateAt(0, fillAt(t)) at the GIF's 61 frames", () => {
    const s = at("fill-the-chamber-clock", 0);
    const curve = xy(s[0]);
    expect(curve.x.at(-1)).toBeCloseTo(inv.fill_seconds, 12);
    curve.x.forEach((t, i) => {
      expect(curve.y[i]).toBe(all.rateAt(0, all.fillAt(t)));
    });
    expect(xy(s[1]).label).toBe(
      "0.0 s at 4 × 10⁴⁵ W (no loss) · Passenger’s clock 0.5517 s/s · 1 hour outside = 33 min inside",
    );
    expect(xy(s[2]).x).toEqual([inv.fill_seconds, inv.fill_seconds]);
    const gif = [
      0.5517, 0.5322, 0.5127, 0.4932, 0.475, 0.4568, 0.4386, 0.4216, 0.4047, 0.3877, 0.372, 0.3564, 0.3407,
      0.3262, 0.3118, 0.2973, 0.2841, 0.2709, 0.2576, 0.2455, 0.2335, 0.2214, 0.2105, 0.1996, 0.1887, 0.1789,
      0.169, 0.1592, 0.1505, 0.1417, 0.133, 0.1252, 0.1175, 0.1098, 0.103, 0.0962, 0.0895, 0.0836, 0.0777,
      0.0719, 0.0669, 0.0618, 0.0568, 0.0526, 0.0483, 0.0441, 0.0406, 0.0371, 0.0336, 0.0307, 0.0278, 0.0249,
      0.0227, 0.0204, 0.0181, 0.0163, 0.0145, 0.0127, 0.0113, 0.01, 0.0086,
    ];
    expect(gif.length).toBe(GIF_FRAMES.fill.length);
    const inside = ["33 min", "32 min", "31 min", "1776 s"];
    gif.forEach((rate, k) => {
      const dot = xy(at("fill-the-chamber-clock", tOf(GIF_FRAMES.fill, k))[1]);
      expect(dot.x[0]).toBe((inv.fill_seconds * k) / 60);
      expect(dot.y[0]).toBe(all.rateAt(0, all.fillAt(dot.x[0])));
      expect(dot.label, `frame ${k}`).toContain(`Passenger’s clock ${rate.toFixed(4)} s/s`);
      // his material: the GIF prints k/60 of 7.5 s, his fill_seconds is 7.54 s
      const gifTime = ((7.5 * k) / 60).toFixed(1);
      if ([45, 49, 53, 57].includes(k)) expect(dot.label.startsWith(`${gifTime} s`)).toBe(false);
      else expect(dot.label.startsWith(`${gifTime} s at`), `frame ${k}`).toBe(true);
      if (k < 4) expect(dot.label).toContain(`1 hour outside = ${inside[k]} inside`);
    });
    // GIF: "1023 s", "423 s", "121 s" at frames 16, 32, 48
    for (const [k, n] of [
      [16, 1023],
      [32, 423],
      [48, 121],
    ] as const)
      expect(xy(at("fill-the-chamber-clock", tOf(GIF_FRAMES.fill, k))[1]).label).toContain(`= ${n} s inside`);
  });

  it("the chamber cutaways colour each cell with rateAt at its radius, on the GIFs' frames", () => {
    const f32 = (v: number) => new Float32Array([v])[0];
    const check = (id: string, t: number, fill: number, rings: number) => {
      const s = at(id, t);
      const h = s[0];
      if (h?.kind !== "heatmap") throw new Error("no heatmap");
      expect(h.range).toEqual([0, 1]);
      expect(h.nx).toBe(121);
      expect(h.v[60 * 121 + 60]).toBe(f32(all.rateAt(0, fill))); // the passenger
      const step = 6.8 / 120;
      for (const [i, j] of [
        [105, 60],
        [18, 48],
        [84, 90],
      ] as const)
        expect(h.v[j * 121 + i]).toBe(
          f32(all.rateAt(10 ** Math.hypot(-3.4 + i * step, -3.4 + j * step) - 1, fill)),
        );
      const r = s.slice(1).map(xy);
      expect(r.length).toBe(rings);
      expect(r.map((v) => 10 ** Math.hypot(v.x[0] ?? 0, v.y[0] ?? 0) - 1)).toEqual(
        [inv.room_radius, inv.waves_start, inv.outer_radius].slice(0, rings).map((v) => expect.closeTo(v, 6)),
      );
      return s;
    };
    for (const k of [0, 16, 48, 60])
      check("fill-chamber-cutaway", tOf(GIF_FRAMES.fill, k), all.fillAt((inv.fill_seconds * k) / 60), 3);
    // the assembled-chamber GIF: build, then its 19 fill frames, then full
    const gif = [
      0.5517, 0.5413, 0.5116, 0.4669, 0.4119, 0.3514, 0.29, 0.2315, 0.1787, 0.133, 0.0964, 0.0677, 0.0465,
      0.0316, 0.0217, 0.0153, 0.0114, 0.0093, 0.0086,
    ];
    expect(GIF_FRAMES.chamber.length).toBe(44);
    for (const [k, rings] of [
      [0, 1],
      [1, 2],
      [14, 2],
      [15, 3],
      [17, 3],
    ] as const)
      check("chamber-cutaway-clock-rate", tOf(GIF_FRAMES.chamber, k), 0, rings);
    gif.forEach((rate, j) => {
      const s = check("chamber-cutaway-clock-rate", tOf(GIF_FRAMES.chamber, 18 + j), smooth(j / 18), 3);
      expect(s[0]?.label, `frame ${18 + j}`).toContain(`Passenger’s clock ${rate.toFixed(4)} s/s`);
    });
    check("chamber-cutaway-clock-rate", tOf(GIF_FRAMES.chamber, 43), 1, 3);
    const s0 = at("chamber-cutaway-clock-rate", tOf(GIF_FRAMES.chamber, 20));
    expect(s0[0]?.label).toBe("Passenger’s clock 0.5116 s/s · Stored waves: 56,000 Earths of them");
    expect(s0[1]?.label).toBe("The Stasis Core: the room, 5 m radius");
    expect(s0[2]?.label).toBe(
      "The room wall: 2.3 m, 320,000 tiny chambers · Temporal Crystal: to 1.04 km, 870 million chambers",
    );
    expect(s0[3]?.label).toBe(
      "Outer wall: 1.5 million chambers, 50 MHz · Static solution: 0.241 Suns, 2.09 km across, peak compactness 0.740",
    );
    expect(at("fill-chamber-cutaway", 0).map((v) => v.label)).toEqual([
      "clock rate (s/s)",
      "room",
      "room wall",
      "outer wall",
    ]);
  });

  it("the GIF frame clock loops through every frame", () => {
    const d = GIF_FRAMES.fill;
    for (const k of [0, 1, 30, 60]) expect(gifFrame(tOf(d, k) + 0.01, d)).toBe(k);
    const total = d.reduce((a, b) => a + b, 0);
    expect(gifFrame(total + 0.01, d)).toBe(0);
  });

  it("the plots run that clock continuously: k at a frame's start, in between inside it", () => {
    const d = GIF_FRAMES.fill;
    for (const k of [0, 1, 30, 59]) {
      expect(gifClock(tOf(d, k), d)).toBe(k);
      expect(gifClock(tOf(d, k) + 0.045, d)).toBeCloseTo(k + 0.5, 9);
    }
    expect(gifClock(tOf(d, 60) + 2, d)).toBe(60); // the last frame holds
    // held frames sit still, then move over the base frame time
    const st = GIF_FRAMES.stored;
    expect(gifClock(0.3, st)).toBe(0);
    expect(gifClock(0.52, st)).toBeCloseTo(0.5, 9);
    // in between frames each moving part is his function at the in-between time
    for (const t of [0.137, 1.91, 3.333]) {
      const u = gifClock(t, d);
      expect(Number.isInteger(u)).toBe(false);
      const s = (inv.fill_seconds * u) / 60;
      const dot = xy(at("fill-the-chamber-clock", t)[1]);
      expect(dot.x[0]).toBe(s);
      expect(dot.y[0]).toBe(all.rateAt(0, all.fillAt(s)));
      const v = gifClock(t, GIF_FRAMES.stored);
      const room = xy(at("stored-waves-clock-profile", t)[0]);
      expect(room.y[0]).toBe(all.rateAt(room.x[0], smooth(v / 50)));
      const g = gifClock(t, GIF_FRAMES.graded);
      const mark = xy(at("graded-crystal-cell-size", t)[2]);
      expect(mark.x[0]).toBeCloseTo(inv.outer_radius * (inv.waves_start / inv.outer_radius) ** (g / 56), 9);
    }
  });

  it("Resolution adds his function's values between his own samples, keeping them", {
    timeout: 60_000,
  }, () => {
    const one = xy(at("stored-waves-clock-profile", 1)[0]);
    const two = xy(at("stored-waves-clock-profile", 1, { detail: 2 })[0]);
    expect(two.x.length).toBe(2 * one.x.length - 1);
    one.x.forEach((r, i) => {
      expect(two.x[2 * i]).toBe(r);
      expect(two.y[2 * i]).toBe(one.y[i]);
    });
    expect(Math.sqrt((one.x[3] ?? 0) * (one.x[4] ?? 0))).toBeCloseTo(two.x[7] ?? 0, 9);
    expect(xy(at("fill-the-chamber-clock", 0, { detail: 4 })[0]).x.length).toBe(801);
    expect(xy(at("stasis-core-flat-clock", 0, { detail: 2 })[0]).x.length).toBe(401);
    const h = at("chamber-cutaway-clock-rate", 0, { detail: 2 })[0];
    expect(h?.kind === "heatmap" && h.nx).toBe(241);
    expect(xy(at("three-sevenths-compactness", 100, { detail: 2 })[0]).x.length).toBeGreaterThan(
      xy(at("three-sevenths-compactness", 100)[0]).x.length,
    );
  });

  it("calm-room-hour reproduces the GIF's three clocks", () => {
    const off = all.rateAt(0, 0);
    const full = all.rateAt(0, 1);
    const s = at("calm-room-hour", 0).map(xy);
    expect(s[0]?.x[0]).toBe(0);
    expect(s[0]?.x.at(-1)).toBe(3600);
    s[0]?.x.forEach((T, i) => {
      expect(s[0]?.y[i]).toBe(T);
      expect(s[1]?.y[i]).toBe(T * off);
      expect(s[2]?.y[i]).toBe(T * full);
    });
    expect(s.map((v) => v.label).slice(0, 3)).toEqual([
      "Distant clock 0.00 h",
      "Waves off 0.00 min",
      "Full static profile 0.00 s · The full static model gives 30.92 seconds per distant hour",
    ]);
    expect(s[2]?.y.at(-1)).toBeCloseTo(30.92, 2);
    expect((s[1]?.y.at(-1) ?? 0) / 60).toBeCloseTo(33.1, 1);
    // GIF frames "0.27 h / 8.83 min / 8.25 s", "0.53 h / 17.66 min / 16.49 s", "0.80 h / 26.48 min / 24.74 s"
    for (const [k, min, sec] of [
      [16, "8.83", "8.25"],
      [32, "17.66", "16.49"],
      [48, "26.48", "24.74"],
      [60, "33.10", "30.92"],
    ] as const) {
      const h = k / 60;
      const f = at("calm-room-hour", tOf(GIF_FRAMES.hour, k)).map(xy);
      expect(f[0]?.label).toBe(`Distant clock ${h.toFixed(2)} h`);
      expect(f[1]?.label).toBe(`Waves off ${min} min`);
      expect(f[2]?.label).toContain(`Full static profile ${sec} s`);
      expect(f[3]?.x[0]).toBeCloseTo(h * 3600, 9);
      expect(f[3]?.y[1]).toBeCloseTo(h * 3600 * off, 9);
      expect(f[3]?.y[2]).toBeCloseTo(h * 3600 * full, 9);
    }
  });
});
