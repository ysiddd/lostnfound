import base64
import csv
import io
import json
import os
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager

import qrcode
from fastapi import FastAPI, Request, UploadFile
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from . import db as d
from . import sarvam as ai


@asynccontextmanager
async def lifespan(app):
    d.init()
    yield


app = FastAPI(title="Foundry", lifespan=lifespan)


sessions = {}


def current(request):
    token = request.cookies.get("foundry", "")
    entry = sessions.get(token)
    if entry and entry[1] > time.time():
        return entry[0]
    return ""


@app.get("/api/session")
def session(request: Request):
    return dict(name=current(request), locked=bool(os.getenv("STAFF_PASSWORD")))


@app.post("/api/login")
def login(body: dict, request: Request, response: Response):
    password = os.getenv("STAFF_PASSWORD")
    if password and not secrets.compare_digest(
        str(body.get("password", "")).encode(), password.encode()
    ):
        raise ValueError("That staff password did not work. Check it and try again.")
    name = str(body.get("name", "")).strip()[:64]
    if not name:
        raise ValueError("Enter your name to continue.")
    for key, (_, expires) in list(sessions.items()):
        if expires < time.time():
            sessions.pop(key, None)
    sessions.pop(request.cookies.get("foundry", ""), None)
    token = secrets.token_urlsafe(32)
    sessions[token] = (name, time.time() + 28800)
    response.set_cookie(
        "foundry",
        token,
        httponly=True,
        secure=request.url.scheme == "https" or bool(os.getenv("RENDER")),
        samesite="lax",
        max_age=28800,
    )
    return dict(name=name, locked=bool(password))


@app.post("/api/logout")
def logout(request: Request, response: Response):
    sessions.pop(request.cookies.get("foundry", ""), None)
    response.delete_cookie("foundry")
    return True


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.url.path == "/health" and request.method == "GET":
        return await call_next(request)
    password = os.getenv("STAFF_PASSWORD")
    path = request.url.path
    if not password and os.getenv("RENDER"):
        return Response("Set STAFF_PASSWORD in Render.", status_code=503)
    public = path in (
        "/",
        "/mark.svg",
        "/belongings.svg",
        "/api/login",
        "/api/session",
        "/api/logout",
    ) or path.startswith(("/assets/", "/examples/"))
    if password and not public and not current(request):
        return JSONResponse({"detail": "Please sign in again."}, 401)
    if (
        request.method not in ("GET", "HEAD")
        and request.headers.get("sec-fetch-site") == "cross-site"
    ):
        return Response(status_code=403)
    if int(request.headers.get("content-length", "0")) > 100000000:
        return JSONResponse({"detail": "Use a file below 95 MB."}, 413)
    response = await call_next(request)
    if request.url.path.startswith(("/api/", "/media/")):
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({"detail": str(exc)[:250]}, 422)


@app.exception_handler(sqlite3.IntegrityError)
async def conflict(request, exc):
    return JSONResponse(
        {"detail": "Duplicate record. Use a unique code."},
        409,
    )


import re

from fastapi import APIRouter, Depends

from . import match


def scope(w: str):
    d.workspace.set(w)
    d.config()


async def scoped(w: str):
    scope(w)


router = APIRouter(prefix="/api/w/{w}", dependencies=[Depends(scoped)])


@app.get("/health")
def health():
    return {"ready": True}


@app.get("/api/workspaces")
def spaces():
    with d.db() as c:
        return [
            dict(json.loads(r[1]), id=r[0]) for r in c.execute("select * from spaces")
        ]


def validate(conf):
    for k in list(conf):
        if (
            k
            not in "name preset term days color person contact group place language currency locations categories bins archived demo".split()
        ):
            conf.pop(k)
    if not str(conf.get("days", "")).isdigit():
        raise ValueError("Enter a whole number of days.")
    conf["days"] = int(conf["days"])
    if not conf.get("name", "").strip() or conf.get("preset") not in (
        "School",
        "Classroom",
        "Family",
        "Club",
    ):
        raise ValueError("Choose a preset and workspace name.")
    if not 1 <= int(conf["days"]) <= 3650:
        raise ValueError("Choose 1 to 3650 days.")
    for k in ("locations", "categories", "bins"):
        if len(set(conf[k])) != len(conf[k]):
            raise ValueError("Use unique names.")


