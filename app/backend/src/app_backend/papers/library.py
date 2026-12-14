"""Library entries: the works Austin cites (citations.json, committed) plus his own documents read
straight from the repo. Cited PDFs are downloaded at runtime into the app data dir, never committed."""

import json
import re
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any

from ..agent.paths import data_dir, repo_root
from . import extract

CITATIONS = Path(__file__).with_name("citations.json")
UA = "Mozilla/5.0 (compatible; TimeMachineLab/0.1; research library fetch)"
MAX_BYTES = 80 * 1024 * 1024
_lock = threading.Lock()
# A publisher page without the PDF is an abstract behind a paywall; any other HTML page is open content.
PUBLISHERS = {
    "aps.org",
    "springer.com",
    "sciencedirect.com",
    "elsevier.com",
    "iop.org",
    "oup.com",
    "wiley.com",
    "tandfonline.com",
    "nature.com",
    "science.org",
    "jstor.org",
    "annualreviews.org",
    "aip.org",
    "cambridge.org",
    "royalsocietypublishing.org",
    "worldscientific.com",
    "sagepub.com",
}
PAYWALL = re.compile(
    r"\b(purchase (this|access)|buy (this )?article|rent this article|get access|"
    r"access through your institution|subscribe to (read|access)|log in to (access|view)|captcha)\b",
    re.I,
)

AUSTIN_PAGES = ["index.html", "temporal-mechanics.html", "time_machine.html"]


def lib_dir() -> Path:
    d = data_dir() / "library"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _manifest_path() -> Path:
    return lib_dir() / "manifest.json"


def manifest() -> dict[str, dict[str, Any]]:
    p = _manifest_path()
    return json.loads(p.read_text(encoding="utf-8")) if p.is_file() else {}


def _set_manifest(pid: str, entry: dict[str, Any]) -> None:
    with _lock:
        m = manifest()
        m[pid] = entry
        tmp = _manifest_path().with_suffix(".tmp")
        tmp.write_text(json.dumps(m, indent=1), encoding="utf-8")
        tmp.replace(_manifest_path())


def citations() -> list[dict[str, Any]]:
    if not CITATIONS.is_file():
        return []
    return json.loads(CITATIONS.read_text(encoding="utf-8")).get("citations", [])


def _austin_files(repo: Path) -> list[str]:
    files = [f for f in AUSTIN_PAGES if (repo / f).is_file()]
    arch = repo / "research-archive"
    if arch.is_dir():
        for f in sorted(arch.rglob("*")):
            name = f.name.lower()
            if (
                f.suffix.lower() in (".md", ".pdf")
                or name == "readme.txt"
                or (f.suffix.lower() == ".html" and "report" in name)
            ):
                files.append(str(f.relative_to(repo)))
    return files


def _slug(rel: str) -> str:
    return "austin-" + re.sub(r"[^a-z0-9]+", "-", rel.lower()).strip("-")


def _austin_entry(repo: Path, rel: str) -> dict[str, Any]:
    p = repo / rel
    title = ""
    if p.suffix.lower() == ".md":
        title = extract.md_title(p.read_text(encoding="utf-8", errors="replace"))
    elif p.suffix.lower() == ".html":
        m = re.search(r"<title>(.*?)</title>", p.read_text(encoding="utf-8", errors="replace"), re.S | re.I)
        title = re.sub(r"\s+", " ", m.group(1)).strip() if m else ""
    kind = {".pdf": "pdf", ".md": "markdown", ".html": "html"}.get(p.suffix.lower(), "text")
    return {
        "id": _slug(rel),
        "origin": "austin",
        "title": title or p.name,
        "authors": ["Austin"],
        "year": None,
        "url": None,
        "topics": ["austin"],
        "file": rel,
        "format": kind,
        "status": "local",
        "has_pdf": kind == "pdf",
        "cited_in": [],
    }


