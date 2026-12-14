import json
import shutil
import stat
import sys
import time

import pytest
from fastapi.testclient import TestClient

from app_backend.agent import plots, store
from app_backend.agent.mcp_server import handle
from app_backend.agent.paths import repo_root
from app_backend.agent.tools import ToolContext, ToolError, call, describe, load_errors, registry
from app_backend.app import create_app
from app_backend.settings import Settings

AUTH = {"Authorization": "Bearer t"}
needs_node = pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")


@pytest.fixture(autouse=True)
def data(tmp_path, monkeypatch):
    monkeypatch.setenv("APP_DATA_DIR", str(tmp_path / "data"))
    return tmp_path / "data"


def ctx():
    return ToolContext(run_id="run-test")


def test_registry_discovers_every_tool_module():
    names = set(registry())
    assert {
        "list_research_files",
        "read_research_file",
        "search_research",
        "list_austin_formulas",
        "tm_eval",
        "tm_globals",
        "make_plot",
        "list_plots",
        "create_entity",
        "list_agent_entities",
        "search_papers",
        "read_paper",
        "latex_read_paper",
        "latex_edit_paper",
    } <= names
    assert load_errors() == {}
    for t in describe():
        assert t["input_schema"]["type"] == "object" and t["description"]


def test_research_reads_are_confined_to_his_files():
    out = call("read_research_file", {"path": "lab/model.js", "start_line": 1, "end_line": 3}, ctx())
    assert out["text"].startswith("1\t'use strict';")
    for bad in ("app/backend/pyproject.toml", "../etc/passwd", "lab/../../x"):
        with pytest.raises((ToolError, ValueError)):
            call("read_research_file", {"path": bad}, ctx())
    hits = call("search_research", {"pattern": "const fieldLab", "prefix": "lab/"}, ctx())["hits"]
    assert hits[0]["path"] == "lab/model.js"


@needs_node
def test_tm_eval_runs_austins_model():
    out = call("tm_eval", {"expr": "fieldLab.research"}, ctx())
    assert out["value"] == {"s": 5, "pattern": "traveling", "mass": 5050000, "cycle": 5}
    with pytest.raises(ToolError):
        call("tm_eval", {"expr": "noSuchGlobal.x"}, ctx())


@needs_node
def test_make_plot_computes_series_from_the_model_and_validates(data):
    expr = "const r=[1,2,3]; return {x:r, y:r.map(v=>fieldLab.coefficient*fieldLab.chamberMass/v)}"
    out = call(
        "make_plot",
        {
            "title": "loss",
            "axes": {"x": {"label": "r"}, "y": {"label": "loss"}},
            "series": [{"kind": "line", "label": "Gm/rc²", "expr": expr}],
        },
        ctx(),
    )
    assert out["provenance"] == "computed-from-austins-model"
    rec = store.load("plots", out["plot_id"])
    assert rec["run_id"] == "run-test" and rec["origin"] == "agent"
    assert plots.validate(rec["plot"]) == [] and len(rec["plot"]["series"][0]["y"]) == 3
    assert (data / "agent" / "plots").is_dir()


def test_literal_data_is_marked_agent_generated():
    out = call(
        "make_plot",
        {
            "title": "t",
            "axes": {"x": {"label": "x"}, "y": {"label": "y"}},
            "series": [{"kind": "points", "label": "p", "x": [0, 1], "y": [1, 2]}],
        },
        ctx(),
    )
    assert out["provenance"] == "agent-generated"


@pytest.mark.parametrize(
    ("plot", "msg"),
    [
        ({"series": []}, "series"),
        ({"series": [{"kind": "line", "label": "a", "x": [1, 2], "y": [1]}]}, "x has 2"),
        (
            {
                "series": [
                    {"kind": "surface", "label": "s", "nx": 2, "ny": 2, "x": [0, 1], "y": [0, 1], "z": [1]}
                ]
            },
            "nx*ny",
        ),
        ({"series": [{"kind": "blob", "label": "a"}]}, "kind"),
        ({"dims": 3, "series": [{"kind": "line", "label": "a", "x": [1], "y": [1]}]}, "axes.z"),
    ],
)
def test_validate_rejects_bad_plots(plot, msg):
    base = {"id": "p", "title": "t", "dims": 2, "axes": {"x": {"label": "x"}, "y": {"label": "y"}}}
    errs = plots.validate({**base, **plot})
    assert any(msg in e for e in errs), errs


def test_entities_are_agent_origin_and_need_sources(data):
    with pytest.raises(ToolError):
        call("create_entity", {"title": "x", "derivation": "d", "builds_on": []}, ctx())
    with pytest.raises(ToolError):
        call("create_entity", {"title": "x", "derivation": "d", "builds_on": [{"file": "nope.js"}]}, ctx())
    out = call(
        "create_entity",
        {
            "title": "Loss per metre",
            "tex": "\\frac{GM}{rc^2}",
            "derivation": "From G/c²",
            "builds_on": [{"file": "lab/model.js", "lines": [4, 6]}],
        },
        ctx(),
    )
    ent = store.load("entities", out["id"])
    assert ent["origin"] == "agent" and ent["run_id"] == "run-test"
    assert str(data) in str(next((data / "agent" / "entities").glob("*.json")))
    assert not list(repo_root().glob("**/agent-*.json"))


