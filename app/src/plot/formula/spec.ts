// A typed formula as a plot: its axis variables sweep a range, the rest become sliders, `t` animates.
import type { Formula, SymbolDef } from "@/symbols/contract";
import type { Param, PlotSpec, Series } from "../contract";
import { compile, type ModelLookup, type Parsed, parseFormula, toTex, varTex } from "./parse";

export interface Range {
  min: number;
  max: number;
}

/** A formula the user typed, as kept in "Your formulas". */
export interface UserFormula {
  id: string;
  title: string;
  expr: string;
  /** One axis variable: a line. Two: a surface. */
  axes: string[];
  ranges: Record<string, Range>;
  /** Slider settings for the other variables. */
  params: Record<string, Range & { value: number }>;
  /** Axis labels, so the plot can share axes with one of his (overlay in compare). */
  labels?: { x?: string; xUnit?: string; y?: string; yUnit?: string; z?: string; zUnit?: string };
  createdAt: number;
  updatedAt: number;
}

/** The time variable: animates instead of getting a slider. */
export const TIME = "t";

const AXIS_FIRST = ["x", "r", "beta", "v", "theta", "phi", "s", "y", "z", "omega", "f"];

export function defaultRange(name: string): Range {
  if (name === "beta") return { min: 0, max: 0.99 };
  if (name === "theta" || name === "phi" || name === "varphi") return { min: 0, max: 2 * Math.PI };
  if (name === "r" || name === "t" || name === "s" || name.startsWith("r_")) return { min: 0, max: 10 };
  return { min: -5, max: 5 };
}

export const defaultParam = (name: string) =>
  name === "beta" ? { min: 0, max: 0.99, value: 0.5 } : { min: 0, max: 5, value: 1 };

/** The axis variables to start with: the likeliest one, or keep a still-valid choice. */
export function pickAxes(vars: string[], current: string[] = []): string[] {
  const free = vars.filter((v) => v !== TIME);
  const kept = current.filter((v) => free.includes(v)).slice(0, 2);
  if (kept.length) return kept;
  const pick =
    AXIS_FIRST.find((v) => free.includes(v)) ?? free[0] ?? (vars.includes(TIME) ? TIME : undefined);
  return pick ? [pick] : [];
}

/** Settles a formula's axes, ranges and sliders against what the expression now uses. */
export function settle(f: UserFormula, parsed: Parsed): UserFormula {
  const axes = pickAxes(parsed.vars, f.axes);
  const ranges: Record<string, Range> = {};
  for (const a of axes) ranges[a] = f.ranges[a] ?? defaultRange(a);
  const params: UserFormula["params"] = {};
  for (const v of parsed.vars)
    if (!axes.includes(v) && v !== TIME) params[v] = f.params[v] ?? defaultParam(v);
  return { ...f, axes, ranges, params };
}

/** Symbol ids are the variable names; ones that clash with id syntax are made safe. */
export const symId = (name: string) => `u-${name.replace(/[^A-Za-z0-9_-]/g, "")}`;

export function formulaSymbols(parsed: Parsed, f: UserFormula): SymbolDef[] {
  return parsed.vars.map((v) => ({
    id: symId(v),
    tex: varTex(v),
    meaning: f.axes.includes(v) ? "axis" : v === TIME ? "time (animates)" : "slider",
    code: [v],
  }));
}

/** The KaTeX of the formula with each variable wrapped in \sym, so the preview takes key colors. */
export function formulaTex(parsed: Parsed): string {
  const body = toTex(parsed.ast, (name, tex) => `\\sym{${symId(name)}}{${tex}}`);
  return parsed.lhs ? `${varTex(parsed.lhs)} = ${body}` : body;
}

const N_LINE = 400;
const N_SURF = 90;

/**
 * The plot. Throws FormulaError when the formula doesn't parse or uses his model wrongly. Points
 * where it isn't defined (a square root of a negative, a pole) are left as gaps.
 */
