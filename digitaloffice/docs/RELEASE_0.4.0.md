# Release 0.4.0 - My Files (file manager) and Save for Sheet, Writer and PDF

Also includes the Reports blank-page fix and the page-crash safety net from 10 Dec 2026.

## What users get
- **Save** in Sheet, Writer and PDF (button, File menu, or Ctrl+S). The first save asks for a name and a location:
  - **My Cloud** (signed-in users): stored on the server, opens on any device, last 10 versions kept.
  - **This browser**: no account needed, the file never leaves the device (spec 5.3 / 12.1 local-first).
  - Saving again updates the same file (new version); **Save a copy** creates a new file.
- **Download** menu in every editor: Sheet → Excel (.xlsx) or CSV; Writer → Word (.docx), PDF (print dialog) or HTML; PDF → PDF with all edits and annotations.
- **My Files** page (`/files`, or **Office → My Files** in the workspace, or the **My Files** link in every editor):
  - lists cloud and browser files together, with type, location, size and modified time
  - search, filter by type and location, pagination
  - Open, Download (each format), Rename, Delete, Copy to My Cloud / Copy to this browser, Version history (download any older version)
  - **Upload** .xlsx/.xls/.ods/.csv/.docx/.txt/.html/.pdf straight into My Files
  - cloud storage usage bar (default quota 500 MB per user, 25 MB per file)
- **Recent files** panel on the Dashboard (spec 5.2).
- Opening a saved file uses a shareable link: `/sheet?file=cloud:12`, `/writer?file=local:...`, `/pdf?file=cloud:7`.

## Backend
- `V5__cloud_documents.sql`: `do_document_blobs` (file contents), `do_documents.mime_type`, index. Uses the existing spec tables `do_documents` and `do_document_versions`.
- File contents are stored in PostgreSQL for the MVP, so **`scripts/backup.sh` already includes them**. `storage_key` is `db:<id>`, ready for an S3 implementation (`s3:<key>`) later (spec 12.2).
- API (`/api/documents`, signed-in user only; another user's file returns 404):

| Method | Path | Purpose |
|---|---|---|
| GET | `/documents` | List + usage/quota |
| POST | `/documents?title=&type=SHEET\|WRITER\|PDF` (raw body) | Create |
| GET | `/documents/{id}` | Metadata |
| GET / PUT | `/documents/{id}/content[?title=]` | Download / save new version |
| PATCH | `/documents/{id}` `{title}` | Rename |
| DELETE | `/documents/{id}` | Delete file and all versions |
| GET | `/documents/{id}/versions`, `/documents/{id}/versions/{n}/content` | Version history |

- Upload validation: PDFs must start with `%PDF-`; Sheet/Writer content must be a JSON object. File names are sanitised.
- Limits are set by environment variables: `DOCS_MAX_FILE_MB` (default 25) and `DOCS_QUOTA_MB` (default 500). NGINX body limit raised to 30 MB.

## Tests
`smoke_test.py` adds 14 checks: create, round-trip, versioning, old-version download, rename, PDF save, fake-PDF and bad-content rejection, listing and usage, another user cannot read or list the file, delete.

## Upgrade
```bash
./scripts/backup.sh
docker compose up -d --build              # rebuilds backend and frontend; Flyway applies V5
python scripts/smoke_test.py --base-url http://localhost:8181 --report docs/TEST_REPORT.md
```
