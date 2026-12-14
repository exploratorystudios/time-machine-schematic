import { describe, expect, it } from "vitest";
import type { ChatPart } from "@/agent/chat-store";
import { groupParts } from "./chat";

const tool = (id: string): ChatPart => ({
  kind: "tool",
  tool: { id, name: "tm_eval", status: "done" } as Extract<ChatPart, { kind: "tool" }>["tool"],
});

describe("groupParts", () => {
  it("folds each run of tool calls into one steps group and keeps the order", () => {
    const parts: ChatPart[] = [
      { kind: "text", text: "a" },
      tool("1"),
      tool("2"),
      { kind: "text", text: "b" },
      tool("3"),
    ];
    const g = groupParts(parts);
    expect(g.map((p) => p.kind)).toEqual(["text", "steps", "text", "steps"]);
    expect(g[1]?.kind === "steps" && g[1].tools.length).toBe(2);
    expect(g[3]?.kind === "steps" && g[3].tools.length).toBe(1);
  });
});
