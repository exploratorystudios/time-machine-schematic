// Questions we asked of the machine, each with its answer, its numbers and the script that computed them.
import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { INVESTIGATIONS } from "@/investigations/data";
import { VerdictBadge } from "@/investigations/ui";

export const Route = createFileRoute("/investigations/")({ component: InvestigationsPage });

function InvestigationsPage() {
  return (
    <Page
      title="Investigations"
      description="Questions we asked of the machine and of relativity: what would happen if…, and can we…. Each one has its calculation, its numbers and the script that ran it."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {INVESTIGATIONS.map((i) => (
          <Link
            key={i.id}
            to="/investigations/$id"
            params={{ id: i.id }}
            className="group flex flex-col gap-2 rounded-card border border-line bg-surface-raised p-4 hover:border-accent/60"
            data-investigation={i.id}
          >
            <span className="font-semibold text-ink group-hover:text-accent">{i.title}</span>
            <span className="text-sm text-ink-muted">{i.question}</span>
            <VerdictBadge verdict={i.verdict} className="self-start" />
          </Link>
        ))}
      </div>
    </Page>
  );
}
