-- V5: cloud document storage (My Files).
-- File contents are stored in PostgreSQL (do_document_blobs) for the MVP, so they are included in
-- scripts/backup.sh automatically. storage_key = 'db:<blob id>'; an S3 implementation can later use 's3:<key>'.
CREATE TABLE do_document_blobs (
    id          BIGSERIAL PRIMARY KEY,
    content     BYTEA       NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE do_documents ADD COLUMN mime_type VARCHAR(100);

CREATE INDEX ix_documents_owner_active ON do_documents (owner_user_id, updated_at DESC) WHERE deleted_at IS NULL;
