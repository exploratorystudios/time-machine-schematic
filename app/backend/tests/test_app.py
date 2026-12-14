import pytest
from fastapi.testclient import TestClient

from app_backend.app import create_app
from app_backend.settings import Settings

TOKEN = "test-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


@pytest.fixture
def client():
    with TestClient(create_app(Settings(token=TOKEN))) as c:
        yield c


def test_health_is_public(client):
    assert client.get("/api/health").json() == {"status": "ok"}


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer nope"}])
def test_api_requires_token(client, headers):
    assert client.get("/api/system", headers=headers).status_code == 401


def test_system_info(client):
    info = client.get("/api/system", headers=AUTH).json()
    assert info["cpu_count"] >= 1
    assert info["python"].count(".") == 2


def test_cors_allows_the_tauri_origin(client):
    res = client.options(
        "/api/system",
        headers={"Origin": "tauri://localhost", "Access-Control-Request-Method": "GET"},
    )
    assert res.headers["access-control-allow-origin"] == "tauri://localhost"
