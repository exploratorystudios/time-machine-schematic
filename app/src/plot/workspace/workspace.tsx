import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import type { PlotRecord } from "@/agent/api";
import { Pencil, Pin, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Inspector } from "@/components/ui/inspector";
import { formatKeys } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { shortcutKeys } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { PART_EXTRA } from "@/machine/parts";
import { legacyPlot } from "@/research/core";
import { figureOf } from "@/research/engineering";
import { groups, plotDefById, symbolColors } from "@/research/registry";
import { useSettings } from "@/stores/settings";
import type { PlotSpec } from "../contract";
import { EdgeTab, PanelGlyph } from "../controls";
import { defaultParams, type Extent, resolveSeries, type Scales, withAxisRange } from "../data";
import type { Nav } from "../engine";
import type { UserFormula } from "../formula/spec";
import { blankFormula, useUserFormulas } from "../formula/store";
import { PlotView, type PlotViewHandle } from "../plot-view";
import type { Window2D } from "../view2d";
import { stashedSpec } from "./adhoc";
import { FormulaBar, useFormulaDraft } from "./formula-bar";
import { InspectorPane } from "./inspector-pane";
import {
  adhocEntry,
  allAxesMatch,
  formulaKey,
  type LibraryEntry,
  neighbour,
  overlaySpec,
  parseKey,
} from "./library";
import { KindBadge, LibraryPane } from "./library-pane";
import { pushRecent, recentPlots } from "./recent";
import {
  type CompareLayout,
  decodeParams,
  encodeParams,
  formatPinned,
  MAX_PINNED,
  type PlotSearch,
  parsePinned,
  togglePinned,
} from "./url";
import { type SpecState, useLibrary, useSpecs } from "./use-library";

const IDLE_FORMULA = blankFormula();
/** The library and inspector toggles: full size, tinted while their panel is open. */
const TOGGLE = "shrink-0 text-ink-muted aria-pressed:bg-accent/12 aria-pressed:text-accent [&_svg]:size-5";

/** Per-plot view state for the session, so switching plots (or pages) and coming back keeps it. */
const useWorkspace = create<{
  params: Record<string, Record<string, number>>;
  scales: Record<string, Scales>;
  colormap: Record<string, string | undefined>;
  /** Heavy plots: the slider values his solver last ran at. */
  compute: Record<string, Record<string, number>>;
  libraryOpen: boolean;
  set: (patch: Partial<{ libraryOpen: boolean }>) => void;
  setParams: (key: string, p: Record<string, number>) => void;
  setScales: (key: string, s: Scales) => void;
  setColormap: (key: string, c: string | undefined) => void;
  setCompute: (key: string, p: Record<string, number>) => void;
}>((set) => ({
  params: {},
  scales: {},
  colormap: {},
  compute: {},
  libraryOpen: true,
  set: (patch) => set(patch),
  setParams: (key, p) => set((s) => ({ params: { ...s.params, [key]: p } })),
  setScales: (key, v) => set((s) => ({ scales: { ...s.scales, [key]: v } })),
  setColormap: (key, c) => set((s) => ({ colormap: { ...s.colormap, [key]: c } })),
  setCompute: (key, p) => set((s) => ({ compute: { ...s.compute, [key]: p } })),
}));

const NO_SCALES: Scales = {};
const OVERLAY_HINT = "Overlay needs the same quantity on each axis of every pinned plot";

/** Research plots share the app-wide symbol colors; other plots color from their own spec. */
const colorsOf = (key: string) => (parseKey(key).kind === "research" ? symbolColors : undefined);

