import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { AgentLibrary, type AgentTab } from "@/agent/agent-library";
import { type ChatMessage, type ChatPart, useAgentChat } from "@/agent/chat-store";
import { AgentPlotCard } from "@/agent/plot-preview";
import { RichText } from "@/agent/rich-text";
import { Message } from "@/components/agent/message";
import { PromptInput } from "@/components/agent/prompt-input";
import { Suggestions } from "@/components/agent/suggestions";
import { Thread, ThreadWelcome } from "@/components/agent/thread";
import { ToolCall } from "@/components/agent/tool-call";
import { TurnError, TurnStopped, TypingIndicator } from "@/components/agent/turn-status";
import { Brain, Check, ChevronRight, FileText, PanelRight, Plus, Wrench, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useBackend } from "@/lib/backend";
import { cn } from "@/lib/utils";

const PANELS: AgentTab[] = ["plots", "entities", "runs"];

export const Route = createFileRoute("/chat")({
  // `q` prefills the message box (the Plot workspace's "Ask Claude to plot this").
  validateSearch: (s: Record<string, unknown>): { panel?: AgentTab; q?: string } => ({
    ...(PANELS.includes(s.panel as AgentTab) ? { panel: s.panel as AgentTab } : {}),
    ...(typeof s.q === "string" && s.q ? { q: s.q.slice(0, 4000) } : {}),
  }),
  component: Chat,
});

const IDEAS = [
  "Plot the clock rate vs radius for the default chamber using the model",
  "Which papers does Austin cite for gravitational time dilation, and what do they say?",
  "Summarise the temporal mechanics guide in five bullet points",
  "How does the magnetic contribution compare with gravity in his model?",
];

type ToolPart = Extract<ChatPart, { kind: "tool" }>;

/** Folds each run of consecutive tool calls into one group, so a turn reads as text, steps, text. */
export function groupParts(parts: ChatPart[]): (ChatPart | { kind: "steps"; tools: ToolPart[] })[] {
  const out: (ChatPart | { kind: "steps"; tools: ToolPart[] })[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (p.kind !== "tool") out.push(p);
    else if (last?.kind === "steps") last.tools.push(p);
    else out.push({ kind: "steps", tools: [p] });
  }
  return out;
}

