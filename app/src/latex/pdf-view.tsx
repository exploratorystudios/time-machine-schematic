import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// The legacy build carries polyfills: the modern one needs very new JS (Map.getOrInsertComputed)
// that WKWebView and older Chromium lack.
type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjsPromise: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  pdfjsPromise ??= Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return pdfjsPromise;
}

async function renderPages(
  data: ArrayBuffer | string,
  host: HTMLElement,
  width: number,
  maxPages = Number.POSITIVE_INFINITY,
): Promise<number> {
  const pdfjs = await loadPdfJs();
  const src = typeof data === "string" ? { url: data } : { data: new Uint8Array(data.slice(0)) };
  const task = pdfjs.getDocument(src);
  const doc = await task.promise;
  const ratio = window.devicePixelRatio || 1;
  const canvases: HTMLCanvasElement[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: (width / base.width) * ratio });
    const canvas = document.createElement("canvas");
    canvas.width = vp.width;
    canvas.height = vp.height;
    canvas.style.width = `${width}px`;
    canvas.className = "bg-white shadow-md";
    const ctx = canvas.getContext("2d");
    if (ctx) await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
    canvases.push(canvas);
  }
  host.replaceChildren(...canvases);
  const pages = doc.numPages;
  await task.destroy();
  return pages;
}

/** The compiled paper, every page, fitted to the pane width. */
export function PdfView({ data, className }: { data: ArrayBuffer | null; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(200, Math.floor(el.clientWidth - 32))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!data || !host.current) return;
    let live = true;
    const t = setTimeout(() => {
      if (!host.current) return;
      renderPages(data, host.current, width)
        .then(() => live && setError(null))
        .catch((e) => live && setError(String(e)));
    }, 60);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [data, width]);

  return (
    <div
      ref={box}
      className={cn("h-full overflow-y-auto bg-surface-sunken p-4", className)}
      data-testid="pdf-view"
    >
      {error && <p className="text-sm text-bad">{error}</p>}
      {!data && <p className="p-8 text-center text-sm text-ink-muted">Compile to see the PDF here.</p>}
      <div ref={host} className="flex flex-col items-center gap-4" />
    </div>
  );
}

/** First page of a PDF figure. */
export function PdfThumb({ url, width }: { url: string; width: number }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (host.current) void renderPages(url, host.current, width, 1).catch(() => undefined);
  }, [url, width]);
  return <div ref={host} />;
}
