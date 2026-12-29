"""Fetch immutable CLIP export into the local model cache."""

import os
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

folder = Path(__file__).resolve().parents[1] / "models"
load_dotenv(folder.parent / ".env")
revision = "6b7c523703ae26e39be4b03774966f8571c7f523"
variant = os.getenv("VISION_MODEL", "clip-int8")
if variant not in ("clip-int8", "clip-fp32"):
    raise ValueError("Choose clip-int8 or clip-fp32")
suffix = "_quantized" if variant == "clip-int8" else ""
if __name__ == "__main__":
    folder.mkdir(exist_ok=True)
    for f in [
        "tokenizer.json",
        f"onnx/text_model{suffix}.onnx",
        f"onnx/vision_model{suffix}.onnx",
    ]:
        path = folder / Path(f).name
        if not path.exists():
            print("Fetching", f, flush=True)
            tmp = path.with_suffix(".part")
            urllib.request.urlretrieve(
                f"https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/{revision}/{f}",
                tmp,
            )
            tmp.replace(path)
