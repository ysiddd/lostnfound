# CampusFind design decisions

One trusted staff workspace per school. FastAPI runs one process serving a React/TypeScript Vite build, REST and OpenAPI. SQLite WAL, originals, crops and generated WAVs share a persistent volume. Private notes stay server-side after enrollment. A staff password gates hosted installs. Only fictional data belongs in a shared demo. WhatsApp handoff requires a person to send.

## How decisions work

1. Bound, rotate and re-encode uploads. Gemma 4 extracts structured fields and percent boxes. Crop before embedding. Without cloud access use CLIP zero-shot categories and an editable desk grid. Sample photos carry explicit manual annotations. No simulated OCR. Optional Sarvam Vision v1 reads labels with a 15 s polling budget, falling back to Gemma transcription.
2. Use the pretrained OpenAI CLIP ViT-B/32 ONNX export, quantized by default, full precision optional. Target <500 ms per warm CPU view and <5 ms for the vector product on a few thousand items. Persist normalized float32 vectors. Rebuild a NumPy snapshot on registry change. Mix best view (60%) and normalized centroid (40%).
3. Fuse visual, transliterated fuzzy label, attribute and nearby-zone ranks by reciprocal rank fusion (k=60), at most ten finalists. Score = .58 visual + .20 label + .17 attributes + .05 context. Sarvam 105B parses clues and reviews evidence, contributing 20% of the blended score with veto power. Require visual ≥.70, score ≥.68, margin ≥.055, plus label ≥.65 or attributes ≥.55 or visual ≥.94. A close twin or weak evidence goes to Unclaimed. Scores are heuristics, not calibrated probabilities.
4. Ask private-detail questions. Grade one fact at a time with 105B, or conservative normalized exact comparison locally. Only a verified answer permits an atomic handover. A lost report searches unclaimed images using Mayura English translation + CLIP text similarity and structured overlap. Suggestions alone never authorize collection.
5. Saaras v4 handles recordings. Mayura v1 and Bulbul v3 (kavya) prepare parent drafts. Trace each call with sanitized errors. Target 2–8 s per cloud call, bound transport waits, expose actual stages by polling. Local mode displays limitations and uses explicit templates and OS speech when available. A missing model should prompt installation, never synthetic scores.

## Staff experience

A warm paper desk with pine ink and clay actions. A lazy orthographic Three.js campus connects eight real zones to a photo shelf. Project live count pins over geometry. Hover lifts buildings, selection focuses the camera and shelf. Respect reduced motion, stop drawing when idle, keep a keyboard-friendly SVG plan for low-power devices. Use plain forms and one drawer at a time.
