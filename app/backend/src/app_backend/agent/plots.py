"""PlotJSON validation (mirrors app/src/plot/contract.ts) and the agent plot store."""

import math
import time
from typing import Any

from . import store

KINDS = {"line", "points", "surface", "heatmap", "vectors", "mesh", "hline"}
PROVENANCE = {"computed-from-austins-model", "measured", "agent-generated"}
SCALES = {"linear", "log"}


def _nums(v: Any) -> bool:
    return isinstance(v, list) and all(
        isinstance(x, int | float) and not isinstance(x, bool) and math.isfinite(x) for x in v
    )


def _pair(v: Any) -> bool:
    return _nums(v) and len(v) == 2


def _axis(name: str, a: Any, errs: list[str]) -> None:
    if not isinstance(a, dict) or not isinstance(a.get("label"), str):
        errs.append(f"axes.{name}.label must be a string")
        return
    if "scale" in a and a["scale"] not in SCALES:
        errs.append(f"axes.{name}.scale must be linear|log")
    if "range" in a and not _pair(a["range"]):
        errs.append(f"axes.{name}.range must be [min, max]")
    for k in ("unit", "sym"):
        if k in a and not isinstance(a[k], str):
            errs.append(f"axes.{name}.{k} must be a string")


def _series(i: int, s: Any, dims: int, errs: list[str]) -> None:
    at = f"series[{i}]"
    if not isinstance(s, dict) or s.get("kind") not in KINDS:
        errs.append(f"{at}.kind must be one of {sorted(KINDS)}")
        return
    if not isinstance(s.get("label"), str):
        errs.append(f"{at}.label must be a string")
    k = s["kind"]
    if k in ("line", "points"):
        if not _nums(s.get("x")) or not _nums(s.get("y")):
            errs.append(f"{at}: x and y must be arrays of finite numbers")
        elif len(s["x"]) != len(s["y"]):
            errs.append(f"{at}: x has {len(s['x'])} values, y has {len(s['y'])}")
        if "z" in s and (not _nums(s["z"]) or len(s["z"]) != len(s.get("x") or [])):
            errs.append(f"{at}: z must match x in length")
        if dims == 3 and "z" not in s:
            errs.append(f"{at}: a 3D plot needs z")
    elif k in ("surface", "heatmap"):
        key = "z" if k == "surface" else "v"
        nx, ny = s.get("nx"), s.get("ny")
        if not (isinstance(nx, int) and isinstance(ny, int) and nx > 0 and ny > 0):
            errs.append(f"{at}: nx and ny must be positive integers")
        elif not _nums(s.get(key)) or len(s[key]) != nx * ny:
            errs.append(f"{at}.{key} must hold nx*ny = {nx * ny} finite numbers (row-major)")
        if not _pair(s.get("x")) or not _pair(s.get("y")):
            errs.append(f"{at}: x and y must be [min, max] ranges")
    elif k == "vectors":
        o, d = s.get("origins"), s.get("dirs")
        if not _nums(o) or not _nums(d) or len(o) != len(d) or len(o) % 3:
            errs.append(f"{at}: origins and dirs must be equal-length flat xyz arrays")
    elif k == "mesh":
        if not _nums(s.get("positions")) or len(s["positions"]) % 3:
            errs.append(f"{at}.positions must be a flat xyz array")
        if "indices" in s and not (
            _nums(s["indices"]) and all(float(x).is_integer() and x >= 0 for x in s["indices"])
        ):
            errs.append(f"{at}.indices must be non-negative integers")
    elif k == "hline" and (not isinstance(s.get("y"), int | float) or not math.isfinite(s["y"])):
        errs.append(f"{at}.y must be a finite number")


def validate(plot: Any) -> list[str]:
    """Problems that would stop the plot engine rendering this PlotJSON; empty when it's valid."""
    errs: list[str] = []
    if not isinstance(plot, dict):
        return ["plot must be an object"]
    for k in ("id", "title"):
        if not isinstance(plot.get(k), str) or not plot.get(k):
            errs.append(f"{k} must be a non-empty string")
    dims = plot.get("dims")
    if dims not in (2, 3):
        errs.append("dims must be 2 or 3")
    axes = plot.get("axes")
    if not isinstance(axes, dict):
        errs.append("axes must be an object with x and y")
    else:
        _axis("x", axes.get("x"), errs)
        _axis("y", axes.get("y"), errs)
        if dims == 3 or "z" in axes:
            _axis("z", axes.get("z"), errs)
    series = plot.get("series")
    if not isinstance(series, list) or not series:
        errs.append("series must be a non-empty array")
    else:
        for i, s in enumerate(series):
            _series(i, s, dims if dims in (2, 3) else 2, errs)
    if "provenance" in plot and plot["provenance"] not in PROVENANCE:
        errs.append(f"provenance must be one of {sorted(PROVENANCE)}")
    for i, p in enumerate(plot.get("params") or []):
        if not (
            isinstance(p, dict)
            and isinstance(p.get("id"), str)
            and all(isinstance(p.get(k), int | float) for k in ("min", "max", "value"))
        ):
            errs.append(f"params[{i}] needs id, label, min, max, value")
    for i, f in enumerate(plot.get("formulas") or []):
        if not isinstance(f, dict) or f.get("origin") not in ("austin", "agent"):
            errs.append(f"formulas[{i}].origin must be austin or agent")
    if "build" in plot:
        errs.append("build is not allowed in PlotJSON")
    return errs


def save(plot: dict[str, Any], *, run_id: str | None, exprs: dict[str, str]) -> dict[str, Any]:
    rec = {
        "id": plot["id"],
        "created": time.time(),
        "run_id": run_id,
        "origin": "agent",
        "exprs": exprs,
        "plot": plot,
    }
    return store.save("plots", rec)
