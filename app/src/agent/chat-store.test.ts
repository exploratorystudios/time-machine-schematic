import { describe, expect, it } from "vitest";
import type { AgentRunSummary, PlotRecord } from "./api";
import { applyRunEvent, type ChatMessage } from "./chat-store";

const blank: ChatMessage = { id: "a", role: "assistant", content: "", parts: [], state: "streaming" };

describe("applyRunEvent", () => {
  it("joins text, merges tool updates and keeps plots inline in order", () => {
    let m = applyRunEvent(blank, { event: "delta", data: { text: "Hello" } });
    m = applyRunEvent(m, {
      event: "tool",
      data: { id: "t1", name: "tm_eval", args: { expr: "1" }, status: "running" },
    });
    m = applyRunEvent(m, { event: "tool", data: { id: "t1", name: "tm_eval", status: "done", result: "1" } });
    const plot = { id: "p1", plot: { id: "p1", title: "x" } } as unknown as PlotRecord;
    m = applyRunEvent(m, { event: "plot", data: plot });
    m = applyRunEvent(m, { event: "delta", data: { text: "\n\nDone" } });
    expect(m.parts.map((p) => p.kind)).toEqual(["text", "tool", "plot", "text"]);
    const tool = m.parts[1];
    expect(tool?.kind === "tool" && tool.tool).toMatchObject({ status: "done", args: { expr: "1" } });
    expect(m.parts[3]).toEqual({ kind: "text", text: "Done" });
  });

  it("ends stopped when the run was cancelled and keeps errors", () => {
    const end: AgentRunSummary = {
      id: "r",
      prompt: "",
      state: "cancelled",
      created: 0,
      plot_ids: [],
      entity_ids: [],
    };
    expect(applyRunEvent(blank, { event: "end", data: end }).state).toBe("stopped");
    const err = applyRunEvent(blank, { event: "error", data: { message: "boom" } });
    expect(applyRunEvent(err, { event: "end", data: { ...end, state: "failed" } })).toMatchObject({
      state: "error",
      error: "boom",
    });
  });
});