export function formulaSpec(f: UserFormula, model?: ModelLookup): PlotSpec {
  const parsed = parseFormula(f.expr);
  const g = settle(f, parsed);
  const fn = compile(parsed.ast, model);
  const [ax, ay] = g.axes;
  const animate = parsed.vars.includes(TIME) && !g.axes.includes(TIME);
  const params: Param[] = Object.entries(g.params).map(([id, r]) => ({
    id,
    sym: symId(id),
    label: id,
    min: r.min,
    max: r.max,
    step: (r.max - r.min) / 200 || 0.01,
    value: r.value,
  }));
  const yName = parsed.lhs ?? "f";
  const L = g.labels ?? {};
  const build = (p: Record<string, number>, t: number): Series[] => {
    const env: Record<string, number> = { ...p, [TIME]: t };
    if (!ax) return [{ kind: "hline", label: yName, y: fn(env) }];
    const rx = g.ranges[ax]!;
    if (!ay) {
      const x = new Float64Array(N_LINE);
      const y = new Float64Array(N_LINE);
      for (let i = 0; i < N_LINE; i++) {
        env[ax] = x[i] = rx.min + ((rx.max - rx.min) * i) / (N_LINE - 1);
        const v = fn(env);
        y[i] = Number.isFinite(v) ? v : Number.NaN;
      }
      return [{ kind: "line", sym: symId(yName), label: `${yName}(${ax})`, x, y }];
    }
    const ry = g.ranges[ay]!;
    const z = new Float32Array(N_SURF * N_SURF);
    for (let j = 0; j < N_SURF; j++) {
      env[ay] = ry.min + ((ry.max - ry.min) * j) / (N_SURF - 1);
      for (let i = 0; i < N_SURF; i++) {
        env[ax] = rx.min + ((rx.max - rx.min) * i) / (N_SURF - 1);
        const v = fn(env);
        z[j * N_SURF + i] = Number.isFinite(v) ? v : Number.NaN;
      }
    }
    return [
      {
        kind: "surface",
        label: `${yName}(${ax}, ${ay})`,
        nx: N_SURF,
        ny: N_SURF,
        x: [rx.min, rx.max],
        y: [ry.min, ry.max],
        z,
        colormap: "viridis",
      },
    ];
  };
  const p0 = Object.fromEntries(params.map((p) => [p.id, p.value]));
  const symbols = formulaSymbols(parsed, g);
  if (!symbols.some((s) => s.id === symId(yName)))
    symbols.unshift({ id: symId(yName), tex: varTex(yName), meaning: "value", code: [yName] });
  const formula: Formula = {
    id: `user-${g.id}`,
    title: g.title,
    tex: formulaTex(parsed),
    symbols: symbols.map((s) => s.id),
    source: { file: "your formulas" },
    origin: "user",
    note: "Typed by you, not from his files.",
  };
  const axis = (label: string | undefined, fallback: string, unit?: string) => ({
    label: label?.trim() || fallback,
    unit: unit?.trim() || undefined,
  });
  return {
    id: `formula-${g.id}`,
    title: g.title,
    dims: ay ? 3 : 2,
    axes: ay
      ? {
          x: { ...axis(L.x, ax!, L.xUnit), sym: L.x ? undefined : symId(ax!) },
          y: { ...axis(L.y, ay, L.yUnit), sym: L.y ? undefined : symId(ay) },
          z: axis(L.z, yName, L.zUnit),
        }
      : {
          x: { ...axis(L.x, ax ?? "x", L.xUnit), sym: L.x || !ax ? undefined : symId(ax) },
          y: axis(L.y, yName, L.yUnit),
        },
    series: build(p0, 0),
    params: params.length ? params : undefined,
    build: params.length || animate ? build : undefined,
    animate: animate || undefined,
    symbols,
    formulas: [formula],
    byUser: true,
    note: "Your formula, not Austin's.",
  };
}
