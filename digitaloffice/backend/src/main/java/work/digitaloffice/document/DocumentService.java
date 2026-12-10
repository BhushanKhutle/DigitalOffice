package work.digitaloffice.document;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import work.digitaloffice.common.ApiException;
import work.digitaloffice.security.CurrentUser;

/**
 * Personal cloud documents ("My Files"). Each document belongs to one user. Every save creates a new
 * version; the last {@value #KEEP_VERSIONS} versions are kept.
 *
 * Content format per type:
 *   SHEET  - Univer workbook snapshot (JSON)   -> exported to XLSX/CSV in the browser
 *   WRITER - {"json": tiptap doc, "margin": ..} -> exported to DOCX/HTML in the browser
 *   PDF    - the PDF file itself
 */
@Service
public class DocumentService {

    public record DocMeta(Long id, String title, String docType, long sizeBytes, int version,
                          OffsetDateTime createdAt, OffsetDateTime updatedAt) {}

    public record DocList(List<DocMeta> files, long usedBytes, long quotaBytes, long maxFileBytes) {}

    public record DocContent(DocMeta meta, String mimeType, byte[] content) {}

    public record VersionMeta(int version, long sizeBytes, OffsetDateTime createdAt) {}

    private static final Set<String> TYPES = Set.of("SHEET", "WRITER", "PDF");
    private static final int KEEP_VERSIONS = 10;
    private static final String META_COLS = "id, title, doc_type, size_bytes, current_version, created_at, updated_at";
    private static final RowMapper<DocMeta> META = (rs, i) -> new DocMeta(
            rs.getLong("id"), rs.getString("title"), rs.getString("doc_type"), rs.getLong("size_bytes"),
            rs.getInt("current_version"), rs.getObject("created_at", OffsetDateTime.class),
            rs.getObject("updated_at", OffsetDateTime.class));

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final long maxFileBytes;
    private final long quotaBytes;

