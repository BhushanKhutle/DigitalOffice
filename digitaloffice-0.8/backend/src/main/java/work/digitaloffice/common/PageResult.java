
package work.digitaloffice.common;

import java.util.List;
import org.springframework.data.domain.Page;

/** Stable API envelope for server-side list pagination. */
public record PageResult<T>(
    List<T> content,
    int page,
    int size,
    long totalElements,
    int totalPages
) {
    public static <T> PageResult<T> from(Page<T> result) {
        return new PageResult<>(
            result.getContent(),
            result.getNumber(),
            result.getSize(),
            result.getTotalElements(),
            result.getTotalPages()
        );
    }
}

