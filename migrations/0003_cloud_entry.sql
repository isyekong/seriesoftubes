-- Optional lobby summaries. Existing saves are checked on selection until their next sync.
ALTER TABLE cloud_slots ADD COLUMN entry_json TEXT;
