"""Agent-created formulas and entities: stored apart from Austin's work, always origin "agent"."""

import time
from typing import Any

from .. import store
from . import ToolContext, ToolError

KINDS = ("formula", "entity", "hypothesis", "derived-quantity")


def create_entity(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    builds_on = args.get("builds_on") or []
    if not builds_on:
        raise ToolError("builds_on must name at least one of Austin's sources ({file, lines?})")
    for b in builds_on:
        f = b.get("file", "") if isinstance(b, dict) else ""
        if not f or not (ctx.repo / f).is_file():
            raise ToolError(f"builds_on file not found in the repo: {f!r}")
    if not args.get("derivation", "").strip():
        raise ToolError("derivation is required: how this follows from his sources")
    ent = {
        "id": store.new_id("agent"),
        "created": time.time(),
        "origin": "agent",
        "kind": args.get("kind", "formula") if args.get("kind") in KINDS else "formula",
        "title": args["title"],
        "tex": args.get("tex", ""),
        "symbols": args.get("symbols") or [],
        "derivation": args["derivation"],
        "builds_on": builds_on,
        "check_expr": args.get("check_expr"),
        "plot_ids": args.get("plot_ids") or [],
        "run_id": ctx.run_id,
    }
    store.save("entities", ent)
    return {"id": ent["id"], "origin": "agent", "note": "Stored with the agent's entities, not Austin's."}


def list_entities(args: dict[str, Any], ctx: ToolContext) -> list[dict[str, Any]]:
    return [
        {k: e.get(k) for k in ("id", "kind", "title", "tex", "builds_on")}
        for e in store.list_all("entities")[:200]
    ]


TOOLS = [
    {
        "name": "create_entity",
        "description": (
            "Record a new formula/entity YOU derived (origin agent, kept apart from Austin's work and never "
            "written into his files). Requires a derivation and builds_on: the files (and lines) of his you "
            "built it from. tex: KaTeX. check_expr: optional tm_eval expression that checks it numerically."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "kind": {"enum": list(KINDS)},
                "tex": {"type": "string"},
                "symbols": {"type": "array", "items": {"type": "object"}},
                "derivation": {"type": "string"},
                "builds_on": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "file": {"type": "string"},
                            "lines": {"type": "array", "items": {"type": "integer"}},
                        },
                        "required": ["file"],
                    },
                },
                "check_expr": {"type": "string"},
                "plot_ids": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["title", "derivation", "builds_on"],
        },
        "handler": create_entity,
    },
    {
        "name": "list_agent_entities",
        "description": "List formulas/entities the agent created earlier (origin agent).",
        "input_schema": {"type": "object", "properties": {}},
        "handler": list_entities,
    },
]
