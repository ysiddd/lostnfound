import json
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
DATA = Path(os.getenv("DATA_DIR", ROOT / "data"))
MEDIA = DATA / "media"
MEDIA.mkdir(parents=True, exist_ok=True)
SAMPLES = ROOT / "backend/samples"
zones = [
    "Primary Wing",
    "Middle Wing",
    "Senior Wing",
    "Library",
    "Canteen",
    "Basketball Court",
    "Auditorium",
    "Bus Bay",
]
langs = dict(
    zip(
        ["hi", "mr", "kn", "ta", "te", "bn", "gu", "ml", "pa", "od", "en"],
        [
            "Hindi",
            "Marathi",
            "Kannada",
            "Tamil",
            "Telugu",
            "Bengali",
            "Gujarati",
            "Malayalam",
            "Punjabi",
            "Odia",
            "English",
        ],
    )
)


@contextmanager
def db():
    con = sqlite3.connect(DATA / "campus.db", timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("pragma foreign_keys=on")
    try:
        with con:
            yield con
    finally:
        con.close()


def init():
    with db() as c:
        c.executescript("""
  PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY,name TEXT,grade TEXT,roll TEXT,wing TEXT,parent TEXT,phone TEXT,language TEXT,avatar TEXT,sample INT,UNIQUE(grade,roll));
  CREATE TABLE IF NOT EXISTS registered_items(code TEXT PRIMARY KEY,student INTEGER REFERENCES students,profile TEXT,facts TEXT,zone TEXT,status TEXT,sample INT,created INTEGER);
  CREATE TABLE IF NOT EXISTS item_views(id INTEGER PRIMARY KEY,item TEXT REFERENCES registered_items,photo TEXT,crop TEXT,angle TEXT,embedding BLOB);
  CREATE TABLE IF NOT EXISTS found_reports(code TEXT PRIMARY KEY,finder TEXT,zone TEXT,created INTEGER,transcript TEXT,language TEXT,photo TEXT,crop TEXT,profile TEXT,embedding BLOB,status TEXT,item TEXT REFERENCES registered_items,audit TEXT,sample INT);
  CREATE TABLE IF NOT EXISTS match_candidates(report TEXT REFERENCES found_reports,item TEXT REFERENCES registered_items,rank INTEGER,visual REAL,ocr REAL,attributes REAL,context REAL,score REAL,explanation TEXT,questions TEXT,history TEXT,PRIMARY KEY(report,item));
  CREATE TABLE IF NOT EXISTS lost_reports(code TEXT PRIMARY KEY,reporter TEXT,grade TEXT,description TEXT,summary TEXT,embedding BLOB,zone TEXT,language TEXT,status TEXT,matches TEXT,created INTEGER);
  CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,report TEXT REFERENCES found_reports,recipient TEXT,language TEXT,english TEXT,message TEXT,audio TEXT,models TEXT,status TEXT,created INTEGER);
  CREATE TABLE IF NOT EXISTS ai_trace_logs(id INTEGER PRIMARY KEY,capability TEXT,model TEXT,mode TEXT,ms INTEGER,note TEXT,created INTEGER);
  CREATE TABLE IF NOT EXISTS config(name TEXT PRIMARY KEY,value TEXT);
  """)


def rows(sql, *args):
    with db() as c:
        return [dict(r) for r in c.execute(sql, args)]


def write(sql, *args):
    with db() as c:
        return c.execute(sql, args).lastrowid


def code(prefix):
    return prefix + "-" + secrets.token_hex(4).upper()


def now():
    return int(time.time())


def dump(x):
    return json.dumps(x, ensure_ascii=False)


def trace(cap, model, start, note="", live=False):
    write(
        "INSERT INTO ai_trace_logs VALUES(NULL,?,?,?,?,?,?)",
        cap,
        model,
        "live_sarvam" if live else "local_fallback",
        round(1000 * (time.monotonic() - start)),
        note,
        now(),
    )
