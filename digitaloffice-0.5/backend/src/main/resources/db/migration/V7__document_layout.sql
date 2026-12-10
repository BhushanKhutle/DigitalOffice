-- V7: invoice / quotation layout settings per business.
-- logo_data_url: small PNG/JPG/WebP logo as a data URL (validated, max 300 KB).
-- document_settings: JSON object with layout options (logo position, alignment, colours, header/footer text...).
ALTER TABLE do_businesses ADD COLUMN logo_data_url TEXT;
ALTER TABLE do_businesses ADD COLUMN document_settings TEXT;