def people(c, entries):
    for r in entries:
        if r.get("name", "").strip():
            d.create(
                c,
                "person",
                **{k: r.get(k, "") for k in ["name", "group", "contact", "language"]},
            )


@app.post("/api/workspaces")
def setup(body: dict):
    conf = body["config"]
    validate(conf)
    key = d.uid()
    d.workspace.set(key)
    with d.db() as c:
        c.execute("insert into spaces values(?,?)", (key, json.dumps(conf)))
        people(c, body.get("people", []))
        if conf.get("demo"):
            for r in json.loads((d.ROOT / "backend/demo.json").read_text()):
                image = r.pop("image", None)
                if image:
                    r["photo"] = d.media(
                        c, (d.ROOT / "backend/samples" / (image + ".jpg")).read_bytes()
                    )
                r.update(created=d.now() - 86400 * r.pop("age", 0), id=d.uid())
                if r["kind"] == "item":
                    item = r
                if r.get("status") == "On hold":
                    r.update(link=item["id"], matches=match.rank(r, [item]))
                if r.get("status") == "Returned":
                    r.update(
                        returned_to="Jamie",
                        verified_by="Staff",
                        returned_at=d.now() - 3600,
                        handover_note="Photo confirmed",
                    )
                    d.create(
                        c,
                        "handover",
                        report=r["id"],
                        title=r["title"],
                        returned_to="Jamie",
                        verified_by="Staff",
                        returned_at=r["returned_at"],
                        handover_note="Photo confirmed",
                    )
                d.put(c, r, True)
    return key


@router.post("/config")
def update(body: dict):
    conf = body["config"]
    validate(conf)
    with d.db() as c:
        c.execute(
            "update spaces set config=? where id=?",
            (json.dumps(conf), d.workspace.get()),
        )
        for r in d.records():
            changed = False
            for field, old, new in body.get("renames", []):
                if (
                    field in ["location", "category", "stored_at"]
                    and old
                    and r.get(field) == old
                ):
                    r[field] = new
                    changed = True
            if changed:
                d.put(c, r)
    return True


@router.post("/reset")
def reset(body: dict):
    if body.get("confirm") != d.workspace.get():
        raise ValueError("Confirm workspace reset.")
    with d.db() as c:
        c.execute("delete from spaces where id=?", (d.workspace.get(),))
    d.keys.pop(d.workspace.get(), None)


@router.get("/state")
def state():
    records = d.records()
    items = [x for x in records if x["kind"] == "item"]
    for r in records:
        if r["kind"] == "found" and not r.get("matches"):
            r["matches"] = match.rank(r, items)
        if r["kind"] == "lost":
            r["matches"] = match.rank(
                dict(r, notes=r.get("notes", "") + " " + r.get("translated", "")),
                [
                    f
                    for f in records
                    if f["kind"] == "found" and f["status"] in ("Unclaimed", "On hold")
                ],
            )
        if r.pop("answer", ""):
            r["private"] = True
    return dict(records=records, live=ai.live(), env=bool(ai.KEY))


@app.post("/api/test")
def test_key(body: dict):
    key = body.get("key", "").strip() or ai.KEY
    if not key or not ai.chat("Connection", "Return ok true", ai.obj(ok=ai.B), key=key):
        raise ValueError("Check the key, credits and network.")
    return True


@router.post("/key")
def connect(body: dict):
    key = body.get("key", "").strip() or ai.KEY
    if body.get("off"):
        d.keys.pop(d.workspace.get(), None)
    else:
        test_key(body)
        d.keys[d.workspace.get()] = key
    return True


@router.post("/photo")
def upload(file: UploadFile):
    data = d.jpeg(file.file.read())
    with d.db() as c:
        return {"path": d.media(c, data)}


@router.get("/media/{key}")
def media(key: str):
    data, mime = d.read(key)
    return Response(data, media_type=mime)


