# Phase 5 — Manual CSV lead intake

## Scope
- Owner/admin initiated CSV import only; no unattended discovery adapter is enabled.
- Files are limited to 64 KB and 15 business rows.
- Required columns: `name` and `industry`.
- Optional columns: `city`, `website_url`, `country_code`, `business_email`, `business_phone`, `source_url`.
- Quoted commas, escaped quotes, UTF-8 BOM and CRLF input are supported.
- Existing businesses and duplicates within the same batch are skipped.
- Each batch and business record retain import provenance.
- Imported contact permission remains unknown; records are not eligible for outbound contact merely because a public email or phone is present.
- No email, WhatsApp, phone call, AI discovery or customer message is triggered by import.

## Verification state
Implementation source is prepared in this change. D1 migration `0007_manual_csv_import_provenance` must only be applied after the matching `main` commit passes CI. The Worker is not considered live until the separate Cloudflare deployment and Access gates are completed.
