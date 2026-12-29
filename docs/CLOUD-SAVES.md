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

Admins see a **Admin Console** button in the in-game Cloud Saves panel and can open `https://<your-domain>/admin` directly.
