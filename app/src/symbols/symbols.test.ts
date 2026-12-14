import katex from "katex";
import { describe, expect, it } from "vitest";
import { colorsFor } from "./colors";
import { assignColors, BAD, GREY, PALETTE } from "./contract";
import { parseSym, stripSym, symIds, symKey, symToKatex } from "./sym";
import { codeSymbolLines, tokenize } from "./tokenize";

describe("assignColors", () => {
  it("gives the two most important symbols teal and coral", () => {
    const c = assignColors(["a", "b", "c"], [["a", "b", "c"]]);
    expect(c.a).toBe(PALETTE[0]);
    expect(c.b).toBe(PALETTE[1]);
    expect(c.c).toBe(PALETTE[2]);
  });

  it("never gives symbols that meet the same color", () => {
    const groups = [
      ["a", "b", "c"],
      ["c", "d"],
      ["d", "e", "a"],
      ["f", "g", "h", "b"],
    ];
    const c = assignColors(["a", "b", "c", "d", "e", "f", "g", "h"], groups);
    for (const g of groups) expect(new Set(g.map((s) => c[s])).size).toBe(g.length);
  });

  it("keeps neighbouring key rows apart even when they never meet", () => {
    const c = assignColors(["a", "b", "c"], []);
    expect(c.a).not.toBe(c.b);
    expect(c.b).not.toBe(c.c);
    const off = assignColors(["a", "b"], [], { neighbours: false });
    expect(off.a).toBe(PALETTE[0]);
  });

  it("spreads symbols that never meet over the palette before reusing", () => {
    const ids = "abcdefgh".split("");
    const c = assignColors(ids, [], { neighbours: false });
    expect(new Set(Object.values(c)).size).toBe(8);
  });

  it("reuses the least-conflicting color past 8 mutually meeting symbols", () => {
    const ids = "abcdefghi".split("");
    const c = assignColors(ids, [ids]);
    expect(new Set(ids.slice(0, 8).map((s) => c[s])).size).toBe(8);
    expect(PALETTE).toContain(c.i);
  });

  it("never hands out BAD or GREY as a symbol color", () => {
    expect(PALETTE as readonly string[]).not.toContain(BAD);
    expect(PALETTE as readonly string[]).not.toContain(GREY);
    const ids = Array.from({ length: 30 }, (_, i) => `s${i}`);
    const c = assignColors(ids, [ids.slice(0, 12), ids.slice(10, 25)]);
    for (const v of Object.values(c)) {
      expect(v).not.toBe(BAD);
      expect(PALETTE).toContain(v);
    }
  });

  it("colors ids that only appear in groups, after the order", () => {
    const c = assignColors(["a"], [["a", "z"]]);
    expect(c.z).toBeDefined();
    expect(c.z).not.toBe(c.a);
  });
});

describe("\\sym parser", () => {
  it("finds top-level symbols with nested braces", () => {
    const h = parseSym("E = \\sym{m}{m_{0}} \\sym {c} {c^{2}}");
    expect(h.map((x) => [x.id, x.body])).toEqual([
      ["m", "m_{0}"],
      ["c", "c^{2}"],
    ]);
  });

  it("collects nested and repeated ids once, in order", () => {
    expect(symIds("\\sym{a}{x_{\\sym{b}{i}}} + \\sym{a}{x}")).toEqual(["a", "b"]);
  });

  it("does not match longer commands that start with sym", () => {
    expect(parseSym("\\symbol{a}{b}")).toEqual([]);
  });

  it("handles escaped braces inside a body", () => {
    expect(parseSym("\\sym{s}{\\{x\\}}")[0]?.body).toBe("\\{x\\}");
  });

  it("rewrites to colored KaTeX that renders with data-sym", () => {
    const k = symToKatex("\\sym{mu_0}{\\mu_0} I", { mu_0: "#1D9E75" });
    expect(k).toBe("\\htmlData{sym=mu_0}{\\textcolor{#1D9E75}{\\mu_0}} I");
    const html = katex.renderToString(k, { trust: true, strict: "ignore", throwOnError: false });
    expect(html).toContain('data-sym="mu_0"');
    expect(html).not.toContain("katex-error");
  });

  it("grays unassigned symbols and escapes unsafe ids", () => {
    expect(symToKatex("\\sym{a,b}{x}")).toContain(`sym=${symKey("a,b")}`);
    expect(symToKatex("\\sym{q}{x}")).toContain(GREY);
    expect(symKey("a,b")).not.toContain(",");
  });

  it("strips wrappers", () => {
    expect(stripSym("\\sym{a}{x^2}+1")).toBe("{x^2}+1");
  });
});

describe("code coloring", () => {
  const symbols = [
    { id: "sig", tex: "\\sigma", meaning: "", code: ["sig"] },
    { id: "bsig", tex: "\\sigma_b", meaning: "", code: ["b.sig"] },
    { id: "n", tex: "n", meaning: "", code: ["n"] },
  ];
  it("colors the longest spelling first and leaves operators gray", () => {
    const t = tokenize("y = b.sig * sig + min(n, 2)", symbols);
    const syms = t.filter((x) => x.kind === "sym").map((x) => [x.text, x.sym]);
    expect(syms).toEqual([
      ["b.sig", "bsig"],
      ["sig", "sig"],
      ["n", "n"],
    ]);
    expect(t.filter((x) => x.kind === "op").map((x) => x.text)).toEqual(["=", "*", "+", "min"]);
  });
  it("treats // as floor division in python and a comment in js", () => {
    expect(tokenize("a // b", [], "py").some((x) => x.kind === "cm")).toBe(false);
    expect(tokenize("a // b", [], "js").some((x) => x.kind === "cm")).toBe(true);
  });
  it("makes symbols on one line meet", () => {
    expect(codeSymbolLines("x = sig * n\ny = 1", symbols)).toEqual([["sig", "n"]]);
  });
  it("colorsFor keeps formula partners apart", () => {
    const c = colorsFor({
      symbols: [
        { id: "a", tex: "a", meaning: "" },
        { id: "b", tex: "b", meaning: "" },
        { id: "c", tex: "c", meaning: "" },
      ],
      formulas: [
        {
          id: "f",
          title: "",
          tex: "\\sym{a}{a} = \\sym{c}{c}",
          symbols: [],
          source: { file: "x" },
          origin: "agent",
        },
      ],
    });
    expect(c.a).not.toBe(c.c);
  });
});