@router.post("/voice")
def voice(file: UploadFile):
    cfg = d.config()
    terms = (
        cfg["locations"] + cfg["categories"] + [x["name"] for x in d.records("person")]
    )
    r = ai.transcribe(file.file.read(), file.filename.split(".")[-1], terms)
    if not r or not r.transcript:
        raise ValueError("Could not transcribe. Type the note or retry.")
    return dict(text=r.transcript, language=r.language_code)


@router.post("/analyze")
def analyze(body: dict):
    path = body["photo"]
    d.read(path)
    if body.get("ocr"):
        label = ai.ocr(path)
        if not label:
            raise ValueError("Could not read the label. Enter it manually.")
        return [dict(label=label)]
    data = ai.inspect(path, body.get("batch", False))
    if not data or not data.get("items"):
        raise ValueError("Could not identify items. Fill in the details manually.")
    result = []
    for p in data["items"][:8]:
        b = p["object_bbox_pct"]
        if len(b) != 4:
            b = [0, 0, 100, 100]
        scale = 10 if max(b) > 101 else 0.01 if max(b) <= 1 else 1
        x, y, w, h = [max(0, n / scale) for n in b]
        result.append(
            dict(
                title=p["title"],
                category=p["category"],
                color=", ".join(p["primary_colors"]),
                tags=", ".join(p["distinguishing_marks"]),
                label=p["visible_text_ocr"],
                brand=p["brand"],
                question=p["question"],
                box=[x, y, min(w, 100 - x), min(h, 100 - y)],
            )
        )
    return result


@app.post("/api/csv")
def roster(file: UploadFile):
    rows = list(csv.DictReader(io.StringIO(file.file.read().decode("utf-8-sig"))))
    if not rows or any(not r.get("name") for r in rows):
        raise ValueError("Use the CSV template with a name per row.")
    return rows


@router.post("/people")
def add(rows: list[dict]):
    with d.db() as c:
        people(c, rows)


@router.post("/save")
def save(body: list[dict]):
    if not body or len(body) > 12:
        raise ValueError("Save 1–12 items.")
    docs = []
    for raw in body:
        kind = raw["kind"]
        if kind not in ("found", "lost", "item", "person"):
            raise ValueError("Unknown type.")
        r = {
            k: str(raw.get(k, "")).strip()
            for k in "title name group contact language category color brand tags label location stored_at notes question photo finder".split()
        }
        if not r["name" if kind == "person" else "title"]:
            raise ValueError("Enter a name or title.")
        old = d.get(raw["id"]) if raw.get("id") else {}
        if old and old["kind"] != kind:
            raise ValueError("Invalid edit.")
        r = dict(
            old,
            **r,
            id=old.get("id", d.uid()),
            kind=kind,
            created=old.get("created", d.now()),
            value=max(0, float(raw.get("value") or 0)),
        )
        if raw.get("answer"):
            r["answer"] = raw["answer"].strip()
            r["revision"] = d.uid()
            r.pop("verified", None)
        if kind == "item":
            r["code"] = (raw.get("code") or "LF-" + secrets.token_hex(3)).upper()
            if not re.fullmatch("[A-Z0-9_-]{1,40}", r["code"]):
                raise ValueError(
                    "Use letters, numbers, hyphens or underscores for codes."
                )
        if kind == "found":
            r.setdefault("status", "Unclaimed")
            r["matches"] = match.rank(r, d.records("item"), True)
        if kind == "lost":
            r.setdefault("status", "Open")
            if ai.live():
                r["translated"] = (
                    ai.translate(r["title"] + " " + r["notes"], "auto", "en-IN") or ""
                )
        if r["photo"]:
            d.read(r["photo"])
        docs.append((r, raw.get("box"), old))
    with d.db() as c:
        c.execute("BEGIN IMMEDIATE")
        for r, box, old in docs:
            if old and d.get(r["id"], c) != old:
                raise ValueError("Record changed. Refresh and try again.")
            if (
                r.get("code")
                and c.execute(
                    "select 1 from records where workspace_id=? and json_extract(doc,'$.code')=? and id!=?",
                    (d.workspace.get(), r["code"], r["id"]),
                ).fetchone()
            ):
                raise ValueError("This label code is already in use.")
            if box and r["photo"]:
                r["photo"] = d.media(c, d.jpeg(d.read(r["photo"])[0], box))
            d.put(c, r)
        if any(x[0]["kind"] == "item" for x in docs):
            c.execute(
                "update records set doc=json_remove(doc,'$.matches') where workspace_id=? and kind='found'",
                (d.workspace.get(),),
            )
    return [x[0]["id"] for x in docs]


