# Foundry · Lost & Found

[Open Foundry](https://ysidd.xyz/foundry/) · [Welcome](demo/setup.png) · [Phone preview](demo/phone.png) · [How matching works](ARCHITECTURE.md)

A teacher can photograph a belonging, record its owner and print a label. Later, even a visitor with only the workspace link can report a find. Foundry compares the clues, keeps owners private and leaves the final handover with a teacher.

![Fictional classroom with a bottle awaiting pickup](demo/desk.png)

## Try it in a minute

1. Choose **Try a sample class**. It creates an isolated classroom with fictional students, a bottle and a backpack. Save your private sign-in details and open the workspace.
2. Open the **Blue bottle** waiting for pickup. Compare the photo with the suggested match and select **Hold for Alex**.
3. Select **Return this item**. The fictional answer is **green tape**. Check it, confirm the collector and copy or print the receipt.
4. To test student access, open **Belongings & people → People → Alex → Issue student key**. Use the workspace link in a separate browser profile or sign out first. Choose **Student / user** and paste Alex’s key.
5. Open the same workspace link as **Guest** to try a photo report. You can use the [sample bottle](frontend/public/00.jpg). Give the physical item to the teacher. The teacher can refresh Home to review the new find.

The sample is persistent. Use **Menu → Settings → Data & backups → Delete this workspace** when finished. Deletion is permanent.

## Set up your own register

Select **Create a workspace as admin**. Choose a preset, name the workspace and enter the administrator’s name. **Save the generated admin key before leaving the setup screen.** There is no email recovery. The code and QR link identify a workspace and can be shared. The private key grants access and must be kept separate.

| Who | What they can do |
| --- | --- |
| Admin | Add people individually or import a roster, issue and replace student keys, register or edit items, compare evidence, manage reminders, return items, print labels and manage data |
| Student or member | See only their own registered collection and lost reports, report a loss, submit a find |
| Guest | Upload a found item and receive a reference and similarity estimate without seeing student records |

Only the administrator registers belongings, including those submitted by students. Reporting opens after the first belonging is saved. Reissuing a student key invalidates the previous key and sessions. Sessions expire after eight hours. Sign out on shared devices.

- **Roster** accepts pasted names or CSV with headers `name,group,contact,language`. Only the name is required. Open a student to issue their private key and see their belongings.
- **Register a belonging** asks for the owner and one to six photos. Review the suggested name, category, colour, brand, tags, marks and label. Add notes or a private ownership question. A unique printable QR code is created automatically. **Desk scan** can crop several items from one overhead image for the same owner.
- **Finds** can be held for a likely owner, linked manually or registered by the admin as a new belonging. A suggestion never transfers ownership. Record where the item was found and where it is stored separately.
- **Messages** prepares reminders with optional translation and audio. Copy the text or download the WAV and send it in your own messaging app. Mark it sent afterwards.
- **Settings** manages terminology, places, bins, overdue days, AI, exports and backups. A JSON backup includes private answers and photos. Restore into a new empty workspace, reissue student keys and reprint labels.

## Run locally

Use Node.js 24 or newer. Run from the project root.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
node --env-file-if-exists=.env backend/server.mjs
```

Open [localhost:8030](http://127.0.0.1:8030/). Local storage is separate from the public demo. To develop with Vite, start the server with `PORT=8000` and run `npm --prefix frontend run dev` in another terminal. The optional Docker Compose configuration exposes port 8000 with a persistent volume.

| Variable | Use |
| --- | --- |
| SARVAM_API_KEY | Optional server secret. Leave empty for manual mode. Never put it in the frontend. |
| DATA_DIR | Local SQLite directory, default `data` |
| PORT and HOST | Local defaults are 8030 and 127.0.0.1 |
| VITE_API_URL | Public API origin baked into the web build. Leave empty for a same-origin server. |

The previous shared desk database is untouched. Run `node backend/legacy.mjs` once to convert local `workspaces.sqlite` records into individual v2 backups in `data/converted`. Existing files are never overwritten. Workspaces missing required item photos are skipped. Review owner assignment, especially duplicate names and **Review owner** placeholders, before issuing keys.

## AI and privacy

With a server key, a new workspace uses Sarvam by default. Disconnect in Settings for manual input and local keyword matching. The browser still needs the app server. Photos and relevant clues, audio, answers and drafts may be processed by Sarvam. Use fictional examples for demonstrations. Keep faces, unrelated documents and sensitive personal information out of uploads. For a school rollout, use an approved private deployment and review consent, access and retention requirements first.

| Feature | Model |
| --- | --- |
| Multi-angle item description, desk boxes and visual comparison | gemma4 |
| Label and handwriting reading | sarvam-vision-v1 with gemma4 fallback |
| Transcription | saaras:v4 |
| Description comparison and answer checks | sarvam-105b |
| Reminder translation | mayura:v1 |
| Spoken reminders | bulbul:v3 |

Similarity is a ranking estimate. It is not a calibrated probability of ownership. Identical products and incomplete evidence need human review. Check the AI call log in Settings for failures and fallback behaviour.

## Tests

```sh
node --test tests/api.mjs
npm --prefix frontend run check
npm --prefix frontend run build
```

Browser checks use Python Playwright and an installed Chrome browser. In a disposable directory for data, run the following from the repository root in one terminal.

```sh
DATA_DIR=$(mktemp -d) PORT=8045 SARVAM_API_KEY='' node backend/server.mjs
```

In a second terminal run the following commands.

```sh
python3 -m pip install playwright
python3 tests/browser.py
python3 tests/sample.py
```

The tests create and delete their own fictional workspaces. For an authorized deployed test with live AI, set `SITE` to the app URL with a trailing slash and `LIVE=1` for `tests/browser.py`. Live tests consume credits.

## Deployment

The published frontend lives in the `foundry/` directory of the existing GitHub Pages site. The backend runs separately on [Cloudflare Workers](https://foundry-lostnfound.crickillion.workers.dev/health). The two builds use the same API implementation as the local server. For another site, change the allowed origin in `backend/api.mjs` and choose your own Worker name.

```sh
npx wrangler deploy --config wrangler.jsonc
npx wrangler secret put SARVAM_API_KEY --config wrangler.jsonc
VITE_API_URL=https://foundry-lostnfound.crickillion.workers.dev npm --prefix frontend run build -- --base=/foundry/
```

Publish the contents of `frontend/dist` under `foundry/`. The Pages repository is separate from this source repository. [Render](render.yaml) remains an alternative single-service configuration with a paid persistent disk.
