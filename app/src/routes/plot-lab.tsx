import { createFileRoute, notFound } from "@tanstack/react-router";
import { useMemo } from "react";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import type { PlotSpec, Series } from "@/plot";
import { PlotDeck, PlotView } from "@/plot";
import { CodeView, type Formula, type SymbolDef, SymbolKey, Tex, useSymbolColors } from "@/symbols";

export const Route = createFileRoute("/plot-lab")({
  // The engine's demo sandbox, a dev tool: plots people use live in the Plot workspace (/plot).
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: PlotLab,
});

// Demo data only: generic functions to exercise every series kind. None of this is Austin's model.

const linspace = (a: number, b: number, n: number) =>
  Float64Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

function grid(
  nx: number,
  ny: number,
  x: [number, number],
  y: [number, number],
  f: (x: number, y: number) => number,
) {
  const z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      z[j * nx + i] = f(x[0] + ((x[1] - x[0]) * i) / (nx - 1), y[0] + ((y[1] - y[0]) * j) / (ny - 1));
  return z;
}

const WAVE_SYMBOLS: SymbolDef[] = [
  { id: "z", tex: "z", meaning: "field height", unit: "a.u.", code: ["z"] },
  { id: "r", tex: "r", meaning: "distance from the source", unit: "m", code: ["r"] },
  { id: "A", tex: "A", meaning: "amplitude", unit: "a.u.", code: ["p.A"] },
  { id: "lambda", tex: "\\lambda", meaning: "decay length", unit: "m", code: ["p.lambda"] },
  { id: "k", tex: "k", meaning: "wavenumber", unit: "rad/m", code: ["p.k"] },
  { id: "omega", tex: "\\omega", meaning: "angular frequency", unit: "rad/s", code: ["p.omega"] },
  { id: "t", tex: "t", meaning: "time", unit: "s", code: ["t"] },
];
const WAVE_FORMULA: Formula = {
  id: "damped-wave",
  title: "Damped radial wave",
  tex: "\\sym{z}{z}(\\sym{r}{r},\\sym{t}{t}) = \\sym{A}{A}\\,e^{-\\sym{r}{r}/\\sym{lambda}{\\lambda}}\\cos(\\sym{k}{k}\\sym{r}{r} - \\sym{omega}{\\omega}\\sym{t}{t})",
  symbols: ["z", "r", "A", "lambda", "k", "omega", "t"],
  source: { file: "app/src/routes/plot-lab.tsx" },
  origin: "agent",
  note: "Demo function for the plot engine, not from the research files.",
};
const WAVE_CODE = `const r = Math.hypot(x, y);
const z = p.A * Math.exp(-r / p.lambda) * Math.cos(p.k * r - p.omega * t);`;

function waveSeries(p: Record<string, number>, t: number, n: number): Series[] {
  const z = grid(n, n, [-6, 6], [-6, 6], (x, y) => {
    const r = Math.hypot(x, y);
    return p.A! * Math.exp(-r / p.lambda!) * Math.cos(p.k! * r - p.omega! * t);
  });
  return [
    {
      kind: "surface",
      sym: "z",
      label: "z(r, t)",
      nx: n,
      ny: n,
      x: [-6, 6],
      y: [-6, 6],
      z,
      colormap: "viridis",
    },
  ];
}

const wave: PlotSpec = {
  id: "plot-lab-wave",
  title: "Damped radial wave",
  dims: 3,
  axes: {
    x: { label: "x", unit: "m" },
    y: { label: "y", unit: "m" },
    z: { label: "z", sym: "z", unit: "a.u.", range: [-2.2, 2.2] },
  },
  params: [
    { id: "A", sym: "A", label: "amplitude", min: 0.1, max: 2, step: 0.05, value: 1.2 },
    { id: "lambda", sym: "lambda", label: "decay length", min: 0.5, max: 10, step: 0.1, value: 3.5 },
    { id: "k", sym: "k", label: "wavenumber", min: 0.2, max: 4, step: 0.05, value: 1.6 },
    { id: "omega", sym: "omega", label: "angular frequency", min: 0, max: 6, step: 0.1, value: 2 },
  ],
  series: [],
  build: (p, t) => waveSeries(p, t, 140),
  animate: true,
  symbols: WAVE_SYMBOLS,
  formulas: [WAVE_FORMULA],
  note: "Demo function; drag sliders to rebuild live.",
};
wave.series = waveSeries({ A: 1.2, lambda: 3.5, k: 1.6, omega: 2 }, 0, 140);

