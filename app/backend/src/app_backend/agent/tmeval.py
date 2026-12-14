"""Runs app/scripts/tm-eval.mjs: an expression evaluated against Austin's unmodified lab scripts."""

import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

from .paths import repo_root


class EvalError(Exception):
    pass


def node() -> str:
    exe = os.environ.get("APP_NODE_BIN") or shutil.which("node")
    if not exe:
        raise EvalError("node not found (install Node.js or set APP_NODE_BIN)")
    return exe


def evaluate(expr: str, *, timeout_ms: int = 20000, max_items: int = 5000, repo: Path | None = None) -> Any:
    repo = repo or repo_root()
    script = repo / "app" / "scripts" / "tm-eval.mjs"
    req = json.dumps({"expr": expr, "timeoutMs": timeout_ms, "maxItems": max_items})
    try:
        p = subprocess.run(
            [node(), str(script), "--stdin"],
            input=req,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=timeout_ms / 1000 + 30,
            env={**os.environ, "TM_REPO": str(repo)},
        )
    except subprocess.TimeoutExpired as exc:
        raise EvalError(f"tm-eval timed out after {timeout_ms} ms") from exc
    line = (p.stdout.strip().splitlines() or [""])[-1]
    try:
        out = json.loads(line)
    except json.JSONDecodeError as exc:
        raise EvalError(f"tm-eval gave no JSON: {(p.stderr or p.stdout)[:2000]}") from exc
    if not out.get("ok"):
        raise EvalError(out.get("error", "tm-eval failed"))
    return out
