import json
import logging
import os
import time

from . import db as d
from . import match
from . import profiles as p
from . import sarvam as ai
from . import vision as v
from .db import code, dump, now, rows, write, zones


def one(sql, *args):
    result = rows(sql, *args)
    if not result:
        raise ValueError("Record unavailable. Refresh and try again.")
    return result[0]


def prepare(student, zone, profile, paths, sample=False):
    facts = [f.strip()[:180] for f in profile.pop("facts", "").split("|") if f.strip()]
    if not facts or not profile["title"].strip():
        raise ValueError("Add a title and a private check phrase for each item.")
    if zone not in zones or not 1 <= len(paths) <= 3:
        raise ValueError("Choose a zone and one to three photos.")
    key = code("CF")
    views = []
    for i, path in enumerate(paths):
        crop = v.crop(path, profile["box"]) if i == 0 else path
        views.append(
            (key, path, crop, ["Front", "Back", "Label"][i], v.image(crop).tobytes())
        )
    return (
        key,
        student,
        dump(profile),
        dump(facts[:2]),
        zone,
        "registered",
        sample,
        now(),
    ), views


def save_items(items):
    with d.db() as c:
        for item, views in items:
            c.execute("INSERT INTO registered_items VALUES(?,?,?,?,?,?,?,?)", item)
            c.executemany("INSERT INTO item_views VALUES(NULL,?,?,?,?,?)", views)


def registry():
    views = {}
    for r in rows("SELECT item,photo,crop,angle FROM item_views"):
        views.setdefault(r["item"], []).append(r)
    return [
        dict(r, profile=json.loads(r["profile"]), views=views.get(r["code"], []))
        for r in rows(
            "SELECT code,student,zone,status,created,profile,sample FROM registered_items ORDER BY rowid DESC"
        )
    ]


def reports():
    result = []
    for r in rows("""SELECT f.code,f.photo,f.crop,f.transcript,f.language,f.finder,f.zone,f.created,f.status,f.item,f.audit,f.sample,f.profile,
 m.visual,m.ocr,m.attributes,m.context,m.score,m.explanation,m.questions,m.history FROM found_reports f LEFT JOIN match_candidates m ON m.report=f.code AND m.item=f.item ORDER BY f.created DESC,f.rowid DESC"""):
        for k in ["profile", "questions", "history", "audit"]:
            r[k] = json.loads(r[k] or "null")
        result.append(r)
    return result


jobs = {}


def scan(key, path, zone, clue="", finder="Staff", language="", ocr=False, seed=None):
    def stage(name):
        jobs[key] = {"stage": name}

    try:
        stage("Cropping & vision")
        t = time.monotonic()
        profiles, source = p.analyze(path, local=bool(seed))
        profile = profiles[0]
        profile.pop("facts", None)
        crop = v.crop(path, profile["box"])
        stage("Reading label")
        if ocr and ai.live():
            profile["label"] = ai.ocr(path) or profile["label"]
        stage("Embedding search")
        emb = v.image(crop)
        d.trace("Found photo", v.variant, t, source)
        candidates, ok = match.score(
            profile, emb, zone, clue, local=bool(seed), stage=stage
        )
        status = seed[0] if seed else "matched_hold" if ok else "unclaimed"
        item = candidates[0]["item"] if status != "unclaimed" else None
        created = now() - (seed[1] if seed else 0)
        audit = (
            {"returned": created + 600, "method": "Sample handover"}
            if status == "returned"
            else {}
        )
        with d.db() as c:
            c.execute(
                "INSERT INTO found_reports VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    key,
                    finder,
                    zone,
                    created,
                    clue,
                    language,
                    path,
                    crop,
                    dump(profile),
                    emb.tobytes(),
                    status,
                    item,
                    dump(audit),
                    path.startswith("/samples/"),
                ),
            )
            for rank, m in enumerate(candidates, 1):
                c.execute(
                    "INSERT INTO match_candidates VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        key,
                        m["item"],
                        rank,
                        m["visual"],
                        m["ocr"],
                        m["attributes"],
                        m["context"],
                        m["score"],
                        m["explanation"],
                        dump(m["questions"][: len(m["facts"])]),
                        "[]",
                    ),
                )
        if status == "unclaimed" and not seed:
            refresh_lost()
        jobs[key] = dict(done=True, source=source)
    except Exception:
        logging.getLogger(__name__).exception("Scan failed")
        jobs[key] = dict(
            error="Could not process this image. Try a clearer JPEG or check the local models."
        )
        if seed:
            raise
    finally:
        if len(jobs) > 200:
            for old in list(jobs)[:-100]:
                if not jobs.get(old, {}).get("stage"):
                    jobs.pop(old, None)


