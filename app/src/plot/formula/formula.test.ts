import { describe, expect, it } from "vitest";
import { modelLookup } from "./model";
import { compile, FormulaError, fromLatex, parseFormula, toTex } from "./parse";
import { formulaSpec, pickAxes, settle, type UserFormula } from "./spec";

const ev = (s: string, env: Record<string, number> = {}) => compile(parseFormula(s).ast)(env);
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 10);

describe("formula parser", () => {
  it("keeps the usual precedence", () => {
    expect(ev("1 + 2 * 3")).toBe(7);
    expect(ev("(1 + 2) * 3")).toBe(9);
    expect(ev("2 ^ 3 ^ 2")).toBe(512);
    expect(ev("-2 ^ 2")).toBe(-4);
    expect(ev("2 ^ -1")).toBe(0.5);
    expect(ev("8 / 4 / 2")).toBe(1);
    expect(ev("10 - 4 - 3")).toBe(3);
    expect(ev("2 ** 3")).toBe(8);
    expect(ev("1.5e3 + .5")).toBe(1500.5);
  });

  it("multiplies side by side", () => {
    expect(ev("2x", { x: 3 })).toBe(6);
    expect(ev("2 x y", { x: 3, y: 4 })).toBe(24);
    expect(ev("x(1 + x)", { x: 2 })).toBe(6);
    expect(ev("2pi")).toBeCloseTo(2 * Math.PI);
  });

  it("knows the functions and constants", () => {
    close(ev("1 - sqrt(1 - beta^2)", { beta: 0.6 }), 0.2);
    close(ev("sin(pi / 2) + cos(0) + exp(0) + ln(e)"), 4);
    expect(ev("max(1, 5, 3) + min(2, -1) + abs(-3) + atan2(0, 1)")).toBe(7);
    expect(ev("|x - 5|", { x: 2 })).toBe(3);
    expect(ev("nthroot(-8, 3)")).toBeCloseTo(-2);
    expect(ev("sin x", { x: 0 })).toBe(0);
  });

  it("reads LaTeX", () => {
    const env = { A: 2, r: 1, lambda: 2, k: 3, omega: 1, t: 0.5 };
    const want = 2 * Math.exp(-1 / 2) * Math.cos(3 * 1 - 1 * 0.5);
    close(ev("A e^{-r/\\lambda}\\cos(k r - \\omega t)", env), want);
    close(ev("\\frac{1}{\\sqrt{1 - \\beta^2}}", { beta: 0.6 }), 1.25);
    close(ev("\\sqrt[3]{27} \\cdot 2"), 6);
    close(ev("z(r,t) = \\left( r_{0} + r \\right)^{2}", { r_0: 1, r: 2 }), 9);
    expect(fromLatex("kr")).toBe("k r");
    expect(fromLatex("r_{in}")).toBe("r_in");
    expect(parseFormula("\\frac{G M}{r c^2}").vars).toEqual(["G", "M", "r", "c"]);
  });

  it("finds the variables in order, without functions or constants", () => {
    const p = parseFormula("A e^{-r/\\lambda}\\cos(k r - \\omega t)");
    expect(p.vars).toEqual(["A", "r", "lambda", "k", "omega", "t"]);
    expect(parseFormula("2 pi sin(theta) + e").vars).toEqual(["theta"]);
    expect(parseFormula("v(t) = a t").lhs).toBe("v");
    expect(parseFormula("fieldLab.dipoleLag(r) * 2").model).toEqual(["fieldLab.dipoleLag"]);
  });

  it("says what is wrong instead of throwing anything else", () => {
    for (const bad of [
      "",
      "1 +",
      "(1 + 2",
      "1 + 2)",
      "sin()",
      "atan2(1)",
      "2 $ 3",
      "\\foo{x}",
      "x =",
      "\\frac{1}",
      "* 2",
    ]) {
      let err: unknown;
      try {
        parseFormula(bad);
      } catch (e) {
        err = e;
      }
      expect(err, bad).toBeInstanceOf(FormulaError);
      expect((err as Error).message.length, bad).toBeGreaterThan(3);
    }
  });

  it("never runs code: names reach only variables", () => {
    expect(ev("constructor")).toBeNaN();
    expect(() => parseFormula("alert('x')")).toThrow(FormulaError);
    expect(() =>
      compile(
        parseFormula("window.alert(1)").ast,
        modelLookup(() => window),
      ),
    ).toThrow(/isn't one of his model objects/);
  });

  it("calls his model read-only through the lookup", () => {
    const fake = { fieldLab: { G: 2, lag: (r: number) => r * 10, setNetwork: () => 1, label: "x" } };
    const get = (n: string) => (fake as Record<string, unknown>)[n];
    const run = (s: string) => compile(parseFormula(s).ast, modelLookup(get))({ r: 3 });
    expect(run("fieldLab.G * fieldLab.lag(r)")).toBe(60);
    expect(() => run("fieldLab.setNetwork(1)")).toThrow(/changes his model/);
    expect(() => run("fieldLab.label")).toThrow(/isn't a number/);
    expect(() => run("fieldLab.missing")).toThrow(/has no missing/);
    expect(() => run("fieldLab.lag")).toThrow(/call it/);
  });

  it("writes TeX for the preview", () => {
    expect(toTex(parseFormula("1 - sqrt(1 - beta^2)").ast)).toBe("1 - \\sqrt{1 - {\\beta}^{2}}");
    expect(toTex(parseFormula("a / (b + c)").ast)).toBe("\\frac{a}{b + c}");
    expect(toTex(parseFormula("x_0").ast, (n, t) => `[${n}:${t}]`)).toBe("[x_0:x_{0}]");
  });
});

describe("formula as a plot", () => {
  const base = (expr: string, extra: Partial<UserFormula> = {}): UserFormula => ({
    id: "t1",
    title: "Test",
    expr,
    axes: [],
    ranges: {},
    params: {},
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  });

  it("picks a sensible axis and leaves t to animate", () => {
    expect(pickAxes(["A", "r", "lambda", "t"])).toEqual(["r"]);
    expect(pickAxes(["a", "b"])).toEqual(["a"]);
    expect(pickAxes(["t"])).toEqual(["t"]);
    expect(pickAxes(["a", "b"], ["b", "a", "zz"])).toEqual(["b", "a"]);
  });

  it("one axis draws a line, the rest become sliders", () => {
    const spec = formulaSpec(base("1 - sqrt(1 - beta^2)"));
    expect(spec.dims).toBe(2);
    expect(spec.byUser).toBe(true);
    expect(spec.provenance).toBeUndefined();
    expect(spec.formulas?.[0]?.origin).toBe("user");
    const s = spec.series[0]!;
    expect(s.kind).toBe("line");
    if (s.kind === "line") expect(s.y[0]).toBe(0);
    const wave = formulaSpec(base("A e^{-r/\\lambda}\\cos(k r - \\omega t)"));
    expect(wave.params?.map((p) => p.id)).toEqual(["A", "lambda", "k", "omega"]);
    expect(wave.animate).toBe(true);
    expect(wave.build).toBeTypeOf("function");
  });

  it("two axes draw a surface; gaps where it isn't defined", () => {
    const spec = formulaSpec(base("sqrt(x^2 - y)", { axes: ["x", "y"] }));
    expect(spec.dims).toBe(3);
    const s = spec.series[0]!;
    expect(s.kind).toBe("surface");
    if (s.kind === "surface") expect(Array.from(s.z).some(Number.isNaN)).toBe(true);
  });

  it("settles sliders when the expression changes", () => {
    const f = settle(
      base("a x + b", { axes: ["x"], params: { a: { min: 0, max: 2, value: 2 } } }),
      parseFormula("a x + c"),
    );
    expect(Object.keys(f.params)).toEqual(["a", "c"]);
    expect(f.params.a!.value).toBe(2);
  });

  it("uses the axis labels it is given, so it can share his axes", () => {
    const spec = formulaSpec(base("x^2", { labels: { x: "velocity β", y: "clock deficit" } }));
    expect(spec.axes.x.label).toBe("velocity β");
    expect(spec.axes.y.label).toBe("clock deficit");
  });
});
