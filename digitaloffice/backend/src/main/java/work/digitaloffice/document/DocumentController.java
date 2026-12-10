package work.digitaloffice.document;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import work.digitaloffice.document.DocumentService.DocContent;
import work.digitaloffice.document.DocumentService.DocList;
import work.digitaloffice.document.DocumentService.DocMeta;
import work.digitaloffice.document.DocumentService.VersionMeta;

/** My Files - personal cloud documents. File bodies are sent as raw bytes (application/octet-stream). */
@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    public record RenameRequest(@NotBlank @Size(max = 255) String title) {}

    private final DocumentService docs;

    public DocumentController(DocumentService docs) {
        this.docs = docs;
    }

    @GetMapping
    public DocList list() {
        return docs.list();
    }

    @PostMapping(consumes = MediaType.ALL_VALUE)
    public DocMeta create(@RequestParam String title, @RequestParam String type, @RequestBody byte[] body) {
        return docs.create(title, type, body);
    }

    @GetMapping("/{id}")
    public DocMeta get(@PathVariable Long id) {
        return docs.get(id);
    }

    @PutMapping(value = "/{id}/content", consumes = MediaType.ALL_VALUE)
    public DocMeta update(@PathVariable Long id, @RequestParam(required = false) String title, @RequestBody byte[] body) {
        return docs.update(id, title, body);
    }

    @GetMapping("/{id}/content")
    public ResponseEntity<byte[]> content(@PathVariable Long id) {
        return bytes(docs.content(id));
    }

    @PatchMapping("/{id}")
    public DocMeta rename(@PathVariable Long id, @Valid @RequestBody RenameRequest req) {
        return docs.rename(id, req.title());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        docs.delete(id);
    }

    @GetMapping("/{id}/versions")
    public List<VersionMeta> versions(@PathVariable Long id) {
        return docs.versions(id);
    }

    @GetMapping("/{id}/versions/{version}/content")
    public ResponseEntity<byte[]> versionContent(@PathVariable Long id, @PathVariable int version) {
        return bytes(docs.versionContent(id, version));
    }

    private static ResponseEntity<byte[]> bytes(DocContent c) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(c.mimeType()))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .body(c.content());
    }
}
