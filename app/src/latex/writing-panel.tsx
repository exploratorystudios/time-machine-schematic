import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Bot, Copy, FileText, Pencil, Plus, RotateCcw, Trash2, User } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { latexApi, type PaperSummary } from "@/latex/api";
import { useBackend } from "@/lib/backend";

/** The papers you (or Claude) are writing: LaTeX documents with a Word-like editor. */
export function WritingPanel() {
  const ready = useBackend((s) => s.status.state === "ready");
  const navigate = useNavigate();
  const [papers, setPapers] = useState<PaperSummary[]>([]);
  const [trash, setTrash] = useState<PaperSummary[]>([]);
  const [templates, setTemplates] = useState<{ id: string; label: string }[]>([]);
  const [engine, setEngine] = useState<string | null | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<PaperSummary | null>(null);
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("temporal");

  const load = useCallback(async () => {
    if (!ready) return;
    const [p, t, tpl, e] = await Promise.all([
      latexApi.list(),
      latexApi.trash(),
      latexApi.templates(),
      latexApi.engine(),
    ]);
    setPapers(p);
    setTrash(t);
    setTemplates(tpl);
    setEngine(e.engine);
  }, [ready]);

  useEffect(() => {
    void load().catch((e) => toast.error(String(e)));
  }, [load]);

  const act = (f: () => Promise<unknown>) => () =>
    void f()
      .then(load)
      .catch((e) => toast.error(String(e)));

  const create = async () => {
    const p = await latexApi.create(title || "Untitled paper", template);
    setCreating(false);
    setTitle("");
    await navigate({ to: "/latex/$paperId", params: { paperId: p.id } });
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold text-lg">Your papers</h2>
          <p className="text-sm text-ink-muted">
            Write like a document, add saved plots, compile to PDF and hand to Claude.{" "}
            {engine === null ? (
              <span className="text-bad">No LaTeX engine found: brew install tectonic</span>
            ) : engine ? (
              <span>Compiles with {engine}.</span>
            ) : null}
          </p>
        </div>
        <Button onClick={() => setCreating(true)} disabled={!ready} data-shortcut="new">
          <Plus /> New paper
        </Button>
      </div>
      {!ready ? (
        <EmptyState
          icon={<FileText />}
          title="Backend not connected"
          description="Papers live in the Python backend."
        />
      ) : papers.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title="No papers of your own yet"
          description="Start from a template, or ask Claude to draft one."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus /> New paper
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
          {papers.map((p) => (
            <Card key={p.id} className="flex flex-col gap-2 p-4">
              <button
                type="button"
                className="text-left"
                onClick={() => navigate({ to: "/latex/$paperId", params: { paperId: p.id } })}
              >
                <div className="font-medium">{p.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                  <Badge>{templates.find((t) => t.id === p.template)?.label ?? p.template}</Badge>
                  <span className="inline-flex items-center gap-1">
                    {p.created_by === "claude" ? <Bot className="size-3" /> : <User className="size-3" />}
                    {p.created_by === "claude" ? "Claude" : "You"}
                  </span>
                  <span>· {new Date(p.updated_at * 1000).toLocaleString()}</span>
                  {p.pending_reviews > 0 && <Badge>{p.pending_reviews} to review</Badge>}
                </div>
              </button>
              <div className="mt-auto flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setRenaming(p);
                    setTitle(p.title);
                  }}
                >
                  <Pencil /> Rename
                </Button>
                <Button size="sm" variant="ghost" onClick={act(() => latexApi.duplicate(p.id))}>
                  <Copy /> Duplicate
                </Button>
                <Button size="sm" variant="ghost" onClick={act(() => latexApi.remove(p.id))}>
                  <Trash2 /> Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {trash.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-ink-muted">Trash</h2>
          {trash.map((p) => (
            <div key={p.id} className="flex items-center gap-3 text-sm">
              <span className="text-ink-muted">{p.title}</span>
              <Button size="sm" variant="ghost" onClick={act(() => latexApi.restore(p.id))}>
                <RotateCcw /> Restore
              </Button>
            </div>
          ))}
        </section>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New paper</DialogTitle>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
            <SegmentedControl
              aria-label="Template"
              value={template}
              onValueChange={setTemplate}
              options={templates.map((t) => ({ value: t.id, label: t.label }))}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button onClick={() => void create().catch((e) => toast.error(String(e)))}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename paper</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          </DialogBody>
          <DialogFooter>
            <Button
              onClick={act(async () => {
                if (renaming) await latexApi.rename(renaming.id, title);
                setRenaming(null);
                setTitle("");
              })}
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
