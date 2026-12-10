package work.digitaloffice.invoice;

import java.time.LocalDate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Gap-free, concurrency-safe document numbers per business, document type and Indian financial year
 * (April-March). Format: PREFIX/YY-YY/NNNN, e.g. INV/26-27/0001 (max 16 chars as required for GST invoices).
 */
@Service
public class DocumentNumberService {

    private final JdbcTemplate jdbc;

    public DocumentNumberService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public static String fiscalYear(LocalDate date) {
        int start = date.getMonthValue() >= 4 ? date.getYear() : date.getYear() - 1;
        return "%02d-%02d".formatted(start % 100, (start + 1) % 100);
    }

    @Transactional
    public String next(Long businessId, String docType, String prefix, LocalDate date) {
        String fy = fiscalYear(date);
        Integer n = jdbc.queryForObject("""
                INSERT INTO do_document_counters (business_id, doc_type, fiscal_year, last_number)
                VALUES (?, ?, ?, 1)
                ON CONFLICT (business_id, doc_type, fiscal_year)
                DO UPDATE SET last_number = do_document_counters.last_number + 1
                RETURNING last_number
                """, Integer.class, businessId, docType, fy);
        return "%s/%s/%04d".formatted(prefix, fy, n);
    }
}