@router.post("/status")
def status(body: dict):
    action = body["status"]
    with d.db() as c:
        c.execute("BEGIN IMMEDIATE")
        for id in body["ids"]:
            r = d.get(id, c)
            if r["kind"] == "lost" and action in ("Closed", "Open"):
                r["status"] = action
                d.put(c, r)
                continue
            if r["kind"] != "found" or action not in (
                "Returned",
                "Archived",
                "Donated",
                "On hold",
                "Unclaimed",
            ):
                raise ValueError("Invalid action.")
            if r["status"] == "Returned" and action != "Unclaimed":
                raise ValueError("Reopen the return first.")
            if action == "Returned":
                audit = {
                    k: body.get(k, "").strip()
                    for k in ["returned_to", "verified_by", "handover_note"]
                }
                if not audit["returned_to"] or not audit["verified_by"]:
                    raise ValueError("Enter collector and verifier names.")
                target = d.get(r["link"], c) if r.get("link") else r
                if target.get("answer") and (
                    d.now() - r.get("verified", 0) > 900
                    or target.get("revision") != r.get("checked_revision")
                ):
                    raise ValueError("Check the private answer before returning.")
                audit["returned_at"] = d.now()
                event = d.create(c, "handover", report=id, title=r["title"], **audit)
                r.update(**audit, receipt=event["id"])
            elif action == "Unclaimed":
                if r["status"] == "Returned":
                    d.create(c, "event", title="Reopened " + r["title"])
                for field in "returned_to verified_by returned_at handover_note verified receipt link".split():
                    r.pop(field, None)
            elif action == "On hold" and body.get("link"):
                target = d.get(body["link"], c)
                if target["kind"] not in ("lost", "item"):
                    raise ValueError("Choose a belonging or lost report.")
                r["link"] = target["id"]
                r.pop("verified", None)
            if action == "On hold" and "link" in body and not body["link"]:
                r.pop("link", None)
                r.pop("verified", None)
            r["status"] = action
            d.put(c, r)


@router.post("/check")
def check(body: dict):
    r = d.get(body["id"])
    target = d.get(r["link"]) if r.get("link") else r
    answer = target.get("answer", "")
    if not answer:
        raise ValueError("No private detail saved.")
    if body.get("reveal"):
        return dict(detail=answer)
    reply = body["reply"].strip()
    data = ai.chat(
        "Claim check",
        "Compare reply to private answer. Require all key details. Return VERIFIED, MISMATCH or NEEDS_SECOND_CHECK. "
        + json.dumps(dict(answer=answer, reply=reply)),
        ai.obj(verdict=ai.S),
    )
    verdict = (
        "VERIFIED"
        if reply.casefold() == answer.casefold()
        else (data or {}).get("verdict", "MISMATCH")
    )
    with d.db() as c:
        c.execute("BEGIN IMMEDIATE")
        if d.get(r["id"], c) != r:
            raise ValueError("Record changed. Refresh and try again.")
        r["checked_revision"] = target.get("revision")
        r["verified"] = d.now() if verdict == "VERIFIED" else 0
        d.put(c, r)
    return dict(verdict=verdict)


@router.post("/message")
def message(body: dict):
    msg = body["text"]
    lang = body["language"]
    model = "Manual draft"
    if lang != "en" and ai.live():
        translated = ai.translate(msg, "en-IN", lang + "-IN")
        if translated:
            msg = translated
            model = "mayura:v1"
        else:
            model = "Translation unavailable · original draft"
    audio = (
        ai.speak(msg, lang + "-IN")
        if body.get("voice") and ai.live() and "unavailable" not in model
        else None
    )
    with d.db() as c:
        return d.create(
            c,
            "message",
            title=body["contact"],
            text=msg,
            language=lang,
            model=model,
            audio=d.media(c, audio, "audio/wav") if audio else "",
        )


