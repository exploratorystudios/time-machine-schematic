import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, FileCode, ImageIcon, NotebookPen, Play, Sparkles } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ResizableGroup, ResizableHandle, ResizablePanel } from "@/components/ui/resizable";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { type CompileResult, latexApi, type PaperDetail, type TexError } from "@/latex/api";
import { AskClaude } from "@/latex/ask-claude";
import { PaperContext, type PaperCtx } from "@/latex/math";
import { PdfView } from "@/latex/pdf-view";
import { exportPlotToPaper, PlotPicker } from "@/latex/plot-picker";
import { RichEditor, type RichEditorHandle } from "@/latex/rich-editor";
import { SourceEditor, type SourceEditorHandle } from "@/latex/source-editor";
import { figureTex } from "@/latex/tex-doc";
import { ApiError, useBackend } from "@/lib/backend";
import { cn } from "@/lib/utils";
import "@/latex/latex.css";

export const Route = createFileRoute("/latex/$paperId")({ component: PaperEditor });

type Mode = "rich" | "source";
const AUTOSAVE_MS = 800;

function PaperEditor() {
  const { paperId } = Route.useParams();
  const ready = useBackend((s) => s.status.state === "ready");
  const [paper, setPaper] = useState<PaperDetail | null>(null);
  const [tex, setTex] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("rich");
  const [editorKey, setEditorKey] = useState(0);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [result, setResult] = useState<CompileResult | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [compiling, setCompiling] = useState(false);
  const [pdf, setPdf] = useState<ArrayBuffer | null>(null);
  const [claudeOpen, setClaudeOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [figureVersion, setFigureVersion] = useState(0);
  const rev = useRef<string | null>(null);
  const saved = useRef<string | null>(null);
  const texRef = useRef<string | null>(null);
  texRef.current = tex;
  const rich = useRef<RichEditorHandle>(null);
  const source = useRef<SourceEditorHandle>(null);
  const urls = useRef(new Map<string, string>());

  const loadPdf = useCallback(async () => {
    try {
      setPdf(await latexApi.pdf(paperId));
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e;
    }
  }, [paperId]);

  const reload = useCallback(async () => {
    const [p, s] = await Promise.all([latexApi.get(paperId), latexApi.source(paperId)]);
    setPaper(p);
    rev.current = s.rev;
    saved.current = s.text;
    if (texRef.current !== s.text) {
      setTex(s.text);
      setEditorKey((k) => k + 1);
    }
    setSaveState("saved");
    return p;
  }, [paperId]);

  useEffect(() => {
    if (!ready) return;
    void reload()
      .then((p) => (p.has_pdf ? loadPdf() : undefined))
      .catch((e) => toast.error(String(e)));
  }, [ready, reload, loadPdf]);

  const flush = useCallback(async () => {
    const text = texRef.current;
    if (text === null || text === saved.current) return;
    setSaveState("saving");
    try {
      const r = await latexApi.save(paperId, text, rev.current);
      rev.current = r.rev;
      saved.current = text;
      setSaveState(texRef.current === text ? "saved" : "dirty");
    } catch (e) {
      setSaveState("error");
      if (e instanceof ApiError && e.status === 409) {
        toast.error("The paper changed on disk (Claude or another window). Reloaded it.");
        saved.current = null;
        await reload();
      } else throw e;
    }
  }, [paperId, reload]);

  // Autosave after a pause in typing.
  useEffect(() => {
    if (tex === null || tex === saved.current) return;
    setSaveState("dirty");
    const t = setTimeout(() => void flush().catch((e) => toast.error(String(e))), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [tex, flush]);

  const compile = async () => {
    setCompiling(true);
    setLog([]);
    try {
      await flush();
      const r = await latexApi.compile(paperId, (l) => setLog((ls) => [...ls.slice(-400), l]));
      setResult(r);
      if (r.pdf) await loadPdf();
      if (!r.ok) toast.error(`Compile failed: ${r.errors[0]?.message ?? "see log"}`);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setCompiling(false);
    }
  };

  const errors: TexError[] = useMemo(
    () => (result ? [...result.errors, ...result.warnings.filter((w) => w.line)] : []),
    [result],
  );

  const goTo = (line: number | null) => {
    if (!line) return;
    if (mode === "source") source.current?.goToLine(line);
    else rich.current?.scrollToLine(line);
  };

  const ctx: PaperCtx = useMemo(
    () => ({
      paperId,
      symbols: paper?.symbols ?? {},
      figureVersion,
      figureUrl: async (src: string) => {
        const name = src.replace(/^figures\//, "");
        if (name === src && !src.startsWith("figures/")) return null;
        const key = `${name}@${figureVersion}`;
        if (!urls.current.has(key)) {
          try {
            urls.current.set(key, await latexApi.figureUrlBlob(paperId, name));
          } catch {
            return null;
          }
        }
        return urls.current.get(key) ?? null;
      },
      reexport: async (plotId: string, src: string) => {
        try {
          await exportPlotToPaper(paperId, plotId, src.endsWith(".png") ? "png" : "pdf");
          setFigureVersion((v) => v + 1);
          toast.success(`Re-exported ${plotId}`);
        } catch (e) {
          toast.error(String(e));
        }
      },
    }),
    [paperId, paper?.symbols, figureVersion],
  );

  if (!ready || tex === null || !paper) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-ink-muted">
        {ready ? <Spinner /> : "Backend not connected."}
      </div>
    );
  }

  const editorPane = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1">
        {mode === "rich" ? (
          <RichEditor
            key={`r${editorKey}`}
            ref={rich}
            tex={tex}
            onChange={setTex}
            errors={errors}
            readOnly={busy}
          />
        ) : (
          <SourceEditor
            key={`s${editorKey}`}
            ref={source}
            value={tex}
            onChange={setTex}
            errors={errors}
            readOnly={busy}
          />
        )}
      </div>
      {(result || compiling) && (
        <div
          className="max-h-44 shrink-0 overflow-y-auto border-t px-3 py-2 text-xs"
          data-testid="compile-panel"
        >
          {compiling && (
            <div className="flex items-center gap-2 text-ink-muted">
              <Spinner className="size-3" /> {log[log.length - 1] ?? "Compiling…"}
            </div>
          )}
          {result && !compiling && (
            <div className={cn("mb-1 font-medium", result.ok ? "text-good" : "text-bad")}>
              {result.ok
                ? `Compiled with ${result.engine} in ${result.seconds}s · ${result.pages} page${result.pages === 1 ? "" : "s"}`
                : `${result.errors.length} error${result.errors.length === 1 ? "" : "s"} (${result.engine})`}
            </div>
          )}
          {!compiling &&
            errors.map((e, i) => (
              <button
                type="button"
                // biome-ignore lint/suspicious/noArrayIndexKey: errors are positional
                key={i}
                onClick={() => goTo(e.line)}
                className={cn(
                  "block w-full truncate rounded-sm px-1 text-left hover:bg-surface-sunken",
                  e.severity === "error" ? "text-bad" : "text-warn",
                )}
              >
                {e.line ? `line ${e.line}: ` : ""}
                {e.message}
              </button>
            ))}
        </div>
      )}
    </div>
  );

  return (
    <PaperContext.Provider value={ctx}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex items-center gap-2 border-b px-3 py-2">
          <Link
            to="/papers"
            search={{ view: "mine" }}
            className="rounded-item p-1 text-ink-muted hover:bg-surface-sunken"
            aria-label="All papers"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{paper.title}</div>
            <div className="text-[11px] text-ink-muted">
              {
                {
                  saved: "All changes saved",
                  saving: "Saving…",
                  dirty: "Editing…",
                  error: "Not saved",
                }[saveState]
              }
              {paper.created_by === "claude" ? " · drafted by Claude" : ""}
            </div>
          </div>
          <SegmentedControl
            aria-label="Editor"
            size="sm"
            className="ml-4"
            value={mode}
            onValueChange={(m) => {
              setMode(m);
              setEditorKey((k) => k + 1);
            }}
            options={[
              {
                value: "rich",
                label: (
                  <>
                    <NotebookPen /> Write
                  </>
                ),
              },
              {
                value: "source",
                label: (
                  <>
                    <FileCode /> LaTeX
                  </>
                ),
              },
            ]}
          />
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPickerOpen(true)}>
              <ImageIcon /> Insert plot
            </Button>
            <Button
              size="sm"
              variant={claudeOpen ? "primary" : "secondary"}
              onClick={() => setClaudeOpen((o) => !o)}
            >
              <Sparkles /> Ask Claude
              {paper.pending_reviews > 0 ? ` (${paper.pending_reviews})` : ""}
            </Button>
            <Button size="sm" onClick={compile} disabled={compiling} data-shortcut="run">
              {compiling ? <Spinner className="size-3" /> : <Play />} Compile PDF
            </Button>
          </div>
        </header>
        <div className="min-h-0 flex-1">
          <ResizableGroup persistId="latex-editor-panes">
            <ResizablePanel defaultSize="52%" minSize={320}>
              {editorPane}
            </ResizablePanel>
            <ResizableHandle grip />
            <ResizablePanel minSize={240}>
              <PdfView data={pdf} />
            </ResizablePanel>
            {claudeOpen && (
              <>
                <ResizableHandle />
                <ResizablePanel defaultSize="24%" minSize={260}>
                  <AskClaude
                    paper={paper}
                    beforeRun={async () => {
                      await flush();
                      setBusy(true);
                    }}
                    afterChange={async () => {
                      setBusy(false);
                      await reload();
                    }}
                  />
                </ResizablePanel>
              </>
            )}
          </ResizableGroup>
        </div>
      </div>
      <PlotPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        paperId={paperId}
        onInsert={(attrs) => {
          if (mode === "rich") rich.current?.insertFigure(attrs);
          else source.current?.insertAtCursor(figureTex(attrs));
        }}
      />
    </PaperContext.Provider>
  );
}
