# Cloud Saves, Security & Admin Console Setup (Cloudflare Workers + D1 + R2)

Phase 1 + 1.1 adds optional username/email/password authentication (with client-side SHA-256 Proof-of-Work anti-bot verification), full cloud saves (throttled auto-sync, manual sync, 3-way conflict resolution, 5-snapshot rollback, 8 MB per-file / 64 MB per-user quota, comprehensive D1 rate limits), and an Admin Console at `/admin`.

While D1/R2 bindings are not yet attached, the static game continues working offline as before and `/api/health` reports `{ "ok": true, "configured": false }`.

## 1. Create D1 Database & R2 Bucket

```bash
npx wrangler d1 create seriesoftubes-db
npx wrangler r2 bucket create seriesoftubes-saves
```

## 2. Bind `DB` and `SAVES_BUCKET` in `wrangler.jsonc`

Copy `d1_databases`, `r2_buckets`, and `triggers` from `wrangler.cloud.example.jsonc` into `wrangler.jsonc` and fill in your real `database_id`.

## 3. Apply Database Migrations

```bash
npx wrangler d1 migrations apply seriesoftubes-db --remote
```

## 4. Designate an Admin Account

Register your account on the site, then promote it in D1 (or set `ADMIN_USERS` as a Worker environment variable):

```bash
npx wrangler d1 execute seriesoftubes-db --remote --command "UPDATE users SET role = 'admin' WHERE username = 'your_username';"
```

Admins see an **Admin Console** button in the in-game Cloud Saves panel and can open `https://<your-domain>/admin` directly.

## 5. Check the account and save flows

Deploy the game and Worker from the same revision. Profile edits use the existing
`users.display_name` column. No extra database migration is needed for this change.

- Open **Account & cloud** to edit your display name. This updates your profile through
  `POST /api/auth/profile` and leaves the login name, email and network names unchanged.
- A new game created while signed in belongs to that account. An existing guest save stays on
  the device until you select it and confirm the upload. Importing a save from a different
  account creates a separate copy. Bulk sync skips unlinked and paused saves.
- If two devices changed a network, **Keep both** uploads a copy of the local progress to a
  new slot before restoring the original cloud version locally. If the upload fails, resolve
  the quota or connectivity issue and retry. The original cloud slot is unchanged.
- Deleting a cloud copy pauses sync for that network. A stale update referring to a deleted
  revision receives HTTP 409 with `slot_deleted`. Use the save details to re-enable syncing.
- A downloaded multiplayer save starts offline. Open the lobby to choose a server and confirm
  which network to make public. Canceling the login dialog discards the pending request.

Run the focused regression checks with
`node --test tests/cloud-*.test.js tests/title-cloud.test.js tests/multiplayer-onboarding.test.js tests/fed-do-relay.test.js`.
The tests use local doubles for the storage services and relay.
