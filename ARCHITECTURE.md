# Foundry architecture

FastAPI serves the Vite React build and JSON API. A workspace ID in the URL scopes each request, including file access, print tags and exports. SQLite WAL stores workspace configuration, records and binary media in workspaces.sqlite. Staff share one access boundary. The welcome form starts an eight-hour session using an opaque HttpOnly cookie and a server-side name. Sessions expire on restart or sign-out. When STAFF_PASSWORD is set, protected API routes require a valid session. Without it, local API access stays open and the name only personalizes the interface and receipts. Render requires the shared password. Workspace selection is organizational separation, not per-user authorization.

## Intake and retrieval

- Photos are optional. Pillow bounds, rotates and resizes images. Desk crops are percentages of the source. Users can edit every box before saving.
- SQLite search restricts records to a workspace and public fields. The UI filters the current snapshot by status, location, category and local dates. Lost reports compare against open finds. Found reports compare against the registry.
- Local scoring uses token overlap (45%), exact category (13%), colour (11%), brand (8%), location (8%), label (28%), tags (14%), name in label (25%) and up to 5% for recency. An exact ID can override the text score. Cap scores at one and keep up to six candidates. These heuristic scores are not probabilities.
- With an active key, Sarvam 105B can review the shortlist on found-item save. Its score contributes 25% for the selected candidate and it may veto confidence. Require at least 0.68 and a lead of 0.10 for a likely match. A registry change invalidates saved rankings so the next read compares against the updated list locally.
- Staff can manually link a record or check proof without registration. If the linked record has a private answer, a successful check is required within the last 15 minutes. A return transaction records collector, verifier, timestamp and note. Reopening keeps the handover event.

## Operations

The server stores active Sarvam credentials only in process memory. Backups contain the workspace configuration, records, private details and media, excluding keys. Rotate credentials outside the app. Use separate deployments for mutually untrusted operators. The design targets modest rosters and uploads. Large backup imports are subject to the 100 MB HTTP request limit.
