import katex from "katex";
import "katex/dist/katex.min.css";
import "./symbols.css";
import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import type { SymbolId } from "./contract";
import { useSymbolHover } from "./hover";
import { symKey, symToKatex } from "./sym";

const OPTS: katex.KatexOptions = {
  throwOnError: false,
  strict: "ignore",
  output: "html",
  trust: (c) => c.command === "\\htmlData",
};

export function renderTex(tex: string, colors?: Record<SymbolId, string>, block?: boolean): string {
  return katex.renderToString(symToKatex(tex, colors), { ...OPTS, displayMode: !!block });
}

/** Outlines `[data-sym]` elements under `el` that are the hovered symbol, and reports hovers back. */
export function useSymbolOutline(ref: React.RefObject<HTMLElement | null>, dep: unknown) {
  const hovered = useSymbolHover((s) => s.id);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the content (dep) changes
  useEffect(() => {
    const key = hovered == null ? null : symKey(hovered);
    for (const e of ref.current?.querySelectorAll<HTMLElement>("[data-sym]") ?? [])
      e.classList.toggle("tm-hot", e.dataset.sym === key);
  }, [hovered, dep, ref]);
}

function hoverHandlers(ids: Map<string, SymbolId>) {
  const set = useSymbolHover.getState().set;
  return {
    onMouseOver: (e: React.MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-sym]");
      if (el?.dataset.sym) set(ids.get(el.dataset.sym) ?? el.dataset.sym);
    },
    onMouseLeave: () => set(null),
  };
}

/**
 * KaTeX that understands `\sym{id}{tex}`: each symbol takes its key color, operators go gray, and
 * hovering a symbol (here, in a key row, a code view or a plot) outlines it everywhere at once.
 */
export function Tex({
  tex,
  colors,
  block,
  className,
}: {
  tex: string;
  colors?: Record<SymbolId, string>;
  block?: boolean;
  className?: string;
}) {
  const html = useMemo(() => renderTex(tex, colors, block), [tex, colors, block]);
  const ref = useRef<HTMLSpanElement>(null);
  useSymbolOutline(ref, html);
  const ids = useMemo(() => new Map(Object.keys(colors ?? {}).map((id) => [symKey(id), id])), [colors]);
  return (
    <span
      ref={ref}
      className={cn("tm-tex", block && "block overflow-x-auto py-1", className)}
      {...hoverHandlers(ids)}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: KaTeX output, escaped by KaTeX
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
