import { api, apiFetch } from "@/lib/backend";
import { readSse } from "@/lib/sse";
import type { PlotJSON } from "@/plot/contract";

/** Mirrors RunContext in backend/src/app_backend/agent/runner.py. */
export interface RunContext {
  session_id?: string | null;
  papers?: string[];
  files?: string[];
  plot_ids?: string[];
  note?: string;
}

export interface RunRequest {
  prompt: string;
  context?: RunContext;
  max_turns?: number;
  max_budget_usd?: number;
  model?: string;
}

export type RunState = "running" | "done" | "failed" | "cancelled";

/** Mirrors AgentRun (without events) in runner.py. */
export interface AgentRunSummary {
  id: string;
  prompt: string;
  context?: RunContext | null;
  state: RunState;
  created: number;
  finished?: number | null;
  session_id?: string | null;
  text?: string;
  plot_ids: string[];
  entity_ids: string[];
  cost_usd?: number | null;
  num_turns?: number | null;
  duration_ms?: number | null;
  model?: string | null;
  error?: string | null;
}

export interface AgentRunFull extends AgentRunSummary {
  events: { event: string; data: Record<string, unknown>; t: number }[];
}

export interface ToolEvent {
  id: string;
  name: string;
  args?: unknown;
  status: "running" | "done" | "error";
  result?: string;
}

/** A plot the agent saved: the PlotJSON plus how its data was computed. */
export interface PlotRecord {
  id: string;
  created: number;
  run_id: string | null;
  origin: "agent";
  exprs: Record<string, string>;
  plot: PlotJSON;
}

export interface AgentEntity {
  id: string;
  created: number;
  origin: "agent";
  kind: string;
  title: string;
  tex: string;
  symbols: unknown[];
  derivation: string;
  builds_on: { file: string; lines?: number[] }[];
  check_expr?: string | null;
  plot_ids: string[];
  run_id: string | null;
}

export type RunEvent =
  | { event: "run"; data: AgentRunSummary }
  | { event: "init"; data: { model: string; session_id: string; tools: string[] } }
  | { event: "delta"; data: { text: string } }
  | { event: "tool"; data: ToolEvent }
  | { event: "plot"; data: PlotRecord }
  | { event: "entity"; data: AgentEntity }
  | { event: "usage"; data: { cost_usd: number; num_turns: number; duration_ms: number } }
  | { event: "error"; data: { message: string } }
  | { event: "end"; data: AgentRunSummary };

async function* stream(res: Response, signal?: AbortSignal): AsyncGenerator<RunEvent> {
  for await (const ev of readSse(res, signal))
    yield { event: ev.event, data: JSON.parse(ev.data) } as RunEvent;
}

/** Starts a run and yields its events until it ends. Aborting the signal only stops listening. */
export async function* startRun(req: RunRequest, signal?: AbortSignal): AsyncGenerator<RunEvent> {
  const res = await apiFetch("/api/agent/run", { method: "POST", body: JSON.stringify(req), signal });
  yield* stream(res, signal);
}

export async function* followRun(id: string, signal?: AbortSignal): AsyncGenerator<RunEvent> {
  yield* stream(await apiFetch(`/api/agent/runs/${id}/events`, { signal }), signal);
}

export const stopRun = (id: string) => api<void>(`/api/agent/runs/${id}`, { method: "DELETE" });
export const listRuns = () => api<AgentRunSummary[]>("/api/agent/runs");
export const getRun = (id: string) => api<AgentRunFull>(`/api/agent/runs/${id}`);
export const listPlots = () => api<PlotRecord[]>("/api/agent/plots");
export const getPlot = (id: string) => api<PlotRecord>(`/api/agent/plots/${id}`);
export const listEntities = () => api<AgentEntity[]>("/api/agent/entities");
