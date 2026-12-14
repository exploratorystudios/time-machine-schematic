import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAgentChat } from "@/agent/chat-store";
import { RichText } from "@/agent/rich-text";
import { Page } from "@/components/app-shell";
import { ChevronLeft, Globe, MessageSquare } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Spinner } from "@/components/ui/spinner";
import { Tab, Tabs, TabsList, TabsPanel } from "@/components/ui/tabs";
import { useBackend } from "@/lib/backend";
import { citedHref, getPaper, type Paper, paperText, STATUS_LABEL } from "@/papers/api";
import { PdfView } from "@/papers/pdf-view";

export const Route = createFileRoute("/papers/$paperId")({ component: PaperPage });

function PaperPage() {
  const { paperId } = Route.useParams();
  const ready = useBackend((s) => s.status.state === "ready");
  const [paper, setPaper] = useState<Paper | null>(null);
  const [text, setText] = useState<{ text: string; markdown: string | null } | null>(null);
  const addPaper = useAgentChat((s) => s.addPaper);
  const navigate = useNavigate();

  useEffect(() => {
    if (!ready) return;
    setPaper(null);
    setText(null);
    getPaper(paperId).then(setPaper);
    paperText(paperId).then(setText);
  }, [ready, paperId]);

  if (!paper)
    return (
      <Page title="Paper">
        <Spinner />
      </Page>
    );
  const ask = () => {
    addPaper(paper.id);
    void navigate({ to: "/chat" });
  };
  const status =
    paper.origin === "austin"
      ? { label: "Austin's document", tone: "good" as const }
      : STATUS_LABEL[paper.status];
  return (
    <Page
      title={paper.title}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <Link to="/papers" className="inline-flex items-center gap-1 text-accent hover:underline">
            <ChevronLeft className="size-3.5" /> Library
          </Link>
          <span>{[paper.authors.join(", "), paper.year, paper.venue].filter(Boolean).join(" · ")}</span>
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      }
      actions={
        <div className="flex gap-2">
          {paper.url && (
            <Button variant="secondary" onClick={() => window.open(paper.url ?? "", "_blank", "noopener")}>
              <Globe /> Source
            </Button>
          )}
          <Button onClick={ask}>
            <MessageSquare /> Ask Claude about this paper
          </Button>
        </div>
      }
    >
      {paper.cited_in.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium text-sm">Cited in Austin's work ({paper.cited_in.length})</h2>
          <ul className="flex max-h-56 flex-col gap-1.5 overflow-y-auto text-xs">
            {paper.cited_in.map((c) => (
              <li key={`${c.file}:${c.line}:${c.anchor}`} className="flex gap-2">
                <a
                  href={citedHref(c)}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 font-mono text-accent hover:underline"
                >
                  {c.file}
                  {c.line ? `:${c.line}` : ""}
                  {c.anchor ? `#${c.anchor}` : ""}
                </a>
                <span className="truncate text-ink-muted">{c.context}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {paper.status === "paywalled" && (
        <Callout tone="warn" title="Paywalled">
          The cited link is behind a publisher paywall, so only its landing page text is in the library.
        </Callout>
      )}
      {paper.status === "not-fetched" && paper.url && (
        <Callout title="Not fetched yet">Use “Fetch library” on the Papers page to download it.</Callout>
      )}
      <Tabs defaultValue={paper.has_pdf ? "pdf" : "text"}>
        <TabsList>
          {paper.has_pdf && <Tab value="pdf">PDF</Tab>}
          <Tab value="text">{text?.markdown ? "Document" : "Text"}</Tab>
        </TabsList>
        {paper.has_pdf && (
          <TabsPanel value="pdf" className="pt-4">
            <PdfView id={paper.id} />
          </TabsPanel>
        )}
        <TabsPanel value="text" className="pt-4">
          {!text ? (
            <Spinner />
          ) : text.markdown ? (
            <div className="text-sm leading-relaxed">
              <RichText text={text.markdown} />
            </div>
          ) : text.text ? (
            <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-surface bg-surface-sunken p-4 font-sans text-sm leading-relaxed">
              {text.text}
            </pre>
          ) : (
            <p className="text-sm text-ink-muted">No text in the library for this one.</p>
          )}
        </TabsPanel>
      </Tabs>
    </Page>
  );
}
