import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { WritingPanel } from "@/latex/writing-panel";
import { LibraryPanel } from "@/papers/library-panel";

type View = "all" | "mine" | "library";
const VIEWS: View[] = ["all", "mine", "library"];

export const Route = createFileRoute("/papers/")({
  validateSearch: (s: Record<string, unknown>): { view?: View } =>
    VIEWS.includes(s.view as View) && s.view !== "all" ? { view: s.view as View } : {},
  component: Papers,
});

/** One place for papers: the ones you write and the library you read from. */
function Papers() {
  const { view = "all" } = Route.useSearch();
  const navigate = useNavigate();
  return (
    <Page
      title="Papers"
      description="Write a paper or open one from the library."
      actions={
        <SegmentedControl<View>
          aria-label="Show"
          value={view}
          onValueChange={(v) => void navigate({ to: "/papers", search: v === "all" ? {} : { view: v } })}
          options={[
            { value: "all", label: "All" },
            { value: "mine", label: "Your papers" },
            { value: "library", label: "Library" },
          ]}
        />
      }
    >
      {view !== "library" && <WritingPanel />}
      {view !== "mine" && <LibraryPanel />}
    </Page>
  );
}
