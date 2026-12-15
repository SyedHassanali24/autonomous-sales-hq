# Phase 5 — Manual CSV lead intake

## Scope
- Owner/admin initiated CSV import only; no unattended discovery adapter is enabled.
- Files are limited to 64 KB and 15 business rows.
- Required columns: `name` and `industry`.
- Optional columns: `city`, `website_url`, `country_code`, `business_email`, `business_phone`, `source_url`.
- Quoted commas, escaped quotes, UTF-8 BOM and CRLF input are supported.
- Existing businesses and duplicates within the same batch are skipped.
- Each batch, business record and audit event retain import provenance.
- The import records and its audit event are committed together in one D1 batch.
- Imported contact permission remains unknown; records are not eligible for outbound contact merely because a public email or phone is present.
- No email, WhatsApp, phone call, AI discovery or customer message is triggered by import.

## Verification state
- Manual CSV implementation is on `main`; CI passed TypeScript checks, unit tests and the Cloudflare production build on commit `2fe915d7bf8bd1bf23c650ebb17ad03ffd79ea69`.
- D1 migration `0007_manual_csv_import_provenance` was applied and verified on 2026-12-15. Its recorded checksum matches the migration blob in GitHub.
- The D1 `lead_import_batches` table and `businesses.import_batch_id` column are present.
- Agent and outbound global pauses remain enabled; no agents are enabled and no lead import batches have been created.
- The Worker is not considered live until the separate Cloudflare deployment and Access gates are completed.
