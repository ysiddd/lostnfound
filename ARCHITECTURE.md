# Foundry architecture

## Request path

The React client displays one step at a time. The production build is static on GitHub Pages. A Cloudflare Worker forwards API requests to one SQLite-backed Durable Object. The local Node server supplies the same SQL and transaction interface with node:sqlite. A single registry simplifies consistency at classroom scale. This instance has no horizontal partitioning.

## Access boundaries

Workspace creation generates a random code and an individual admin credential. Accounts store SHA-256 digests of high-entropy random keys. They never accept user-chosen passwords. Sign-in creates a random eight-hour bearer session in tab session storage. Scanning a label conveys the workspace and item code only. The public confirm endpoint returns the space name and readiness.

All operations check workspace and session on the server. The student profile is bound to a person ID. Student responses are constructed from an allowlist. Guests receive no inventory. Uploads are bound to the session identity and workspace. Student access to registered photos follows ownership. Private answers are removed from routine state responses. Admin reveal and backup are privileged operations. Backup files exclude sign-in keys and active sessions.

Only an admin can change status. Linking a match is a separate action. For a private challenge the admin checks an answer first. A successful check is valid for 15 minutes and bound to the target revision. Otherwise the admin must confirm they checked independent proof. Returns write a receipt and close a linked loss in a single transaction. The server takes the verifier from the signed-in account.

## Matching

1. The browser resizes photos and re-encodes JPEGs before upload. The teacher can photograph up to six sides. The model combines views into one editable description. For a desk scan, separate crop coordinates are reviewed before registration.
2. Text overlap, category, colour, brand, label, location and distinctive marks rank candidates across the workspace. An exact label code receives priority.
3. For visual review, the server sends up to two report images and a representative photo for each of up to three shortlisted candidates. It blends the model score with the text score at 76% and 24%. Description review and keyword scoring provide fallbacks. The leading match must reach 72% and lead by at least 12 percentage points to qualify as confident. Model ambiguity can veto the label.
4. Finds compare against the register and open standalone losses. Lost reports compare against open finds. Late additions can surface through refreshed text ranking. Staff review the reason and photos. The public response contains a reference and a score only.

## Operations and limits

Workspace data, original stored JPEGs, voice outputs and receipts live in SQLite. Uploads are limited to 950 KB per JPEG. Unattached uploads older than a day are pruned on a later upload in the same workspace. JSON backups support under 19 MB of stored media. Larger workspaces should plan a separate media backup. The last 100 AI call summaries per workspace retain the model, operation, elapsed time and outcome.

Public creation is enabled for demonstrations. Fixed-window limits cover workspace creation, login, uploads, reports and model calls. AI has a shared ceiling of 400 operations per UTC day and 90 per IP per hour. Document polling may use multiple provider requests per operation. Set provider spending limits and restrict onboarding before institutional rollout. There is no email recovery, malware scanning, automated data-retention policy or independent security audit.
