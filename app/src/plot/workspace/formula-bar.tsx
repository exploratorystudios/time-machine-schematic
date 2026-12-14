// The Plot workspace's formula bar: type plain math or LaTeX, see it typeset with its color key,
// pick the axis variable(s), and it plots in the main viewport. Saved ones go to "Your formulas".
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquare, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { SymbolKey, Tex, useSymbolColors } from "@/symbols";
import { loadResearch } from "@/tm/runtime";
import type { PlotSpec } from "../contract";
import { MODEL_OBJECTS, type ModelEntry, modelEntries, modelLookup } from "../formula/model";
import { FormulaError, type Parsed, parseFormula } from "../formula/parse";
import {
  defaultRange,
  formulaSpec,
  formulaSymbols,
  formulaTex,
  type Range,
  settle,
  TIME,
  type UserFormula,
} from "../formula/spec";
import { blankFormula, useUserFormulas } from "../formula/store";

const usesModel = (p: Parsed) => p.model.length > 0;

/** The parse (for the preview, instantly) and the plot (after his model loads, if it needs it). */
export function useFormulaDraft(draft: UserFormula) {
  const parsed = useMemo((): { p?: Parsed; error?: string; at?: number } => {
    if (!draft.expr.trim()) return {};
    try {
      return { p: parseFormula(draft.expr) };
    } catch (e) {
      return { error: (e as Error).message, at: e instanceof FormulaError ? e.at : undefined };
    }
  }, [draft.expr]);
  const [built, setBuilt] = useState<{ spec?: PlotSpec; error?: string }>({});
  useEffect(() => {
    const p = parsed.p;
    if (!p) {
      setBuilt({});
      return;
    }
    let live = true;
    const make = () => {
      try {
        return { spec: formulaSpec(draft, modelLookup()) };
      } catch (e) {
        return { error: (e as Error).message };
      }
    };
    if (!usesModel(p)) setBuilt(make());
    else
      loadResearch().then(
        () => live && setBuilt(make()),
        () => live && setBuilt({ error: "His model scripts didn't load." }),
      );
    return () => {
      live = false;
    };
  }, [parsed, draft]);
  return { parsed: parsed.p, error: parsed.error ?? built.error, spec: parsed.p ? built.spec : undefined };
}

/** The identifier being typed just before the caret: `fieldL` or `fieldLab.dip`. */
function wordAt(text: string, caret: number) {
  const m = /[A-Za-z_$][\w$]*(\.[A-Za-z_$]?[\w$]*)?$/.exec(text.slice(0, caret));
  return m ? { word: m[0], start: caret - m[0].length } : undefined;
}

const EXAMPLES = [
  "1 - sqrt(1 - beta^2)",
  "A e^{-r/\\lambda}\\cos(k r - \\omega t)",
  "\\frac{1}{\\sqrt{1-\\beta^2}}",
];

