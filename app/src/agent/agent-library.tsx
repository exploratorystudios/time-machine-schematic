import { useEffect, useState } from "react";
import {
  type AgentEntity,
  type AgentRunFull,
  type AgentRunSummary,
  getRun,
  listEntities,
  listPlots,
  listRuns,
  type PlotRecord,
  stopRun,
} from "@/agent/api";
import { AgentPlotCard } from "@/agent/plot-preview";
import { RichText } from "@/agent/rich-text";
import { RotateCw, Square } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tab, Tabs, TabsList, TabsPanel } from "@/components/ui/tabs";
import { useBackend } from "@/lib/backend";

const TONE = { running: "warn", done: "good", failed: "bad", cancelled: "neutral" } as const;
const when = (t: number) => new Date(t * 1000).toLocaleString();

function EntityCard({ e }: { e: AgentEntity }) {
  return (
    <div className="flex flex-col gap-2 rounded-surface border border-dashed bg-surface-raised p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-sm">{e.title}</span>
        <Badge tone="warn">Agent · {e.kind}</Badge>
        <span className="text-xs text-ink-muted">{when(e.created)}</span>
      </div>
      {e.tex && <code className="font-serif text-accent italic">{e.tex}</code>}
      <div className="text-sm">
        <RichText text={e.derivation} />
      </div>
      <div className="text-xs text-ink-muted">
        Builds on Austin's{" "}
        {e.builds_on.map((b, i) => (
          <span key={`${b.file}${b.lines?.join("-") ?? ""}`} className="font-mono">
            {i > 0 && ", "}
            {b.file}
            {b.lines?.length ? `:${Math.min(...b.lines)}-${Math.max(...b.lines)}` : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function RunRow({ run, onStop }: { run: AgentRunSummary; onStop: () => void }) {
  const [full, setFull] = useState<AgentRunFull | null>(null);
  return (
    <details
      className="rounded-surface border px-4 py-3"
      onToggle={(e) => {
        if ((e.target as HTMLDetailsElement).open && !full) void getRun(run.id).then(setFull);
      }}
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
        <Badge tone={TONE[run.state]}>{run.state}</Badge>
        <span className="min-w-0 flex-1 truncate">{run.prompt}</span>
        <span className="text-xs text-ink-muted">
          {run.num_turns ?? "–"} turns · {run.cost_usd != null ? `$${run.cost_usd.toFixed(3)}` : "–"} ·{" "}
          {when(run.created)}
        </span>
        {run.state === "running" && (
          <Button size="sm" variant="danger" onClick={onStop}>
            <Square /> Stop
          </Button>
        )}
      </summary>
      {full && (
        <div className="mt-3 flex flex-col gap-2 text-xs">
          {full.events
            .filter((e) => e.event === "tool" && e.data.status === "running")
            .map((e) => (
              <div key={String(e.data.id)} className="font-mono text-ink-muted">
                → {String(e.data.name)} {JSON.stringify(e.data.args).slice(0, 160)}
              </div>
            ))}
          {full.text && (
            <div className="mt-2 text-sm">
              <RichText text={full.text} />
            </div>
          )}
          {full.error && <p className="text-bad">{full.error}</p>}
        </div>
      )}
    </details>
  );
}

export type AgentTab = "plots" | "entities" | "runs";

/**
 * Everything the math agent made: plots, formulas and runs. None of it is Austin's.
 * `refreshKey` reloads it (the chat bumps it when a run ends).
 */
export function AgentLibrary({
  tab,
  onTab,
  refreshKey,
}: {
  tab: AgentTab;
  onTab: (t: AgentTab) => void;
  refreshKey?: unknown;
}) {
  const ready = useBackend((s) => s.status.state === "ready");
  const [plots, setPlots] = useState<PlotRecord[]>([]);
  const [entities, setEntities] = useState<AgentEntity[]>([]);
  const [runs, setRuns] = useState<AgentRunSummary[]>([]);
  const load = () => {
    void listPlots().then(setPlots);
    void listEntities().then(setEntities);
    void listRuns().then(setRuns);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the backend comes up or a run ends
  useEffect(() => {
    if (ready) load();
  }, [ready, refreshKey]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Tabs value={tab} onValueChange={(v) => onTab(v as AgentTab)} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <TabsList>
            <Tab value="plots">Plots {plots.length || ""}</Tab>
            <Tab value="entities">Formulas {entities.length || ""}</Tab>
            <Tab value="runs">Runs {runs.length || ""}</Tab>
          </TabsList>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={load} aria-label="Refresh">
            <RotateCw />
          </Button>
        </div>
        <p className="border-b px-4 py-2 text-xs text-ink-muted">
          Made by the agent, not Austin. Stored apart from his files and never mixed into his formulas.
        </p>
        <TabsPanel value="plots" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {plots.length ? (
            plots.map((p) => <AgentPlotCard key={p.id} record={p} />)
          ) : (
            <EmptyState title="No agent plots yet" description="Ask for a plot in the chat." />
          )}
        </TabsPanel>
        <TabsPanel value="entities" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {entities.length ? (
            entities.map((e) => <EntityCard key={e.id} e={e} />)
          ) : (
            <EmptyState title="No agent formulas yet" description="Ask the agent to derive something." />
          )}
        </TabsPanel>
        <TabsPanel value="runs" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
          {runs.length ? (
            runs.map((r) => <RunRow key={r.id} run={r} onStop={() => void stopRun(r.id).then(load)} />)
          ) : (
            <EmptyState title="No runs yet" />
          )}
        </TabsPanel>
      </Tabs>
    </div>
  );
}
