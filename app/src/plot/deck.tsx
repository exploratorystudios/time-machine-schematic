// A stack of plots shown one (or two) at a time with a selector, instead of a page of canvases.
// Only the plots on screen are mounted, so twelve plots cost what one or two do.
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { PlotSpec } from "./contract";
import { PlotView } from "./plot-view";

/** One plot in a deck: a spec, a loader, or just an id the research registry knows. */
export interface DeckItem {
  id: string;
  title: string;
  /** The plot, or a function that makes it. Leave out for a research plotDef id. */
  spec?: PlotSpec | (() => PlotSpec | Promise<PlotSpec>);
  /** Where "Open in Plot workspace" points (a library key); defaults to the plot's own id. */
  link?: string;
}

export interface PlotDeckProps {
  /** Remembers the selection and the 1|2 choice under this id. */
  id: string;
  plots: (DeckItem | PlotSpec)[];
  /** Height of each plot, default 460. */
  height?: number;
  /** How many side by side to start with when nothing is remembered. */
  count?: 1 | 2;
  /** Draw an item yourself (e.g. a page's own plot card); the deck still only mounts the visible ones. */
  render?: (item: DeckItem, ctx: { height: number }) => ReactNode;
  className?: string;
}

const isSpec = (p: DeckItem | PlotSpec): p is PlotSpec => "series" in p && "axes" in p;
const asItem = (p: DeckItem | PlotSpec): DeckItem => (isSpec(p) ? { id: p.id, title: p.title, spec: p } : p);

type Saved = { at?: string; count?: 1 | 2 };
const storeKey = (id: string) => `tm-deck:${id}`;
function load(id: string): Saved {
  try {
    return JSON.parse(localStorage.getItem(storeKey(id)) ?? "{}") as Saved;
  } catch {
    return {};
  }
}
function keep(id: string, s: Saved) {
  try {
    localStorage.setItem(storeKey(id), JSON.stringify(s));
  } catch {}
}

/** Index after moving `step` from `i` in a deck of `n`, wrapping. */
export const deckStep = (i: number, step: number, n: number) => (n ? (((i + step) % n) + n) % n : 0);

// The deck `[` and `]` drive when focus is on the page itself: the one last pointed at, else the first.
const decks: string[] = [];
let lastDeck: string | null = null;

function DeckPlot({ item, height }: { item: DeckItem; height: number }) {
  const [state, setState] = useState<{ spec?: PlotSpec; error?: string }>(() =>
    item.spec && typeof item.spec !== "function" ? { spec: item.spec } : {},
  );
  useEffect(() => {
    if (item.spec && typeof item.spec !== "function") {
      setState({ spec: item.spec });
      return;
    }
    let live = true;
    setState({});
    const make = item.spec
      ? Promise.resolve().then(item.spec)
      : import("./workspace/use-library").then((m) => m.specFor(item.id));
    make.then(
      (spec) => live && setState({ spec }),
      (e: Error) => live && setState({ error: e.message }),
    );
    return () => {
      live = false;
    };
  }, [item]);
  if (state.spec) return <PlotView spec={state.spec} height={height} workspaceLink={item.link ?? true} />;
  return (
    <div
      className="grid place-items-center rounded-card border border-line bg-surface-raised p-6 text-sm text-ink-muted"
      style={{ height }}
    >
      {state.error ?? "Drawing…"}
    </div>
  );
}

/**
 * Shows one plot of a list at a time (or two side by side), with a searchable list of titles,
 * prev/next, `[` and `]`, and a "3 of 12" counter.
 */
