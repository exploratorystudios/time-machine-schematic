"""Search and read the paper library (works Austin cites, and his own documents)."""

from typing import Any

from ...papers import library
from . import ToolContext, ToolError

MAX_CHARS = 40000


def search_papers(args: dict[str, Any], ctx: ToolContext) -> list[dict[str, Any]]:
    return library.search(args.get("query", ""), args.get("topic"), int(args.get("limit", 30)))


def read_paper(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    e = library.get(args["id"])
    if e is None:
        raise ToolError(f"no paper {args['id']!r} (see search_papers)")
    body = library.text(e)
    meta = {k: e.get(k) for k in ("id", "title", "authors", "year", "url", "origin", "status", "cited_in")}
    if not body:
        return {
            **meta,
            "text": "",
            "note": "No text yet: the library hasn't fetched this one, or it's paywalled.",
        }
    off = max(int(args.get("offset", 0)), 0)
    n = min(int(args.get("max_chars", MAX_CHARS)), MAX_CHARS)
    return {
        **meta,
        "total_chars": len(body),
        "offset": off,
        "text": body[off : off + n],
        "more": off + n < len(body),
    }


TOOLS = [
    {
        "name": "search_papers",
        "description": (
            "Search the library: works Austin cites and his own documents (guide PDF, reports, pages). "
            "Matches title/authors/topics and full text; empty query lists everything."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "topic": {"type": "string"},
                "limit": {"type": "integer"},
            },
        },
        "handler": search_papers,
    },
    {
        "name": "read_paper",
        "description": "Read a paper's text by id (paged: offset, max_chars) and where Austin cites it.",
        "input_schema": {
            "type": "object",
            "properties": {
                "id": {"type": "string"},
                "offset": {"type": "integer"},
                "max_chars": {"type": "integer"},
            },
            "required": ["id"],
        },
        "handler": read_paper,
    },
]
