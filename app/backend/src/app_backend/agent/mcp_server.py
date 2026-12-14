"""Stdio MCP server exposing the tool registry to `claude -p` (server name "tm", so tools appear as
mcp__tm__<name>). Plain JSON-RPC 2.0, one message per line: no MCP SDK needed for tools only."""

import json
import os
import sys
from typing import Any

from .tools import ToolContext, call, describe, load_errors

PROTOCOL = "2025-06-18"


def _reply(mid: Any, result: Any = None, error: dict | None = None) -> None:
    msg: dict[str, Any] = {"jsonrpc": "2.0", "id": mid}
    msg.update({"error": error} if error else {"result": result})
    sys.stdout.write(json.dumps(msg, default=str) + "\n")
    sys.stdout.flush()


def handle(msg: dict[str, Any], ctx: ToolContext) -> dict[str, Any] | None:
    """The result for one request, or None for notifications. Raises KeyError for unknown methods."""
    method, params = msg.get("method"), msg.get("params") or {}
    if method == "initialize":
        return {
            "protocolVersion": params.get("protocolVersion", PROTOCOL),
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": "tm", "version": "0.1.0"},
        }
    if method == "ping":
        return {}
    if method == "tools/list":
        return {
            "tools": [
                {"name": t["name"], "description": t["description"], "inputSchema": t["input_schema"]}
                for t in describe()
            ]
        }
    if method == "tools/call":
        try:
            out = call(params.get("name", ""), params.get("arguments") or {}, ctx)
            text = out if isinstance(out, str) else json.dumps(out, default=str, ensure_ascii=False)
            failed = isinstance(out, dict) and set(out) == {"error"}
            return {"content": [{"type": "text", "text": text}], "isError": failed}
        except Exception as exc:  # noqa: BLE001 - every failure goes back to the model as a tool error
            return {"content": [{"type": "text", "text": f"{type(exc).__name__}: {exc}"}], "isError": True}
    raise KeyError(method)


def main() -> None:
    ctx = ToolContext(run_id=os.environ.get("TM_RUN_ID") or None)
    if errs := load_errors():
        print(f"tool modules skipped: {errs}", file=sys.stderr, flush=True)
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue
        if "id" not in msg:
            continue  # notifications (initialized, cancelled)
        try:
            _reply(msg["id"], handle(msg, ctx))
        except KeyError:
            _reply(msg["id"], error={"code": -32601, "message": f"method not found: {msg.get('method')}"})


if __name__ == "__main__":
    main()
