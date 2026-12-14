import katex from "katex";
import "katex/dist/katex.min.css";
import { createContext, useContext, useMemo } from "react";
import { colorSymbols } from "./tex-doc";

export interface PaperCtx {
  paperId: string;
  symbols: Record<string, string>;
  figureUrl: (src: string) => Promise<string | null>;
  reexport?: (plotId: string, src: string) => Promise<void>;
  /** Bumped when a figure file is replaced so views reload it. */
  figureVersion: number;
}

export const PaperContext = createContext<PaperCtx>({
  paperId: "",
  symbols: {},
  figureUrl: async () => null,
  figureVersion: 0,
});
export const usePaper = () => useContext(PaperContext);

const ENV_WRAP: Record<string, [string, string]> = {
  align: ["\\begin{aligned}", "\\end{aligned}"],
  "align*": ["\\begin{aligned}", "\\end{aligned}"],
  eqnarray: ["\\begin{aligned}", "\\end{aligned}"],
  "eqnarray*": ["\\begin{aligned}", "\\end{aligned}"],
  gather: ["\\begin{gathered}", "\\end{gathered}"],
  "gather*": ["\\begin{gathered}", "\\end{gathered}"],
};

export function renderMath(
  latex: string,
  display: boolean,
  symbols: Record<string, string>,
  env = "",
): string {
  const wrap = ENV_WRAP[env];
  const body = colorSymbols(
    latex.replace(/\\label\{[^{}]*\}/g, "").replace(/\\nonumber|\\notag/g, ""),
    symbols,
  );
  try {
    return katex.renderToString(wrap ? `${wrap[0]}${body}${wrap[1]}` : body, {
      displayMode: display,
      throwOnError: false,
      strict: "ignore",
      trust: false,
    });
  } catch (e) {
    return `<span class="text-bad">${String(e).replace(/</g, "&lt;")}</span>`;
  }
}

export function TexMath({
  latex,
  display = false,
  env = "",
}: {
  latex: string;
  display?: boolean;
  env?: string;
}) {
  const { symbols } = usePaper();
  const html = useMemo(() => renderMath(latex, display, symbols, env), [latex, display, symbols, env]);
  // biome-ignore lint/security/noDangerouslySetInnerHtml: KaTeX output with trust disabled
  return <span dangerouslySetInnerHTML={{ __html: html || "&nbsp;" }} />;
}
