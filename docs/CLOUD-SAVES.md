# Cloud Saves & Account Setup (Cloudflare Workers + D1 + R2)

Phase 1 adds optional username/password authentication and full cloud saves (throttled auto-sync, manual sync, 3-way conflict resolution, and 5-snapshot rollback) powered by Cloudflare Workers, D1, and R2.

While D1/R2 bindings are not yet attached, the static game continues working offline as before and `/api/health` reports `{ "ok": true, "configured": false }`.

## 1. Create D1 Database & R2 Bucket

```bash
# 1) Create the D1 database (copy the returned database_id)
npx wrangler d1 create seriesoftubes-db

# 2) Create the R2 bucket for compressed save blobs
npx wrangler r2 bucket create seriesoftubes-saves
```

## 2. Bind `DB` and `SAVES_BUCKET` in `wrangler.jsonc`

Copy the `d1_databases` and `r2_buckets` sections from `wrangler.cloud.example.jsonc` into `wrangler.jsonc` and fill in your real `database_id`:

```jsonc
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "seriesoftubes-db",
      "database_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
      "migrations_dir": "migrations"
    }
  ],
  "r2_buckets": [
    {
      "binding": "SAVES_BUCKET",
      "bucket_name": "seriesoftubes-saves"
    }
  ]
```

## 3. Apply the Database Migration

```bash
# Remote production D1 database
npx wrangler d1 migrations apply seriesoftubes-db --remote

# (Optional) Local dev preview
npx wrangler d1 migrations apply seriesoftubes-db --local
```

## 4. Deploy

Push to your Cloudflare Workers Builds branch (or run `npm run build && npx wrangler deploy`).
Verify with:

```bash
curl https://<your-domain>/api/health
# Expected: {"ok":true,"configured":true}
```