/** The agent's tool calls for one stretch of work: one quiet line, open to see each call. */
function Steps({ tools, live }: { tools: ToolPart[]; live: boolean }) {
  const running = tools.find((t) => t.tool.status === "running");
  const failed = tools.filter((t) => t.tool.status === "error").length;
  const [open, setOpen] = useState(false);
  const names = [...new Set(tools.map((t) => t.tool.name))];
  return (
    <div className="rounded-surface border bg-surface-sunken/40 text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-ink-muted hover:text-ink"
      >
        {live && running ? (
          <Spinner size="sm" label="Working" />
        ) : failed ? (
          <Wrench className="size-3.5 text-bad" />
        ) : (
          <Check className="size-3.5 text-good" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {live && running
            ? `${running.tool.name}…`
            : `${tools.length} ${tools.length === 1 ? "step" : "steps"}`}
          <span className="ml-2 opacity-60">
            {names.slice(0, 4).join(" · ")}
            {names.length > 4 ? " …" : ""}
          </span>
        </span>
        {failed > 0 && <span className="text-bad">{failed} failed</span>}
        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="flex flex-col gap-1.5 border-t p-2">
          {tools.map((p) => (
            <ToolCall
              key={p.tool.id}
              name={p.tool.name}
              status={p.tool.status}
              input={p.tool.args}
              output={p.tool.result}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Turn({ m, openPanel }: { m: ChatMessage; openPanel: (t: AgentTab) => void }) {
  if (m.role === "user")
    return (
      <Message from="user">
        {m.content}
        {!!m.context?.papers.length && (
          <div className="mt-1 text-xs opacity-70">with {m.context.papers.join(", ")}</div>
        )}
      </Message>
    );
  const live = m.state === "streaming";
  return (
    <Message from="assistant" name="Claude">
      <div className="flex flex-col gap-3">
        {groupParts(m.parts).map((p, i): ReactNode => {
          // biome-ignore lint/suspicious/noArrayIndexKey: parts have no id and only ever append
          if (p.kind === "text") return <RichText key={`t${i}`} text={p.text} />;
          // biome-ignore lint/suspicious/noArrayIndexKey: same, groups only ever append
          if (p.kind === "steps") return <Steps key={`s${i}`} tools={p.tools} live={live} />;
          if (p.kind === "tool") return null;
          if (p.kind === "plot") return <AgentPlotCard key={p.plot.id} record={p.plot} />;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => openPanel("entities")}
              className="flex items-center gap-2 self-start rounded-full border border-dashed px-3 py-1 text-xs hover:bg-surface-sunken"
            >
              <span className="text-warn">New agent formula</span>
              <span className="font-medium">{p.title}</span>
              <ChevronRight className="size-3" />
            </button>
          );
        })}
        {live && !m.parts.length && <TypingIndicator />}
        {m.state === "error" && <TurnError>{m.error}</TurnError>}
        {m.state === "stopped" && <TurnStopped />}
        {m.costUsd != null && (
          <div className="text-[11px] text-ink-muted/70">
            {((m.durationMs ?? 0) / 1000).toFixed(0)} s · {m.turns} turns · ${m.costUsd.toFixed(2)}
          </div>
        )}
      </div>
    </Message>
  );
}

function Chat() {
  const ready = useBackend((s) => s.status.state === "ready");
  const { messages, papers, files, send, stop, reset, removePaper, removeFile } = useAgentChat();
  const { panel, q } = Route.useSearch();
  const [draft, setDraft] = useState(q ?? "");
  const navigate = useNavigate();
  const setPanel = (t: AgentTab | undefined) => void navigate({ to: "/chat", search: t ? { panel: t } : {} });
  const busy = messages.some((m) => m.state === "streaming");
  // Reload the side panel whenever a turn finishes.
  const finished = messages.filter((m) => m.role === "assistant" && m.state !== "streaming").length;
  const submit = (text: string) => {
    if (!text.trim() || busy) return;
    setDraft("");
    void send(text.trim());
  };

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 px-6 pt-(--titlebar-h) pb-2">
          <h1 className="font-semibold">Chat</h1>
          <span className="ml-auto" />
          <Button size="sm" variant="ghost" onClick={reset} disabled={!messages.length}>
            <Plus /> New chat
          </Button>
          <Button
            size="sm"
            variant={panel ? "secondary" : "ghost"}
            aria-pressed={!!panel}
            onClick={() => setPanel(panel ? undefined : "plots")}
          >
            <PanelRight /> Agent work
          </Button>
        </div>
        <Thread>
          {messages.length === 0 ? (
            <ThreadWelcome
              icon={<Brain />}
              title="Ask about the time machine"
              description="Claude reads the research and the paper library, and computes with Austin's own model. Plots show up right here; anything it derives is kept under Agent work, apart from his."
            >
              <Suggestions items={IDEAS.map((t) => ({ title: t }))} onSelect={submit} />
            </ThreadWelcome>
          ) : (
            messages.map((m) => <Turn key={m.id} m={m} openPanel={setPanel} />)
          )}
        </Thread>
        <div className="mx-auto w-full max-w-3xl px-4 pb-4">
          <PromptInput
            value={draft}
            onValueChange={setDraft}
            onSubmit={submit}
            onStop={stop}
            busy={busy}
            disabled={!ready}
            placeholder={ready ? "Ask Claude about the research…" : "Waiting for the backend…"}
            header={
              papers.length + files.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {papers.map((p) => (
                    <span
                      key={p}
                      className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                    >
                      <FileText className="size-3" />
                      {p}
                      <button type="button" aria-label={`Remove ${p}`} onClick={() => removePaper(p)}>
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  {files.map((f) => (
                    <span
                      key={f}
                      className="inline-flex items-center gap-1 rounded-full bg-surface-sunken px-2 py-0.5 text-xs"
                    >
                      {f}
                      <button type="button" aria-label={`Remove ${f}`} onClick={() => removeFile(f)}>
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : undefined
            }
          />
        </div>
      </div>
      {panel && (
        <aside className="flex w-[26rem] max-w-[45%] shrink-0 flex-col border-l bg-surface pt-(--titlebar-h)">
          <div className="flex items-center gap-2 px-4 pb-1">
            <h2 className="font-semibold text-sm">Agent work</h2>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              aria-label="Close"
              onClick={() => setPanel(undefined)}
            >
              <X />
            </Button>
          </div>
          <AgentLibrary tab={panel} onTab={setPanel} refreshKey={finished} />
        </aside>
      )}
    </div>
  );
}
