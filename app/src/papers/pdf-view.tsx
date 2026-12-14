import { useEffect, useMemo, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { paperPdf } from "./api";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

/** pdf.js viewer for a library paper (fetched through the authed backend, never a public URL). */
export function PdfView({ id }: { id: string }) {
  const [data, setData] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState(0);
  const [shown, setShown] = useState(5);
  const [width, setWidth] = useState(760);
  useEffect(() => {
    setData(null);
    setError(null);
    paperPdf(id)
      .then(setData)
      .catch((e: unknown) => setError(String(e)));
  }, [id]);
  const file = useMemo(() => (data ? { data: new Uint8Array(data.slice(0)) } : null), [data]);
  if (error) return <p className="text-sm text-bad">{error}</p>;
  if (!file) return <Spinner label="Loading PDF" />;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-2 self-end text-xs text-ink-muted">
        {pages} pages
        <Button size="sm" variant="ghost" onClick={() => setWidth((w) => Math.max(400, w - 120))}>
          −
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setWidth((w) => Math.min(1400, w + 120))}>
          +
        </Button>
      </div>
      <Document
        suspense={false}
        file={file}
        onLoadSuccess={(d) => setPages(d.numPages)}
        loading={<Spinner label="Rendering" />}
      >
        {Array.from({ length: Math.min(shown, pages) }, (_, i) => i + 1).map((n) => (
          <Page
            key={n}
            suspense={false}
            pageNumber={n}
            width={width}
            renderAnnotationLayer={false}
            className="mb-3 shadow"
          />
        ))}
      </Document>
      {shown < pages && (
        <Button variant="secondary" onClick={() => setShown((n) => n + 10)}>
          Show more pages ({pages - shown} left)
        </Button>
      )}
    </div>
  );
}
