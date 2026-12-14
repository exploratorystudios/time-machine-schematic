import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { type PlotRecord, type RunEvent, startRun, stopRun, type ToolEvent } from "./api";

export type ChatPart =
  | { kind: "text"; text: string }
  | { kind: "tool"; tool: ToolEvent }
  | { kind: "plot"; plot: PlotRecord }
  | { kind: "entity"; id: string; title: string };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  parts: ChatPart[];
  state: "streaming" | "done" | "error" | "stopped";
  error?: string;
  runId?: string;
  costUsd?: number;
  turns?: number;
  durationMs?: number;
  context?: { papers: string[]; files: string[] };
}

interface Store {
  messages: ChatMessage[];
  sessionId: string | null;
  /** Papers and files sent as context with every message until removed. */
  papers: string[];
  files: string[];
  addPaper: (id: string) => void;
  removePaper: (id: string) => void;
  removeFile: (path: string) => void;
  send: (text: string) => Promise<void>;
  stop: () => void;
  reset: () => void;
}

let controller: AbortController | null = null;
let liveRun: string | null = null;
const uid = () => Math.random().toString(36).slice(2, 10);

/** Applies one run event to the assistant turn being written. */
export function applyRunEvent(msg: ChatMessage, ev: RunEvent): ChatMessage {
  switch (ev.event) {
    case "run":
      return { ...msg, runId: ev.data.id };
    case "delta": {
      const parts = [...msg.parts];
      const last = parts[parts.length - 1];
      if (last?.kind === "text") parts[parts.length - 1] = { kind: "text", text: last.text + ev.data.text };
      else parts.push({ kind: "text", text: ev.data.text.replace(/^\n+/, "") });
      return { ...msg, parts, content: msg.content + ev.data.text };
    }
    case "tool": {
      const parts = [...msg.parts];
      const i = parts.findIndex((p) => p.kind === "tool" && p.tool.id === ev.data.id);
      const prev = i === -1 ? undefined : parts[i];
      if (prev?.kind === "tool") parts[i] = { kind: "tool", tool: { ...prev.tool, ...ev.data } };
      else parts.push({ kind: "tool", tool: ev.data });
      return { ...msg, parts };
    }
    case "plot":
      return { ...msg, parts: [...msg.parts, { kind: "plot", plot: ev.data }] };
    case "entity":
      return { ...msg, parts: [...msg.parts, { kind: "entity", id: ev.data.id, title: ev.data.title }] };
    case "usage":
      return { ...msg, costUsd: ev.data.cost_usd, turns: ev.data.num_turns, durationMs: ev.data.duration_ms };
    case "error":
      return { ...msg, state: "error", error: ev.data.message };
    case "end":
      return {
        ...msg,
        state: ev.data.state === "cancelled" ? "stopped" : msg.state === "error" ? "error" : "done",
        error: msg.error ?? ev.data.error ?? undefined,
      };
    default:
      return msg;
  }
}

/** The math agent chat: one Claude session, resumed turn to turn, kept in localStorage. */
export const useAgentChat = create<Store>()(
  persist(
    (set, get) => ({
      messages: [],
      sessionId: null,
      papers: [],
      files: [],
      addPaper: (id) => set((s) => ({ papers: s.papers.includes(id) ? s.papers : [...s.papers, id] })),
      removePaper: (id) => set((s) => ({ papers: s.papers.filter((p) => p !== id) })),
      removeFile: (path) => set((s) => ({ files: s.files.filter((f) => f !== path) })),
      reset: () => {
        get().stop();
        set({ messages: [], sessionId: null });
      },
      stop: () => {
        if (liveRun) void stopRun(liveRun).catch(() => {});
        controller?.abort();
        controller = null;
        liveRun = null;
        set((s) => ({
          messages: s.messages.map((m) => (m.state === "streaming" ? { ...m, state: "stopped" } : m)),
        }));
      },
      send: async (text) => {
        const { sessionId, messages, papers, files } = get();
        const context = { papers: [...papers], files: [...files] };
        const user: ChatMessage = {
          id: uid(),
          role: "user",
          content: text,
          parts: [],
          state: "done",
          context,
        };
        const reply: ChatMessage = {
          id: uid(),
          role: "assistant",
          content: "",
          parts: [],
          state: "streaming",
        };
        set({ messages: [...messages, user, reply] });
        const update = (fn: (m: ChatMessage) => ChatMessage) =>
          set((s) => ({ messages: s.messages.map((m) => (m.id === reply.id ? fn(m) : m)) }));
        controller = new AbortController();
        try {
          for await (const ev of startRun(
            { prompt: text, context: { ...context, session_id: sessionId } },
            controller.signal,
          )) {
            if (ev.event === "run") liveRun = ev.data.id;
            if (ev.event === "init" || ev.event === "end")
              set({ sessionId: ev.data.session_id ?? sessionId });
            update((m) => applyRunEvent(m, ev));
          }
        } catch (err) {
          if (!controller?.signal.aborted)
            update((m) => ({
              ...m,
              state: "error",
              error: err instanceof Error ? err.message : String(err),
            }));
        } finally {
          liveRun = null;
          update((m) => (m.state === "streaming" ? { ...m, state: "done" } : m));
        }
      },
    }),
    {
      name: "tm-agent-chat",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ messages: s.messages, sessionId: s.sessionId, papers: s.papers, files: s.files }),
      onRehydrateStorage: () => (s) => {
        if (s) s.messages = s.messages.map((m) => (m.state === "streaming" ? { ...m, state: "stopped" } : m));
      },
    },
  ),
);
