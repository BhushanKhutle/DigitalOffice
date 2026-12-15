
package work.digitaloffice.common;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/** Shared bounds for paged list endpoints. */
public final class PageQuery {
    public static final int DEFAULT_SIZE = 25;
    public static final int MAX_SIZE = 100;

    private PageQuery() {}

    public static Pageable of(int page, int size, String... sort) {
        if (page < 0) {
            throw ApiException.badRequest("Page must be zero or greater");
        }

        if (size < 1 || size > MAX_SIZE) {
            throw ApiException.badRequest(
                "Page size must be between 1 and " + MAX_SIZE
            );
        }

        Sort ordering = Sort.by(
            java.util.Arrays.stream(sort).map(s -> {
                String[] parts = s.split(":", 2);
                return new Sort.Order(
                    parts.length == 2 &&
                    "desc".equalsIgnoreCase(parts[1])
                        ? Sort.Direction.DESC
                        : Sort.Direction.ASC,
                    parts[0]
                );
            }).toList()
        );

        return PageRequest.of(page, size, ordering);
    }

    public static String search(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }

        return "%" + value.trim().toLowerCase(
            java.util.Locale.ROOT
        ) + "%";
    }
}

