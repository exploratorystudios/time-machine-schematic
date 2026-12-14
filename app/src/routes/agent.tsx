import { createFileRoute, redirect } from "@tanstack/react-router";

// Agent plots, formulas and runs live in the Chat page's side panel now; old links land there.
export const Route = createFileRoute("/agent")({
  beforeLoad: () => {
    throw redirect({ to: "/chat", search: { panel: "plots" } });
  },
});
