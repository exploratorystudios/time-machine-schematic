import { describe, expect, it } from "vitest";
import {
  areaIntegral,
  type Grid,
  gridExtrema,
  gridGradient,
  gridMinMax,
  gridPoles,
  gridZeros,
  limitTable,
  lineArea,
  lineDerivative,
  lineIntegral,
  lineMinMax,
  lineZeros,
  sampleGrid,
} from "./analyze";

const range = (n: number, a: number, b: number) =>
  Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
const gridOf = (n: number, f: (x: number, y: number) => number, x: [number, number] = [-1, 1]): Grid => {
  const xs = range(n, x[0], x[1]);
  const v = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v[j * n + i] = f(xs[i]!, xs[j]!);
  return { nx: n, ny: n, x, y: x, v };
};

describe("lines", () => {
  const x = range(201, 0, Math.PI * 2);
  const l = { x, y: x.map(Math.sin) };
  it("finds zeros, extrema, area and slope of sin", () => {
    const z = lineZeros(l);
    // sin(2π) samples as -2e-16, so the end is not a sign change: two zeros, 0 and π.
    expect(z).toHaveLength(2);
    expect(z[1]).toBeCloseTo(Math.PI, 3);
    expect(lineMinMax(l)!.max.x).toBeCloseTo(Math.PI / 2, 1);
    expect(lineArea(l, 0, Math.PI)).toBeCloseTo(2, 3);
    expect(lineArea(l)).toBeCloseTo(0, 6);
    expect(lineDerivative(l).y[0]).toBeCloseTo(1, 3);
  });
});

describe("grids", () => {
  it("samples bilinearly and integrates exactly for a plane", () => {
    const g = gridOf(11, (x, y) => 2 * x + y + 1);
    expect(sampleGrid(g, 0.33, -0.21)).toBeCloseTo(2 * 0.33 - 0.21 + 1, 5);
    expect(sampleGrid(g, 2, 0)).toBeNaN();
    expect(areaIntegral(g, [-1, 1], [-1, 1])).toBeCloseTo(4, 5);
    // ∫ f ds along y = 0 from x = -1 to 1 of (2x + 1) = 2.
    expect(
      lineIntegral(g, [
        [-1, 0],
        [1, 0],
      ]).value,
    ).toBeCloseTo(2, 5);
    expect(gridGradient(g).v[60]).toBeCloseTo(Math.sqrt(5), 4);
  });

  it("finds the bump, the zero ring and a pole", () => {
    const bump = gridOf(41, (x, y) => Math.exp(-((x - 0.3) ** 2 + y ** 2) * 8));
    expect(gridExtrema(bump)[0]).toMatchObject({ kind: "max" });
    expect(gridExtrema(bump)[0]!.x).toBeCloseTo(0.3, 1);
    expect(gridMinMax(bump)!.max.v).toBeCloseTo(1, 2);
    const ring = gridOf(41, (x, y) => x * x + y * y - 0.25);
    const zs = gridZeros(ring);
    expect(zs.length).toBeGreaterThan(20);
    for (const [x, y] of zs) expect(Math.hypot(x, y)).toBeCloseTo(0.5, 1);
    // 1/r has its spike at the origin, a sample of it there is Infinity.
    const pole = gridOf(41, (x, y) => 1 / Math.hypot(x - 0.5, y));
    const p = gridPoles(pole);
    expect(p[0]).toMatchObject({ why: "not finite" });
    expect(p[0]!.x).toBeCloseTo(0.5, 6);
  });

  it("tabulates a limit at shrinking steps", () => {
    const t = limitTable((x) => Math.sin(x) / x, 0, 1, 1);
    expect(t.at(-1)!.value).toBeCloseTo(1, 8);
    expect(t[0]!.h).toBeCloseTo(0.1);
  });
});
