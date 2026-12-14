import { useEffect, useMemo, useRef, useState } from "react";
import type { PlotRecord } from "@/agent/api";
import { ChevronDown, ChevronRight, Gauge, Pin, Search } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PART_EXTRA } from "@/machine/parts";
import { useParts } from "@/machine/toolkit";
import { cardFor, figureOf, isFollower, leadOf } from "@/research/engineering";
import { groups } from "@/research/registry";
import { QuantityTag } from "@/research/ui/clock-tags";
import { FIELD, Segmented } from "../controls";
import {
  flatOrder,
  type LibraryEntry,
  type LibrarySection,
  libraryChips,
  librarySections,
  type PartGroupLike,
  pageChips,
  pageSections,
  partChips,
  partSections,
  searchLibrary,
} from "./library";
import { useThumb } from "./use-library";

const KIND: Record<LibraryEntry["kind"], { label: string; color: string; title: string }> = {
  research: { label: "Austin", color: "#378ADD", title: "Computed from Austin's model" },
  formula: { label: "Yours", color: "#C2477A", title: "A formula you typed, not Austin's" },
  agent: { label: "Agent", color: "#BA7517", title: "Made by the agent, not Austin's" },
  saved: { label: "Saved", color: "#7F77DD", title: "Saved to your plot library" },
  adhoc: { label: "Page", color: "#888780", title: "Opened from another page" },
};

/** Where a plot comes from, as a small dot + word. */
export function KindBadge({ kind, className }: { kind: LibraryEntry["kind"]; className?: string }) {
  const k = KIND[kind];
  return (
    <span
      title={k.title}
      className={cn("inline-flex shrink-0 items-center gap-1 text-[10px] font-medium", className)}
      style={{ color: k.color }}
    >
      <span className="size-1.5 rounded-full" style={{ background: k.color }} />
      {k.label}
    </span>
  );
}

function useVisible<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), {
      rootMargin: "200px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

export function Thumb({
  entry,
  agent,
  className,
}: {
  entry: LibraryEntry;
  agent: PlotRecord[];
  className?: string;
}) {
  const [ref, seen] = useVisible<HTMLSpanElement>();
  const url = useThumb(entry, agent, seen);
  return (
    <span
      ref={ref}
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-surface text-ink-muted/60 [&_svg]:size-4",
        className,
      )}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} /> : <Gauge />}
    </span>
  );
}

