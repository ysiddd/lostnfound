import time

from . import sarvam as ai
from . import vision as v
from .db import trace


def sample(title, category, colors, marks, facts, value, brand="", label="", box=None):
    return dict(
        title=title,
        category=category,
        colors=colors,
        marks=marks,
        facts=facts,
        value=value,
        brand=brand,
        label=label,
        box=box or [0, 0, 100, 100],
        material="",
        condition="used",
    )


bottle = [32, 1, 36, 98]
catalog = [
    sample(
        "Blue Milton bottle",
        "water bottle",
        "blue",
        "yellow star sticker",
        "green tape underneath|two dots inside cap",
        650,
        "Milton",
        "Aarav 7B",
        bottle,
    ),
    sample(
        "Blue Milton bottle",
        "water bottle",
        "blue",
        "red heart sticker",
        "red thread inside lid|D on the base",
        650,
        "Milton",
        "Diya 7B",
        bottle,
    ),
    sample(
        "Panda lunch box",
        "lunch box",
        "mint green",
        "panda, white clips",
        "pink spoon|flower under lid",
        420,
        box=[5, 18, 90, 65],
    ),
    sample(
        "Casio calculator",
        "calculator",
        "navy",
        "grey buttons",
        "M on the back|blue case",
        1250,
        "Casio",
        "Casio",
        [24, 2, 52, 96],
    ),
    sample(
        "Polka dot pouch",
        "pencil case",
        "red",
        "white dots",
        "silver eraser|green lining",
        230,
    ),
    sample(
        "Moon notebook",
        "notebook",
        "purple",
        "crescent moon",
        "page seven doodle|blue bookmark",
        180,
    ),
    sample(
        "Geometry box",
        "geometry box",
        "green",
        "compass",
        "brass sharpener|orange ruler",
        240,
    ),
    sample(
        "Pink flask", "water bottle", "pink", "loop", "yellow straw|three rings", 490
    ),
    sample(
        "School sweater",
        "sweater",
        "navy",
        "gold crest",
        "red stitching|button inside pocket",
        890,
    ),
    sample(
        "Orange tiffin",
        "lunch box",
        "orange",
        "white clips",
        "steel spoon|yellow divider",
        360,
    ),
]
queries = {
    "00": catalog[0],
    "10": catalog[1],
    "02": dict(catalog[2], box=[7, 21, 86, 69]),
    "11": dict(catalog[3], box=[7, 4, 87, 91]),
    "12": catalog[4],
    "01": sample("Yellow backpack", "backpack", "yellow", "black zip", "", 900),
    "03": sample("Round glasses", "eyeglasses", "black", "round frames", "", 600),
    "13": sample("Basketball", "basketball", "orange", "black stripes", "", 750),
}
desk_boxes = [
    [2, 15, 31, 25],
    [37, 2, 25, 45],
    [66, 16, 33, 26],
    [1, 61, 32, 30],
    [34, 49, 32, 50],
    [67, 52, 31, 37],
]


def normalize(p):
    b = p["object_bbox_pct"]
    if len(b) != 4 or min(b) < 0 or min(b[2:]) <= 0:
        raise ValueError()
    scale = 10 if max(b) > 101 else 0.01 if max(b) <= 1 else 1
    x, y, w, h = [z / scale for z in b]
    b = [
        max(0, x - 1),
        max(0, y - 1),
        min(100, x + w + 1) - max(0, x - 1),
        min(100, y + h + 1) - max(0, y - 1),
    ]
    if min(b[2:]) < 3:
        raise ValueError()
    brand = p["brand"]
    if brand.lower() in ("none", "unknown", "object_bbox_pct", "n/a"):
        brand = ""
    return dict(
        title=p["title"],
        category=p["category"],
        colors=", ".join(p["primary_colors"]),
        marks=", ".join(p["distinguishing_marks"]),
        facts="|".join(p["hidden_verification_facts"][:2]),
        value=max(0, int(p["estimated_value_inr"])),
        label=p["visible_text_ocr"],
        material=p["material"],
        condition=p["condition"],
        brand=brand,
        box=b,
    )


def analyze(path, batch=False, local=False):
    t = time.monotonic()
    if not local and ai.live():
        try:
            raw = ai.inspect(path, batch)
            profiles = [normalize(p) for p in raw["items"][: 8 if batch else 1]]
            if profiles:
                return profiles, "Gemma 4"
        except (ValueError, KeyError, TypeError):
            pass
    key = path.split("/")[-1].split(".")[0]
    if path.startswith("/samples/") and (key in queries or key == "desk" and batch):
        trace("Fixture metadata", "Manual annotations", t)
        return (
            [dict(p, box=b) for p, b in zip(catalog[4:], desk_boxes)]
            if batch
            else [queries[key].copy()]
        ), "Sample annotations"
    results = []
    for i in range(6 if batch else 1):
        box = [i % 3 * 100 / 3, i // 3 * 50, 100 / 3, 50] if batch else [0, 0, 100, 100]
        name = v.classify(v.crop(path, box) if batch else path)
        results.append(sample(name.capitalize(), name, "", "", "", 0, box=box))
    return results, "Local CLIP · adjust grid" if batch else "Local CLIP"
