import io
import json
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

from dotenv import load_dotenv
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
DATA = Path(os.getenv("DATA_DIR", ROOT / "data"))
workspace = ContextVar("workspace", default="")
keys = {}


def now():
    return int(time.time())


def uid():
    return secrets.token_hex(8)


@contextmanager
def db():
    c = sqlite3.connect(DATA / "workspaces.sqlite", timeout=10)
    c.row_factory = sqlite3.Row
    try:
        c.execute("PRAGMA foreign_keys=ON")
        with c:
            yield c
    finally:
        c.close()


def init():
    DATA.mkdir(exist_ok=True, parents=True)
    with db() as c:
        c.executescript("""
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS spaces(id TEXT PRIMARY KEY, config TEXT);
 CREATE TABLE IF NOT EXISTS records(workspace_id TEXT REFERENCES spaces ON DELETE CASCADE, id TEXT, kind TEXT, doc TEXT, PRIMARY KEY(workspace_id,id));
 CREATE INDEX IF NOT EXISTS lookup ON records(workspace_id,kind);
 CREATE TABLE IF NOT EXISTS media(workspace_id TEXT REFERENCES spaces ON DELETE CASCADE,id TEXT, mime TEXT, data BLOB,PRIMARY KEY(workspace_id,id));
 """)


def config():
    with db() as c:
        r = c.execute(
            "select config from spaces where id=?", (workspace.get(),)
        ).fetchone()
        if not r:
            raise ValueError("Choose an existing workspace.")
        return json.loads(r[0])


def records(kind=None):
    with db() as c:
        return [
            json.loads(r[0])
            for r in c.execute(
                "SELECT doc FROM records WHERE workspace_id=? AND (? IS NULL OR kind=?) ORDER BY rowid DESC",
                (workspace.get(), kind, kind),
            )
        ]


def get(id, c=None):
    if c is None:
        with db() as conn:
            return get(id, conn)
    r = c.execute(
        "select doc from records where workspace_id=? and id=?", (workspace.get(), id)
    ).fetchone()
    if not r:
        raise ValueError("Record not found in this workspace.")
    return json.loads(r[0])


def put(c, r, new=False):
    sql = "INSERT" if new else "INSERT OR REPLACE"
    c.execute(
        sql + " INTO records VALUES(?,?,?,?)",
        (workspace.get(), r["id"], r["kind"], json.dumps(r, ensure_ascii=False)),
    )


def create(c, kind, **fields):
    r = dict(id=uid(), kind=kind, created=now(), **fields)
    put(c, r, True)
    return r


def trace(cap, model, t, note, live=True):
    if workspace.get():
        with db() as c:
            create(
                c,
                "trace",
                title=cap,
                model=model,
                ms=round((time.monotonic() - t) * 1000),
                note=note,
            )


def media(c, data, mime="image/jpeg", id=None):
    key = id or uid()
    c.execute("insert into media values(?,?,?,?)", (workspace.get(), key, mime, data))
    return key


def read(key):
    with db() as c:
        r = c.execute(
            "select data,mime from media where workspace_id=? and id=?",
            (workspace.get(), key),
        ).fetchone()
        if not r:
            raise ValueError("File unavailable. Upload it again.")
        return r


def jpeg(data, box=None):
    try:
        with Image.open(io.BytesIO(data)) as im:
            if im.width * im.height > 24000000:
                raise ValueError("Use a smaller photo.")
            im = ImageOps.exif_transpose(im).convert("RGB")
            if box:
                x, y, w, h = box
                if min(x, y) < 0 or min(w, h) < 2 or max(x + w, y + h) > 100.1:
                    raise ValueError("Adjust the crop to fit inside the photo.")
                im = im.crop(
                    (
                        x * im.width / 100,
                        y * im.height / 100,
                        (x + w) * im.width / 100,
                        (y + h) * im.height / 100,
                    )
                )
            if min(im.size) < 2:
                raise ValueError("Use a larger crop.")
            im.thumbnail((1600, 1600))
            buf = io.BytesIO()
            im.save(buf, "JPEG", quality=91)
            return buf.getvalue()
    except (OSError, Image.DecompressionBombError):
        raise ValueError("Upload a valid JPEG, PNG or WebP.")
