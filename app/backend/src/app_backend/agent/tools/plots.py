"""Make a PlotJSON (app/src/plot/contract.ts), computing its data with Austin's model."""

import copy
from typing import Any

from .. import plots, store
from ..tmeval import EvalError, evaluate
from . import ToolContext, ToolError

DATA_KEYS = {"x", "y", "z", "v", "nx", "ny", "origins", "dirs", "positions", "indices", "normals"}


def make_plot(args: dict[str, Any], ctx: ToolContext) -> dict[str, Any]:
    plot = {k: copy.deepcopy(v) for k, v in args.items() if k not in ("provenance",)}
    plot["id"] = store.new_id("plot")
    plot.setdefault("dims", 2)
    exprs: dict[str, str] = {}
    data_series = 0
    for i, s in enumerate(plot.get("series") or []):
        if not isinstance(s, dict):
            continue
        if s.get("kind") != "hline":
            data_series += 1
        expr = s.pop("expr", None)
        if not expr:
            continue
        try:
            out = evaluate(expr, timeout_ms=60000, max_items=200000, repo=ctx.repo)
        except EvalError as exc:
            raise ToolError(f"series[{i}].expr failed: {exc}") from exc
        value = out["value"]
        if not isinstance(value, dict) or not DATA_KEYS & value.keys():
            raise ToolError(f"series[{i}].expr must return an object with data fields like {{x, y}}")
        s.update({k: v for k, v in value.items() if k in DATA_KEYS})
        exprs[f"series[{i}]"] = expr
    computed = data_series > 0 and len(exprs) == data_series
    plot["provenance"] = "computed-from-austins-model" if computed else "agent-generated"
    if errs := plots.validate(plot):
        raise ToolError("invalid PlotJSON: " + "; ".join(errs[:12]))
    rec = plots.save(plot, run_id=ctx.run_id, exprs=exprs)
    summary = {s.get("label"): len(s.get("x") or s.get("z") or s.get("v") or []) for s in plot["series"]}
    return {
        "plot_id": rec["id"],
        "provenance": plot["provenance"],
        "points_per_series": summary,
        "note": "Saved. The chat shows it inline; refer to it by plot_id.",
    }


def list_plots(args: dict[str, Any], ctx: ToolContext) -> list[dict[str, Any]]:
    return [
        {
            "plot_id": r["id"],
            "title": r["plot"]["title"],
            "provenance": r["plot"].get("provenance"),
            "run_id": r.get("run_id"),
        }
        for r in store.list_all("plots")[:100]
    ]


_axis = {
    "type": "object",
    "properties": {
        "label": {"type": "string"},
        "unit": {"type": "string"},
        "scale": {"enum": ["linear", "log"]},
        "range": {"type": "array", "items": {"type": "number"}},
        "sym": {"type": "string"},
    },
    "required": ["label"],
}
TOOLS = [
    {
        "name": "make_plot",
        "description": (
            "Create and save a plot (PlotJSON from app/src/plot/contract.ts). Give each data series an "
            "`expr`: JavaScript run by tm_eval against Austin's lab scripts that returns the series' data "
            "fields, e.g. {x:[...], y:[...]} for line/points, {nx, ny, z:[...]} for surface (row-major), "
            "{nx, ny, v} for heatmap. The plot is then computed-from-austins-model. Literal "
            "data makes it agent-generated. Kinds: line, points, surface, heatmap, vectors, mesh, "
            "hline {y}. Returns plot_id."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "title": {"type": "string"},
                "dims": {"enum": [2, 3]},
                "axes": {
                    "type": "object",
                    "properties": {"x": _axis, "y": _axis, "z": _axis},
                    "required": ["x", "y"],
                },
                "series": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "kind": {
                                "enum": ["line", "points", "surface", "heatmap", "vectors", "mesh", "hline"]
                            },
                            "label": {"type": "string"},
                            "expr": {"type": "string"},
                            "dashed": {"type": "boolean"},
                            "y": {},
                            "x": {},
                            "sym": {"type": "string"},
                        },
                        "required": ["kind", "label"],
                    },
                },
                "note": {
                    "type": "string",
                    "description": "What was computed and how; cite the functions used.",
                },
                "source": {
                    "type": "object",
                    "properties": {
                        "file": {"type": "string"},
                        "lines": {"type": "array", "items": {"type": "integer"}},
                    },
                },
            },
            "required": ["title", "axes", "series"],
        },
        "handler": make_plot,
    },
    {
        "name": "list_plots",
        "description": "List plots the agent has saved (id, title, provenance).",
        "input_schema": {"type": "object", "properties": {}},
        "handler": list_plots,
    },
]
