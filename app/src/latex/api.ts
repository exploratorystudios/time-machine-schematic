import { api, apiFetch } from "@/lib/backend";
import { readSse } from "@/lib/sse";

export type Actor = "user" | "claude";

export interface PaperSummary {
  id: string;
  title: string;
  template: string;
  created_by: Actor;
  created_at: number;
  updated_at: number;
  symbols: Record<string, string>;
  has_pdf: boolean;
  figures: string[];
  pending_reviews: number;
}

export interface HistoryEntry {
  id: string;
  at: number;
  by: Actor;
  action: string;
  summary: string;
  diff: string;
  review: "none" | "pending" | "accepted" | "rejected";
}

export interface PaperDetail extends PaperSummary {
  history: HistoryEntry[];
}

export interface TexError {
  line: number | null;
  file: string;
  message: string;
  severity: "error" | "warning";
}

export interface CompileResult {
  ok: boolean;
  engine: string;
  seconds: number;
  pdf: string | null;
  pages: number;
  errors: TexError[];
  warnings: TexError[];
  log_tail: string;
}

const P = "/api/latex";
const json = (body: unknown, method = "POST"): RequestInit => ({ method, body: JSON.stringify(body) });

export const latexApi = {
  templates: () => api<{ id: string; label: string }[]>(`${P}/templates`),
  engine: () => api<{ engine: string | null; path: string | null }>(`${P}/engine`),
  list: () => api<PaperSummary[]>(`${P}/papers`),
  get: (id: string) => api<PaperDetail>(`${P}/papers/${id}`),
  create: (title: string, template: string, outline?: string[]) =>
    api<PaperSummary>(`${P}/papers`, json({ title, template, outline })),
  rename: (id: string, title: string) => api<PaperSummary>(`${P}/papers/${id}`, json({ title }, "PATCH")),
  duplicate: (id: string) => api<PaperSummary>(`${P}/papers/${id}/duplicate`, { method: "POST" }),
  remove: (id: string) => api<void>(`${P}/papers/${id}`, { method: "DELETE" }),
  trash: () => api<PaperSummary[]>(`${P}/trash`),
  restore: (id: string) => api<PaperSummary>(`${P}/trash/${id}/restore`, { method: "POST" }),
  source: (id: string) => api<{ text: string; rev: string }>(`${P}/papers/${id}/source`),
  save: (id: string, text: string, baseRev: string | null, autosave = true) =>
    api<{ rev: string }>(`${P}/papers/${id}/source`, json({ text, base_rev: baseRev, autosave }, "PUT")),
  addFigure: (id: string, name: string, data: Blob) =>
    blobToB64(data).then((b64) =>
      api<{ path: string }>(`${P}/papers/${id}/figures`, json({ name, data_b64: b64 })),
    ),
  figureUrlBlob: async (id: string, name: string) =>
    URL.createObjectURL(
      await (await apiFetch(`${P}/papers/${id}/figures/${encodeURIComponent(name)}`)).blob(),
    ),
  pdf: async (id: string) => (await apiFetch(`${P}/papers/${id}/pdf`)).arrayBuffer(),
  review: (id: string, eid: string, accept: boolean) =>
    api<PaperDetail>(`${P}/papers/${id}/reviews/${eid}`, json({ accept })),
  reviewSnapshot: (id: string, eid: string) =>
    api<{ before: string; after: string }>(`${P}/papers/${id}/reviews/${eid}`),
  setSymbols: (id: string, colors: Record<string, string>) =>
    api<PaperSummary>(`${P}/papers/${id}/symbols`, json({ colors }, "PUT")),
  plotExports: () => api<{ id: string; title: string; exported_at: number }[]>(`${P}/plot-exports`),
  putPlotExport: async (plotId: string, title: string, provenance: string, pdf?: Blob, png?: Blob) =>
    api(
      `${P}/plot-exports`,
      json({
        plot_id: plotId,
        title,
        provenance,
        pdf_b64: pdf ? await blobToB64(pdf) : null,
        png_b64: png ? await blobToB64(png) : null,
      }),
    ),

  /** Starts a compile and streams log lines; resolves with the result. */
  async compile(id: string, onLog: (line: string) => void, signal?: AbortSignal): Promise<CompileResult> {
    await api(`${P}/papers/${id}/compile`, { method: "POST" });
    const res = await apiFetch(`${P}/papers/${id}/compile/events`, { signal });
    for await (const ev of readSse(res, signal)) {
      if (ev.event === "log") onLog(JSON.parse(ev.data) as string);
      else if (ev.event === "end") return JSON.parse(ev.data) as CompileResult;
    }
    throw new Error("Compile stream ended without a result");
  },
};

export async function blobToB64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