def verify(key, index, answer):
    m = one(
        """SELECT m.*,i.facts FROM found_reports f JOIN match_candidates m ON m.report=f.code AND m.item=f.item JOIN registered_items i ON i.code=m.item WHERE f.code=? AND f.status='matched_hold'""",
        key,
    )
    questions = json.loads(m["questions"])
    if index not in range(len(questions)) or not answer.strip():
        raise ValueError("Choose a question and enter the answer.")
    result = match.grade(questions[index], json.loads(m["facts"])[index], answer)
    result.update(at=now(), question=index)
    with d.db() as c:
        c.execute(
            "UPDATE match_candidates SET history=json_insert(history,'$[#]',json(?)) WHERE report=? AND item=?",
            (dump(result), key, m["item"]),
        )
    return result


def refresh_lost():
    for row in rows(
        "SELECT code,summary,zone,embedding FROM lost_reports WHERE status='open'"
    ):
        _, results = match.search(row["summary"], row["zone"], row["embedding"])
        write(
            "UPDATE lost_reports SET matches=? WHERE code=?", dump(results), row["code"]
        )


def handover(key, proof=""):
    with d.db() as c:
        c.execute("BEGIN IMMEDIATE")
        r = c.execute("SELECT * FROM found_reports WHERE code=?", (key,)).fetchone()
        if not r or r["status"] == "returned":
            raise ValueError("Refresh the shelf. This report is no longer open.")
        if r["status"] == "matched_hold":
            h = json.loads(
                c.execute(
                    "SELECT history FROM match_candidates WHERE report=? AND item=?",
                    (key, r["item"]),
                ).fetchone()[0]
            )
            if not h or h[-1]["verdict"] != "VERIFIED" or now() - h[-1]["at"] > 900:
                raise ValueError("Verify a private detail before returning this item.")
            method = "Verified private detail"
        else:
            if len(proof.strip()) < 12:
                raise ValueError(
                    "Record independent ownership evidence and the staff witness."
                )
            method = "Staff review: " + proof[:300]
        audit = dict(returned=now(), method=method, receipt=code("RC"))
        c.execute(
            "UPDATE found_reports SET status='returned',audit=? WHERE code=?",
            (dump(audit), key),
        )
    if r["status"] == "unclaimed":
        refresh_lost()
    return audit


def bootstrap():
    if not all(
        (v.folder / f).is_file()
        for f in [
            "tokenizer.json",
            f"vision_model{v.suffix}.onnx",
            f"text_model{v.suffix}.onnx",
        ]
    ):
        raise RuntimeError(
            "CLIP files missing. Run python backend/download.py before starting the server."
        )
    d.init()
    existing = rows("SELECT value FROM config WHERE name='model'")
    if existing and existing[0]["value"] != v.variant:
        raise RuntimeError("Model changed. Use a separate DATA_DIR for this encoder.")
    if not existing:
        write("INSERT INTO config VALUES('model',?)", v.variant)
    if rows("SELECT id FROM students LIMIT 1") or os.getenv("SEED_DEMO", "1") != "1":
        return
    students = [
        ("Aarav Shah", "7B", "mr"),
        ("Diya Rao", "7B", "kn"),
        ("Anaya Patil", "4A", "hi"),
        ("Kabir Das", "10A", "bn"),
        ("Ira Menon", "5C", "ml"),
        ("Neel Singh", "9B", "pa"),
        ("Meera Iyer", "6A", "ta"),
    ]
    owners = [0, 1, 2, 3, 4, 5, 6, 2, 1, 0]
    wings = [1, 1, 0, 2, 0, 2, 1]
    items = []
    for i, profile in enumerate(p.catalog):
        owner = owners[i]
        obj = profile.copy()
        if i >= 4:
            obj.update(box=p.desk_boxes[i - 4])
        items.append(
            prepare(
                owner + 1,
                zones[wings[owner]],
                obj,
                [f"/samples/2{i}.jpg" if i < 4 else "/samples/desk.jpg"],
                True,
            )
        )
    with d.db() as c:
        for i, (name, grade, lang) in enumerate(students):
            c.execute(
                "INSERT INTO students VALUES(?,?,?,?,?,?,?,?,?,1)",
                (
                    i + 1,
                    name,
                    grade,
                    str(11 + i),
                    zones[wings[i]],
                    "Family of " + name,
                    "",
                    lang,
                    name[0],
                ),
            )
    save_items(items)
    for i, (q, z, status) in enumerate(
        [
            ("00", 5, "matched_hold"),
            ("01", 7, "unclaimed"),
            ("02", 4, "matched_hold"),
            ("03", 3, "unclaimed"),
            ("11", 2, "returned"),
            ("12", 0, "returned"),
            ("13", 5, "unclaimed"),
        ]
    ):
        scan(
            code("F"),
            f"/samples/{q}.jpg",
            zones[z],
            seed=(status, [240, 960, 2580, 4200, 9800, 25900, 81000][i]),
        )
    jobs.clear()
