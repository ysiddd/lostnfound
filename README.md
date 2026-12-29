# CampusFind

**School lost & found for the Sarvam Year-End Hackathon · Open Initiative**

Two students own the same blue Milton bottle. A yellow star, a handwritten name and a clue in Hinglish help staff narrow it down. Before handing it over, they ask about a detail that the photo doesn't show.

[Watch the 62-second demo](https://github.com/ysiddd/lostnfound/raw/refs/heads/main/demo/CampusFind.mp4) · [Phone view](demo/phone.png) · [Architecture and thresholds](ARCHITECTURE.md) · [Render blueprint](render.yaml)

![CampusFind showing the eight-zone school map and the found photo shelf](demo/desk.png)

## Try it locally

Use Python 3.14 and Node 24+ or Docker Compose. First setup downloads about 150 MB of pretrained [CLIP files](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523). The repository contains fictional students and [generated sample photos](backend/samples/PROMPTS.md).

```sh
git clone https://github.com/ysiddd/lostnfound.git
cd lostnfound
cp .env.example .env
# Optional: set SARVAM_API_KEY in .env for live capabilities.
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python backend/download.py
npm --prefix frontend ci
npm --prefix frontend run build
uvicorn backend.main:app --host 127.0.0.1 --port 8030
```

Open [CampusFind](http://127.0.0.1:8030) or [interactive OpenAPI docs](http://127.0.0.1:8030/docs). For hot reload run the backend on port 8000 and `npm --prefix frontend run dev` in another shell.

**Docker alternative** — After cloning and configuring the environment, run `docker compose up --build`. Open [localhost:8000](http://127.0.0.1:8000). The named volume keeps SQLite, images and WAVs between restarts. One Uvicorn worker owns the index, job progress and in-memory key.

## Judge walkthrough

1. Select **Basketball Court** on the 3D map, then reset. Switch to the accessible 2D view. Press `/` or ⌘/Ctrl + K to jump to a student, item code, zone or view.
2. In **Scan Item**, choose **Star bottle**, enable handwriting OCR and say or type “neela Milton bottle pe peela star aur Aarav 7B likha hai”. Inspect the photos, scores and reasoning. For the fictional underside question use **green tape underneath**. Check a wrong answer first. Only the latest verified answer allows a return within 15 minutes.
3. Try **Heart bottle** for Diya. The sample answer for the cap is **red thread inside lid**. A hold lets staff prepare a parent message before collection. In **Messages → Parent Alerts**, select Hindi, preview and play the WAV. WhatsApp opens a draft. The staff member checks the recipient, attaches audio if needed and sends it.
4. **Backpack** has no registration. In **Report Lost** enter “मेरा पीला बैग खो गया है” and choose Hindi. Compare the suggested unclaimed photos. Staff must independently check proof and record a witness for an unregistered return.
5. In **Belongings**, import the CSV template or add a student. Try **Desk scan** and select a box to edit its crop or details. Confirm private clues before saving. Print the student's QR tags on A4. A tag opens the staff desk using the original host, so use a reachable HTTPS address for phone scans.
6. **Settings → AI call trace** shows the model, mode, timing, and fallback notes. Export the report without photos, transcripts or keys. Sample scans create new reports. Use a fresh data directory for another clean demo.

## Sarvam integration

All requests go through the official Python SDK in [backend/sarvam.py](backend/sarvam.py). Settings can test a key with a real structured request and enable, disable or clear it for the running process.

| Task | Model | API |
|---|---|---|
| Single item profile and desk boxes | `gemma4` | `POST /v2/chat/completions` with inline JPEG and strict schema |
| Label and handwriting | `sarvam-vision-v1` (default) | `POST /doc-ai/v1/job/parse`, then job status and JSON results |
| Voice clues and claim replies | `saaras:v4` | `POST /speech-to-text` with auto language and school keyterms |
| Clue parsing, reranking, question selection and grading | `sarvam-105b` | `POST /v2/chat/completions` |
| Lost search and pickup translation | `mayura:v1` | `POST /translate` in modern-colloquial mode |
| Voice alerts | `bulbul:v3`, speaker `kavya` | `POST /text-to-speech` with WAV output |

Parent options include Hindi, Marathi, Kannada, Tamil, Telugu, Bengali, Gujarati, Malayalam, Punjabi, Odia and English. English drafts skip translation. Use HTTPS or localhost for microphone access.

**Without a key**, CLIP runs locally on CPU. It suggests categories for uploads, ranks images and searches with English text. The sample photos have manual annotations. Other desk photos start with an editable 3 × 2 grid. Local claim checks compare normalized phrases, and local messages use labeled templates. Cloud OCR, speech and automatic translation require a working connection. Failed OCR gets a direct Gemma transcription attempt. The inspector records failures and local decisions separately.

## From photo to pickup

```mermaid
flowchart LR
  A[Photo and optional voice] --> B[Gemma 4 / Vision / Saaras]
  B --> C[Crop and CLIP image embedding]
  D[(SQLite registry and views)] --> E[NumPy cosine search]
  C --> E
  E --> F[Rank fusion with labels, marks and campus context]
  F --> G[Sarvam 105B review and evidence gates]
  G -->|weak or ambiguous| H[Unclaimed shelf]
  I[Lost report] --> J[Mayura and CLIP text search]
  J --> H
  G -->|likely owner| K[Pickup hold]
  K --> L[Mayura and Bulbul parent draft]
  K --> M[Private answer check]
  M -->|verified| N[Return receipt]
```

The store keeps normalized float32 vectors. Each registered object has up to three views. The shortlist uses reciprocal rank fusion across four signals. A score is an evidence heuristic. A high score alone never releases an item. Private answers are excluded from the shortlist sent to the model and the staff read API. Only the selected item's facts go to the question selector, and the grader receives one fact.

## Measured local evaluation

```sh
python -m pytest -q
python eval/benchmark.py
npm --prefix frontend run check
npm --prefix frontend run build
```

The local run passed **12 tests**. The benchmark used five separately generated found photos against ten registrations, including two very similar bottles, plus three unregistered controls. It runs in a temporary database with cloud calls disabled.

| Retrieval method | Top-1 | Top-3 |
|---|---:|---:|
| Raw CLIP ViT-B/32 INT8 | 5/5 (100%) | 5/5 (100%) |
| CLIP with manual crops, noisy typed clues and zone | 5/5 (100%) | 5/5 (100%) |

Only **3/5** registered queries cleared the hold threshold. The lunch box and pencil pouch stayed unclaimed. All **3/3** unregistered controls were rejected. The three English cross-modal queries each ranked the intended photo first. These tiny synthetic fixtures check functionality. They cannot establish real-school accuracy, generalization or any improvement over raw CLIP. Live cloud outputs can vary.

## Configuration and deployment

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | empty | Server-only key. Live calls use credits. |
| `STAFF_PASSWORD` | empty locally | HTTP Basic username `staff`. Required on Render. Use HTTPS. |
| `DATA_DIR` | `data/` | Persistent SQLite and media directory. In Docker use the mounted `/app/data`. |
| `SEED_DEMO` | `1` | Set `0` before first startup for a blank school. |
| `VISION_MODEL` | `clip-int8` | Or `clip-fp32`. Download or rebuild for that variant and use a separate data directory. |
| `ML_THREADS` | `3` | ONNX CPU threads. CUDA is selected first when an appropriate GPU runtime is installed. |
| `PORT` | `8000` | Container listener. |

The [Render Blueprint](https://render.com/docs/blueprint-spec) uses one Standard instance in Singapore and a 1 GB [persistent disk](https://render.com/docs/disks). This configuration incurs hosting charges. Create a Blueprint from this repository, enter a new staff password and a fresh Sarvam key as secrets, and confirm the cost before deploying. The health endpoint is `/health`. Keep access credentials private. No public deployment is bundled.

**Deployment scope** — This is a single-school, trusted-staff demo. Use fictional data for public judging. School records, private facts and photos persist on disk. Selected inputs go to Sarvam when enabled. Before using real children's data, add individual staff accounts, role-based access, retention and deletion controls, backups, consent procedures, and usage limits. The saved-value metric sums estimated registered prices for returned reports.
