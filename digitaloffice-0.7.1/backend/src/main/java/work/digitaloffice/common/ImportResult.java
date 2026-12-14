package work.digitaloffice.common;

import java.util.List;

/**
 * Result of a bulk import. {@code index} in each error is the 0-based position of the row in the submitted list;
 * the frontend maps it back to the spreadsheet row number.
 */
public record ImportResult(int created, int updated, int skipped, List<RowError> errors) {

    public record RowError(int index, String message) {}
}
