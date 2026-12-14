import { createFileRoute, redirect } from "@tanstack/react-router";

// The papers you write live on the Papers page now; old links land there.
export const Route = createFileRoute("/latex/")({
  beforeLoad: () => {
    throw redirect({ to: "/papers", search: { view: "mine" } });
  },
});