def test_one_argument_handlers_and_error_dicts(monkeypatch):
    from app_backend.agent import tools as reg

    tools = dict(reg.registry())
    tools["echo"] = {
        "name": "echo",
        "description": "d",
        "input_schema": {"type": "object"},
        "handler": lambda args: {"error": "nope"} if args.get("fail") else args,
        "module": "x",
    }
    monkeypatch.setattr(reg, "_registry", tools)
    assert call("echo", {"a": 1}) == {"a": 1}
    res = handle(
        {"id": 1, "method": "tools/call", "params": {"name": "echo", "arguments": {"fail": True}}}, ctx()
    )
    assert res["isError"]


def test_mcp_server_speaks_tools_protocol():
    init = handle({"id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}}, ctx())
    assert init["serverInfo"]["name"] == "tm" and "tools" in init["capabilities"]
    listed = handle({"id": 2, "method": "tools/list"}, ctx())["tools"]
    assert all({"name", "description", "inputSchema"} <= t.keys() for t in listed)
    bad = handle({"id": 3, "method": "tools/call", "params": {"name": "nope", "arguments": {}}}, ctx())
    assert bad["isError"]
    with pytest.raises(KeyError):
        handle({"id": 4, "method": "resources/list"}, ctx())


FAKE_CLAUDE = """\
import json, sys
args = sys.argv[1:]
assert "--strict-mcp-config" in args and args[args.index("--allowedTools") + 1] == "mcp__tm"
mcp = json.loads(args[args.index("--mcp-config") + 1])
assert mcp["mcpServers"]["tm"]["args"] == ["-m", "app_backend.agent.mcp_server"]
sid = args[args.index("--session-id") + 1] if "--session-id" in args else args[args.index("--resume") + 1]
def out(ev): print(json.dumps(ev), flush=True)
out({"type": "system", "subtype": "init", "model": "fake", "session_id": sid, "tools": ["mcp__tm__tm_eval"]})
out({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "t1", "name": "mcp__tm__tm_eval",
    "input": {"expr": "1"}}]}})
out({"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": "t1",
    "content": [{"type": "text", "text": "{\\"value\\": 1}"}]}]}})
out({"type": "assistant", "message": {"content": [{"type": "text", "text": "The answer is $1$."}]}})
out({"type": "result", "subtype": "success", "total_cost_usd": 0.01, "num_turns": 2, "duration_ms": 5,
     "session_id": sid, "result": "The answer is $1$."})
"""


@pytest.fixture
def fake_claude(tmp_path, monkeypatch):
    script = tmp_path / "fake_claude.py"
    script.write_text(FAKE_CLAUDE)
    exe = tmp_path / "claude"
    exe.write_text(f'#!/bin/sh\nexec {sys.executable} {script} "$@"\n')
    exe.chmod(exe.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setenv("APP_CLAUDE_BIN", str(exe))


def _events(text):
    out = []
    for block in text.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        out.append((lines["event"], json.loads(lines["data"])))
    return out


@pytest.mark.skipif(sys.platform == "win32", reason="shell shim")
def test_run_endpoint_streams_a_claude_run(fake_claude):
    with TestClient(create_app(Settings(token="t"))) as c:
        res = c.post("/api/agent/run", headers=AUTH, json={"prompt": "hi", "context": {"papers": ["x"]}})
        assert res.status_code == 200
        evs = _events(res.text)
        kinds = [e for e, _ in evs]
        assert kinds[0] == "run" and kinds[-1] == "end"
        assert {"init", "tool", "delta", "usage"} <= set(kinds)
        end = evs[-1][1]
        assert end["state"] == "done" and end["cost_usd"] == 0.01 and end["text"] == "The answer is $1$."
        time.sleep(0.05)
        runs = c.get("/api/agent/runs", headers=AUTH).json()
        assert runs[0]["id"] == end["id"] and "events" not in runs[0]
        full = c.get(f"/api/agent/runs/{end['id']}", headers=AUTH).json()
        assert any(e["event"] == "tool" and e["data"]["status"] == "done" for e in full["events"])
        resumed = c.post(
            "/api/agent/run",
            headers=AUTH,
            json={"prompt": "again", "context": {"session_id": end["session_id"]}},
        )
        assert _events(resumed.text)[-1][1]["session_id"] == end["session_id"]
        assert c.get("/api/agent/tools", headers=AUTH).json()["errors"] == {}


def test_run_without_claude_is_503(monkeypatch):
    monkeypatch.setenv("APP_CLAUDE_BIN", "")
    monkeypatch.setattr("app_backend.agent.runner.find_claude", lambda: None)
    with TestClient(create_app(Settings(token="t"))) as c:
        assert c.post("/api/agent/run", headers=AUTH, json={"prompt": "hi"}).status_code == 503


def test_system_prompt_mentions_the_rules():
    from app_backend.agent.prompts import SYSTEM, with_context

    assert "tm_eval" in SYSTEM and "create_entity" in SYSTEM
    assert with_context("q", {"papers": ["a"], "files": []}).startswith("[Context]\nPapers")
    assert with_context("q", None) == "q"
