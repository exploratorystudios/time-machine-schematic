"""The agent's tool registry.

Contract (stable; other sessions add tools by dropping a module in this folder):

    # app_backend/agent/tools/<anything>.py
    from . import ToolContext

    def _handler(args: dict, ctx: ToolContext) -> dict | list | str:   # or just (args: dict)
        ...

    TOOLS = [
        {
            "name": "snake_case_name",          # unique across modules; exposed to Claude as mcp__tm__<name>
            "description": "One or two sentences Claude reads to decide when to call it.",
            "input_schema": {"type": "object", "properties": {...}, "required": [...]},  # JSON Schema
            "handler": _handler,
        },
    ]

Every module here that defines a module-level `TOOLS: list[dict]` is registered automatically; there is
no list to edit. A handler gets the parsed arguments (and a ToolContext if it takes a second parameter),
returns anything JSON-serializable, and either raises (`ToolError` or anything else) or returns
`{"error": "..."}` for a failure Claude should see; both reach Claude as a tool error. Handlers run in
the MCP server subprocess, synchronously, one call at a time. A module that fails to import is skipped
and reported by `load_errors()` rather than taking the other tools down.
"""

import importlib
import inspect
import pkgutil
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ..paths import data_dir, repo_root


class ToolError(Exception):
    """A failure the agent should read and recover from (bad input, missing file)."""


@dataclass
class ToolContext:
    repo: Path = field(default_factory=repo_root)
    data: Path = field(default_factory=data_dir)
    run_id: str | None = None


Handler = Callable[[dict[str, Any], ToolContext], Any]
REQUIRED = ("name", "description", "input_schema", "handler")

_registry: dict[str, dict[str, Any]] | None = None
_errors: dict[str, str] = {}


def registry() -> dict[str, dict[str, Any]]:
    global _registry
    if _registry is None:
        found: dict[str, dict[str, Any]] = {}
        for mod in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
            if mod.name.startswith("_"):
                continue
            try:
                module = importlib.import_module(f"{__name__}.{mod.name}")
            except Exception as exc:  # noqa: BLE001 - one bad module must not hide the rest
                _errors[mod.name] = f"{type(exc).__name__}: {exc}"
                continue
            for tool in getattr(module, "TOOLS", None) or []:
                missing = [k for k in REQUIRED if k not in tool]
                if missing or not callable(tool["handler"]):
                    _errors[f"{mod.name}:{tool.get('name')}"] = f"missing {missing or ['callable handler']}"
                    continue
                if tool["name"] in found:
                    _errors[f"{mod.name}:{tool['name']}"] = "duplicate name"
                    continue
                found[tool["name"]] = {**tool, "module": mod.name}
        _registry = found
    return _registry


def load_errors() -> dict[str, str]:
    registry()
    return dict(_errors)


def describe() -> list[dict[str, Any]]:
    return [{k: t[k] for k in ("name", "description", "input_schema", "module")} for t in registry().values()]


def call(name: str, args: dict[str, Any], ctx: ToolContext | None = None) -> Any:
    tool = registry().get(name)
    if tool is None:
        raise ToolError(f"unknown tool {name!r}")
    handler = tool["handler"]
    return handler(args or {}, ctx or ToolContext()) if _takes_ctx(handler) else handler(args or {})


def _takes_ctx(fn: Callable[..., Any]) -> bool:
    try:
        params = list(inspect.signature(fn).parameters.values())
    except (TypeError, ValueError):
        return True
    positional = [p for p in params if p.kind in (p.POSITIONAL_ONLY, p.POSITIONAL_OR_KEYWORD)]
    return len(positional) >= 2 or any(p.kind == p.VAR_POSITIONAL for p in params)