export function PlotDeck({
  id,
  plots,
  height = 460,
  count: countDefault = 1,
  render,
  className,
}: PlotDeckProps) {
  const items = useMemo(() => plots.map(asItem), [plots]);
  const n = items.length;
  const [saved, setSaved] = useState<Saved>(() => load(id));
  const count: 1 | 2 = n < 2 ? 1 : (saved.count ?? countDefault);
  const found = items.findIndex((it) => it.id === saved.at);
  const at = Math.max(found, 0);
  const update = useCallback(
    (s: Saved) =>
      setSaved((cur) => {
        const next = { ...cur, ...s };
        keep(id, next);
        return next;
      }),
    [id],
  );
  // Keys can arrive faster than renders; step from the latest choice, not the last render's.
  const atRef = useRef(at);
  atRef.current = at;
  const go = useCallback(
    (i: number) => {
      if (!items[i]) return;
      atRef.current = i;
      update({ at: items[i]!.id });
    },
    [items, update],
  );
  const shown = count === 2 ? [at, deckStep(at, 1, n)] : [at];

  const me = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    decks.push(me);
    return () => {
      decks.splice(decks.indexOf(me), 1);
      if (lastDeck === me) lastDeck = null;
    };
  }, [me]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "[" && e.key !== "]") || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true]")) return;
      const el = t instanceof Element ? t : null;
      const inside = !!el && !!root.current?.contains(el);
      // Keys from inside another deck are that deck's; from anywhere else, the active deck's.
      const elsewhere = !inside && !!el?.closest("[data-plot-deck]");
      const mine = inside || (!elsewhere && (lastDeck ?? decks[0]) === me);
      if (!mine) return;
      e.preventDefault();
      go(deckStep(atRef.current, e.key === "]" ? 1 : -1, n));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n, go, me]);

  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items
      .map((it, i) => ({ it, i }))
      .filter(({ it }) => words.every((w) => it.title.toLowerCase().includes(w)));
  }, [items, q]);

  if (!n) return null;
  const current = items[at]!;
  return (
    <div
      ref={root}
      data-plot-deck={id}
      className={cn("flex flex-col gap-2", className)}
      onPointerEnter={() => {
        lastDeck = me;
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <DeckButton title="Previous plot ([)" onClick={() => go(deckStep(at, -1, n))} disabled={n < 2}>
          <ChevronLeft />
        </DeckButton>
        <Popover
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setQ("");
          }}
        >
          <PopoverTrigger
            className="flex h-7 max-w-[min(32rem,70vw)] min-w-0 items-center gap-1.5 rounded-control border border-line bg-surface px-2 text-left font-semibold text-ink hover:bg-ink/5"
            aria-label="Choose a plot"
          >
            <span className="min-w-0 truncate">{current.title}</span>
            <span className="text-ink-muted">▾</span>
          </PopoverTrigger>
          <PopoverContent align="start" className="flex w-80 flex-col gap-2 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-ink-muted" />
              <Input
                size="sm"
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && hits[0]) {
                    go(hits[0].i);
                    setOpen(false);
                  }
                }}
                placeholder={`Search ${n} plots`}
                aria-label="Search the plots"
                className="pl-7"
              />
            </div>
            <ul className="flex max-h-72 flex-col overflow-y-auto">
              {hits.map(({ it, i }) => (
                <li key={it.id}>
                  <button
                    type="button"
                    aria-current={i === at || undefined}
                    onClick={() => {
                      go(i);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-baseline gap-2 rounded-item px-2 py-1 text-left text-[13px] hover:bg-ink/6",
                      i === at && "bg-accent/12 font-semibold",
                    )}
                  >
                    <span className="w-6 shrink-0 text-right text-[10px] text-ink-muted tabular-nums">
                      {i + 1}
                    </span>
                    <span className="min-w-0 truncate">{it.title}</span>
                  </button>
                </li>
              ))}
              {!hits.length && <li className="px-2 py-3 text-center text-ink-muted">No plot matches.</li>}
            </ul>
          </PopoverContent>
        </Popover>
        <DeckButton title="Next plot (])" onClick={() => go(deckStep(at, 1, n))} disabled={n < 2}>
          <ChevronRight />
        </DeckButton>
        <span className="text-ink-muted tabular-nums" aria-live="polite">
          {count === 2 && n > 1 ? `${at + 1}–${shown[1]! + 1}` : at + 1} of {n}
        </span>
        {n > 1 && (
          <fieldset
            className="ml-auto flex rounded-control border border-line p-0.5"
            aria-label="Plots at once"
          >
            {([1, 2] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={count === c}
                title={c === 1 ? "One plot" : "Two side by side"}
                onClick={() => update({ count: c })}
                className={cn(
                  "h-6 w-7 rounded-[5px] tabular-nums",
                  count === c ? "bg-accent text-accent-ink" : "text-ink-muted hover:text-ink",
                )}
              >
                {c}
              </button>
            ))}
          </fieldset>
        )}
      </div>
      <div className={cn("grid gap-3", count === 2 && "lg:grid-cols-2")}>
        {shown.map((i) => {
          const it = items[i]!;
          return (
            <div key={it.id} className="min-w-0">
              {render ? render(it, { height }) : <DeckPlot item={it} height={height} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DeckButton({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-control border border-line bg-surface text-ink-muted hover:text-ink disabled:opacity-40 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}
