"""Evaluate Austin's model (lab/*.js, unmodified) through tm-eval."""

import json
from typing import Any

from ..tmeval import EvalError, evaluate
from . import ToolContext, ToolError

PREVIEW = 30000


def tm_eval(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    try:
        out = evaluate(args["expr"], timeout_ms=int(args.get("timeout_ms", 20000)), repo=ctx.repo)
    except EvalError as exc:
        raise ToolError(str(exc)) from exc
    text = json.dumps(out["value"])
    res: dict[str, Any] = {"value": out["value"] if len(text) <= PREVIEW else text[:PREVIEW] + "…[truncated]"}
    if out.get("logs"):
        res["logs"] = out["logs"][:50]
    return res


def tm_globals(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    try:
        g = evaluate("__globals", repo=ctx.repo)
    except EvalError as exc:
        raise ToolError(str(exc)) from exc
    keys = evaluate(
        "Object.fromEntries(" + json.dumps(g["globals"]) + ".map(n=>{try{const v=eval(n);"
        "return [n, typeof v==='object'&&v?Object.keys(v):typeof v]}catch(e){return [n,'?']}}))",
        repo=ctx.repo,
    )
    return {"load_order": g["files"], "globals": keys["value"]}


TOOLS = [
    {
        "name": "tm_eval",
        "description": (
            "Evaluate JavaScript against Austin's lab scripts, loaded unmodified in page order, and get "
            "the JSON result. Globals include fieldLab, clockDesigns, temporalSources, levelEight, orbitLab, "
            "calmChamber, labReadings... An expression, or statements ending in `return <value>`. Use this "
            "for every number you report: never re-implement his model."
        ),
        "input_schema": {
            "type": "object",
            "properties": {"expr": {"type": "string"}, "timeout_ms": {"type": "integer"}},
            "required": ["expr"],
        },
        "handler": tm_eval,
    },
    {
        "name": "tm_globals",
        "description": "List the globals Austin's lab scripts declare and each one's keys (his model's API).",
        "input_schema": {"type": "object", "properties": {}},
        "handler": tm_globals,
    },
]
