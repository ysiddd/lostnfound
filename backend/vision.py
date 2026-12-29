import os
import time
from functools import lru_cache
from threading import RLock

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps
from tokenizers import Tokenizer

from .db import MEDIA, SAMPLES, code, rows, trace
from .download import folder, suffix, variant

Image.MAX_IMAGE_PIXELS = 24000000


def photo(path):
    if path.startswith("/samples/") and path[9:] in {
        p.name for p in SAMPLES.glob("*.jpg")
    }:
        return SAMPLES / path[9:]
    if (
        path.startswith("/media/")
        and path[7:] == os.path.basename(path)
        and path.endswith(".jpg")
        and (MEDIA / path[7:]).is_file()
    ):
        return MEDIA / path[7:]
    raise ValueError("Photo unavailable. Upload a JPEG, PNG or WebP again.")


def save(im):
    name = code("photo") + ".jpg"
    im = ImageOps.exif_transpose(im).convert("RGB")
    im.thumbnail((1800, 1800))
    im.save(MEDIA / name, quality=92)
    return "/media/" + name


def crop(path, box):
    with Image.open(photo(path)) as im:
        x, y, w, h = box
        if (x, y, w, h) == (0, 0, 100, 100):
            return path
        if min(x, y) < 0 or min(w, h) < 2 or max(x + w, y + h) > 101:
            raise ValueError("Adjust the crop to fit the photo.")
        return save(
            im.crop(
                (
                    round(im.width * x / 100),
                    round(im.height * y / 100),
                    round(im.width * min(100, x + w) / 100),
                    round(im.height * min(100, y + h) / 100),
                )
            )
        )


def unit(x):
    return x / max(float(np.linalg.norm(x)), 1e-9)


def vec(b):
    return np.frombuffer(b, dtype="float32")


@lru_cache
def session(kind):
    opt = ort.SessionOptions()
    opt.intra_op_num_threads = int(os.getenv("ML_THREADS", "3"))
    return ort.InferenceSession(
        str(folder / f"{kind}_model{suffix}.onnx"),
        opt,
        providers=[
            p
            for p in ["CUDAExecutionProvider", "CPUExecutionProvider"]
            if p in ort.get_available_providers()
        ],
    )


@lru_cache
def tokenizer():
    t = Tokenizer.from_file(str(folder / "tokenizer.json"))
    return t.compile()


def text(s):
    ids = tokenizer().encode(s.lower()).ids
    ids = ids[:76] + ids[-1:] if len(ids) > 77 else ids
    return unit(
        session("text").run(None, {"input_ids": np.array([ids], dtype=np.int64)})[0][0]
    )


def image(path):
    with Image.open(photo(path)) as im:
        rgb = ImageOps.pad(
            im.convert("RGB"),
            (224, 224),
            method=Image.Resampling.BICUBIC,
            color=(129, 120, 110),
        )
        a = (np.asarray(rgb) / 255 - [0.48145466, 0.4578275, 0.40821073]) / [
            0.26862954,
            0.26130258,
            0.27577711,
        ]
    return unit(
        session("vision").run(
            None, {"pixel_values": a.transpose(2, 0, 1)[None].astype("float32")}
        )[0][0]
    )


categories = [
    "water bottle",
    "backpack",
    "lunch box",
    "notebook",
    "calculator",
    "pencil case",
    "sweater",
    "basketball",
    "eyeglasses",
    "ID card",
    "geometry box",
    "umbrella",
    "watch",
    "keys",
    "shoes",
    "book",
    "blazer",
    "headphones",
]


@lru_cache
def prototypes():
    return np.stack([text("a photo of a " + x) for x in categories])


def classify(path):
    start = time.monotonic()
    v = image(path)
    name = categories[int((prototypes() @ v).argmax())]
    trace("Category", variant, start, "Zero-shot suggestion")
    return name


class Index:
    def __init__(self):
        self.lock = RLock()
        self.version = None

    def search(self, v):
        with self.lock:
            version = rows("SELECT count(*) n,max(id) id FROM item_views")[0]
            if self.version != version:
                data = {}
                for r in rows("SELECT item,embedding FROM item_views ORDER BY id"):
                    data.setdefault(r["item"], []).append(vec(r["embedding"]))
                if not data:
                    return {}
                self.ids = list(data)
                self.views = np.vstack(list(data.values()))
                self.centers = np.stack(
                    [unit(np.mean(x, axis=0)) for x in data.values()]
                )
                self.starts = np.cumsum([0] + [len(x) for x in data.values()][:-1])
                self.version = version
            best = np.maximum.reduceat(self.views @ v, self.starts)
            return dict(zip(self.ids, (0.6 * best + 0.4 * (self.centers @ v)).tolist()))


index = Index()
