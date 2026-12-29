"""Small retrieval smoke benchmark. No network, no prior application database."""

import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def run():
    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(DATA_DIR=folder, SARVAM_API_KEY="", SEED_DEMO="1")
        from backend import db, match, profiles, service, vision

        service.bootstrap()
        ids = {
            i["profile"]["label"] or i["profile"]["title"]: i["code"]
            for i in service.registry()
        }
        # Each pair is an independently generated query and registration, never an
        # input repeated with augmentation. Clues are manual inputs, not OCR results.
        examples = [
            ("00", "Aarav 7B", "ground pe mila blue bottle pe yellow star Aarav 7B", 5),
            ("10", "Diya 7B", "neeli bottle red heart Diya 7B ke paas mili", 1),
            ("02", "Panda lunch box", "panda lunch box canteen me", 4),
            ("11", "Casio", "Casio calculator class mai mila", 2),
            ("12", "Polka dot pouch", "chhota red pencil case white dots", 0),
        ]
        top = [0, 0, 0, 0]
        accepted = 0
        for q, label, clue, z in examples:
            path = "/samples/" + q + ".jpg"
            raw = vision.index.search(vision.image(path))
            keys = sorted(raw, key=raw.get, reverse=True)
            raw_rank = keys.index(ids[label]) + 1
            # Manual percent crop only. Blank text fields force the matcher to
            # use the supplied noisy free text and CLIP rather than seed annotations.
            emb = vision.image(vision.crop(path, profiles.queries[q]["box"]))
            result, ok = match.score({"label": ""}, emb, db.zones[z], clue, local=True)
            rank = next(
                (i for i, r in enumerate(result, 1) if r["item"] == ids[label]), 99
            )
            print(
                f"{q} {label:20} image rank {raw_rank}  hybrid rank {rank}  hold={ok}"
            )
            accepted += int(ok)
            for i, r in enumerate([raw_rank, rank]):
                top[2 * i] += int(r == 1)
                top[2 * i + 1] += int(r <= 3)
        for i, name in enumerate(["Raw CLIP", "Hybrid"]):
            print(
                name,
                *(
                    f"Top-{k} {top[2 * i + j]}/{len(examples)} ({top[2 * i + j] / len(examples):.0%})"
                    for j, k in enumerate([1, 3])
                ),
            )
        print("Holds:", accepted, "of", len(examples))
        negatives = ["01", "03", "13"]
        rejected = 0
        for q in negatives:
            path = "/samples/" + q + ".jpg"
            _, ok = match.score(
                {"label": ""}, vision.image(path), db.zones[3], local=True
            )
            rejected += int(not ok)
        print("Unregistered rejections:", rejected, "of", len(negatives))
        for word in ["yellow backpack", "black round glasses", "orange basketball"]:
            matches = match.search(word, db.zones[3])[1]
            print(
                word,
                db.rows(
                    "SELECT photo FROM found_reports WHERE code=?", matches[0]["code"]
                )[0]["photo"]
                if matches
                else "none",
            )


if __name__ == "__main__":
    run()
