"""Read Austin's research straight from the repo (read-only)."""

import re
from typing import Any

from ..paths import inside
from . import ToolContext, ToolError

ROOTS = ("index.html", "temporal-mechanics.html", "time_machine.html", "lab", "research-archive", "assets")
TEXT = {".md", ".txt", ".html", ".js", ".py", ".json", ".csv", ".ipynb", ".tex", ".log", ".out", ".css"}
REGISTRY = "app/src/research/registry.ts"
MAX_CHARS = 60000


def _files(ctx: ToolContext) -> list[str]:
    out: list[str] = []
    for root in ROOTS:
        p = ctx.repo / root
        if p.is_file():
            out.append(root)
        elif p.is_dir():
            out += sorted(str(f.relative_to(ctx.repo)) for f in p.rglob("*") if f.is_file())
    return out


def _check(rel: str) -> str:
    rel = rel.strip().lstrip("/")
    if not any(rel == r or rel.startswith(r + "/") for r in ROOTS) and rel != REGISTRY:
        raise ToolError(f"{rel} is not one of Austin's research files (see list_research_files)")
    return rel


def list_files(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    prefix = args.get("prefix", "")
    files = [f for f in _files(ctx) if f.startswith(prefix)]
    sizes = {f: (ctx.repo / f).stat().st_size for f in files}
    return {"count": len(files), "files": [{"path": f, "bytes": sizes[f]} for f in files[:800]]}


def read_file(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    rel = _check(args["path"])
    p = inside(ctx.repo, rel)
    if not p.is_file():
        raise ToolError(f"no such file: {rel}")
    if p.suffix.lower() == ".pdf":
        raise ToolError("PDFs are in the paper library: use read_paper with its id")
    if p.suffix.lower() not in TEXT:
        raise ToolError(f"{rel} is binary ({p.suffix})")
    lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
    start = max(int(args.get("start_line", 1)), 1)
    end = min(int(args.get("end_line", len(lines))), len(lines))
    chunk, used, out = lines[start - 1 : end], 0, []
    for i, line in enumerate(chunk, start):
        used += len(line) + 1
        if used > MAX_CHARS:
            break
        out.append(f"{i}\t{line}")
    last = start + len(out) - 1
    return {
        "path": rel,
        "total_lines": len(lines),
        "from": start,
        "to": last,
        "text": "\n".join(out),
        "truncated": last < end,
    }


def search(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    try:
        rx = re.compile(args["pattern"], re.I)
    except re.error as exc:
        raise ToolError(f"bad regex: {exc}") from exc
    prefix, hits = args.get("prefix", ""), []
    for rel in _files(ctx):
        if not rel.startswith(prefix) or (ctx.repo / rel).suffix.lower() not in TEXT:
            continue
        if (ctx.repo / rel).stat().st_size > 3_000_000:
            continue
        text = (ctx.repo / rel).read_text(encoding="utf-8", errors="replace")
        for n, line in enumerate(text.splitlines(), 1):
            if rx.search(line):
                hits.append({"path": rel, "line": n, "text": line.strip()[:240]})
                if len(hits) >= int(args.get("limit", 80)):
                    return {"hits": hits, "truncated": True}
    return {"hits": hits, "truncated": False}


def formulas(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    reg = ctx.repo / REGISTRY
    if reg.is_file():
        text = reg.read_text(encoding="utf-8")
        q = args.get("query", "").lower()
        if q:
            blocks = [b for b in re.split(r"\n(?=\s*\{\s*\n?\s*id:)", text) if q in b.lower()]
            text = "\n".join(blocks[:40])
        return {"source": REGISTRY, "origin": "austin", "text": text[:MAX_CHARS]}
    return {
        "source": None,
        "note": "The research registry isn't merged on this branch yet. Austin's formulas live in the "
        "comments and code of lab/*.js (e.g. lab/model.js, lab/temporal-sources.js) and in "
        "temporal-mechanics.html; use search_research and read_research_file.",
    }


_path = {"type": "string", "description": "Repo-relative path, e.g. lab/model.js"}
TOOLS = [
    {
        "name": "list_research_files",
        "description": "List Austin's research files (HTML pages, lab/*.js model code, research-archive/).",
        "input_schema": {"type": "object", "properties": {"prefix": {"type": "string"}}},
        "handler": list_files,
    },
    {
        "name": "read_research_file",
        "description": "Read one of Austin's text files with line numbers (optionally a line range).",
        "input_schema": {
            "type": "object",
            "properties": {"path": _path, "start_line": {"type": "integer"}, "end_line": {"type": "integer"}},
            "required": ["path"],
        },
        "handler": read_file,
    },
    {
        "name": "search_research",
        "description": "Regex search (case-insensitive) over Austin's text files: path, line, text.",
        "input_schema": {
            "type": "object",
            "properties": {
                "pattern": {"type": "string"},
                "prefix": {"type": "string"},
                "limit": {"type": "integer"},
            },
            "required": ["pattern"],
        },
        "handler": search,
    },
    {
        "name": "list_austin_formulas",
        "description": "Austin's transcribed formulas and symbols from the research registry (austin).",
        "input_schema": {"type": "object", "properties": {"query": {"type": "string"}}},
        "handler": formulas,
    },
]