@router.post("/sent")
def sent(body: dict):
    with d.db() as c:
        r = d.get(body["id"], c)
        if r["kind"] == "message":
            r["sent"] = d.now()
            d.put(c, r)


@router.get("/items/by-code/{code}")
def lookup(code: str):
    for r in d.records("item"):
        if r["code"] == code.upper():
            return {"id": r["id"], "title": r["title"]}
    raise ValueError("Unknown tag.")


@router.get("/qr/{code}")
def qr(code: str, request: Request):
    lookup(code)
    buf = io.BytesIO()
    qrcode.make(
        str(request.base_url) + "?workspace=" + d.workspace.get() + "&item=" + code
    ).save(buf, format="PNG")
    return Response(buf.getvalue(), media_type="image/png")


@router.get("/backup")
def backup():
    with d.db() as c:
        files = [
            [id, mime, base64.b64encode(data).decode()]
            for id, mime, data in c.execute(
                "select id,mime,data from media where workspace_id=?",
                (d.workspace.get(),),
            )
        ]
    return dict(version=1, config=d.config(), records=d.records(), files=files)


@app.post("/api/import")
def restore(body: dict):
    key = d.uid()
    d.workspace.set(key)
    try:
        conf = body["config"]
        validate(conf)
        if body["version"] != 1:
            raise ValueError()
        conf["name"] += " (restored)"
        with d.db() as c:
            c.execute("insert into spaces values(?,?)", (key, json.dumps(conf)))
            for r in body["records"]:
                if r["kind"] not in (
                    "item",
                    "found",
                    "lost",
                    "person",
                    "trace",
                    "event",
                    "handover",
                    "message",
                ) or not re.fullmatch("[a-f0-9]{16}", r["id"]):
                    raise ValueError()
                d.put(c, r, True)
            for id, mime, data in body["files"]:
                if mime not in ("image/jpeg", "audio/wav") or not re.fullmatch(
                    "[a-f0-9]{16}", id
                ):
                    raise ValueError()
                d.media(c, base64.b64decode(data, validate=True), mime, id)
    except (KeyError, ValueError, TypeError, AttributeError):
        raise ValueError("Select a valid Foundry backup.")
    return key


@router.get("/export/{kind}")
def export(kind: str):
    rows = d.records(kind)
    fields = "id created title name contact code category color brand tags label location stored_at value notes status returned_to verified_by returned_at handover_note".split()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(fields)
    for r in rows:
        values = []
        for k in fields:
            value = str(r.get(k, ""))
            values.append(
                "'" + value
                if value.lstrip().startswith(("=", "-", "+", "@"))
                else value
            )
        writer.writerow(values)
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv")


@router.get("/search")
def search(
    q: str = "",
    location: str = "",
    category: str = "",
    status: str = "",
    after: int = 0,
    before: int = 0,
):
    clauses = [
        "workspace_id=?",
        "kind in ('found','lost','item','person')",
        "json_extract(doc,'$.created')>=?",
    ]
    args = [d.workspace.get(), after]
    if before:
        clauses.append("json_extract(doc,'$.created')<?")
        args.append(before)
    for field, value in [
        ("location", location),
        ("category", category),
        ("status", status),
    ]:
        if value:
            clauses.append(f"json_extract(doc,'$.{field}')=?")
            args.append(value)
    if q:
        fields = "title category tags code name contact location stored_at notes brand label color".split()
        clauses.append(
            "("
            + " OR ".join(
                f"instr(lower(json_extract(doc,'$.{k}')),lower(?))>0" for k in fields
            )
            + ")"
        )
        args.extend([q] * len(fields))
    with d.db() as c:
        return [
            r[0]
            for r in c.execute(
                "select id from records where " + " AND ".join(clauses), args
            )
        ]


app.include_router(router)
app.mount("/examples", StaticFiles(directory=d.ROOT / "backend/samples"))
dist = d.ROOT / "frontend/dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