def entries() -> list[dict[str, Any]]:
    repo, m = repo_root(), manifest()
    out = []
    for c in citations():
        f = m.get(c["id"], {})
        out.append(
            {
                **c,
                "origin": "cited",
                "status": f.get("status", "not-fetched"),
                "format": f.get("format"),
                "has_pdf": (lib_dir() / f"{c['id']}.pdf").is_file(),
                "has_text": (lib_dir() / f"{c['id']}.txt").is_file(),
                "fetch": f or None,
            }
        )
    for rel in _austin_files(repo):
        out.append({**_austin_entry(repo, rel), "has_text": True})
    return out


def get(pid: str) -> dict[str, Any] | None:
    return next((e for e in entries() if e["id"] == pid), None)


def pdf_path(entry: dict[str, Any]) -> Path | None:
    if entry["origin"] == "austin":
        p = repo_root() / entry["file"]
        return p if p.suffix.lower() == ".pdf" and p.is_file() else None
    p = lib_dir() / f"{entry['id']}.pdf"
    return p if p.is_file() else None


def text(entry: dict[str, Any]) -> str:
    if entry["origin"] == "austin":
        p = repo_root() / entry["file"]
        cache = lib_dir() / f"{entry['id']}.txt"
        if p.suffix.lower() == ".pdf":
            if not cache.is_file() or cache.stat().st_mtime < p.stat().st_mtime:
                cache.write_text(extract.pdf(p)[0], encoding="utf-8")
            return cache.read_text(encoding="utf-8")
        raw = p.read_text(encoding="utf-8", errors="replace")
        return extract.html(raw)[1] if p.suffix.lower() == ".html" else raw
    p = lib_dir() / f"{entry['id']}.txt"
    return p.read_text(encoding="utf-8") if p.is_file() else ""


def raw_source(entry: dict[str, Any]) -> str | None:
    """Markdown source of Austin's .md documents, for the markdown view."""
    if entry["origin"] == "austin" and entry["format"] == "markdown":
        return (repo_root() / entry["file"]).read_text(encoding="utf-8", errors="replace")
    return None


# ---- fetching -------------------------------------------------------------------------------------


def _candidate(url: str) -> str:
    """The cited URL, with an arXiv abstract page swapped for the same paper's PDF."""
    m = re.match(r"https?://(?:www\.)?arxiv\.org/abs/(.+?)/?$", url)
    return f"https://arxiv.org/pdf/{m.group(1)}" if m else url


def _ssl() -> ssl.SSLContext:
    # The OS trust store (Keychain, Windows cert store), so hosts that verify in a browser verify here too.
    try:
        import truststore

        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        return ssl.create_default_context()


def _get(url: str, timeout: float = 45) -> tuple[bytes, str, str, int]:
    req = urllib.request.Request(
        url, headers={"User-Agent": UA, "Accept": "application/pdf,text/html;q=0.9,*/*;q=0.5"}
    )
    with urllib.request.urlopen(req, timeout=timeout, context=_ssl()) as r:  # noqa: S310 - only URLs from citations.json
        body = r.read(MAX_BYTES + 1)
        return body, r.headers.get("Content-Type", ""), r.geturl(), r.status


def _host(url: str) -> str:
    h = urllib.parse.urlparse(url).hostname or ""
    return ".".join(h.split(".")[-2:])