    public DocumentService(JdbcTemplate jdbc, ObjectMapper mapper,
                           @Value("${app.documents.max-file-mb:25}") long maxFileMb,
                           @Value("${app.documents.quota-mb:500}") long quotaMb) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.maxFileBytes = maxFileMb * 1024 * 1024;
        this.quotaBytes = quotaMb * 1024 * 1024;
    }

    @Transactional(readOnly = true)
    public DocList list() {
        Long uid = CurrentUser.id();
        List<DocMeta> files = jdbc.query("SELECT " + META_COLS + " FROM do_documents "
                + "WHERE owner_user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC", META, uid);
        return new DocList(files, usedBytes(uid), quotaBytes, maxFileBytes);
    }

    @Transactional(readOnly = true)
    public DocMeta get(Long id) {
        return meta(id, CurrentUser.id());
    }

    @Transactional
    public DocMeta create(String rawTitle, String rawType, byte[] content) {
        Long uid = CurrentUser.id();
        String type = checkType(rawType);
        validate(type, content);
        checkQuota(uid, content.length, 0);
        String key = storeBlob(content);
        Long id = jdbc.queryForObject("""
                INSERT INTO do_documents (owner_user_id, title, doc_type, storage_key, size_bytes, current_version, mime_type)
                VALUES (?, ?, ?, ?, ?, 1, ?) RETURNING id
                """, Long.class, uid, cleanTitle(rawTitle), type, key, content.length, mime(type));
        jdbc.update("INSERT INTO do_document_versions (document_id, version_no, storage_key, size_bytes, created_by) "
                + "VALUES (?, 1, ?, ?, ?)", id, key, content.length, uid);
        return meta(id, uid);
    }

    @Transactional
    public DocMeta update(Long id, String rawTitle, byte[] content) {
        Long uid = CurrentUser.id();
        DocMeta m = meta(id, uid);
        validate(m.docType(), content);
        checkQuota(uid, content.length, m.sizeBytes());
        String key = storeBlob(content);
        int next = m.version() + 1;
        String title = rawTitle == null || rawTitle.isBlank() ? m.title() : cleanTitle(rawTitle);
        jdbc.update("UPDATE do_documents SET title = ?, storage_key = ?, size_bytes = ?, current_version = ?, "
                + "updated_at = now() WHERE id = ?", title, key, content.length, next, id);
        jdbc.update("INSERT INTO do_document_versions (document_id, version_no, storage_key, size_bytes, created_by) "
                + "VALUES (?, ?, ?, ?, ?)", id, next, key, content.length, uid);
        prune(id);
        return meta(id, uid);
    }

    @Transactional(readOnly = true)
    public DocContent content(Long id) {
        DocMeta m = meta(id, CurrentUser.id());
        var row = jdbc.queryForMap("SELECT storage_key, mime_type FROM do_documents WHERE id = ?", id);
        String mime = row.get("mime_type") != null ? (String) row.get("mime_type") : mime(m.docType());
        return new DocContent(m, mime, readBlob((String) row.get("storage_key")));
    }

    @Transactional
    public DocMeta rename(Long id, String title) {
        Long uid = CurrentUser.id();
        meta(id, uid);
        jdbc.update("UPDATE do_documents SET title = ? WHERE id = ?", cleanTitle(title), id);
        return meta(id, uid);
    }

    @Transactional
    public void delete(Long id) {
        meta(id, CurrentUser.id());
        Set<String> keys = new LinkedHashSet<>(jdbc.queryForList(
                "SELECT storage_key FROM do_document_versions WHERE document_id = ?", String.class, id));
        keys.add(jdbc.queryForObject("SELECT storage_key FROM do_documents WHERE id = ?", String.class, id));
        jdbc.update("DELETE FROM do_documents WHERE id = ?", id); // versions cascade
        keys.forEach(this::deleteBlob);
    }

    @Transactional(readOnly = true)
    public List<VersionMeta> versions(Long id) {
        meta(id, CurrentUser.id());
        return jdbc.query("SELECT version_no, size_bytes, created_at FROM do_document_versions "
                        + "WHERE document_id = ? ORDER BY version_no DESC",
                (rs, i) -> new VersionMeta(rs.getInt(1), rs.getLong(2), rs.getObject(3, OffsetDateTime.class)), id);
    }

    @Transactional(readOnly = true)
    public DocContent versionContent(Long id, int version) {
        DocMeta m = meta(id, CurrentUser.id());
        List<String> keys = jdbc.queryForList("SELECT storage_key FROM do_document_versions "
                + "WHERE document_id = ? AND version_no = ?", String.class, id, version);
        if (keys.isEmpty()) throw ApiException.notFound("Version");
        return new DocContent(m, mime(m.docType()), readBlob(keys.get(0)));
    }

    // ---------------- helpers ----------------

    private DocMeta meta(Long id, Long uid) {
        List<DocMeta> list = jdbc.query("SELECT " + META_COLS + " FROM do_documents "
                + "WHERE id = ? AND owner_user_id = ? AND deleted_at IS NULL", META, id, uid);
        if (list.isEmpty()) throw ApiException.notFound("File"); // also hides other users' files
        return list.get(0);
    }

    private long usedBytes(Long uid) {
        Long used = jdbc.queryForObject("SELECT COALESCE(SUM(size_bytes), 0) FROM do_documents "
                + "WHERE owner_user_id = ? AND deleted_at IS NULL", Long.class, uid);
        return used == null ? 0 : used;
    }

    private void checkQuota(Long uid, long newSize, long replacedSize) {
        if (newSize > maxFileBytes) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE,
                    "File is larger than the " + maxFileBytes / (1024 * 1024) + " MB limit");
        }
        if (usedBytes(uid) - replacedSize + newSize > quotaBytes) {
            throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE,
                    "Cloud storage is full (" + quotaBytes / (1024 * 1024) + " MB). Delete some files or save to this browser.");
        }
    }

    private void prune(Long id) {
        List<String> old = jdbc.queryForList("SELECT storage_key FROM do_document_versions WHERE document_id = ? "
                + "ORDER BY version_no DESC OFFSET ?", String.class, id, KEEP_VERSIONS);
        if (old.isEmpty()) return;
        jdbc.update("DELETE FROM do_document_versions WHERE document_id = ? AND version_no NOT IN ("
                + "SELECT version_no FROM do_document_versions WHERE document_id = ? ORDER BY version_no DESC LIMIT ?)",
                id, id, KEEP_VERSIONS);
        old.forEach(this::deleteBlob);
    }

    private String storeBlob(byte[] content) {
        Long blobId = jdbc.queryForObject("INSERT INTO do_document_blobs (content) VALUES (?) RETURNING id",
                Long.class, new Object[]{content});
        return "db:" + blobId;
    }

    private byte[] readBlob(String key) {
        if (key == null || !key.startsWith("db:")) throw new IllegalStateException("Unsupported storage key: " + key);
        return jdbc.queryForObject("SELECT content FROM do_document_blobs WHERE id = ?", byte[].class,
                Long.parseLong(key.substring(3)));
    }

    private void deleteBlob(String key) {
        if (key != null && key.startsWith("db:")) {
            jdbc.update("DELETE FROM do_document_blobs WHERE id = ?", Long.parseLong(key.substring(3)));
        }
    }

    /** Upload validation: only well-formed content of the declared type is accepted. */
    private void validate(String type, byte[] content) {
        if (content == null || content.length == 0) throw ApiException.badRequest("File is empty");
        if ("PDF".equals(type)) {
            String head = new String(content, 0, Math.min(5, content.length), StandardCharsets.US_ASCII);
            if (!head.equals("%PDF-")) throw ApiException.badRequest("Not a valid PDF file");
            return;
        }
        try {
            JsonNode node = mapper.readTree(content);
            if (node == null || !node.isObject()) throw ApiException.badRequest("Invalid document content");
        } catch (IOException e) {
            throw ApiException.badRequest("Invalid document content");
        }
    }

    private static String checkType(String raw) {
        String t = raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
        if (!TYPES.contains(t)) throw ApiException.badRequest("type must be SHEET, WRITER or PDF");
        return t;
    }

    private static String mime(String type) {
        return "PDF".equals(type) ? "application/pdf" : "application/json";
    }

    static String cleanTitle(String raw) {
        String t = raw == null ? "" : raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (t.isEmpty()) t = "Untitled";
        return t.length() > 255 ? t.substring(0, 255) : t;
    }
}
