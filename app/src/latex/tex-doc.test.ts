import { describe, expect, it } from "vitest";
import article from "./__fixtures__/article.tex?raw";
import note from "./__fixtures__/note.tex?raw";
import outline from "./__fixtures__/outline.tex?raw";
import temporal from "./__fixtures__/temporal.tex?raw";
import { colorSymbols, type PMNode, parseTex, serializeTex } from "./tex-doc";

const roundTrip = (src: string) => serializeTex(parseTex(src)).text;
const types = (src: string) => (parseTex(src).doc.content ?? []).map((n) => n.type);

describe("LaTeX -> rich doc -> LaTeX", () => {
  it.each([
    ["article", article],
    ["note", note],
    ["temporal", temporal],
    ["outline", outline],
  ])("round-trips the %s template exactly", (_, src) => {
    expect(roundTrip(src)).toBe(src);
  });

  it("maps the template to rich nodes, not raw blocks", () => {
    expect(types(article)).toEqual([
      "rawBlock", // \maketitle
      "envBlock", // abstract
      "heading",
      "paragraph",
      "heading",
      "paragraph",
      "mathDisplay",
      "heading",
      "bulletList",
      "heading",
      "paragraph",
      "rawBlock",
      "rawBlock",
    ]);
    const p = parseTex(article).doc.content?.[5] as PMNode;
    expect(p.content?.map((n) => n.type)).toContain("mathInline");
  });

  const cases: [string, string][] = [
    ["marks nest", "A \\textbf{bold \\emph{both} more} and \\textit{it} \\texttt{x\\_y}."],
    ["escapes", "50\\% of \\$5 \\& \\#1 \\{a\\} a\\_b \\textbackslash{} \\textasciitilde{} x~y"],
    ["citations and refs", "See \\cite{a,b} and \\citep{c}, Fig.~\\ref{fig:x} and \\eqref{eq:1}."],
    ["unknown commands stay raw", "Text \\footnote{a \\emph{note}} \\url{https://x.y} \\LaTeX{} done."],
    ["inline math both delims", "Let $a_b^2$ and \\(c = d\\) hold, with $\\$$ escaped."],
    ["comments", "Line one % a comment\ncontinues here."],
    ["hard break", "first\\\\\nsecond"],
    ["heading with label", "\\section{Intro}\\label{sec:intro}\n\n\\subsection*{Sub $x$}"],
    [
      "nested lists",
      "\\begin{enumerate}\n  \\item one\n  \\begin{itemize}\n    \\item inner\n  \\end{itemize}\n  \\item two\n\\end{enumerate}",
    ],
    ["display math kinds", "\\[\nx = 1\n\\]\n\n\\begin{align*}\na &= b \\\\\nc &= d\n\\end{align*}"],
    [
      "figure",
      "\\begin{figure}[htbp]\n  \\centering\n  % plot: p1 | Drift | measured | exported 2026-12-12\n  \\includegraphics[width=0.85\\linewidth]{figures/plot-p1.pdf}\n  \\caption{Drift vs $t$.}\n  \\label{fig:p1}\n\\end{figure}",
    ],
    [
      "table",
      "\\begin{table}[h]\n  \\centering\n  \\caption{Numbers}\n  \\begin{tabular}{lr}\n    \\toprule\n    a & b \\\\\n    \\midrule\n    1 & $2$ \\\\\n    \\bottomrule\n  \\end{tabular}\n  \\label{tab:n}\n\\end{table}",
    ],
    ["unknown env is raw", "\\begin{tikzpicture}\n\\draw (0,0) -- (1,1);\n\\end{tikzpicture}"],
    ["verbatim-like env is raw", "\\begin{verbatim}\n  keep   this  % exactly\n\\end{verbatim}"],
    ["odd figure stays raw", "\\begin{figure}\n\\includegraphics{a.png}\n\\vspace{2mm}\n\\end{figure}"],
  ];

  it.each(cases)("is stable for %s", (_, body) => {
    const once = roundTrip(body);
    expect(roundTrip(once)).toBe(once);
    // nothing dropped: same non-whitespace characters
    expect(once.replace(/\s+/g, "")).toBe(body.replace(/\s+/g, ""));
  });

  it("keeps raw source byte-exact", () => {
    const v = "\\begin{verbatim}\n  keep   this  % exactly\n\\end{verbatim}";
    expect(roundTrip(v)).toBe(`${v}\n`);
  });

  it("gives each top-level block its source lines", () => {
    const { text, lines } = serializeTex(parseTex(article));
    const all = text.split("\n");
    const [a, b] = lines[6] as [number, number]; // the equation
    expect(all[a - 1]).toBe("\\begin{equation}");
    expect(all[b - 1]).toBe("\\end{equation}");
  });
});

describe("colorSymbols", () => {
  it("replaces \\sym with key colors and greys unknown ids", () => {
    expect(colorSymbols("\\sym{x}{x^2} + \\sym{q}{\\sym{x}{y}}", { x: "#1D9E75" })).toBe(
      "\\textcolor{#1D9E75}{x^2} + \\textcolor{#888780}{\\textcolor{#1D9E75}{y}}",
    );
  });
});

describe("source lines", () => {
  it("records where each top-level block starts in the original source", () => {
    const src =
      "\\begin{document}\n\nPara one\ncontinues.\n\\bibliographystyle{plain}\n  \\undefined\n\\bibliography{refs}\n\\end{document}\n";
    const d = parseTex(src);
    expect(d.doc.content?.map((n) => n.type)).toEqual(["paragraph", "rawBlock", "paragraph", "rawBlock"]);
    expect(d.starts).toEqual([3, 5, 6, 7]);
  });
});
