import { cn } from "@/lib/utils";
import { GREY, type SymbolDef, type SymbolId } from "./contract";
import { useSymbolHover } from "./hover";
import { Tex } from "./tex";

/** The variable key: one row per symbol (tex, meaning, unit, code spelling), in importance order. */
export function SymbolKey({
  symbols,
  colors,
  className,
  compact,
}: {
  symbols: SymbolDef[];
  colors: Record<SymbolId, string>;
  className?: string;
  compact?: boolean;
}) {
  const hovered = useSymbolHover((s) => s.id);
  const set = useSymbolHover((s) => s.set);
  return (
    <table className={cn("w-full table-fixed border-collapse text-xs", className)}>
      <tbody>
        {symbols.map((s) => {
          const c = colors[s.id] ?? GREY;
          const on = hovered === s.id;
          return (
            <tr
              key={s.id}
              onMouseEnter={() => set(s.id)}
              onMouseLeave={() => set(null)}
              className={cn("border-t border-line align-top first:border-t-0", on && "bg-surface-sunken")}
              style={on ? { boxShadow: `inset 2px 0 0 ${c}` } : undefined}
            >
              <td className="w-[22%] px-1.5 py-1" style={{ color: c }}>
                <Tex tex={`\\sym{${s.id}}{${s.tex}}`} colors={colors} />
              </td>
              <td className="px-1.5 py-1 text-ink">
                {s.meaning}
                {s.unit && <span className="ml-1 text-ink-muted">[{s.unit}]</span>}
              </td>
              {!compact && (
                <td className="w-[34%] px-1.5 py-1 font-mono break-words" style={{ color: c }}>
                  {s.code?.length ? s.code.join(", ") : <span className="text-ink-muted">—</span>}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
