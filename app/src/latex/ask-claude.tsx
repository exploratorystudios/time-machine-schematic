import { useState } from "react";
import { Check, Send, Sparkles, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ApiError, apiFetch } from "@/lib/backend";
import { readSse } from "@/lib/sse";
import { cn } from "@/lib/utils";
import { type HistoryEntry, latexApi, type PaperDetail } from "./api";
import { syncPlotExports } from "./plots";

interface Line {
  kind: "user" | "text" | "tool" | "error" | "info";
  text: string;
}

const SUGGESTIONS = [
  "Tighten the abstract to three sentences.",
  "Add a Results section that discusses the inserted figures.",
  "Compile the paper and fix any errors.",
];

/** Pulls something readable out of an agent SSE event whatever its exact shape. */
export function describeEvent(event: string, data: string): Line | null {
  let d: Record<string, unknown> = {};
  try {
    d = JSON.parse(data) as Record<string, unknown>;
  } catch {
    return data.trim() ? { kind: "text", text: data } : null;
  }
  const text = d.text ?? d.delta ?? d.content ?? d.message;
  if (event.includes("error") || d.error) return { kind: "error", text: String(d.error ?? text ?? data) };
  if (event.includes("tool") || d.tool || d.name) {
    const name = String(d.tool ?? d.name ?? "tool");
    return { kind: "tool", text: d.result ? `${name} ✓` : name };
  }
  if (typeof text === "string") return { kind: "text", text };
  return null;
}

export function DiffView({ diff }: { diff: string }) {
  return (
    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-sm bg-surface-sunken p-2 font-mono text-[11px] leading-snug">
      {diff
        .split("\n")
        .filter((l) => !l.startsWith("---") && !l.startsWith("+++"))
        .map((l, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: diff lines are positional
            key={i}
            className={cn(
              l.startsWith("+") && "bg-good/15 text-good",
              l.startsWith("-") && "bg-bad/15 text-bad",
              l.startsWith("@@") && "text-ink-muted",
            )}
          >
            {l || " "}
          </div>
        ))}
    </pre>
  );
}

export function AskClaude({
  paper,
  beforeRun,
  afterChange,
}: {
  paper: PaperDetail;
  /** Flush unsaved edits before Claude reads the file. */
  beforeRun: () => Promise<void>;
  /** Reload the source after Claude edited it or a review changed it. */
  afterChange: () => Promise<void>;
}) {
  const [prompt, setPrompt] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [running, setRunning] = useState(false);
  const pending = paper.history.filter((h) => h.review === "pending");

  const add = (l: Line) =>
    setLines((ls) => {
      const last = ls[ls.length - 1];
      if (l.kind === "text" && last?.kind === "text")
        return [...ls.slice(0, -1), { ...last, text: last.text + l.text }];
      return [...ls, l];
    });

  const run = async (text: string) => {
    if (!text.trim() || running) return;
    setRunning(true);
    setPrompt("");
    add({ kind: "user", text });
    try {
      await beforeRun();
      const have = new Set((await latexApi.plotExports().catch(() => [])).map((e) => e.id));
      await syncPlotExports(
        (id, title, prov, pdf) => latexApi.putPlotExport(id, title, prov, pdf),
        have,
      ).catch(() => 0);
      const res = await apiFetch("/api/agent/run", {
        method: "POST",
        body: JSON.stringify({
          prompt: text,
          context: {
            kind: "latex_paper",
            paper_id: paper.id,
            title: paper.title,
            note:
              "The user is editing this LaTeX paper. Use latex_read_paper, latex_edit_paper, latex_insert_figure and latex_compile_paper " +
              "with this paper_id. Edits go to the user for review. Never alter formulas transcribed from Austin's research.",
          },
        }),
      });
      for await (const ev of readSse(res)) {
        const l = describeEvent(ev.event, ev.data);
        if (l) add(l);
      }
    } catch (e) {
      const missing = e instanceof ApiError && e.status === 404;
      add({
        kind: "error",
        text: missing
          ? "The Claude agent isn't in this build yet (it lands with the agent branch)."
          : String(e),
      });
    } finally {
      setRunning(false);
      await afterChange();
    }
  };

  const review = async (h: HistoryEntry, accept: boolean) => {
    try {
      await latexApi.review(paper.id, h.id, accept);
      await afterChange();
    } catch (e) {
      toast.error(String(e));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="ask-claude">
      <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium">
        <Sparkles className="size-4 text-accent" /> Ask Claude
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-sm">
        {pending.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-ink-muted uppercase">
              Claude's edits to review ({pending.length})
            </h3>
            {pending.map((h) => (
              <div key={h.id} className="space-y-1.5 rounded-item border p-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium">{h.summary || h.action}</span>
                  <span className="ml-auto text-ink-muted">{new Date(h.at * 1000).toLocaleTimeString()}</span>
                </div>
                <DiffView diff={h.diff} />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="secondary" onClick={() => review(h, false)}>
                    <X /> Reject
                  </Button>
                  <Button size="sm" onClick={() => review(h, true)}>
                    <Check /> Accept
                  </Button>
                </div>
              </div>
            ))}
          </section>
        )}
        {lines.length === 0 && pending.length === 0 && (
          <div className="space-y-2">
            <p className="text-xs text-ink-muted">
              Claude can read this paper, edit it, insert stored plots and compile it. Every edit shows up
              here as a diff to accept or reject.
            </p>
            {SUGGESTIONS.map((s) => (
              <button
                type="button"
                key={s}
                onClick={() => run(s)}
                className="block w-full rounded-item border px-2 py-1.5 text-left text-xs hover:bg-surface-sunken"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {lines.map((l, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: transcript lines are append-only
            key={i}
            className={cn(
              "whitespace-pre-wrap",
              l.kind === "user" && "rounded-item bg-surface-sunken px-2 py-1.5",
              l.kind === "tool" && "font-mono text-xs text-ink-muted",
              l.kind === "error" && "text-bad",
            )}
          >
            {l.kind === "tool" ? `↳ ${l.text}` : l.text}
          </div>
        ))}
      </div>
      <form
        className="flex gap-2 border-t p-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(prompt);
        }}
      >
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void run(prompt);
            }
          }}
          placeholder="Ask Claude to edit this paper…"
          rows={2}
          className="min-h-0 flex-1 resize-none text-sm"
        />
        <Button type="submit" size="icon" disabled={running || !prompt.trim()} aria-label="Send">
          <Send />
        </Button>
      </form>
    </div>
  );
}
