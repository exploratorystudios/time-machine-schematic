// Proves the plots carry Austin's numbers: each factory runs against his unmodified lab scripts in a
// node vm, and the plotted values equal direct calls of his functions at the same inputs.
import { describe, expect, it } from "vitest";
import { nodeLab } from "./lab-node";
import { makePlotFactories, allPlotDefs as plotDefs } from "./plots";

const extra = [...new Set(plotDefs.flatMap((d) => d.extraScripts ?? []))];
const get = nodeLab(extra);
const plots = makePlotFactories(get);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);

function ys(id: string, params?: Record<string, number>, series = 0) {
  const s = plots[id]?.(params).series[series];
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error(`${id}: no line series`);
  return { x: Array.from(s.x), y: Array.from(s.y) };
}

describe("plot factories call Austin's functions", () => {
  for (const d of plotDefs.filter((d) => !d.slowSeconds || process.env.TM_SLOW))
    it(`${d.id} returns finite numbers`, { timeout: 60_000 }, () => {
      const spec = plots[d.id]?.();
      expect(spec?.provenance).toBe("computed-from-austins-model");
      expect(spec?.series.length).toBeGreaterThan(0);
      let points = 0;
      for (const s of spec?.series ?? []) {
        if (s.kind === "surface" || s.kind === "heatmap") points += s.nx * s.ny;
        if (s.kind === "mesh" || s.kind === "vectors") points += 2;
        if (s.kind !== "line" && s.kind !== "points") continue;
        expect(s.x.length).toBe(s.y.length);
        // A line may break into segments at NaN (the engine starts a new run there); points may not.
        const xs = [...s.x];
        const ys = [...s.y];
        const finite = xs.filter((v, i) => Number.isFinite(v) && Number.isFinite(ys[i]!)).length;
        if (s.kind === "points") for (const v of [...ys, ...xs]) expect(Number.isFinite(v)).toBe(true);
        else expect(finite, `${d.id}: ${s.label}`).toBeGreaterThan(0);
        points += finite;
      }
      expect(points).toBeGreaterThan(1);
    });

  it("speed-deficit equals fieldLab.deficit", () => {
    const { x, y } = ys("speed-deficit");
    x.forEach((b, i) => {
      expect(y[i]).toBe(g("fieldLab").deficit(b));
    });
  });

  it("magnet-field-lag equals fieldLab.dipoleLag at the slider value", () => {
    const { x, y } = ys("magnet-field-lag", { tesla: 3.7 });
    const d = { p: [0, 0, 0], r: 0.05, axis: [0, 0, 1] };
    x.forEach((r, i) => {
      expect(y[i]).toBe(g("fieldLab").dipoleLag(d, 0, 0, r, 3.7));
    });
    expect(y[10]).toBeGreaterThan(0);
  });

  it("magnet-field-lag: 24+ samples on the axis and in the equator equal dipoleLag, near and far", () => {
    const L = g("fieldLab");
    const d = { p: [0, 0, 0], r: 0.05, axis: [0, 0, 1] };
    // his radius for the Level 1 magnet is the one drawn
    expect(L.configuration(1, 0).magnetRadius).toBe(0.05);
    for (const tesla of [0.5, 1, 7.3]) {
      const axis = ys("magnet-field-lag", { tesla }, 0);
      const eq = ys("magnet-field-lag", { tesla }, 1);
      expect(axis.x[0]).toBeCloseTo(0.05, 15); // at the magnet's surface (log() rounds to 0.04999…)
      expect(L.dipoleLag(d, 0, 0, axis.x[0], tesla)).not.toBeNull();
      expect(axis.x[axis.x.length - 1]).toBeCloseTo(5, 12); // far field
      for (const i of [0, 1, 2, 5, 10, 25, 50, 80, 100, 120, 150, 180, 199]) {
        const r = axis.x[i] ?? 0;
        expect(axis.y[i]).toBe(L.dipoleLag(d, 0, 0, r, tesla)); // on the axis (z)
        expect(eq.y[i]).toBe(L.dipoleLag(d, r, 0, 0, tesla)); // in the equator (x)
        // the same point reached along −z and along y gives his same value (the plotted curve is the field's)
        expect(L.dipoleLag(d, 0, 0, -r, tesla)).toBeCloseTo(axis.y[i] ?? 0, 60);
        expect(L.dipoleLag(d, 0, r, 0, tesla)).toBeCloseTo(eq.y[i] ?? 0, 60);
        // his angular term (3cos²−1)/2 is +1 on the axis and −½ in the equator, so the axis lags more
        expect(axis.y[i]).toBeGreaterThan(eq.y[i] ?? 0);
      }
      // far field: both fall as 1/r (his monopole q/3 term), so r·Λ settles to the same value
      const n = axis.x.length - 1;
      const far = (axis.y[n] ?? 0) * (axis.x[n] ?? 0);
      expect(((eq.y[n] ?? 0) * (eq.x[n] ?? 0)) / far).toBeCloseTo(1, 3);
    }
    // Λ scales as B²
    expect(ys("magnet-field-lag", { tesla: 2 }).y[7]).toBeCloseTo(
      4 * (ys("magnet-field-lag", { tesla: 1 }).y[7] ?? 0),
      60,
    );
  });

  it("chamber-magnets-lag: 24 samples equal temporalSources.terms(...).own, by the core, through a magnet and far out", () => {
    const T = g("temporalSources");
    const L = g("fieldLab");
    for (const tesla of [1, 4.2]) {
      const { x, y } = ys("chamber-magnets-lag", { tesla });
      const set = T.build(L.configuration(1, 0), null, 0, T.defaultSpin(), tesla);
      expect(x[0]).toBeCloseTo(0.06, 12); // just outside the core (radius 0.05)
      expect(x[x.length - 1]).toBeCloseTo(5, 12);
      for (const i of [
        0, 1, 3, 8, 15, 25, 40, 55, 60, 65, 70, 75, 80, 85, 90, 100, 110, 120, 130, 140, 150, 155, 158, 159,
      ])
        expect(y[i]).toBe(T.terms(set, null, [x[i], 0, 0]).own);
      // the bump near 0.6 m is a magnet of his set: the peak sample sits within a radius or so of one of them
      const k = y.indexOf(Math.max(...y.slice(40)));
      const nearest = Math.min(
        ...set.list.map(
          (s: { p: number[]; r: number }) =>
            Math.hypot((x[k] ?? 0) - (s.p[0] ?? 0), s.p[1] ?? 0, s.p[2] ?? 0) / s.r,
        ),
      );
      expect(nearest).toBeLessThan(3);
    }
  });

  it("planet-lapse equals fieldLab.gravity on his Level 4 planet", () => {
    const { x, y } = ys("planet-lapse", { beta: 0.3 });
    const L = g("fieldLab");
    const c = L.configuration(4, 0.3);
    const sc = L.snapshot(c, 0);
    x.forEach((r, i) => {
      expect(y[i]).toBe(L.gravity(c, sc, r, 0, 0));
    });
    // his notes: 9.59e-10 at the center for β = 0
    expect(ys("planet-lapse").y[0]).toBeCloseTo(9.591e-10, 12);
  });

  it("black-hole-orbit-clock equals orbitLab.kerr(…).meanLoss", () => {
    const { x, y } = ys("black-hole-orbit-clock", { spin: 0.3, inclination: 0.5 });
    x.forEach((r, i) => {
      expect(y[i]).toBe(g("orbitLab").kerr(r, 0.3, 0.5, 1.98847e40).meanLoss);
    });
  });

  it("steady-wave-lag equals emittedPulse steadyLag", () => {
    const { x, y } = ys("steady-wave-lag");
    const m = g("emittedPulse").model(
      { geometry: "single", timing: "focus", frequency: 50e6, coupling: "square", cancel: "off" },
      g("fieldLab").C,
    );
    x.forEach((a, i) => {
      expect(y[i]).toBe(m.steadyLag(a));
    });
    expect(m.steadyLag(0.1)).toBeCloseTo(0.0025238570610425226, 15);
  });

  it("calm-room-rate equals calmChamber rateAt, and the room reads 0.00859 full", () => {
    const { x, y } = ys("calm-room-rate", { fill: 0.4 });
    const all = g("calmChamber").create("calm-all");
    x.forEach((r, i) => {
      expect(y[i]).toBe(all.rateAt(r, 0.4));
    });
    expect(all.rateAt(0, 1)).toBeCloseTo(0.0085899, 6);
  });

  it("focus-profile equals stasisFocus.create(...).samples", () => {
    const { x, y } = ys("focus-profile", { L: 4, zone: 2 });
    const L = g("fieldLab");
    const s = g("stasisFocus").create({ focus: 10 ** 4, zone: 2, storage: 5.15e-3 }, L.C, L.G).samples;
    expect(x).toEqual(s.map((v: { r: number }) => v.r));
    expect(y).toEqual(s.map((v: { rate: number }) => v.rate));
  });

  it("ring-wave equals distantRing(...).delta", () => {
    const { x, y } = ys("ring-wave", { r: 7e8 });
    const d = g("fieldLab").distantRing(g("fieldLab").configuration(6, 0), 7e8);
    x.forEach((a, i) => {
      expect(y[i]).toBe(d.delta(a));
    });
  });

  it("crystal-resonance gives his core gain 456.18 at 50 MHz and peaks within 0.1%", {
    timeout: 60_000,
  }, () => {
    const { x, y } = ys("crystal-resonance");
    expect(y[x.indexOf(50e6)]).toBeCloseTo(456.175335165939, 6);
    const i = y.indexOf(Math.max(...y));
    expect(Math.abs((x[i] ?? 0) - 50e6)).toBeLessThanOrEqual(0.05e6 + 1);
  });

  it("sliders only exist where his function takes that input", () => {
    for (const d of plotDefs)
      for (const p of d.params ?? []) {
        // the shared Resolution control is about sampling, not an input of his function
        if (p.id === "detail") continue;
        expect(d.calls, `${d.id}.${p.id}`).toContain(
          ({ L: "focus", beta: "β" } as Record<string, string>)[p.id] ?? p.id,
        );
      }
  });
});
