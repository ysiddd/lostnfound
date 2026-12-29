# Foundry · Lost & Found

A shared desk for schools, individual teachers, families, libraries, clubs and academies. Record where an item turned up **and** where it is stored, compare it with lost reports, and record who collected it. Start without a roster or API key. Optional Sarvam AI handles photo descriptions, handwriting, voice, match review and multilingual reminders.

[Setup screen](demo/setup.png) · [Phone preview](demo/phone.png) · [Architecture](ARCHITECTURE.md) · [Render blueprint](render.yaml)

![Teacher home with four daily tasks and a pickup list](demo/desk.png)

## Set up in under a minute

1. Enter your name and, if prompted, the shared staff password. Choose an existing workspace or create one.
2. For a new workspace, choose a type such as **Single classroom**, enter a name and select **Create workspace**. You can customize locations, people and AI later in Settings.
3. Choose **I found something**, enter an item name and optionally add a photo. Pick where you found it and where you put it. Review the details, save, then check for matches or choose **Done**.
4. For a missing item, choose **Someone lost something**. To prepare a QR label, choose **Register a belonging**.
5. When someone comes to collect an item, select **Return an item**, find it, verify ownership and confirm the collector. Copy or print the receipt. Sign out before leaving a shared device.

**Try Demo Workspace** opens fictional examples separately. Use the workspace dropdown to create or switch spaces. Settings lets you change terminology, badge colour, currency, language and overdue days. Reset deletes only the active workspace, including its files. Export a backup first.

## Run locally

Use Python 3.14 and Node 24+ or Docker Compose. No model downloads, external database or GPU are required.

```sh
git clone https://github.com/ysiddd/lostnfound.git
cd lostnfound
python3.14 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
uvicorn backend.main:app --host 127.0.0.1 --port 8030
```

Open [Foundry](http://127.0.0.1:8030) or [OpenAPI](http://127.0.0.1:8030/docs). For frontend development start Uvicorn on port 8000 and run `npm --prefix frontend run dev` separately.

**Docker** — Run `docker compose up --build` and open [localhost:8000](http://127.0.0.1:8000). The named volume preserves the database including photos and audio.

## Demo walkthrough

- In the demo, choose **Return an item** and open the blue bottle on hold. Check **green tape** as the fictional private answer. Enter the collector and verifier, return it, then print or copy the receipt. Reopening preserves the original handover in history.
- Open Lost Reports and review the suggested lunch box. Expand **Link a report or change status** and use **Put on Hold** on a find to link a registered belonging or an open report. Suggestions alone never release an item.
- Search for `LF-1042` with **/** or **Cmd/Ctrl + K**. Print selected tags from Belongings. A phone scanning a tag needs access to the host used when printing.
- Try **Belongings → Desk scan**. Adjust the six initial boxes, add or remove boxes and name each object. Connected workspaces can detect boxes automatically.
- In **Belongings → Add people**, paste names or use the CSV template with headers `name,group,contact,language`. Only name is required. Use short language codes such as `hi` or `mr`.
- Prepare a pickup note in Messages. Copy it into WhatsApp or SMS, attach the WAV separately and mark it sent after sending. Delivery is manual.

## Optional Sarvam AI

Connect in Settings by entering a key or leaving the input blank to use the server key. A real test request activates the connection for this workspace until disconnect or server restart. A configured environment key alone does not activate cloud calls. The collapsible log shows the capability, model, timing and errors. Live requests use credits and transmit relevant inputs to Sarvam.

| Capability | Model | Official SDK |
|---|---|---|
| Photo fields, questions, desk boxes | gemma4 | chat.completions_v2 with inline JPEG and JSON schema |
| Handwriting | sarvam-vision-v1 default | doc_ai.parse, get_status, get_results, then Gemma fallback if needed |
| Voice notes | saaras:v4 | speech_to_text.transcribe with workspace keyterms |
| Candidate review and answer checks | sarvam-105b | chat.completions_v2 |
| Translation | mayura:v1 | text.translate, modern-colloquial |
| Spoken notes | bulbul:v3 | text_to_speech.convert, kavya, WAV |

The language picker includes English, Hindi, Marathi, Kannada, Tamil, Telugu, Bengali, Gujarati, Malayalam, Punjabi and Odia. Use HTTPS or localhost for recording. In manual mode type your own notes and translations. Keyword matching, exact phrase checks, storage tracking, handovers, labels, CSV files and backups remain available. The browser still needs the app server.

## Deployment and data

| Variable | Use |
|---|---|
| SARVAM_API_KEY | Optional server key. Keep it in an ignored .env file or the host secret store. |
| STAFF_PASSWORD | Shared staff password on the welcome screen. Without it the local name prompt is for display and receipts only. Required on Render. Set before exposing any instance beyond localhost. |
| DATA_DIR | Defaults to `data/`. Docker uses `/app/data`. |
| PORT | Docker listener, default 8000. Set the native Uvicorn port on the command line. |

For Render, create a Blueprint from this repository, review the paid Starter service and disk in [render.yaml](render.yaml), and set secrets privately. For other Docker hosts mount persistent writable storage at `/app/data`, use HTTPS and one process, and check `/health`. The Docker service is configured for a non-root user. Verify disk permissions before accepting records.

**Scope** — Workspaces organize records for one trusted staff group. Everyone signed in can switch between them. Deploy separate instances for unrelated organizations. Staff can reveal private details and export backups. Protect files accordingly. JSON restore creates a separate workspace with new QR URLs. Reprint tags after restore. The previous school prototype's database is left untouched and is not imported automatically.

## Checks

```sh
python -m pytest -q
npm --prefix frontend run check
npm --prefix frontend run build
```

Nine backend tests cover workspace setup, customization, isolation, CSV import, keyword search, ambiguity, QR lookup, verification, returns, archive, reset, backup restore, media and SDK contracts. Browser checks used 1280 px and 390 px layouts. The generated demo records illustrate workflows and do not measure real-world matching accuracy.
