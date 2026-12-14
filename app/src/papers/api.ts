import { api, apiFetch } from "@/lib/backend";
import { readSse } from "@/lib/sse";

export interface CitedIn {
  file: string;
  anchor?: string | null;
  line?: number | null;
  context?: string;
}

/** Mirrors library.entries() in backend/src/app_backend/papers/library.py. */
export interface Paper {
  id: string;
  origin: "cited" | "austin";
  title: string;
  authors: string[];
  year: number | null;
  venue?: string | null;
  url: string | null;
  doi?: string | null;
  arxiv?: string | null;
  topics: string[];
  cited_in: CitedIn[];
  status: "not-fetched" | "fetched" | "html" | "paywalled" | "failed" | "no-url" | "local";
  format?: "pdf" | "html" | "markdown" | "text" | null;
  file?: string;
  has_pdf: boolean;
  has_text: boolean;
  fetch?: { error?: string; final_url?: string; pages?: number } | null;
}

export interface FetchState {
  running: boolean;
  done: number;
  total: number;
  counts: Record<string, number>;
  last: { id: string; title?: string; status: string } | null;
  error?: string | null;
}

export const listPapers = () => api<Paper[]>("/api/papers");
export const getPaper = (id: string) => api<Paper>(`/api/papers/${encodeURIComponent(id)}`);
export const paperText = (id: string) =>
  api<{ id: string; text: string; markdown: string | null }>(`/api/papers/${encodeURIComponent(id)}/text`);
export const fetchStatus = () => api<FetchState>("/api/papers/fetch");

export async function paperPdf(id: string): Promise<ArrayBuffer> {
  return (await apiFetch(`/api/papers/${encodeURIComponent(id)}/pdf`)).arrayBuffer();
}

export async function* fetchLibrary(opts: { force?: boolean } = {}, signal?: AbortSignal) {
  const res = await apiFetch("/api/papers/fetch", { method: "POST", body: JSON.stringify(opts), signal });
  for await (const ev of readSse(res, signal)) yield JSON.parse(ev.data) as FetchState;
}

export const STATUS_LABEL: Record<
  Paper["status"],
  { label: string; tone: "good" | "warn" | "bad" | "neutral" }
> = {
  fetched: { label: "PDF", tone: "good" },
  html: { label: "Web page", tone: "good" },
  local: { label: "In repo", tone: "good" },
  paywalled: { label: "Paywalled", tone: "warn" },
  failed: { label: "Fetch failed", tone: "bad" },
  "no-url": { label: "No link", tone: "neutral" },
  "not-fetched": { label: "Not fetched", tone: "neutral" },
};

/** Where a back-link goes: Austin's HTML opens at its anchor, everything else at the raw file. */
export function citedHref(c: CitedIn): string {
  const anchor = c.anchor && !c.anchor.startsWith("page=") ? `#${c.anchor}` : "";
  const page = c.anchor?.startsWith("page=") ? `#${c.anchor}` : "";
  return `/tm/${c.file}${c.file.endsWith(".html") ? anchor : page}`;
}
