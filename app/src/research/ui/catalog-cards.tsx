// Cards of the catalog page. His text (signatures, comments, return statements) is shown as it is
// in his files; anything written for the app is labelled "note".
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Tex } from "@/symbols";
import { tmUrl } from "@/tm/runtime";
import type { CatalogFormula, CatalogFunction, CatalogMethod } from "../catalog";
import { plotDefById } from "../plots";
import { symbolColors, symbols, topicById } from "../registry";
import { visualById } from "../visuals";
import { FormulaCard } from "./formula-card";
import { SourceLink } from "./source-link";

export type CatalogTab = "formulas" | "functions" | "methods";

const chip = "rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-[0.7rem] text-accent hover:underline";
const symbolById = new Map(symbols.map((s) => [s.id, s]));

/** A link to another entry of the catalog (same page, another tab and query). */
export function CatalogLink({ tab, q, children }: { tab: CatalogTab; q: string; children: ReactNode }) {
  return (
    <Link to="/research/catalog" search={{ tab, q }} className={chip}>
      {children}
    </Link>
  );
}

export function PlotLink({ id, className }: { id: string; className?: string }) {
  return (
    <a
      href={`/plot?id=${encodeURIComponent(id)}`}
      className={cn(chip, className)}
      title={plotDefById.get(id)?.title}
    >
      {id}
    </a>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-1.5 text-xs">
      <span className="w-20 shrink-0 text-ink-muted">{label}</span>
      {children}
    </div>
  );
}

/** Ours, never his: shown apart from his text and labelled. */
function Note({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs text-ink-muted">
      <span className="mr-1.5 rounded border border-line px-1 text-[0.65rem] uppercase tracking-wider">
        note
      </span>
      {children}
    </p>
  );
}

export function FormulaEntry({ entry, names }: { entry: CatalogFormula; names: Map<string, string> }) {
  const f = entry.formula;
  return (
    <div className="space-y-1.5" data-catalog-formula={f.id}>
      <FormulaCard formula={f} />
      <div className="space-y-1 px-1">
        <Row label="id">
          <span className="font-mono text-[0.7rem]">{f.id}</span>
        </Row>
        <Row label="symbols">
          {f.symbols.map((s) => (
            <span
              key={s}
              className="rounded bg-surface-sunken px-1.5 py-0.5"
              title={symbolById.get(s)?.meaning}
            >
              <Tex tex={`\\sym{${s}}{${symbolById.get(s)?.tex ?? s}}`} colors={symbolColors} />
            </span>
          ))}
        </Row>
        {entry.functions.length > 0 && (
          <Row label="functions">
            {entry.functions.map((id) => (
              <CatalogLink key={id} tab="functions" q={names.get(id) ?? id}>
                {names.get(id) ?? id}
              </CatalogLink>
            ))}
          </Row>
        )}
        {entry.plots.length > 0 && (
          <Row label="plots">
            {entry.plots.map((p) => (
              <PlotLink key={p} id={p} />
            ))}
          </Row>
        )}
      </div>
    </div>
  );
}

export function FunctionCard({ fn }: { fn: CatalogFunction }) {
  return (
    <div
      className="space-y-2 rounded-lg border border-line bg-surface-sunken/40 px-4 py-3"
      data-catalog-function={fn.id}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 text-xs">
        <span className="font-mono text-sm font-semibold text-ink">{fn.name}</span>
        <SourceLink source={{ file: fn.file, lines: fn.lines }} className="ml-auto" />
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded bg-surface-sunken px-2 py-1.5 font-mono text-xs">
        {fn.signature}
      </pre>
      {fn.comment ? (
        <figure>
          <figcaption className="mb-0.5 text-[0.65rem] uppercase tracking-wider text-ink-muted">
            His comment, as written
          </figcaption>
          <blockquote className="whitespace-pre-wrap border-l-2 border-accent pl-3 font-mono text-xs text-ink">
            {fn.comment}
          </blockquote>
        </figure>
      ) : (
        <p className="text-xs text-ink-muted">His comment: none at this definition.</p>
      )}
      {fn.returns && (
        <figure>
          <figcaption className="mb-0.5 text-[0.65rem] uppercase tracking-wider text-ink-muted">
            Returns, in his code
          </figcaption>
          <pre className="overflow-x-auto whitespace-pre-wrap border-l-2 border-line pl-3 font-mono text-xs">
            {fn.returns}
          </pre>
        </figure>
      )}
      {!fn.returns && (
        <Note>What it returns is not stated in one short statement; open the file at the lines above.</Note>
      )}
      {fn.note && <Note>{fn.note}</Note>}
      {fn.aliases.length > 0 && (
        <Row label="also written">
          {fn.aliases.map((a) => (
            <span key={a} className="font-mono text-[0.7rem]">
              {a}
            </span>
          ))}
        </Row>
      )}
      {fn.formulas.length > 0 && (
        <Row label="formulas">
          {fn.formulas.map((f) => (
            <CatalogLink key={f} tab="formulas" q={f}>
              {f}
            </CatalogLink>
          ))}
        </Row>
      )}
      <Row label="plots">
        {fn.plots.map((p) => (
          <PlotLink key={p} id={p} />
        ))}
      </Row>
    </div>
  );
}

/** "file:line …" of a visual: the file part, for a link to his original. */
const whereFile = (where: string) => where.split(/:\d/)[0]?.split(" ")[0] ?? where;

export function MethodCard({ method, names }: { method: CatalogMethod; names: Map<string, string> }) {
  return (
    <div className="space-y-2 rounded-lg border border-line px-4 py-3" data-catalog-method={method.plot}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <a
          href={`/plot?id=${encodeURIComponent(method.plot)}`}
          className="text-sm font-semibold text-accent hover:underline"
        >
          {method.title}
        </a>
        <span className="font-mono text-[0.7rem] text-ink-muted">{method.plot}</span>
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-xs">
        {method.steps.map((s) => (
          <li key={s.kind}>
            <span className="text-ink-muted">{s.note}</span>
            {s.items?.map((item) =>
              s.kind === "load" ? (
                <SourceLink key={item} source={{ file: item }} className="ml-2 block" />
              ) : (
                <code
                  key={item}
                  className="mt-0.5 block whitespace-pre-wrap rounded bg-surface-sunken px-2 py-1 font-mono"
                >
                  {item}
                </code>
              ),
            )}
            {s.source && <SourceLink source={s.source} className="ml-2" />}
          </li>
        ))}
      </ol>
      {method.functions.length > 0 && (
        <Row label="functions">
          {method.functions.map((id) => (
            <CatalogLink key={id} tab="functions" q={names.get(id) ?? id}>
              {names.get(id) ?? id}
            </CatalogLink>
          ))}
        </Row>
      )}
      {method.formulas.length > 0 && (
        <Row label="formulas">
          {method.formulas.map((f) => (
            <CatalogLink key={f} tab="formulas" q={f}>
              {f}
            </CatalogLink>
          ))}
        </Row>
      )}
      {method.demos.length > 0 && (
        <Row label="his original">
          {method.demos.map((d) => {
            const v = visualById.get(d);
            return (
              <a
                key={d}
                href={tmUrl(whereFile(v?.where ?? ""))}
                target="_blank"
                rel="noreferrer"
                className={chip}
                title={v?.title}
              >
                {v?.where ?? d}
              </a>
            );
          })}
        </Row>
      )}
      <Row label="topics">
        {method.topics.map((t) => (
          <Link key={t} to="/research/$topic" params={{ topic: t }} className="text-accent hover:underline">
            {topicById.get(t)?.title ?? t}
          </Link>
        ))}
      </Row>
    </div>
  );
}