export function FormulaBar({
  draft,
  onDraft,
  error,
  parsed,
  matchSpec,
  onSaved,
  onClose,
}: {
  draft: UserFormula;
  onDraft: (f: UserFormula) => void;
  error?: string;
  parsed?: Parsed;
  /** A plot of his to borrow axis labels and range from, so the formula can be overlaid on it. */
  matchSpec?: PlotSpec;
  onSaved: (id: string) => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const save = useUserFormulas((s) => s.save);
  const savedOne = useUserFormulas((s) => s.formulas.find((f) => f.id === draft.id));
  const settled = useMemo(() => (parsed ? settle(draft, parsed) : draft), [draft, parsed]);
  const symbols = useMemo(() => (parsed ? formulaSymbols(parsed, settled) : []), [parsed, settled]);
  const tex = useMemo(() => (parsed ? formulaTex(parsed) : ""), [parsed]);
  const colors = useSymbolColors({ symbols });
  const input = useRef<HTMLInputElement>(null);

  // Autocomplete from his model's objects, and their members once he's loaded.
  const [caret, setCaret] = useState(0);
  const [entries, setEntries] = useState<ModelEntry[] | null>(null);
  const [pick, setPick] = useState(0);
  const word = wordAt(draft.expr, caret);
  const wantsModel =
    !!word &&
    (word.word.includes(".") || MODEL_OBJECTS.some((o) => o.startsWith(word.word) && word.word.length >= 3));
  useEffect(() => {
    if (wantsModel && !entries) modelEntries().then(setEntries, () => setEntries([]));
  }, [wantsModel, entries]);
  const suggestions = useMemo(() => {
    if (!word || !wantsModel) return [];
    const w = word.word.toLowerCase();
    if (!word.word.includes("."))
      return MODEL_OBJECTS.filter((o) => o.toLowerCase().startsWith(w)).map((o) => ({
        name: o,
        hint: "his model",
      }));
    return (entries ?? [])
      .filter((e) => e.name.toLowerCase().startsWith(w))
      .slice(0, 12)
      .map((e) => ({
        name: e.name,
        hint: e.kind === "function" ? (e.signature ?? "()") : "number",
        comment: e.comment,
      }));
  }, [word, wantsModel, entries]);
  const accept = (name: string) => {
    if (!word) return;
    const isFn = entries?.find((e) => e.name === name)?.kind === "function";
    const insert = name.includes(".") ? `${name}${isFn ? "(" : ""}` : `${name}.`;
    const expr = draft.expr.slice(0, word.start) + insert + draft.expr.slice(caret);
    onDraft({ ...draft, expr });
    const at = word.start + insert.length;
    requestAnimationFrame(() => {
      input.current?.setSelectionRange(at, at);
      setCaret(at);
    });
    setPick(0);
  };

  const vars = parsed?.vars ?? [];
  const toggleAxis = (v: string) => {
    const on = settled.axes.includes(v);
    const axes = on ? settled.axes.filter((a) => a !== v) : [...settled.axes, v].slice(-2);
    if (!axes.length) return;
    const ranges = { ...settled.ranges };
    for (const a of axes) ranges[a] ??= defaultRange(a);
    onDraft({ ...settled, axes, ranges });
  };
  const setRange = (v: string, r: Range) => onDraft({ ...settled, ranges: { ...settled.ranges, [v]: r } });
  const setParam = (v: string, r: Range) => {
    const cur = settled.params[v]!;
    const value = Math.min(r.max, Math.max(r.min, cur.value));
    onDraft({ ...settled, params: { ...settled.params, [v]: { ...r, value } } });
  };
  const matchAxes = () => {
    if (!matchSpec) return;
    const ax = settled.axes[0];
    const r = matchSpec.axes.x.range;
    onDraft({
      ...settled,
      labels: {
        x: matchSpec.axes.x.label,
        xUnit: matchSpec.axes.x.unit,
        y: matchSpec.axes.y.label,
        yUnit: matchSpec.axes.y.unit,
        z: matchSpec.axes.z?.label,
        zUnit: matchSpec.axes.z?.unit,
      },
      ranges: ax && r ? { ...settled.ranges, [ax]: { min: r[0], max: r[1] } } : settled.ranges,
    });
  };
  const canSave = !!parsed && !error;
  const doSave = () => {
    if (!canSave) return;
    const f = { ...settled, title: draft.title.trim() || draft.expr.trim().slice(0, 60) };
    save(f);
    onDraft(f);
    onSaved(f.id);
  };
  const ask = () =>
    navigate({
      to: "/chat",
      search: {
        q: `Plot this formula I typed in the Plot workspace (it is mine, not Austin's): ${draft.expr.trim()}${
          settled.axes.length ? `, with ${settled.axes.join(" and ")} on the axis` : ""
        }. Tell me what it shows next to his model.`,
      },
    });
  const dirty =
    !savedOne ||
    savedOne.expr !== draft.expr ||
    savedOne.title !== draft.title ||
    JSON.stringify(savedOne) !== JSON.stringify({ ...settled, updatedAt: savedOne.updatedAt });

  return (
    <section
      aria-label="Formula bar"
      data-formula-bar
      className="flex max-h-[45%] shrink-0 flex-col gap-2 overflow-y-auto border-b border-line bg-surface-sunken/40 px-3 py-2.5"
    >
      <div className="flex items-start gap-2">
        <span className="mt-1.5 font-serif text-base text-ink-muted italic" aria-hidden="true">
          ƒ
        </span>
        <div className="relative min-w-0 flex-1">
          <Input
            ref={input}
            autoFocus
            data-formula-input
            value={draft.expr}
            spellCheck={false}
            onChange={(e) => {
              onDraft({ ...draft, expr: e.target.value });
              setCaret(e.target.selectionStart ?? e.target.value.length);
              setPick(0);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onKeyDown={(e) => {
              if (suggestions.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault();
                setPick(
                  (p) => (p + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length,
                );
              } else if (suggestions.length && (e.key === "Tab" || e.key === "Enter")) {
                e.preventDefault();
                accept(suggestions[pick]!.name);
              } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) doSave();
              else if (e.key === "Escape") onClose();
            }}
            placeholder="Type a formula: 1 - sqrt(1 - beta^2), or LaTeX like A e^{-r/\lambda}\cos(k r - \omega t)"
            aria-label="Formula, in plain math or LaTeX"
            aria-invalid={!!error || undefined}
            className="font-mono"
          />
          {suggestions.length > 0 && (
            <ul
              aria-label="His model"
              className="absolute top-full left-0 z-20 mt-1 max-h-60 w-[min(36rem,100%)] overflow-y-auto rounded-card border border-line bg-surface-raised p-1 text-xs shadow-lg"
            >
              {suggestions.map((s, i) => (
                <li key={s.name}>
                  <button
                    type="button"
                    aria-current={i === pick || undefined}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      accept(s.name);
                    }}
                    className={cn(
                      "flex w-full flex-col items-start rounded-item px-2 py-1 text-left",
                      i === pick ? "bg-accent/12" : "hover:bg-ink/6",
                    )}
                  >
                    <span className="font-mono text-ink">
                      {s.name}
                      <span className="text-ink-muted">
                        {s.hint.startsWith("(") ? s.hint : ` · ${s.hint}`}
                      </span>
                    </span>
                    {"comment" in s && s.comment && (
                      <span className="line-clamp-2 text-ink-muted">{s.comment}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-5">
        <Input
          value={draft.title}
          onChange={(e) => onDraft({ ...draft, title: e.target.value })}
          placeholder="Name it"
          aria-label="Formula name"
          className="w-48"
        />
        <Button
          size="sm"
          onClick={doSave}
          disabled={!canSave || !dirty}
          title="Save to Your formulas (⌘Enter)"
        >
          {savedOne ? (dirty ? "Save changes" : "Saved") : "Save"}
        </Button>
        {savedOne && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onDraft(blankFormula())}
            title="Start another formula"
          >
            New
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={ask} disabled={!draft.expr.trim()} title="Send it to Chat">
          <MessageSquare /> Ask Claude to plot this
        </Button>
        <button
          type="button"
          title="Close the formula bar (Esc)"
          aria-label="Close the formula bar"
          onClick={onClose}
          className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-ink/8 hover:text-ink [&_svg]:size-4"
        >
          <X />
        </button>
      </div>

      {error ? (
        <p role="alert" className="pl-5 text-xs text-[#d4537e]">
          {error}
        </p>
      ) : !parsed ? (
        <p className="pl-5 text-xs text-ink-muted">
          Try{" "}
          {EXAMPLES.map((x, i) => (
            <span key={x}>
              {i > 0 && ", "}
              <button
                type="button"
                className="font-mono text-accent hover:underline"
                onClick={() => onDraft({ ...draft, expr: x })}
              >
                {x}
              </button>
            </span>
          ))}
          . Type a model name like <span className="font-mono">fieldLab.</span> to call his functions
          (read-only).
        </p>
      ) : null}

      {parsed && (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2 pl-5">
          <div className="min-w-0 flex-1">
            <Tex tex={tex} colors={colors} block className="text-lg" />
            <p className="text-[10px] text-ink-muted">Your formula, not Austin's.</p>
          </div>
          {symbols.length > 0 && <SymbolKey symbols={symbols} colors={colors} compact className="max-w-80" />}
        </div>
      )}

      {parsed && vars.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-5 text-xs">
          <span className="text-ink-muted">Axis:</span>
          {vars
            .filter((v) => v !== TIME || settled.axes.includes(TIME) || vars.length === 1)
            .map((v) => {
              const on = settled.axes.includes(v);
              return (
                <span key={v} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleAxis(v)}
                    title={on ? `${v} is on an axis` : `Put ${v} on an axis (two axes draw a surface)`}
                    className={cn(
                      "rounded-full border px-2 py-0.5 font-mono",
                      on
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-line bg-surface text-ink-muted hover:text-ink",
                    )}
                    style={on ? undefined : { color: colors[`u-${v}`] }}
                  >
                    {v}
                  </button>
                  {on && (
                    <RangeInputs
                      r={settled.ranges[v] ?? defaultRange(v)}
                      onChange={(r) => setRange(v, r)}
                      label={v}
                    />
                  )}
                </span>
              );
            })}
          {vars.includes(TIME) && !settled.axes.includes(TIME) && (
            <span className="text-ink-muted">t animates</span>
          )}
          {Object.keys(settled.params).length > 0 && (
            <>
              <span className="ml-2 text-ink-muted">Sliders:</span>
              {Object.entries(settled.params).map(([v, r]) => (
                <span key={v} className="flex items-center gap-1 font-mono">
                  <span style={{ color: colors[`u-${v}`] }}>{v}</span>
                  <RangeInputs r={r} onChange={(n) => setParam(v, n)} label={v} />
                </span>
              ))}
            </>
          )}
          <span className="flex-1" />
          {matchSpec && (
            <Button
              size="sm"
              variant="ghost"
              onClick={matchAxes}
              title="Copy the axis labels and range, so the two can be overlaid in compare"
            >
              Use the axes of “
              {matchSpec.title.length > 28 ? `${matchSpec.title.slice(0, 27)}…` : matchSpec.title}”
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function RangeInputs({ r, onChange, label }: { r: Range; onChange: (r: Range) => void; label: string }) {
  const field = (k: "min" | "max") => (
    <input
      type="number"
      aria-label={`${label} ${k}`}
      defaultValue={r[k]}
      key={`${k}${r[k]}`}
      step="any"
      onBlur={(e) => {
        const v = Number(e.target.value);
        if (Number.isFinite(v) && v !== r[k]) {
          const next = { ...r, [k]: v };
          if (next.max > next.min) onChange(next);
          else e.target.value = String(r[k]);
        }
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="h-6 w-14 rounded border border-line bg-surface px-1 text-[11px] tabular-nums"
    />
  );
  return (
    <span className="flex items-center gap-0.5 text-ink-muted">
      {field("min")}…{field("max")}
    </span>
  );
}
