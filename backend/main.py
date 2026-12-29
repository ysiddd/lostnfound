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
from fastapi import BackgroundTasks, FastAPI, Request, UploadFile
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, Field

from . import alerts, match, profiles
from . import db as d
from . import sarvam as ai
from . import service as s
from . import vision as v


@asynccontextmanager
async def lifespan(app):
    s.bootstrap()
    yield


app = FastAPI(title="CampusFind", lifespan=lifespan)


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.url.path == "/health" and request.method == "GET":
        return await call_next(request)
    password = os.getenv("STAFF_PASSWORD")
    if password:
        expected = "Basic " + base64.b64encode(("staff:" + password).encode()).decode()
        if not secrets.compare_digest(
            request.headers.get("authorization", "").encode(), expected.encode()
        ):
            return Response(
                status_code=401,
                headers={"WWW-Authenticate": 'Basic realm="CampusFind"'},
            )
    elif os.getenv("RENDER"):
        return Response("Set STAFF_PASSWORD in Render.", status_code=503)
    if (
        request.method not in ("GET", "HEAD")
        and request.headers.get("sec-fetch-site") == "cross-site"
    ):
        return Response(status_code=403)
    if int(request.headers.get("content-length", "0")) > 13500000:
        return JSONResponse({"detail": "Upload a file smaller than 12 MB."}, 413)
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
        {"detail": "Check the student and use a unique roll number within each class."},
        409,
    )


def zone(z):
    if z not in d.zones:
        raise ValueError("Select a campus zone.")
    return z


def language(l):
    if l not in d.langs:
        raise ValueError("Select a supported language.")
    return l


@app.get("/health")
def health():
    return {"ready": True}


@app.get("/api/state")
def state():
    return dict(
        students=d.rows("SELECT * FROM students ORDER BY name"),
        items=s.registry(),
        reports=s.reports(),
        lost=[
            dict(r, matches=json.loads(r["matches"]))
            for r in d.rows(
                "SELECT code,reporter,grade,description,summary,zone,language,status,matches,created FROM lost_reports ORDER BY rowid DESC"
            )
        ],
        alerts=d.rows("SELECT * FROM notifications ORDER BY id DESC LIMIT 50"),
        zones=d.zones,
        languages=d.langs,
        live=ai.live(),
        configured=bool(ai.KEY),
        model=v.variant,
    )


@app.get("/api/traces")
def traces():
    return d.rows("SELECT * FROM ai_trace_logs ORDER BY id DESC LIMIT 300")


class Config(BaseModel):
    action: str
    key: str = Field("", max_length=300)


@app.post("/api/settings")
def settings(req: Config):
    t = time.monotonic()
    if req.action == "clear":
        ai.KEY = ""
        ai.enabled = False
    elif req.action == "local":
        ai.enabled = False
    elif req.action in ("test", "enable"):
        key = req.key.strip() or ai.KEY
        if not key or not ai.chat(
            "Connection", "Return ok true.", ai.obj(ok=ai.B), key=key
        ):
            raise ValueError(
                "Connection failed. Check the key, credits and network, then retry."
            )
        if req.action == "enable":
            ai.KEY = key
            ai.enabled = True
    else:
        raise ValueError("Unknown settings action.")
    return dict(live=ai.live(), ms=round(1000 * (time.monotonic() - t)))


@app.post("/api/photo")
def upload(file: UploadFile):
    try:
        with Image.open(file.file) as im:
            if (
                min(im.width, im.height) < 64
                or im.width * im.height > 24000000
                or im.format
                not in (
                    "JPEG",
                    "PNG",
                    "WEBP",
                )
            ):
                raise ValueError(
                    "Choose a JPEG, PNG or WebP at least 64 pixels wide and tall, below 24 megapixels."
                )
            return dict(path=v.save(im))
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError):
        raise ValueError("Choose a readable JPEG, PNG or WebP.")


@app.post("/api/voice")
def voice(file: UploadFile):
    ext = (file.filename or "").split(".")[-1]
    if ext not in ("mp4", "webm", "ogg", "wav"):
        raise ValueError("Record a WebM, MP4, WAV or Ogg voice note.")
    r = ai.transcribe(file.file.read(12000000), ext)
    if not r:
        raise ValueError(
            "Voice recognition needs a live Sarvam connection. Type the clue or check Settings."
        )
    return dict(text=r.transcript, language=r.language_code)


class Scan(BaseModel):
    path: str
    zone: str
    clue: str = Field("", max_length=900)
    finder: str = Field("Staff", max_length=120)
    language: str = ""
    ocr: bool = False


@app.post("/api/scan")
def scan(req: Scan, background: BackgroundTasks):
    zone(req.zone)
    v.photo(req.path)
    key = d.code("F")
    s.jobs[key] = dict(stage="Preparing photo")
    background.add_task(s.scan, key, **req.model_dump())
    return {"code": key}


