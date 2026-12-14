import { createFileRoute } from "@tanstack/react-router";
import { useCallback } from "react";
import { type PlotSearch, parsePlotSearch } from "@/plot/workspace/url";
import { PlotWorkspace } from "@/plot/workspace/workspace";

export const Route = createFileRoute("/plot")({
  validateSearch: (raw: Record<string, unknown>): PlotSearch => parsePlotSearch(raw),
  component: PlotPage,
});

/** The Plot workspace: library, plot and inspector. Its whole state is the URL's search. */
function PlotPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = useCallback(
    (patch: Partial<PlotSearch>, opts?: { replace?: boolean }) =>
      void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: opts?.replace }),
    [navigate],
  );
  return <PlotWorkspace search={search} setSearch={setSearch} />;
}
