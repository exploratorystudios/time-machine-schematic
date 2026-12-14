import { useMemo, useRef } from "react";
import { cn } from "@/lib/utils";
import { GREY, type SymbolDef, type SymbolId } from "./contract";
import { useSymbolHover } from "./hover";
import { symKey } from "./sym";
import { useSymbolOutline } from "./tex";
import { tokenize } from "./tokenize";

/** Code with every symbol spelling colored like its key row (longest spelling first) and gray operators. */
export function CodeView({
  code,
  lang = "js",
  symbols,
  colors,
  startLine,
  className,
}: {
  code: string;
  lang?: string;
  symbols: SymbolDef[];
  colors: Record<SymbolId, string>;
  /** Show line numbers starting here. */
  startLine?: number;
  className?: string;
}) {
  const lines = useMemo(() => code.split("\n").map((l) => tokenize(l, symbols, lang)), [code, symbols, lang]);
  const ref = useRef<HTMLPreElement>(null);
  useSymbolOutline(ref, lines);
  const set = useSymbolHover((s) => s.set);
  const byKey = useMemo(() => new Map(symbols.map((s) => [symKey(s.id), s.id])), [symbols]);
  return (
    // biome-ignore lint/a11y/useKeyWithMouseEvents: hover-only highlight; the key rows carry the same info
    <pre
      ref={ref}
      className={cn(
        "tm-code overflow-x-auto rounded-control bg-surface-sunken p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-ink",
        className,
      )}
      onMouseOver={(e) => {
        const k = (e.target as HTMLElement).closest<HTMLElement>("[data-sym]")?.dataset.sym;
        if (k) set(byKey.get(k) ?? null);
      }}
      onMouseLeave={() => set(null)}
    >
      {lines.map((toks, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional
        <div key={i} className="flex gap-3">
          {startLine != null && (
            <span className="w-8 shrink-0 text-right text-ink-muted select-none">{startLine + i}</span>
          )}
          <span className="min-w-0">
            {toks.map((t, j) =>
              t.kind === "sym" && t.sym ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional
                <span key={j} data-sym={symKey(t.sym)} style={{ color: colors[t.sym] ?? GREY }}>
                  {t.text}
                </span>
              ) : t.kind === "txt" ? (
                t.text
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional
                <span key={j} className={`tm-${t.kind}`}>
                  {t.text}
                </span>
              ),
            )}
            {toks.length === 0 && " "}
          </span>
        </div>
      ))}
    </pre>
  );
}