const big: PlotSpec = {
  id: "plot-lab-big",
  title: "600×600 surface (coarse while dragging)",
  dims: 3,
  axes: { x: { label: "x" }, y: { label: "y" }, z: { label: "f(x, y)" } },
  series: [
    {
      kind: "surface",
      label: "f",
      nx: 600,
      ny: 600,
      x: [-3, 3],
      y: [-3, 3],
      z: grid(
        600,
        600,
        [-3, 3],
        [-3, 3],
        (x, y) => Math.sin(3 * x) * Math.cos(2 * y) * Math.exp(-(x * x + y * y) / 6),
      ),
      colormap: "magma",
    },
  ],
};

function lines2d(): PlotSpec {
  const x = linspace(0, 10, 400);
  const mx = [1, 2.5, 4, 5.5, 7, 8.5];
  return {
    id: "plot-lab-lines",
    title: "Lines, points and a limit",
    dims: 2,
    axes: { x: { label: "t", sym: "t", unit: "s" }, y: { label: "signal", unit: "V" } },
    series: [
      {
        kind: "line",
        sym: "A",
        label: "A·e^(−t/τ)·cos t",
        x,
        y: x.map((t) => 2 * Math.exp(-t / 4) * Math.cos(t)),
      },
      { kind: "line", label: "envelope", x, y: x.map((t) => 2 * Math.exp(-t / 4)), dashed: true },
      {
        kind: "points",
        label: "samples",
        x: mx,
        y: mx.map((t) => 2 * Math.exp(-t / 4) * Math.cos(t) + 0.08),
        measured: true,
        size: 4,
      },
      { kind: "hline", label: "clip limit", y: 1.6, bad: true },
    ],
    symbols: WAVE_SYMBOLS,
    provenance: "agent-generated",
  };
}

function logPlot(): PlotSpec {
  const x = Float64Array.from({ length: 120 }, (_, i) => 10 ** (-2 + (5 * i) / 119));
  return {
    id: "plot-lab-log",
    title: "Power laws on log–log axes",
    dims: 2,
    axes: { x: { label: "frequency", unit: "Hz", scale: "log" }, y: { label: "power", scale: "log" } },
    series: [
      { kind: "line", label: "f⁻¹", x, y: x.map((f) => 1 / f) },
      { kind: "line", label: "f⁻²", x, y: x.map((f) => 1 / (f * f)) },
      { kind: "line", label: "f^0.5", x, y: x.map((f) => Math.sqrt(f)), dashed: true },
    ],
  };
}

function heat2d(): PlotSpec {
  const n = 160;
  return {
    id: "plot-lab-heat",
    title: "Heatmap and a quiver",
    dims: 2,
    axes: { x: { label: "x" }, y: { label: "y" } },
    series: [
      {
        kind: "heatmap",
        label: "potential φ",
        nx: n,
        ny: n,
        x: [-2, 2],
        y: [-2, 2],
        v: grid(n, n, [-2, 2], [-2, 2], (x, y) =>
          Math.tanh(0.6 * (1 / Math.hypot(x - 0.7, y) - 1 / Math.hypot(x + 0.7, y))),
        ),
        colormap: "coolwarm",
      },
      (() => {
        const o: number[] = [];
        const d: number[] = [];
        for (let i = -4; i <= 4; i++)
          for (let j = -4; j <= 4; j++) {
            const x = i * 0.45;
            const y = j * 0.45;
            const a = Math.atan2(y, x);
            o.push(x, y);
            d.push(-Math.sin(a) * 0.18, Math.cos(a) * 0.18);
          }
        return {
          kind: "vectors",
          label: "flow",
          origins: Float32Array.from(o),
          dirs: Float32Array.from(d),
        } as Series;
      })(),
    ],
  };
}

