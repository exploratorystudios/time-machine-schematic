import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Page } from "@/components/app-shell";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { tmPage } from "@/tm/runtime";

type Name = "index.html" | "temporal-mechanics.html" | "time_machine.html";
const PAGES: { value: Name; label: string }[] = [
  { value: "index.html", label: "Explainer" },
  { value: "temporal-mechanics.html", label: "Technical paper" },
  { value: "time_machine.html", label: "Toolkit" },
];

export const Route = createFileRoute("/research/originals")({
  component: Originals,
  validateSearch: (s: Record<string, unknown>): { page?: Name } =>
    PAGES.some((p) => p.value === s.page) ? { page: s.page as Name } : {},
});

function Originals() {
  const search = Route.useSearch();
  const [page, setPage] = useState<Name>(search.page ?? "index.html");
  return (
    <Page
      title="Original pages"
      description="Austin's three pages exactly as he published them, served untouched from the repository."
      actions={<SegmentedControl aria-label="Page" value={page} onValueChange={setPage} options={PAGES} />}
    >
      <iframe
        key={page}
        title={page}
        src={tmPage(page)}
        className="h-[calc(100vh-12rem)] w-full rounded-lg border border-line bg-[#0a1321]"
      />
      <a href={tmPage(page)} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
        Open {page} in its own window ↗
      </a>
    </Page>
  );
}
