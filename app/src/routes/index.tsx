import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import type { MenuItem } from "@/components/start/menu";
import { StartMenu } from "@/components/start/start-menu";
import { useRecentPlots } from "@/plot/workspace/recent";
import { plotDefById } from "@/research/plots";

export const Route = createFileRoute("/")({ component: Overview });

const MENU: MenuItem[] = [
  { id: "/machine", label: "The Machine", hint: "the Time Stasis Chamber, part by part" },
  { id: "/machine/ledger", label: "Clock ledger", hint: "where 0.0086 s/s comes from" },
  { id: "/investigations", label: "Investigations", hint: "what if… and can we…" },
  { id: "/research", label: "Rules & theory", hint: "his text and formulas by topic" },
  { id: "/plot", label: "Plot workspace", hint: "every plot, its sliders and formulas" },
  { id: "/history", label: "Design history", hint: "every design on the way here" },
  { id: "/chat", label: "Chat with Claude", hint: "ask about the research" },
  { id: "/research/originals", label: "Original pages", hint: "the three pages as he wrote them" },
  { id: "/research/archive", label: "Research archive", hint: "studies, data and reports" },
  { id: "/papers", label: "Papers", hint: "write one, or read from the library" },
  { id: "/settings", label: "Settings" },
];

/** The Overview: a start screen. "Continue" reopens the last plot when there is one. */
function Overview() {
  const navigate = useNavigate();
  const recent = useRecentPlots()[0];
  const items = useMemo<MenuItem[]>(() => {
    if (!recent) return MENU;
    const title = plotDefById.get(recent)?.title;
    return [{ id: "continue", label: "Continue", hint: title ?? "your last plot" }, ...MENU];
  }, [recent]);
  const go = (id: string) => {
    if (id === "continue") void navigate({ to: "/plot", search: { id: recent } });
    else if (id === "/papers") void navigate({ to: "/papers", search: { view: "library" } });
    else if (id === "/latex") void navigate({ to: "/papers", search: { view: "mine" } });
    else void navigate({ to: id as "/plot" });
  };
  return <StartMenu items={items} onSelect={go} />;
}