/** What Compute costs: the registry's measured time when it has one. */
function slowNote(key: string) {
  const def = plotDefById.get(parseKey(key).id) as { slowSeconds?: number } | undefined;
  const s = def?.slowSeconds;
  if (!s) return "This one runs his full solver several times (a few seconds).";
  return `This one runs his full solver, about ${s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`}. The page freezes while it runs.`;
}

function StageMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-card border border-line bg-surface-raised p-6 text-center text-sm text-ink-muted">
      {children}
    </div>
  );
}

/** One plot filling its pane: the drawing, or why there isn't one yet. */
function PlotPane({
  entry,
  state,
  onCompute,
  handle,
  onNav,
  onWindow,
  headerExtra,
  actionsHost,
  summaryHost,
  onExtent,
  onLibrary,
}: {
  entry: LibraryEntry;
  state: SpecState;
  onCompute: () => void;
  handle?: React.Ref<PlotViewHandle>;
  onNav?: (n: Nav) => void;
  onWindow?: (w: Window2D) => void;
  headerExtra?: React.ReactNode;
  actionsHost?: HTMLElement | null;
  summaryHost?: HTMLElement | null;
  onExtent?: (e: Extent) => void;
  onLibrary?: () => void;
}) {
  const params = useWorkspace((s) => s.params[entry.key]);
  const scales = useWorkspace((s) => s.scales[entry.key]) ?? NO_SCALES;
  const colormap = useWorkspace((s) => s.colormap[entry.key]);
  const { setParams, setScales } = useWorkspace.getState();
  if (state.status === "needs-compute")
    return (
      <StageMessage>
        <p className="font-semibold text-ink">{entry.title}</p>
        <p>{slowNote(entry.key)}</p>
        <Button variant="secondary" onClick={onCompute}>
          Compute
        </Button>
      </StageMessage>
    );
  if (state.status === "error")
    return (
      <StageMessage>
        <p className="font-semibold text-ink">{entry.title}</p>
        <p className="text-bad">{state.message}</p>
      </StageMessage>
    );
  if (state.status === "loading")
    return (
      <StageMessage>
        <Spinner />
        <p>{entry.heavy ? "Running his solver…" : "Loading his model…"}</p>
      </StageMessage>
    );
  const spec = state.spec;
  return (
    <PlotView
      key={entry.key}
      spec={spec}
      colors={colorsOf(entry.key)}
      fill
      // The inspector holds every setting; play and pause sit in the plot's header.
      noProperties
      outliner={spec.series.length > 1 ? undefined : false}
      workspaceLink={false}
      params={params ?? defaultParams(spec.params)}
      onParamsChange={(p) => setParams(entry.key, p)}
      scales={scales}
      onScalesChange={(s) => setScales(entry.key, s)}
      colormap={colormap}
      handle={handle}
      onNav={onNav}
      onWindow={onWindow}
      headerExtra={headerExtra}
      actionsHost={actionsHost}
      summaryHost={summaryHost}
      onExtent={onExtent}
      onLibrary={onLibrary}
    />
  );
}

const SHORTCUTS: [string, string][] = [
  ["/", "Search the library"],
  ["↑ ↓", "Move through the library"],
  ["Enter", "Open the highlighted plot"],
  ["[  ]", "Previous / next plot"],
  ["P", "Pin or unpin the plot for compare"],
  ["F", "Formula bar: type a formula and plot it"],
  ["?", "This list"],
  ["⌥⌘L  ⌥⌘I", "Library / inspector (Ctrl+Alt+L, Ctrl+Alt+I elsewhere)"],
  ["N", "Maximized plot: its properties"],
  ["Ctrl+Space", "Maximize the plot (Esc restores)"],
  ["T", "Outliner: show, hide and solo series"],
  [". or Home", "Frame everything"],
  ["1 3 7", "3D: front, right, top (Ctrl for the opposite side)"],
  ["5", "3D: perspective / orthographic"],
  ["2 4 6 8", "3D: orbit in steps"],
  ["Drag / Shift-drag", "Orbit or pan (2D: pan)"],
  ["Click, then scroll", "Zoom at the cursor"],
  ["Space", "Animated plots: play / pause"],
];

function ShortcutsHelp({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className="grid size-9 shrink-0 place-items-center rounded-control border border-line bg-surface font-mono text-sm text-ink-muted hover:text-ink"
          >
            ?
          </button>
        }
      />
      <PopoverContent align="end" className="w-96 p-3">
        <PopoverTitle>Keyboard shortcuts</PopoverTitle>
        <dl className="mt-2 grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-1 text-xs">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded border border-line bg-surface-sunken px-1.5 py-0.5 font-mono text-[11px] whitespace-nowrap">
                  {k}
                </kbd>
              </dt>
              <dd className="text-ink-muted">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 text-[11px] text-ink-muted">
          Plot keys act on the plot you last clicked. Library keys work anywhere outside a text field.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The Plot workspace: the library of everything plottable on the left, the plot (or 2 to 4 pinned
 * plots) in the middle, the inspector on the right. Selection, slider values and the compare board
 * live in `search`, so any page can link here.
 */
export function PlotWorkspace({
  search,
  setSearch,
}: {
  search: PlotSearch;
  setSearch: (patch: Partial<PlotSearch>, opts?: { replace?: boolean }) => void;
}) {
  const { entries, agent } = useLibrary();
  const ws = useWorkspace();
  const byKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);
  const find = useCallback(
    (key: string | undefined): LibraryEntry | undefined => {
      if (!key) return undefined;
      const hit = byKey.get(key);
      if (hit) return hit;
      const kind = parseKey(key).kind;
      if (kind === "adhoc") {
        const s = stashedSpec(key);
        return s && adhocEntry(key, s);
      }
      // Agent and saved lists arrive a moment after the page; hold the place until they do.
      if (kind === "agent" || kind === "saved")
        return {
          key,
          kind,
          title: "Loading…",
          group: kind,
          topics: [],
          dims: 2,
          params: [],
          demos: [],
          text: "",
        };
      return undefined;
    },
    [byKey],
  );

  const pinnedAll = useMemo(() => parsePinned(search.cmp), [search.cmp]);
  const pinned = useMemo(() => pinnedAll.filter((k) => find(k)), [pinnedAll, find]);
  const comparing = pinned.length >= 2;
  const layout: CompareLayout = search.layout ?? "side";

  // Nothing in the URL: jump back in where you left off, else the start of the build (step 1's first plot).
  const start = Object.values(PART_EXTRA)[0]?.plots[0]?.id;
  const fallback =
    recentPlots().find((k) => byKey.has(k)) ?? (start && byKey.has(start) ? start : entries[0]?.key);
  const requested = search.id && find(search.id) ? search.id : undefined;
  const focusedKey =
    comparing && (!requested || !pinned.includes(requested)) ? pinned[0] : (requested ?? fallback);
  const focused = find(focusedKey);
  const figure = focused?.kind === "research" ? figureOf(focused.key) : undefined;
  const unknown = search.id && !find(search.id) ? search.id : undefined;

  useEffect(() => {
    if (!search.id && focusedKey) setSearch({ id: focusedKey }, { replace: true });
  }, [search.id, focusedKey, setSearch]);
  // A retired id (an old link or recent) opens the plot that replaced it, with the same view picked.
  useEffect(() => {
    const moved = unknown ? legacyPlot(unknown) : undefined;
    if (moved) setSearch(moved, { replace: true });
  }, [unknown, setSearch]);
  useEffect(() => {
    if (focusedKey && byKey.has(focusedKey)) pushRecent(focusedKey);
  }, [focusedKey, byKey]);

  const shownKeys = useMemo(
    () => (comparing ? pinned : focusedKey ? [focusedKey] : []),
    [comparing, pinned, focusedKey],
  );
  const states = useSpecs(shownKeys, agent, ws.compute);
  const focusedState: SpecState = (focusedKey && states[focusedKey]) || { status: "loading" };
  const focusedSpec = focusedState.status === "ready" ? focusedState.spec : null;
  const paramDefs = focusedSpec?.params ?? focused?.params ?? [];
  const params = useMemo(
    () => ({ ...defaultParams(paramDefs), ...(focusedKey ? ws.params[focusedKey] : undefined) }),
    [paramDefs, focusedKey, ws.params],
  );

  // URL → sliders (a deep link, back/forward). `wrote` is what this page put there itself.
  const wrote = useRef<string | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the link changes, not on every slider tick
  useEffect(() => {
    if (!focusedKey || focusedKey !== search.id || search.p === wrote.current) return;
    const defs = find(focusedKey)?.params.length ? find(focusedKey)!.params : paramDefs;
    if (!defs.length) return;
    const next = { ...defaultParams(defs), ...decodeParams(search.p, defs) };
    wrote.current = search.p;
    if (encodeParams(next, defs) !== encodeParams(ws.params[focusedKey], defs))
      ws.setParams(focusedKey, next);
  }, [focusedKey, search.id, search.p, paramDefs.length]);

  // Sliders → URL, a beat after the last change.
  const encoded = focusedKey ? encodeParams(ws.params[focusedKey], paramDefs) : undefined;
  useEffect(() => {
    if (!focusedKey || focusedKey !== search.id || encoded === search.p) return;
    const id = setTimeout(() => {
      wrote.current = encoded;
      setSearch({ p: encoded }, { replace: true });
    }, 250);
    return () => clearTimeout(id);
  }, [encoded, focusedKey, search.id, search.p, setSearch]);

  const paramsFor = useCallback(
    (key: string) => encodeParams(useWorkspace.getState().params[key], find(key)?.params),
    [find],
  );

  const open = useCallback(
    (key: string) => {
      const p = paramsFor(key);
      wrote.current = p;
      // While comparing, opening another plot swaps it into the focused pane.
      const cmp =
        comparing && !pinned.includes(key) && focusedKey
          ? formatPinned(pinned.map((k) => (k === focusedKey ? key : k)))
          : search.cmp;
      setSearch({ id: key, p, cmp });
    },
    [comparing, pinned, focusedKey, search.cmp, setSearch, paramsFor],
  );

  const pin = useCallback(
    (key: string) => {
      let next: string[];
      if (pinned.includes(key)) {
        next = togglePinned(pinned, key);
        if (next.length < 2 && comparing) next = [];
      } else if (pinned.length === 0 && focusedKey && key !== focusedKey) next = [focusedKey, key];
      else next = togglePinned(pinned, key);
      const patch: Partial<PlotSearch> = { cmp: formatPinned(next) };
      if (next.length < 2) Object.assign(patch, { layout: undefined, link: undefined });
      if (next.length >= 2 && focusedKey && !next.includes(focusedKey)) {
        patch.id = next[0];
        patch.p = paramsFor(next[0]!);
        wrote.current = patch.p;
      }
      setSearch(patch);
    },
    [pinned, comparing, focusedKey, setSearch, paramsFor],
  );

  // Linked views
  const handles = useRef(new Map<string, PlotViewHandle>());
  const main = useRef<PlotViewHandle | null>(null);
  const [nav, setNav] = useState<Nav | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a different plot starts from its own camera
  useEffect(() => setNav(null), [focusedKey]);
  const readySpecs = shownKeys
    .map((k) => states[k])
    .filter((s): s is Extract<SpecState, { status: "ready" }> => s?.status === "ready")
    .map((s) => s.spec);
  const allReady = readySpecs.length === shownKeys.length;
  const canOverlay = comparing && allReady && allAxesMatch(readySpecs);
  const overlay = comparing && layout === "overlay" && canOverlay;
  const overlaid: PlotSpec | null = useMemo(() => {
    if (!overlay) return null;
    return overlaySpec(
      shownKeys.map((k) => {
        const raw = (states[k] as Extract<SpecState, { status: "ready" }>).spec;
        const p = { ...defaultParams(raw.params), ...ws.params[k] };
        // The combined plot is static: bake each part's param-driven ranges in.
        const spec = withAxisRange(raw, p);
        return { spec, series: resolveSeries(spec, p) };
      }),
    );
  }, [overlay, shownKeys, states, ws.params]);
  const link = !!search.link && comparing && !overlay;
  const windowsMatch = canOverlay;

  const setHandle = (key: string) => (h: PlotViewHandle | null) => {
    if (h) handles.current.set(key, h);
    else handles.current.delete(key);
    if (key === focusedKey) main.current = h;
  };
  if (!overlay && focusedKey) main.current = handles.current.get(focusedKey) ?? main.current;
  const onNav = (key: string) => (n: Nav) => {
    if (key === focusedKey) setNav((p) => (p && p.view === n.view && p.ortho === n.ortho ? p : n));
    if (link) for (const [k, h] of handles.current) if (k !== key) h.setNav(n);
  };
  const onWindow = (key: string) => (w: Window2D) => {
    if (link && windowsMatch) for (const [k, h] of handles.current) if (k !== key) h.setWindow(w);
  };

  const compute = (key: string) => {
    const e = find(key);
    ws.setCompute(key, { ...defaultParams(e?.params), ...useWorkspace.getState().params[key] });
  };

  // The search box types into local state (the URL follows a beat later, so no keystroke is lost).
  const [q, setQ] = useState(search.q ?? "");
  const wroteQ = useRef(search.q);
  useEffect(() => {
    if (search.q !== wroteQ.current) {
      wroteQ.current = search.q;
      setQ(search.q ?? "");
    }
  }, [search.q]);
  useEffect(() => {
    const next = q.trim() ? q : undefined;
    if (next === wroteQ.current) return;
    const id = setTimeout(() => {
      wroteQ.current = next;
      setSearch({ q: next }, { replace: true });
    }, 300);
    return () => clearTimeout(id);
  }, [q, setSearch]);

  // Formula bar: while open, the stage shows what's being typed.
  const [formula, setFormula] = useState<UserFormula | null>(null);
  const draft = useFormulaDraft(formula ?? IDLE_FORMULA);
  const lastHis = useRef<PlotSpec | null>(null);
  if (focusedSpec && focused?.kind === "research") lastHis.current = focusedSpec;
  const openFormula = (f?: UserFormula) => {
    if (f) return setFormula(f);
    const own =
      focused?.kind === "formula"
        ? useUserFormulas.getState().formulas.find((x) => x.id === parseKey(focused.key).id)
        : undefined;
    setFormula((cur) => cur ?? own ?? blankFormula());
  };

  const drafting = !!formula && !comparing && !!draft.spec;
  const draftKey = formula ? `draft:${formula.id}` : "";
  const draftEntry: LibraryEntry | undefined = useMemo(
    () =>
      formula && draft.spec
        ? { ...adhocEntry(draftKey, draft.spec), kind: "formula", group: "formula" }
        : undefined,
    [formula, draft.spec, draftKey],
  );
  const draftParams = useMemo(
    () => ({ ...defaultParams(draft.spec?.params), ...ws.params[draftKey] }),
    [draft.spec, ws.params, draftKey],
  );

  // Keyboard
  const searchRef = useRef<HTMLInputElement>(null);
  const orderRef = useRef<LibraryEntry[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [help, setHelp] = useState(false);
  const onOrder = useCallback((o: LibraryEntry[]) => {
    orderRef.current = o;
  }, []);
  const live = useRef({ focusedKey, cursor, open, pin, openFormula: () => {} });
  live.current = { focusedKey, cursor, open, pin, openFormula: () => openFormula() };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const inSearch = t === searchRef.current;
      const typing = !!t?.closest?.("input,textarea,select,[contenteditable=true]");
      const { focusedKey: cur, cursor: at, open: go, pin: togglePin } = live.current;
      const order = orderRef.current;
      const move = (step: 1 | -1) => {
        const next = neighbour(order, at ?? cur, step);
        if (next) setCursor(next.key);
      };
      if (typing && !inSearch) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        // A focused plot keeps its own keys; so does an open menu.
        if (!inSearch && t?.closest?.("[role=application],[role=menu],[role=listbox],[role=tablist]")) return;
        e.preventDefault();
        move(e.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (e.key === "Enter") {
        if (!inSearch && t?.closest?.("button,a,[role=application]")) return;
        const target = at ?? (inSearch ? order[0]?.key : undefined);
        if (!target) return;
        e.preventDefault();
        go(target);
        setCursor(undefined);
        if (inSearch) searchRef.current?.blur();
        return;
      }
      if (e.key === "Escape" && inSearch) {
        searchRef.current?.blur();
        setCursor(undefined);
        return;
      }
      if (inSearch) return;
      if (e.key === "/") {
        e.preventDefault();
        useWorkspace.getState().set({ libraryOpen: true });
        requestAnimationFrame(() => {
          searchRef.current?.focus();
          searchRef.current?.select();
        });
      } else if (e.key === "?") {
        e.preventDefault();
        setHelp((v) => !v);
      } else if (e.key === "[" || e.key === "]") {
        const next = neighbour(order, cur, e.key === "]" ? 1 : -1);
        if (!next) return;
        e.preventDefault();
        setCursor(undefined);
        go(next.key);
      } else if ((e.key === "f" || e.key === "F") && !t?.closest?.("[role=application]")) {
        e.preventDefault();
        live.current.openFormula();
      } else if ((e.key === "p" || e.key === "P") && cur) {
        e.preventDefault();
        togglePin(cur);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const inspectorOpen = useSettings((s) => s.inspectorOpen);
  const toggleInspector = useSettings((s) => s.toggleInspector);
  const [actionsHost, setActionsHost] = useState<HTMLElement | null>(null);
  const [summaryHost, setSummaryHost] = useState<HTMLElement | null>(null);
  // What each plot draws now, so the inspector's range boxes show real numbers.
  const [extents, setExtents] = useState<Record<string, Extent>>({});
  const extentOf = useCallback(
    (key: string) => (e: Extent) => setExtents((m) => (m[key] === e ? m : { ...m, [key]: e })),
    [],
  );
  const openLibrary = useCallback(() => useWorkspace.getState().set({ libraryOpen: true }), []);
  const group = groups.find((g) => g.id === focused?.group);
  const record: PlotRecord | undefined =
    focused?.kind === "agent" ? agent.find((r) => r.id === parseKey(focused.key).id) : undefined;
  const heavyDef = focused?.kind === "research" ? plotDefById.get(parseKey(focused.key).id) : undefined;
  const heavy =
    focused && heavyDef?.heavy
      ? {
          computed: focusedState.status === "ready",
          dirty:
            focusedState.status === "ready" &&
            JSON.stringify(focusedState.computedAt ?? {}) !== JSON.stringify(params),
          onCompute: () => compute(focused.key),
        }
      : undefined;

  return (
    <div className="flex h-full min-h-0" data-plot-workspace>
      {!ws.libraryOpen && (
        <EdgeTab
          side="left"
          label="Library"
          hint={`Show the library (${formatKeys(shortcutKeys("toggle-library") ?? "").join(" ")})`}
          onClick={openLibrary}
        />
      )}
      {ws.libraryOpen && (
        <LibraryPane
          entries={entries}
          agent={agent}
          q={q}
          group={search.g}
          by={search.by ?? "part"}
          onBy={(by) => setSearch({ by: by === "part" ? undefined : by, g: undefined }, { replace: true })}
          onQuery={setQ}
          onGroup={(g) => setSearch({ g }, { replace: true })}
          selected={focusedKey}
          cursor={cursor}
          pinned={pinned}
          onOpen={(k) => {
            setCursor(undefined);
            open(k);
          }}
          onPin={pin}
          onOrder={onOrder}
          searchRef={searchRef}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="@container flex h-12 shrink-0 items-center gap-1.5 border-b border-line px-2">
          <IconButton
            className={TOGGLE}
            label={ws.libraryOpen ? "Hide the library" : "Show the library"}
            shortcut={shortcutKeys("toggle-library")}
            aria-pressed={ws.libraryOpen}
            data-shortcut="toggle-library"
            icon={<PanelGlyph side="left" open={ws.libraryOpen} />}
            onClick={() => ws.set({ libraryOpen: !ws.libraryOpen })}
          />
          {focused && (
            <div className="flex max-w-[28rem] min-w-0 shrink items-center gap-2 pl-1">
              <h1
                className="min-w-0 truncate text-[15px] font-semibold"
                title={[group?.title, focused.topicTitle, focused.title].filter(Boolean).join(" / ")}
              >
                {comparing
                  ? `Comparing ${pinned.length} plots`
                  : drafting
                    ? formula?.title.trim() || "New formula"
                    : focused.title}
              </h1>
              {!comparing && <KindBadge className="text-xs" kind={drafting ? "formula" : focused.kind} />}
            </div>
          )}
          {/* The focused plot's option summary and buttons land here (PlotView's actionsHost). */}
          <div ref={setSummaryHost} className="flex min-w-0 flex-1 items-center" data-plot-summary />
          <div
            ref={setActionsHost}
            className="flex shrink-0 items-center gap-1 border-r border-line pr-1.5 empty:border-0 empty:pr-0"
            data-plot-actions
          />
          {comparing && (
            <>
              <SegmentedControl
                size="sm"
                aria-label="Compare layout"
                value={overlay ? "overlay" : "side"}
                onValueChange={(v) => setSearch({ layout: v === "overlay" ? "overlay" : undefined })}
                options={[
                  { value: "side", label: "Side by side" },
                  {
                    value: "overlay",
                    label: <span title={canOverlay ? undefined : OVERLAY_HINT}>Overlay</span>,
                    disabled: !canOverlay,
                  },
                ]}
              />
              {!overlay && (
                <Switch
                  size="sm"
                  checked={!!search.link}
                  onCheckedChange={(c) => setSearch({ link: c ? true : undefined })}
                >
                  <span className="text-xs whitespace-nowrap text-ink-muted">Link views</span>
                </Switch>
              )}
              <Button
                variant="ghost"
                onClick={() => setSearch({ cmp: undefined, layout: undefined, link: undefined })}
              >
                <X /> End compare
              </Button>
            </>
          )}
          {focused && !comparing && (
            <Button
              className="shrink-0"
              variant={pinnedAll.includes(focused.key) ? "secondary" : "ghost"}
              title="Pin 2 to 4 plots to compare them (P)"
              aria-label="Compare"
              onClick={() => pin(focused.key)}
            >
              <Pin />{" "}
              <span className="hidden @3xl:inline">
                {pinnedAll.includes(focused.key) ? "Pinned: pick another" : "Compare"}
              </span>
            </Button>
          )}
          {!comparing && (
            <Button
              className="shrink-0"
              variant={formula ? "secondary" : "ghost"}
              title="Type a formula and plot it (F)"
              aria-label="Formula"
              aria-pressed={!!formula}
              onClick={() => (formula ? setFormula(null) : openFormula())}
            >
              {focused?.kind === "formula" && !formula ? (
                <>
                  <Pencil /> <span className="hidden @3xl:inline">Edit formula</span>
                </>
              ) : (
                <>
                  <span className="font-serif italic">ƒ</span>{" "}
                  <span className="hidden @3xl:inline">Formula</span>
                </>
              )}
            </Button>
          )}
          <ShortcutsHelp open={help} onOpenChange={setHelp} />
          <IconButton
            className={TOGGLE}
            label={inspectorOpen ? "Hide the inspector" : "Show the inspector"}
            shortcut={shortcutKeys("toggle-inspector")}
            aria-pressed={inspectorOpen}
            icon={<PanelGlyph side="right" open={inspectorOpen} />}
            onClick={toggleInspector}
          />
        </div>
        {figure && !comparing && !formula && (
          <div
            className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line px-3 py-1.5"
            data-figure-views
          >
            <span className="shrink-0 text-xs text-ink-muted">{figure.title}:</span>
            <SegmentedControl
              size="sm"
              aria-label={`Views of ${figure.title}`}
              value={focused?.key ?? ""}
              onValueChange={(v) => open(v)}
              options={figure.views
                .filter((v) => byKey.has(v.id))
                .map((v) => ({ value: v.id, label: v.label }))}
            />
          </div>
        )}
        {formula && !comparing && (
          <FormulaBar
            draft={formula}
            onDraft={setFormula}
            parsed={draft.parsed}
            error={draft.error}
            matchSpec={lastHis.current ?? undefined}
            onSaved={(id) => open(formulaKey(id))}
            onClose={() => setFormula(null)}
          />
        )}

        <div className="min-h-0 flex-1 p-2">
          {unknown && !comparing ? (
            <StageMessage>
              <p className="font-semibold text-ink">No plot called “{unknown}”.</p>
              <p>Pick one from the library on the left.</p>
            </StageMessage>
          ) : !focused ? (
            <StageMessage>
              <Spinner />
            </StageMessage>
          ) : formula && !comparing ? (
            draftEntry && draft.spec ? (
              <PlotPane
                entry={draftEntry}
                state={{ status: "ready", spec: draft.spec }}
                onCompute={() => {}}
                handle={(h) => {
                  main.current = h;
                }}
                actionsHost={actionsHost}
                summaryHost={summaryHost}
                onExtent={extentOf(draftKey)}
                onLibrary={openLibrary}
              />
            ) : (
              <StageMessage>
                <p className="font-semibold text-ink">
                  {draft.error ? "Nothing to plot yet." : "Type a formula above to plot it here."}
                </p>
                <p>One axis variable draws a line, two draw a surface; the rest become sliders.</p>
              </StageMessage>
            )
          ) : overlay && overlaid ? (
            <PlotView
              key={overlaid.id}
              spec={overlaid}
              fill
              noProperties
              workspaceLink={false}
              handle={(h) => {
                main.current = h;
              }}
              scales={ws.scales[focused.key] ?? NO_SCALES}
              onScalesChange={(v) => ws.setScales(focused.key, v)}
              colormap={ws.colormap[focused.key]}
              onNav={(n) => setNav((p) => (p && p.view === n.view && p.ortho === n.ortho ? p : n))}
              actionsHost={actionsHost}
              summaryHost={summaryHost}
              onExtent={extentOf(focused.key)}
              onLibrary={openLibrary}
            />
          ) : comparing ? (
            <div
              className={cn(
                "grid h-full min-h-0 gap-2",
                pinned.length > 2 ? "grid-cols-2 grid-rows-2" : "grid-cols-2",
              )}
              data-compare={pinned.length}
            >
              {pinned.map((k) => {
                const e = find(k)!;
                const on = k === focusedKey;
                return (
                  <div
                    key={k}
                    data-pane={k}
                    data-focused={on || undefined}
                    onPointerDownCapture={() => !on && open(k)}
                    className={cn(
                      "min-h-0 min-w-0 rounded-card",
                      on ? "ring-2 ring-accent" : "ring-1 ring-transparent hover:ring-line",
                      pinned.length === 3 && k === pinned[2] && "col-span-2",
                    )}
                  >
                    <PlotPane
                      entry={e}
                      state={states[k] ?? { status: "loading" }}
                      onCompute={() => compute(k)}
                      handle={setHandle(k)}
                      onNav={onNav(k)}
                      onWindow={onWindow(k)}
                      headerExtra={
                        <button
                          type="button"
                          title="Unpin from compare"
                          aria-label={`Unpin ${e.title}`}
                          onPointerDownCapture={(ev) => ev.stopPropagation()}
                          onClick={() => pin(k)}
                          className="grid size-7 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-ink/8 hover:text-ink [&_svg]:size-4"
                        >
                          <X />
                        </button>
                      }
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <PlotPane
              entry={focused}
              state={focusedState}
              onCompute={() => compute(focused.key)}
              handle={setHandle(focused.key)}
              onNav={onNav(focused.key)}
              actionsHost={actionsHost}
              summaryHost={summaryHost}
              onExtent={extentOf(focused.key)}
              onLibrary={openLibrary}
            />
          )}
        </div>
        {pinnedAll.length === 1 && !comparing && (
          <p className="shrink-0 border-t border-line px-3 py-1.5 text-xs text-ink-muted">
            1 plot pinned. Pin another from the library (the pin on each row, up to {MAX_PINNED}) to compare
            side by side or overlaid.
          </p>
        )}
      </div>

      {!inspectorOpen && (focused || draftEntry) && (
        <EdgeTab
          side="right"
          label="Inspector"
          hint={`Show the inspector (${formatKeys(shortcutKeys("toggle-inspector") ?? "").join(" ")})`}
          onClick={toggleInspector}
        />
      )}
      {drafting && draftEntry ? (
        <Inspector>
          <InspectorPane
            entry={draftEntry}
            spec={draft.spec ?? null}
            params={draftParams}
            onParam={(id, v) => ws.setParams(draftKey, { ...draftParams, [id]: v })}
            onResetParams={() => ws.setParams(draftKey, defaultParams(draft.spec?.params))}
            nav={nav}
            handle={main}
            scales={ws.scales[draftKey] ?? NO_SCALES}
            onScale={(k, s) => ws.setScales(draftKey, { ...ws.scales[draftKey], [k]: s })}
            colormap={ws.colormap[draftKey]}
            onColormap={(c) => ws.setColormap(draftKey, c)}
            extent={extents[draftKey]}
          />
        </Inspector>
      ) : (
        focused && (
          <Inspector>
            <InspectorPane
              entry={focused}
              spec={overlay && overlaid ? overlaid : focusedSpec}
              record={record}
              params={params}
              onParam={(id, v) => ws.setParams(focused.key, { ...params, [id]: v })}
              onResetParams={() => ws.setParams(focused.key, defaultParams(paramDefs))}
              heavy={heavy}
              nav={nav}
              handle={main}
              scales={ws.scales[focused.key] ?? NO_SCALES}
              onScale={(k, s) => ws.setScales(focused.key, { ...ws.scales[focused.key], [k]: s })}
              colormap={ws.colormap[focused.key]}
              onColormap={(c) => ws.setColormap(focused.key, c)}
              overlay={overlay}
              extent={comparing && !overlay ? undefined : extents[focused.key]}
            />
          </Inspector>
        )
      )}
    </div>
  );
}
