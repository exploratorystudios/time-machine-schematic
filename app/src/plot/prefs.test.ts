import { describe, expect, it } from "vitest";
import type { PlotSpec } from "./contract";
import { withColorPrefs, withUserRanges } from "./prefs";

const spec: PlotSpec = {
  id: "p",
  title: "p",
  dims: 2,
  axes: { x: { label: "x", range: [0, 10] }, y: { label: "y" } },
  series: [],
  axisRange: () => ({ x: [1, 2], y: [3, 4] }),
};

describe("graph prefs", () => {
  it("writes the user's ranges over the spec's, and over axisRange on those axes only", () => {
    const s = withUserRanges(spec, { x: [5, -5] });
    expect(s.axes.x.range).toEqual([-5, 5]);
    expect(s.axisRange?.({}, 0)).toEqual({ y: [3, 4] });
    expect(withUserRanges(spec, {})).toBe(spec);
    expect(withUserRanges(spec, { x: [1, 1] })).toBe(spec);
  });

  it("puts the colormap and color range on grids and colored series, nowhere else", () => {
    const out = withColorPrefs(
      [
        { kind: "heatmap", label: "h", nx: 1, ny: 1, x: [0, 1], y: [0, 1], v: new Float32Array(1) },
        { kind: "line", label: "c", x: [0], y: [0], c: [1] },
        { kind: "line", label: "plain", x: [0], y: [0] },
      ],
      "magma",
      [0, 2],
    );
    expect(out[0]).toMatchObject({ colormap: "magma", range: [0, 2] });
    expect(out[1]).toMatchObject({ colormap: "magma", cRange: [0, 2] });
    expect(out[2]).not.toHaveProperty("colormap");
  });
});

describe("formula strip", async () => {
  const { plotFormulas } = await import("./formula-strip");
  it("shows a research plot's own formulas, else the call that computes it", () => {
    expect(plotFormulas({ id: "radiation-ball-balance" }).formulas.map((f) => f.id)).toEqual([
      "code-focus",
      "paper-eq22",
    ]);
    expect(plotFormulas({ id: "l12-icosahedron-lag-map" })).toMatchObject({ formulas: [] });
    expect(plotFormulas({ id: "l12-icosahedron-lag-map" }).calls).toMatch(/chamberBeam/);
  });
});

describe("equal aspect", async () => {
  const { letterbox } = await import("./layout2d");
  const { sampleColormap } = await import("./colormap");
  it("letterboxes the plot area to the window's shape", () => {
    const r = letterbox({ x: 50, y: 10, w: 800, h: 400 }, [-55, 55], [-55, 55]);
    expect(r.w).toBeCloseTo(r.h);
    expect(r.x).toBeCloseTo(250);
    expect(letterbox({ x: 0, y: 0, w: 900, h: 900 }, [0, 42], [0, 26]).h).toBeCloseTo((900 * 26) / 42);
  });
  it("draws his wave palette: P at zero, gold below, blue above", () => {
    const hex = (c: number[]) => c.map((v) => Math.round(v * 255));
    expect(hex(sampleColormap("wave-blue-gold", 0.5))).toEqual([0x0c, 0x19, 0x29]);
    expect(hex(sampleColormap("wave-blue-gold", 1))).toEqual([0x6e, 0xb6, 0xe6]);
    expect(hex(sampleColormap("wave-blue-gold", 0))).toEqual([0xe7, 0xbf, 0x82]);
  });
});