def fetch_one(c: dict[str, Any]) -> dict[str, Any]:
    url = c.get("url") or (f"https://doi.org/{c['doi']}" if c.get("doi") else None)
    entry: dict[str, Any] = {"url": url, "fetched_at": time.time()}
    if not url:
        return {**entry, "status": "no-url"}
    dest = lib_dir()
    try:
        body, ctype, final, _ = _get(_candidate(url))
        tried = [final]
        if not body.startswith(b"%PDF") and "html" in ctype.lower():
            title, txt, meta = extract.html(body.decode("utf-8", errors="replace"))
            pdf_url = meta.get("citation_pdf_url")
            if pdf_url and _host(pdf_url) == _host(final):
                try:
                    b2, c2, f2, _ = _get(pdf_url)
                    tried.append(f2)
                    if b2.startswith(b"%PDF"):
                        body, ctype, final = b2, c2, f2
                except (urllib.error.URLError, TimeoutError, OSError):
                    pass
        entry.update(final_url=final, tried=tried, content_type=ctype, bytes=len(body))
        if len(body) > MAX_BYTES:
            return {**entry, "status": "failed", "error": "larger than 80 MB"}
        if body.startswith(b"%PDF"):
            (dest / f"{c['id']}.pdf").write_bytes(body)
            txt, pages = extract.pdf(dest / f"{c['id']}.pdf")
            (dest / f"{c['id']}.txt").write_text(txt, encoding="utf-8")
            return {**entry, "status": "fetched", "format": "pdf", "pages": pages, "chars": len(txt)}
        if "html" in ctype.lower() or body.lstrip()[:15].lower().startswith((b"<!doctype", b"<html")):
            title, txt, _ = extract.html(body.decode("utf-8", errors="replace"))
            (dest / f"{c['id']}.txt").write_text(txt, encoding="utf-8")
            closed = bool(PAYWALL.search(txt)) or (_host(final) in PUBLISHERS and len(txt) < 40000)
            return {
                **entry,
                "status": "paywalled" if closed else "html",
                "format": "html",
                "chars": len(txt),
                "page_title": title[:200],
            }
        return {**entry, "status": "failed", "error": f"unexpected content type {ctype!r}"}
    except urllib.error.HTTPError as exc:
        status = "paywalled" if exc.code in (401, 402, 403, 451) else "failed"
        return {**entry, "status": status, "error": f"HTTP {exc.code}"}
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        return {**entry, "status": "failed", "error": f"{type(exc).__name__}: {exc}"[:300]}
    except Exception as exc:  # noqa: BLE001 - a bad PDF must not stop the batch
        return {**entry, "status": "failed", "error": f"{type(exc).__name__}: {exc}"[:300]}


def fetch_all(
    progress: Callable[[int, int, dict[str, Any]], None] | None = None,
    only: list[str] | None = None,
    force: bool = False,
) -> dict[str, int]:
    cites = [c for c in citations() if not only or c["id"] in only]
    done = manifest()
    counts: dict[str, int] = {}
    for i, c in enumerate(cites, 1):
        prev = done.get(c["id"])
        if prev and prev.get("status") in ("fetched", "html") and not force:
            res = prev
        else:
            res = fetch_one(c)
            _set_manifest(c["id"], res)
            time.sleep(0.5)
        counts[res["status"]] = counts.get(res["status"], 0) + 1
        if progress:
            progress(i, len(cites), {"id": c["id"], "title": c.get("title"), **res})
    return counts


def search(query: str, topic: str | None = None, limit: int = 30) -> list[dict[str, Any]]:
    q = query.lower().strip()
    out = []
    for e in entries():
        if topic and topic not in (e.get("topics") or []):
            continue
        hay = " ".join(
            [
                e.get("title") or "",
                " ".join(e.get("authors") or []),
                str(e.get("year") or ""),
                " ".join(e.get("topics") or []),
            ]
        ).lower()
        score = 3 if q and q in hay else 0
        snippet = None
        if q and (e.get("has_text") or e["origin"] == "austin"):
            body = text(e)
            i = body.lower().find(q)
            if i >= 0:
                score += 1
                snippet = body[max(0, i - 160) : i + 240].replace("\n", " ")
        if not q or score:
            out.append(
                {
                    "id": e["id"],
                    "title": e["title"],
                    "origin": e["origin"],
                    "year": e.get("year"),
                    "status": e["status"],
                    "score": score,
                    "snippet": snippet,
                }
            )
    return sorted(out, key=lambda x: -x["score"])[:limit]