function scene3d(): PlotSpec {
  const N = 48;
  const M = 24;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= N; i++)
    for (let j = 0; j <= M; j++) {
      const u = (i / N) * Math.PI * 2;
      const v = (j / M) * Math.PI * 2;
      pos.push(
        (2 + 0.6 * Math.cos(v)) * Math.cos(u),
        (2 + 0.6 * Math.cos(v)) * Math.sin(u),
        0.6 * Math.sin(v),
      );
    }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j;
      const b = a + M + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const s = linspace(0, Math.PI * 6, 500);
  const o: number[] = [];
  const d: number[] = [];
  for (let k = 0; k < 24; k++) {
    const u = (k / 24) * Math.PI * 2;
    o.push(2 * Math.cos(u), 2 * Math.sin(u), 0);
    d.push(-Math.sin(u) * 0.7, Math.cos(u) * 0.7, 0.35);
  }
  const pts = linspace(0, Math.PI * 2, 13).slice(0, 12);
  return {
    id: "plot-lab-scene",
    title: "Mesh, helix, vectors and points",
    dims: 3,
    axes: { x: { label: "x" }, y: { label: "y" }, z: { label: "z" } },
    series: [
      { kind: "mesh", label: "torus", positions: Float32Array.from(pos), indices: Uint32Array.from(idx) },
      {
        kind: "line",
        label: "helix",
        x: s.map((u) => 1.2 * Math.cos(u)),
        y: s.map((u) => 1.2 * Math.sin(u)),
        z: s.map((u) => -1.2 + u / 8),
      },
      { kind: "vectors", label: "tangent field", origins: Float32Array.from(o), dirs: Float32Array.from(d) },
      {
        kind: "points",
        label: "markers",
        x: pts.map((u) => 3 * Math.cos(u)),
        y: pts.map((u) => 3 * Math.sin(u)),
        z: pts.map((u) => Math.sin(2 * u)),
        size: 5,
      },
      {
        kind: "points",
        label: "measured",
        x: [0, 0.5],
        y: [0, -0.5],
        z: [1.2, 1.0],
        measured: true,
        size: 6,
      },
    ],
  };
}

function floor3d(): PlotSpec {
  const n = 90;
  return {
    id: "plot-lab-floor",
    title: "Heatmap floor and a level plane",
    dims: 3,
    axes: { x: { label: "x" }, y: { label: "y" }, z: { label: "height", range: [0, 2] } },
    series: [
      {
        kind: "heatmap",
        label: "density",
        nx: n,
        ny: n,
        x: [-1, 1],
        y: [-1, 1],
        v: grid(
          n,
          n,
          [-1, 1],
          [-1, 1],
          (x, y) =>
            Math.exp(-8 * ((x - 0.3) ** 2 + (y + 0.2) ** 2)) +
            0.6 * Math.exp(-10 * ((x + 0.4) ** 2 + (y - 0.4) ** 2)),
        ),
        colormap: "inferno",
      },
      { kind: "hline", label: "threshold", y: 1.2, bad: true },
      {
        kind: "line",
        label: "path",
        x: linspace(-1, 1, 60),
        y: linspace(-1, 1, 60).map((v) => Math.sin(v * 3) * 0.6),
        z: linspace(0, 1.8, 60),
      },
    ],
  };
}

function PlotLab() {
  const colors = useSymbolColors({
    symbols: WAVE_SYMBOLS,
    formulas: [WAVE_FORMULA],
    code: WAVE_CODE,
    plots: [wave],
  });
  const demos = useMemo(() => [lines2d(), logPlot(), heat2d(), scene3d(), floor3d(), big], []);
  return (
    <Page
      wide
      title="Engine demo"
      description="Every series kind, 2D and 3D. 3D: drag or middle-drag to orbit, shift-drag to pan, scroll to zoom at the cursor, numpad 1/3/7 (ctrl for the opposite side), 5 for ortho, period or Home to frame. N and T toggle the panels."
    >
      <Card className="flex flex-col gap-4 p-4">
        <PlotView spec={wave} colors={colors} height={520} />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <div className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
              {WAVE_FORMULA.title}
            </div>
            <Tex tex={WAVE_FORMULA.tex} colors={colors} block className="text-lg" />
            <CodeView code={WAVE_CODE} lang="js" symbols={WAVE_SYMBOLS} colors={colors} />
          </div>
          <SymbolKey symbols={WAVE_SYMBOLS} colors={colors} />
        </div>
      </Card>
      <PlotDeck id="plot-lab" plots={demos} height={440} />
    </Page>
  );
}
