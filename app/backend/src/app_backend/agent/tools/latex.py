"""Agent tools over the LaTeX paper library. Edits by Claude are recorded with diffs and wait for
review in the paper editor (accept/reject)."""

import asyncio
import threading
from typing import Any

from ...latex.compile import compile_paper as _compile
from ...latex.library import PaperError, PaperLibrary, sections, sha
from ...latex.templates import TEMPLATES

_lib: PaperLibrary | None = None


def library() -> PaperLibrary:
    global _lib
    if _lib is None:
        _lib = PaperLibrary()
    return _lib


def set_library(lib: PaperLibrary | None) -> None:
    global _lib
    _lib = lib


def _args(args: dict[str, Any] | None, kw: dict[str, Any]) -> dict[str, Any]:
    return {**(args or {}), **kw}


def _safe(fn):
    def run(args: dict[str, Any] | None = None, *_: Any, **kw: Any) -> dict[str, Any]:
        try:
            return fn(_args(args, kw))
        except PaperError as exc:
            return {"error": str(exc)}
        except KeyError as exc:
            return {"error": f"missing argument {exc}"}

    run.__name__ = fn.__name__
    return run


@_safe
def list_papers(a: dict) -> dict:
    lib = library()
    return {
        "papers": [
            {
                "id": p.id,
                "title": p.title,
                "template": p.template,
                "created_by": p.created_by,
                "updated_at": p.updated_at,
            }
            for p in lib.all()
        ],
        "plots": [{"id": e["id"], "title": e.get("title", "")} for e in lib.plot_exports()],
    }


@_safe
def read_paper(a: dict) -> dict:
    lib = library()
    pid = a["paper_id"]
    text = lib.read(pid, a.get("file", "main.tex"))
    numbered = "\n".join(f"{i:4d}  {line}" for i, line in enumerate(text.splitlines(), 1))
    return {
        "paper_id": pid,
        "title": lib.get(pid).title,
        "rev": sha(text),
        "sections": sections(text),
        "figures": lib.figures(pid),
        "source": numbered if a.get("line_numbers") else text,
    }


@_safe
def create_paper(a: dict) -> dict:
    p = library().create(
        a["title"], a.get("template", "article"), "claude", a.get("outline"), a.get("author", "")
    )
    return {"paper_id": p.id, "title": p.title, "template": p.template}


@_safe
def edit_paper(a: dict) -> dict:
    entry = library().edit(
        a["paper_id"],
        "claude",
        search=a.get("search"),
        replace=a.get("replace", ""),
        section=a.get("section"),
        count=int(a.get("count", 1)),
        summary=a.get("summary", ""),
    )
    return {"edit_id": entry.id, "review": entry.review, "diff": entry.diff}


@_safe
def insert_figure(a: dict) -> dict:
    block, entry = library().insert_figure(
        a["paper_id"], a["plot_id"], "claude", a.get("caption"), a.get("after_section")
    )
    return {"edit_id": entry.id, "inserted": block}


def _run_sync(coro):
    """Runs a coroutine to completion whether or not this thread already has an event loop."""
    box: dict[str, Any] = {}

    def target() -> None:
        try:
            box["v"] = asyncio.run(coro)
        except BaseException as exc:  # surfaced to the caller below
            box["e"] = exc

    t = threading.Thread(target=target)
    t.start()
    t.join()
    if "e" in box:
        raise box["e"]
    return box["v"]


@_safe
def compile_paper(a: dict) -> dict:
    res = _run_sync(_compile(library().dir(a["paper_id"])))
    return {
        "ok": res.ok,
        "engine": res.engine,
        "pages": res.pages,
        "seconds": res.seconds,
        "errors": [e.model_dump() for e in res.errors],
        "warnings": [w.model_dump() for w in res.warnings[:10]],
        "log_tail": "" if res.ok else res.log_tail,
    }


_PID = {"paper_id": {"type": "string", "description": "LaTeX paper id from latex_list_papers"}}

TOOLS: list[dict] = [
    {
        "name": "latex_list_papers",
        "description": "List the LaTeX papers in the paper library, plus the stored plots that can be "
        "inserted as figures.",
        "input_schema": {"type": "object", "properties": {}},
        "handler": list_papers,
    },
    {
        "name": "latex_read_paper",
        "description": "Read a paper's LaTeX source (main.tex or refs.bib), its section outline and figures.",
        "input_schema": {
            "type": "object",
            "properties": {
                **_PID,
                "file": {"type": "string", "enum": ["main.tex", "refs.bib"]},
                "line_numbers": {"type": "boolean"},
            },
            "required": ["paper_id"],
        },
        "handler": read_paper,
    },
    {
        "name": "latex_create_paper",
        "description": "Create a new LaTeX paper from a template. With an outline, the body starts as "
        "one \\section per outline entry.",
        "input_schema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "template": {"type": "string", "enum": sorted(TEMPLATES)},
                "outline": {"type": "array", "items": {"type": "string"}},
                "author": {"type": "string"},
            },
            "required": ["title"],
        },
        "handler": create_paper,
    },
    {
        "name": "latex_edit_paper",
        "description": "Edit main.tex. Either search/replace (search must match exactly once unless count "
        "is given; count 0 replaces all) or replace the whole body of the section titled `section`. "
        "The edit is recorded as a diff and shown to the user for review. Never change transcribed "
        "formulas from Austin's research.",
        "input_schema": {
            "type": "object",
            "properties": {
                **_PID,
                "search": {"type": "string"},
                "replace": {"type": "string"},
                "section": {"type": "string", "description": "Section title whose body is replaced"},
                "count": {"type": "integer"},
                "summary": {"type": "string", "description": "One line on what changed and why"},
            },
            "required": ["paper_id", "replace"],
        },
        "handler": edit_paper,
    },
    {
        "name": "latex_insert_figure",
        "description": "Insert a stored plot as a figure (copied into figures/, with its provenance in a "
        "source comment). Goes at the end of `after_section`, or before the bibliography.",
        "input_schema": {
            "type": "object",
            "properties": {
                **_PID,
                "plot_id": {"type": "string"},
                "caption": {"type": "string"},
                "after_section": {"type": "string"},
            },
            "required": ["paper_id", "plot_id"],
        },
        "handler": insert_figure,
    },
    {
        "name": "latex_compile_paper",
        "description": "Compile the paper to PDF. Returns ok, page count, and errors with main.tex "
        "line numbers.",
        "input_schema": {"type": "object", "properties": {**_PID}, "required": ["paper_id"]},
        "handler": compile_paper,
    },
]