@app.get("/api/jobs/{key}")
def job(key):
    return s.jobs.get(key, {"error": "Job expired. Check the found shelf."})


class Claim(BaseModel):
    index: int = 0
    answer: str = Field(max_length=400)


@app.post("/api/reports/{key}/verify")
def verify(key: str, claim: Claim):
    return s.verify(key, claim.index, claim.answer)


class Return(BaseModel):
    proof: str = ""


@app.post("/api/reports/{key}/return")
def handover(key: str, body: Return):
    return s.handover(key, body.proof)


class Student(BaseModel):
    name: str
    grade: str
    roll: str
    wing: str
    parent: str = ""
    phone: str = ""
    language: str = "en"


def add(students):
    with d.db() as c:
        for r in students:
            if not all(x.strip() for x in (r.name, r.grade, r.roll)):
                raise ValueError("Enter the name, class and roll number.")
            c.execute(
                "INSERT INTO students VALUES(NULL,?,?,?,?,?,?,?,?,0)",
                (
                    r.name.strip(),
                    r.grade.strip().upper(),
                    r.roll.strip(),
                    zone(r.wing),
                    r.parent,
                    r.phone,
                    language(r.language),
                    r.name.strip()[0],
                ),
            )
    return {"count": len(students)}


@app.post("/api/students")
def student(req: Student):
    return add([req])


@app.post("/api/roster")
def roster(file: UploadFile):
    try:
        students = [
            Student(**row)
            for row in csv.DictReader(io.StringIO(file.file.read().decode("utf-8-sig")))
        ]
    except (ValueError, TypeError, csv.Error):
        raise ValueError(
            "Use the CSV template with UTF-8 text and all required columns."
        )
    if not 1 <= len(students) <= 2000:
        raise ValueError("Import between 1 and 2,000 students at once.")
    return add(students)


class Analysis(BaseModel):
    path: str
    batch: bool = False


@app.post("/api/analyze")
def analyze(req: Analysis):
    v.photo(req.path)
    items, source = profiles.analyze(req.path, req.batch)
    return dict(items=items, source=source)


class Profile(BaseModel):
    title: str
    category: str
    label: str = ""
    colors: str = ""
    material: str = ""
    brand: str = ""
    condition: str = ""
    marks: str = ""
    value: int = Field(0, ge=0, le=1000000)
    facts: str
    box: list[float] = Field(min_length=4, max_length=4)


class Registration(BaseModel):
    student: int
    zone: str
    paths: list[str] = Field(min_length=1, max_length=3)
    items: list[Profile] = Field(min_length=1, max_length=8)


@app.post("/api/items")
def register(req: Registration):
    start = time.monotonic()
    prepared = [
        s.prepare(
            req.student,
            req.zone,
            p.model_dump(),
            req.paths,
            req.paths[0].startswith("/samples/"),
        )
        for p in req.items
    ]
    s.save_items(prepared)
    d.trace("Registry embeddings", v.variant, start, f"{len(prepared)} items")
    return dict(codes=[i[0][0] for i in prepared])


@app.get("/api/items/by-code/{key}")
def lookup(key: str):
    r = s.one(
        "SELECT code,profile,zone,student FROM registered_items WHERE code=?",
        key.upper(),
    )
    return dict(r, profile=json.loads(r["profile"]))


@app.get("/api/qr/{key}")
def tag(key: str, request: Request):
    lookup(key)
    buf = io.BytesIO()
    qrcode.make(str(request.base_url) + "?item=" + key).save(buf, format="PNG")
    return Response(buf.getvalue(), media_type="image/png")


class Lost(BaseModel):
    reporter: str
    grade: str = ""
    description: str = Field(min_length=2, max_length=900)
    zone: str
    language: str = "en"


@app.post("/api/lost")
def lost(req: Lost):
    language(req.language)
    zone(req.zone)
    original = req.description.strip()
    translated = (
        ai.translate(original, "auto", "en-IN")
        if req.language != "en" or not original.isascii()
        else None
    )
    parsed = ai.parse(original)
    summary = translated or parsed.get("english") or original
    emb, results = match.search(summary, req.zone)
    key = d.code("L")
    d.write(
        "INSERT INTO lost_reports VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        key,
        req.reporter,
        req.grade,
        original,
        summary,
        emb.tobytes(),
        req.zone,
        req.language,
        "open",
        d.dump(results),
        d.now(),
    )
    return dict(code=key, matches=results)


class Alert(BaseModel):
    report: str
    language: str
    voice: bool = True


@app.post("/api/alerts")
def alert(req: Alert):
    return alerts.generate(req.report, language(req.language), req.voice)


app.mount("/samples", StaticFiles(directory=d.SAMPLES))
app.mount("/media", StaticFiles(directory=d.MEDIA))
if (d.ROOT / "frontend/dist").exists():
    app.mount("/", StaticFiles(directory=d.ROOT / "frontend/dist", html=True))