function Row({
  entry,
  agent,
  selected,
  cursor,
  pinned,
  compact,
  onOpen,
  onPin,
}: {
  entry: LibraryEntry;
  agent: PlotRecord[];
  selected: boolean;
  cursor: boolean;
  pinned: boolean;
  compact: boolean;
  onOpen: () => void;
  onPin: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (cursor) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [cursor]);
  const id = entry.kind === "research" ? entry.key : "";
  const figure = figureOf(id);
  const card = cardFor(id);
  const title = figure?.title ?? entry.title;
  const facts = [
    figure ? `${figure.views.length} views` : null,
    `${entry.dims}D`,
    entry.params.length ? `${entry.params.length} slider${entry.params.length > 1 ? "s" : ""}` : null,
    entry.heavy ? "full solver" : null,
  ].filter(Boolean);
  return (
    <li
      ref={ref}
      data-key={entry.key}
      className={cn(
        // Rows off screen skip layout and paint, which keeps a few hundred of them cheap.
        "group relative flex items-center gap-2 rounded-item px-1.5 [content-visibility:auto]",
        compact ? "py-1 [contain-intrinsic-size:auto_34px]" : "py-1.5 [contain-intrinsic-size:auto_54px]",
        selected ? "bg-accent/12" : "hover:bg-ink/6",
        cursor && "ring-1 ring-accent/60 ring-inset",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected || undefined}
        className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none"
      >
        {!compact && <Thumb entry={entry} agent={agent} className="h-10 w-16" />}
        <span className={cn("flex min-w-0 flex-1", compact ? "items-center gap-2" : "flex-col")}>
          <span
            className={cn(
              // Two lines before it clips: one line cut most titles to their first two words.
              "min-w-0 text-sm leading-snug",
              compact ? "truncate" : "line-clamp-2",
              selected ? "font-semibold text-ink" : "text-ink",
            )}
            title={title}
          >
            {title}
          </span>
          {compact ? (
            <span className="ml-auto shrink-0 text-[10px] text-ink-muted">{entry.dims}D</span>
          ) : (
            <span className="flex items-center gap-1.5 text-[11px] text-ink-muted">
              {card ? <QuantityTag q={card.q} /> : <KindBadge kind={entry.kind} />}
              <span className="truncate">{facts.join(" · ")}</span>
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={onPin}
        title={pinned ? "Unpin from compare" : "Pin to compare"}
        aria-label={pinned ? `Unpin ${entry.title} from compare` : `Pin ${entry.title} to compare`}
        aria-pressed={pinned}
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-control hover:bg-ink/10 [&_svg]:size-4",
          pinned
            ? "text-accent"
            : "text-ink-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        )}
      >
        <Pin />
      </button>
    </li>
  );
}

/** Past this many plots the tree opens with only the current section unfolded. */
export const BIG_LIBRARY = 60;
const COMPACT_KEY = "tm-plot-library-compact";
const SCOPE_KEY = "tm-plot-library-scope";
const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * The left pane: search, filter chips and the tree of everything plottable. Grouped like the
 * research topic map, or by his original pages with their demos in page order; then the agent's
 * plots, then saved ones.
 */
export function LibraryPane({
  entries: everything,
  agent,
  q,
  group,
  by,
  onQuery,
  onGroup,
  onBy,
  selected,
  cursor,
  pinned,
  onOpen,
  onPin,
  onOrder,
  searchRef,
}: {
  entries: LibraryEntry[];
  agent: PlotRecord[];
  q: string;
  group: string | undefined;
  /** Grouping: the machine's parts in build order, the research topic map, or his original pages. */
  by: "part" | "topic" | "page";
  onQuery: (q: string) => void;
  onGroup: (g: string | undefined) => void;
  onBy: (by: "part" | "topic" | "page") => void;
  selected: string | undefined;
  cursor: string | undefined;
  pinned: string[];
  onOpen: (key: string) => void;
  onPin: (key: string) => void;
  /** Reports the order shown, which is what up/down and [ ] walk. */
  onOrder: (order: LibraryEntry[]) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
}) {
  // Sections the user folded or unfolded by hand; the rest follow the default below.
  const [folded, setFolded] = useState<Map<string, boolean>>(() => new Map());
  // Core simulations by default; a search, or the plot that is open, reaches everything.
  const [scope, setScope] = useState<"core" | "all">(() => (stored(SCOPE_KEY) === "all" ? "all" : "core"));
  const hasCore = useMemo(() => everything.some((e) => e.core), [everything]);
  const narrowed = hasCore && scope === "core" && q.trim().length === 0;
  // The machine's parts and the plots that show each, from the toolkit's parts list and the Machine pages.
  const { groups: kit } = useParts();
  const machine = useMemo<PartGroupLike[]>(
    () =>
      kit.map((g) => ({
        title: g.title,
        parts: g.items.map((p) => {
          const x = PART_EXTRA[p.id];
          return { id: p.id, name: p.name, plots: x ? x.plots.map((q) => q.id) : [] };
        }),
      })),
    [kit],
  );
  const byPart = by === "part" && machine.length > 0;
  // In the parts view every plot of a part is listed, core or not.
  const partKeys = useMemo(
    () => new Set(byPart ? machine.flatMap((g) => g.parts.flatMap((p) => p.plots)) : []),
    [machine, byPart],
  );
  const entries = useMemo(
    () =>
      narrowed
        ? everything.filter(
            (e) => e.core || e.kind !== "research" || e.key === selected || partKeys.has(e.key),
          )
        : everything,
    [everything, narrowed, selected, partKeys],
  );
  const pickScope = (to: "core" | "all") => {
    setScope(to);
    try {
      localStorage.setItem(SCOPE_KEY, to);
    } catch {}
  };
  const [compact, setCompact] = useState(() => {
    const saved = stored(COMPACT_KEY);
    return saved === null ? entries.length > 150 : saved === "1";
  });
  const hasPages = useMemo(() => entries.some((e) => e.demos.length > 0), [entries]);
  const paged = by === "page" && hasPages;
  const chips = useMemo(
    () =>
      paged
        ? pageChips(entries)
        : byPart
          ? partChips(partSections(entries, machine, groups))
          : libraryChips(entries, groups),
    [entries, paged, byPart, machine],
  );
  const sections: LibrarySection[] = useMemo(() => {
    if (byPart) {
      const all = partSections(searchLibrary(entries, { q }), machine, groups);
      return group ? all.filter((s) => s.id === group) : all;
    }
    const hits = searchLibrary(entries, { q, group });
    return paged ? pageSections(hits) : librarySections(hits, groups);
  }, [entries, q, group, paged, byPart, machine]);
  const searching = q.trim().length > 0;
  const big = entries.length > BIG_LIBRARY;
  const isOpen = (s: LibrarySection) =>
    searching ||
    (folded.get(s.id) ??
      (!big ||
        !!group ||
        s.runs.some((r) =>
          r.entries.some((e) => e.key === selected || (!!selected && e.key === leadOf(selected))),
        )));
  const open = new Set(sections.filter(isOpen).map((s) => s.id));
  const openSig = [...open].join("|");
  const order = useMemo(() => {
    const ids = new Set(openSig.split("|"));
    // A plot that redraws two demos is listed twice; the keyboard walks it once.
    const seen = new Set<string>();
    return flatOrder(sections.filter((s) => ids.has(s.id))).filter(
      (e) => !seen.has(e.key) && seen.add(e.key),
    );
  }, [sections, openSig]);
  useEffect(() => onOrder(order), [order, onOrder]);
  const total = order.length;
  // By part, a figure's views count once, as the library lists them.
  const listed = byPart ? entries.filter((e) => !isFollower(e.key)).length : entries.length;
  const shown = sections.reduce((n, s) => n + s.count, 0);
  const allOpen = sections.every((s) => open.has(s.id));
  const foldAll = (to: boolean) => setFolded(new Map(sections.map((s) => [s.id, to])));
  const flipCompact = () =>
    setCompact((c) => {
      try {
        localStorage.setItem(COMPACT_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });

  return (
    <aside
      aria-label="Plot library"
      className="flex h-full w-72 shrink-0 flex-col border-r border-line bg-surface-sunken/40"
    >
      <div className="flex flex-col gap-2 p-2.5 pb-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            ref={searchRef}
            data-shortcut="find"
            value={q}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search plots, topics, functions"
            aria-label="Search the plot library"
            className="pr-8 pl-9"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-line px-1 font-mono text-[11px] text-ink-muted">
            /
          </kbd>
        </div>
        {hasCore && (
          <Segmented
            label="How much of the library to list"
            value={scope}
            onChange={pickScope}
            options={[
              { value: "core", label: "Core simulations", title: "One live simulation per temporal system" },
              {
                value: "all",
                label: `Everything ${everything.length}`,
                title: "Every readout, sweep and variant as well",
              },
            ]}
          />
        )}
        <div className="flex gap-1.5">
          <select
            aria-label={
              paged ? "Filter by original page" : byPart ? "Filter by build step" : "Filter by topic group"
            }
            value={group ?? ""}
            onChange={(e) => onGroup(e.target.value || undefined)}
            className={cn(FIELD, "w-0 flex-1 pr-1")}
          >
            <option value="">
              {paged ? "All pages" : byPart ? "All parts" : "All topics"} ({listed})
            </option>
            {chips.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.count})
              </option>
            ))}
          </select>
          <select
            aria-label="Group the library"
            title="Group by the machine's parts in build order, like the research topic map, or by his original pages"
            value={by}
            onChange={(e) => {
              const v = e.target.value;
              const id = v === "page" ? "page" : v === "topic" ? "topic" : "part";
              if (by === id) return;
              setFolded(new Map());
              onBy(id);
            }}
            className={cn(FIELD, "w-[7.5rem] shrink-0 pr-1")}
          >
            <option value="part">By part</option>
            <option value="topic">By topic</option>
            {hasPages && <option value="page">By page</option>}
          </select>
        </div>
        <div className="flex items-center gap-3 px-0.5 text-xs text-ink-muted">
          <span className="tabular-nums" aria-live="polite">
            {shown === listed || (paged && !searching && !group)
              ? `${listed} plots`
              : `${total || shown} of ${listed} plots`}
          </span>
          <span className="flex-1" />
          <button type="button" className="hover:text-ink" onClick={() => foldAll(!allOpen)}>
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
          <button
            type="button"
            className="hover:text-ink"
            aria-pressed={compact}
            title="Compact rows: titles only, no thumbnails"
            onClick={flipCompact}
          >
            {compact ? "Thumbnails" : "Compact"}
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3" data-library-list>
        {shown === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-ink-muted">
            No plot matches{searching ? ` “${q.trim()}”` : ""}.
            {(searching || group) && (
              <button
                type="button"
                className="ml-1 text-accent hover:underline"
                onClick={() => {
                  onQuery("");
                  onGroup(undefined);
                }}
              >
                Clear filters
              </button>
            )}
          </p>
        ) : (
          sections.map((s) => {
            const isOn = open.has(s.id);
            return (
              <section key={s.id} className="mt-1.5">
                <button
                  type="button"
                  aria-expanded={isOn}
                  onClick={() => setFolded((f) => new Map(f).set(s.id, !isOn))}
                  className="sticky top-0 z-10 flex min-h-8 w-full items-center gap-1.5 rounded-item bg-surface-sunken px-1.5 py-1 text-left text-xs font-semibold text-ink-muted hover:text-ink [&_svg]:size-4 [&_svg]:shrink-0"
                >
                  {isOn ? <ChevronDown /> : <ChevronRight />}
                  <span className="line-clamp-2 min-w-0 flex-1" title={s.title}>
                    {s.title}
                  </span>
                  <span className="font-normal tabular-nums opacity-70">{s.count}</span>
                </button>
                {isOn && s.note && (
                  <p className="px-2 pt-1 pb-0.5 text-[11px] leading-snug text-ink-muted">{s.note}</p>
                )}
                {isOn &&
                  s.runs.map((r) => (
                    <div key={r.topic ?? "all"} className="ml-2 border-l border-line pl-1.5">
                      {r.title && (
                        <div
                          className="line-clamp-2 px-1.5 pt-2 pb-0.5 text-[11px] tracking-wide text-ink-muted uppercase"
                          title={r.where ? `${r.title} (${r.where})` : r.title}
                        >
                          {r.title}
                        </div>
                      )}
                      <ul className="flex flex-col gap-px">
                        {r.entries.map((e) => (
                          <Row
                            key={e.key}
                            entry={e}
                            agent={agent}
                            selected={e.key === selected || (!!selected && e.key === leadOf(selected))}
                            cursor={e.key === cursor}
                            pinned={pinned.includes(e.key)}
                            compact={compact}
                            onOpen={() => onOpen(e.key)}
                            onPin={() => onPin(e.key)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
              </section>
            );
          })
        )}
      </div>
    </aside>
  );
}
