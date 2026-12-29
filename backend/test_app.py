import inspect
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from . import db, sarvam
from .main import app


@pytest.fixture
def web(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DATA", tmp_path)
    monkeypatch.setattr(sarvam, "KEY", "")
    monkeypatch.delenv("STAFF_PASSWORD", raising=False)
    with TestClient(app) as client:
        yield client


def cfg(**kw):
    return dict(
        name="Shared",
        preset="Family",
        locations=["Room"],
        categories=["Bag"],
        bins=["Tray"],
        archived={},
        days=14,
        **kw,
    )


def new(web, **kw):
    key = web.post("/api/workspaces", json={"config": cfg(**kw)}).json()
    return f"/api/w/{key}/"


def state(web, url):
    return web.get(url + "state").json()["records"]


def save(web, url, kind, **kw):
    res = web.post(url + "save", json=[dict(kind=kind, **kw)])
    assert res.status_code == 200, res.text
    return res.json()[0]


def test_setup(web):
    assert web.get("/api/workspaces").json() == []
    url = new(web)
    assert state(web, url) == []
    c = cfg()
    c.update(
        preset="Classroom",
        person="Student",
        locations=["Desk", "Shelf"],
        categories=["Hat"],
        bins=["Cupboard"],
    )
    assert web.post(url + "config", json=dict(config=c)).is_success
    save(
        web,
        url,
        "found",
        title="Purple hat",
        location="Desk",
        stored_at="Cupboard",
        category="Hat",
    )
    c.update(locations=["Table"], categories=["Cap"], archived={"bins": ["Cupboard"]})
    web.post(
        url + "config",
        json=dict(
            config=c,
            renames=[["location", "Desk", "Table"], ["category", "Hat", "Cap"]],
        ),
    )
    assert state(web, url)[0]["location"] == "Table"
    assert state(web, url)[0]["category"] == "Cap"
    assert web.get("/api/workspaces").json()[0]["person"] == "Student"


def test_csv(web):
    url = new(web)
    entries = web.post(
        "/api/csv", files={"file": ("x.csv", "name,group,language\nSample,B,mr")}
    ).json()
    assert web.post(url + "people", json=entries).is_success
    assert state(web, url)[0]["language"] == "mr"


def test_scope_and_qr(web):
    a = new(web)
    b = new(web)
    key = save(web, a, "item", title="Hat", code="LF-1042")
    assert web.get(a + "items/by-code/lf-1042").json()["id"] == key
    assert web.get(a + "qr/LF-1042").content.startswith(b"\x89PNG")
    assert web.get(b + "items/by-code/LF-1042").status_code == 422
    assert (
        web.post(b + "status", json=dict(ids=[key], status="Archived")).status_code
        == 422
    )
    assert not state(web, b)
    assert (
        web.post(
            a + "save", json=[dict(kind="item", title="Dup", code="LF-1042")]
        ).status_code
        == 422
    )


def test_matching_handover(web):
    u = new(web)
    fields = dict(
        title="Orange bag", location="Room", category="Bag", color="orange", tags="moon"
    )
    key = save(web, u, "item", **fields, answer="lime ribbon")
    f = save(web, u, "found", **fields, stored_at="Tray")
    assert state(web, u)[0]["matches"][0]["confident"]
    assert "lime ribbon" not in web.get(u + "state").text
    save(web, u, "lost", title="Orange bag")
    assert state(web, u)[0]["matches"][0]["id"] == f

    def change(action, **kw):
        return web.post(u + "status", json=dict(ids=[f], status=action, **kw))

    change("On hold", link=key)
    audit = dict(verified_by="B", returned_to="A", handover_note="Signed")
    assert change("Returned", **audit).status_code == 422
    assert (
        web.post(u + "check", json=dict(id=f, reply="wrong")).json()["verdict"]
        == "MISMATCH"
    )
    assert (
        web.post(u + "check", json=dict(id=f, reply="lime ribbon")).json()["verdict"]
        == "VERIFIED"
    )
    assert change("Returned", **audit).is_success
    assert "Signed" in web.get(u + "export/handover").text
    assert change("Unclaimed").is_success
    assert any(r["kind"] == "handover" and r["returned_at"] for r in state(web, u))


def test_archive_reset(web):
    a = new(web, demo=True)
    b = new(web)
    rows = state(web, a)
    old = [
        r["id"]
        for r in rows
        if r.get("status") == "Unclaimed" and db.now() - r["created"] > 14 * 86400
    ]
    assert len(old) == 1
    assert web.post(a + "status", json=dict(ids=old, status="Archived")).is_success
    assert any(x.get("status") == "Archived" for x in state(web, a))
    assert web.post(a + "reset", json=dict(confirm=a.split("/")[-2])).is_success
    assert web.get(a + "state").status_code == 422
    assert not state(web, b)


def test_backup_media(web):
    u = new(web)
    data = (db.ROOT / "backend/samples/desk.jpg").read_bytes()
    path = web.post(u + "photo", files={"file": ("a.jpg", data)}).json()["path"]
    save(web, u, "item", title="Case", photo=path, box=[0, 0, 32, 50], answer="answer")
    key = state(web, u)[0]["photo"]
    assert key != path
    backup = web.get(u + "backup").json()
    v = "/api/w/" + web.post("/api/import", json=backup).json() + "/"
    assert web.get(v + "media/" + key).content == web.get(u + "media/" + key).content
    assert state(web, u) == state(web, v)
    assert web.get(new(web) + "media/" + key).status_code == 422


def test_sdk(web):
    u = new(web)
    from sarvamai import SarvamAI

    c = SarvamAI(api_subscription_key="test")
    for fn, args in [
        (c.chat.completions_v2, "response_format messages"),
        (c.doc_ai.parse, "file output_format content_type auto_orient"),
        (c.speech_to_text.transcribe, "keyterms model"),
        (c.text.translate, "mode"),
        (c.text_to_speech.convert, "speaker language_code"),
    ]:
        assert set(args.split()) <= set(inspect.signature(fn).parameters)
    save(web, u, "person", name="Test Person")
    with (
        patch.object(sarvam, "SarvamAI", return_value=c),
        patch.object(sarvam, "chat", return_value={"ok": True}),
    ):
        assert web.post(u + "key", json={"key": "test"}).is_success
        with patch.object(
            c.speech_to_text, "transcribe", side_effect=TimeoutError()
        ) as call:
            assert (
                web.post(u + "voice", files={"file": ("x.wav", b"x")}).status_code
                == 422
            )
            assert call.call_args.kwargs["keyterms"] == ["Room", "Bag", "Test Person"]
    assert not web.get(new(web) + "state").json()["live"]


def test_search_and_privacy(web):
    u = new(web)
    key = save(
        web,
        u,
        "item",
        title="Pouch",
        tags="golden sun",
        category="Bag",
        location="Room",
        answer="secret string",
    )
    assert web.get(u + "search?q=golden&location=Room&category=Bag").json() == [key]
    for args in ["q=secret", "location=Other", "before=1"]:
        assert not web.get(u + "search?" + args).json()
    assert web.get(new(web) + "search?q=golden").json() == []


def test_bulk_and_late_match(web):
    u = new(web)
    ids = [
        save(web, u, "found", title="Pine case", tags="keyring", color="green")
        for i in range(2)
    ]
    save(web, u, "item", title="Pine case", tags="keyring", color="green")
    assert all(
        r["matches"][0]["confident"] for r in state(web, u) if r["kind"] == "found"
    )
    save(web, u, "item", title="Pine case", tags="keyring", color="green")
    assert all(
        not r["matches"][0]["confident"] for r in state(web, u) if r["kind"] == "found"
    )
    assert web.post(u + "status", json={"ids": ids, "status": "Donated"}).is_success
    assert len(web.get(u + "search?status=Donated").json()) == 2


def test_staff_session(web, monkeypatch):
    monkeypatch.setenv("STAFF_PASSWORD", "fixture")
    assert web.get("/api/workspaces").status_code == 401
    assert (
        web.post("/api/login", json=dict(name="Teacher", password="wrong")).status_code
        == 422
    )
    assert web.post(
        "/api/login", json=dict(name="Teacher", password="fixture")
    ).is_success
    assert web.get("/api/session").json()["name"] == "Teacher"
    assert web.get("/api/workspaces").is_success
    web.post("/api/logout")
    assert web.get("/api/workspaces").status_code == 401
