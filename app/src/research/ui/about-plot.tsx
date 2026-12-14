// The "About this plot" panel: what the plot shows, how to read its axes, what each control does,
// and the meaning of every term on it. Built by explainPlot from what the app records about the plot.
import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import type { PlotSpec } from "@/plot/contract";
import { cardFor } from "../engineering";
import { explainPlot } from "../explain";
import { EngineeringCard } from "./clock-tags";

export function AboutPlot({
  spec,
  id,
  compact = false,
}: {
  spec: PlotSpec | null;
  id?: string;
  compact?: boolean;
}) {
  const e = useMemo(() => explainPlot(spec, id), [spec, id]);
  const head = "text-[11px] font-semibold uppercase tracking-wider text-ink-muted";
  const card = id ? cardFor(id) : undefined;
  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed text-ink" data-about-plot>
      {card && id ? (
        <EngineeringCard id={id} card={card} />
      ) : e.shows.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className={head}>What it shows</p>
          {e.shows.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </div>
      ) : (
        <p className="text-ink-muted">
          {e.title}. {e.animate ? "It plays on its own: press play to watch it move. " : ""}The axes and
          controls below say how to read it.
        </p>
      )}
      {e.axes.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className={head}>How to read it</p>
          <ul className="flex flex-col gap-0.5">
            {e.axes.map((a) => (
              <li key={a.axis}>
                <span className="text-ink-muted">{a.axis}:</span> {a.label}
                {a.unit && !a.label.includes(a.unit) ? ` (${a.unit})` : ""}
                {a.log ? ", on a log scale (each step is ×10)" : ""}
                {a.reversed ? ", drawn high to low" : ""}
              </li>
            ))}
            {e.animate && <li className="text-ink-muted">It moves: press play, or drag the time slider.</li>}
          </ul>
        </div>
      )}
      {e.controls.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className={head}>Controls</p>
          <ul className="flex flex-col gap-1">
            {e.controls.map((c) => (
              <li key={c.label}>
                <span className="font-medium">{c.label}</span>
                <span className="text-ink-muted">: {c.range}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!compact && e.series.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className={head}>On the plot</p>
          <p className="text-ink-muted">{e.series.slice(0, 24).join(" · ")}</p>
        </div>
      )}
      {e.terms.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className={head}>Terms</p>
          <dl className="flex flex-col gap-1">
            {e.terms.map((t) => (
              <div key={t.term}>
                <dt className="inline font-medium">{t.term}. </dt>
                <dd className="inline text-ink-muted">{t.meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {card && !compact && e.shows.length > 0 && (
        <details>
          <summary className="cursor-pointer text-ink-muted">How it's computed</summary>
          <div className="mt-1 flex flex-col gap-1.5 text-ink-muted">
            {e.shows.map((s) => (
              <p key={s}>{s}</p>
            ))}
            {e.calls && <p className="font-mono text-[11px] break-words">{e.calls}</p>}
          </div>
        </details>
      )}
      {!compact && e.differences.length > 0 && (
        <details>
          <summary className="cursor-pointer text-ink-muted">
            How it differs from the original ({e.differences.length})
          </summary>
          <ul className="mt-1 list-disc pl-5 text-ink-muted">
            {e.differences.map((d) => (
              <li key={d.text}>
                <span className="text-[11px] uppercase">{d.severity}</span> {d.text}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!compact && e.topics.length > 0 && (
        <p className="text-ink-muted">
          Explained in{" "}
          {e.topics.map((t, i) => (
            <span key={t.id}>
              {i > 0 && ", "}
              <Link to="/research/$topic" params={{ topic: t.id }} className="text-accent hover:underline">
                {t.title}
              </Link>
            </span>
          ))}
          .
        </p>
      )}
    </div>
  );
}
