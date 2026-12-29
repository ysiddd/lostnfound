import io
import os
import tempfile
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image


@pytest.fixture(scope="module")
def client():
    with (
        tempfile.TemporaryDirectory() as folder,
        patch.dict(
            os.environ,
            DATA_DIR=folder,
            SARVAM_API_KEY="",
            SEED_DEMO="1",
            STAFF_PASSWORD="",
        ),
    ):
        from .main import app

        with TestClient(app) as c:
            yield c


def test_views(client):
    from . import vision as v

    a = v.image("/samples/00.jpg")
    assert abs(np.linalg.norm(a) - 1) < 1e-6
    assert a @ v.image("/samples/20.jpg") > a @ v.image("/samples/23.jpg")
    assert len(v.index.search(a)) == 10


def test_twins_and_rejection(client):
    for photo, name in [("00", "Aarav Shah"), ("10", "Diya Rao"), ("01", None)]:
        key = client.post(
            "/api/scan", json=dict(path=f"/samples/{photo}.jpg", zone="Middle Wing")
        ).json()["code"]
        assert client.get("/api/jobs/" + key).json()["done"]
        state = client.get("/api/state").json()
        r = next(r for r in state["reports"] if r["code"] == key)
        if name:
            item = next(i for i in state["items"] if i["code"] == r["item"])
            assert (
                next(s["name"] for s in state["students"] if s["id"] == item["student"])
                == name
            )
        else:
            assert r["status"] == "unclaimed" and not r["item"]


def test_lost(client):
    from . import vision as v

    assert v.text("a yellow backpack") @ v.image("/samples/01.jpg") > v.text(
        "a yellow backpack"
    ) @ v.image("/samples/03.jpg")
    res = client.post(
        "/api/lost",
        json=dict(reporter="Sample", zone="Bus Bay", description="yellow backpack"),
    ).json()
    state = client.get("/api/state").json()
    assert (
        next(r for r in state["reports"] if r["code"] == res["matches"][0]["code"])[
            "photo"
        ]
        == "/samples/01.jpg"
    )


def test_batch_and_qr(client):
    from . import vision as v

    path = "/samples/desk.jpg"
    items = client.post("/api/analyze", json=dict(path=path, batch=True)).json()[
        "items"
    ]
    assert len(items) == 6
    result = client.post(
        "/api/items", json=dict(student=1, zone="Library", items=items, paths=[path])
    ).json()
    key = result["codes"][0]
    assert len(result["codes"]) == 6
    row = client.get("/api/items/by-code/" + key).json()
    assert row["profile"]["title"] == "Polka dot pouch"
    assert "facts" not in row["profile"]
    assert Image.open(io.BytesIO(client.get("/api/qr/" + key).content)).format == "PNG"
    state = client.get("/api/state").json()
    view = next(i for i in state["items"] if i["code"] == key)["views"][0]
    assert Image.open(v.photo(view["crop"])).width < Image.open(v.photo(path)).width / 2
    assert len(v.index.search(v.image(path))) == 16


def test_claim_guard(client):
    state = client.get("/api/state")
    assert "green tape underneath" not in state.text
    r = next(r for r in state.json()["reports"] if r["photo"] == "/samples/00.jpg")
    route = "/api/reports/" + r["code"]
    for answer, expected in [
        ("purple", "MISMATCH"),
        ("tape", "NEEDS_SECOND_CHECK"),
        ("green tape underneath", "VERIFIED"),
    ]:
        assert client.post(route + "/return", json={}).status_code == 422
        assert (
            client.post(route + "/verify", json=dict(answer=answer)).json()["verdict"]
            == expected
        )
    assert client.post(route + "/return", json={}).json()["receipt"]
    assert client.post(route + "/return", json={}).status_code == 422


def test_fallback(client, monkeypatch):
    from . import profiles, sarvam

    def fail(**kwargs):
        raise TimeoutError

    monkeypatch.setattr(sarvam, "SarvamAI", fail)
    monkeypatch.setattr(sarvam, "KEY", "fake-test-value")
    monkeypatch.setattr(sarvam, "enabled", True)
    assert profiles.analyze("/samples/10.jpg")[1] == "Sample annotations"
    assert client.get("/api/traces").json()[1]["note"].startswith("TimeoutError")
    assert (
        client.post("/api/voice", files={"file": ("voice.wav", b"abc")}).status_code
        == 422
    )
    assert "fake-test-value" not in client.get("/api/state").text


def test_roster_atomic(client):
    csv = "name,grade,roll,wing\nDemo,3B,71,Primary Wing\n"
    assert (
        client.post(
            "/api/roster",
            files={"file": ("names.csv", csv + "Demo,3B,71,Primary Wing\n")},
        ).status_code
        == 409
    )
    assert (
        client.post("/api/roster", files={"file": ("names.csv", csv)}).json()["count"]
        == 1
    )
    assert (
        client.post("/api/photo", files={"file": ("bad.jpg", b"abc")}).status_code
        == 422
    )


def test_identical_views_abstain(client):
    from . import match, profiles, service
    from . import vision as v

    for i in (1, 2):
        service.save_items(
            [
                service.prepare(
                    i,
                    "Bus Bay",
                    dict(profiles.queries["01"], facts="A mark inside"),
                    ["/samples/01.jpg"],
                )
            ]
        )
    assert not match.score(
        profiles.queries["01"], v.image("/samples/01.jpg"), "Bus Bay", local=True
    )[1]


def test_staff_gate(client, monkeypatch):
    monkeypatch.setenv("STAFF_PASSWORD", "test-secret")
    assert client.get("/health").status_code == 200
    assert client.get("/api/state").status_code == 401
    assert client.get("/api/state", auth=("staff", "test-secret")).status_code == 200
    assert client.get("/media/file.jpg").status_code == 401


def test_private_question_scope(client):
    from . import match

    facts = ["green tape underneath", "two dots inside cap"]
    questions = match.private_questions(facts, True)
    assert "underside" in questions[0] and "cap" in questions[1]
    assert not any("green" in q or "dots" in q for q in questions)


def test_multiple_angles(client):
    from . import profiles, service
    from . import vision as v

    paths = ["/samples/03.jpg", "/samples/11.jpg", "/samples/00.jpg"]
    prepared = service.prepare(
        1, "Library", dict(profiles.queries["03"], facts="black pouch"), paths
    )
    service.save_items([prepared])
    key = prepared[0][0]
    views = np.stack([v.image(p) for p in paths])
    q = views[0]
    assert v.index.search(q)[key] == pytest.approx(
        0.6 + 0.4 * (q @ v.unit(views.mean(axis=0))), abs=1e-5
    )


def test_photos_arriving_later(client):
    from . import db, service

    report = client.post(
        "/api/lost",
        json={
            "reporter": "Test",
            "zone": "Bus Bay",
            "description": "orange basketball",
        },
    ).json()
    key = db.code("F")
    service.scan(key, "/samples/13.jpg", "Bus Bay")
    state = client.get("/api/state").json()
    found = next(r for r in state["lost"] if r["code"] == report["code"])
    assert any(x["code"] == key for x in found["matches"])
    assert client.post("/api/reports/" + key + "/return", json={}).status_code == 422
    assert (
        client.post(
            "/api/reports/" + key + "/return",
            json={"proof": "Dated photograph checked by two staff members"},
        ).status_code
        == 200
    )
