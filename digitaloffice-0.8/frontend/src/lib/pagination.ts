import { api } from './api';

/**
 * Fetch every page from an existing PageResult endpoint.
 *
 * This preserves existing client-side filters and exports while using
 * the backend's paginated endpoints. It intentionally loads all pages;
 * it is not page-at-a-time UI pagination.
 */
export interface PageResult<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export async function fetchAllPages<T>(
  path: string,
  pageSize = 100,
): Promise<T[]> {
  const all: T[] = [];
  let page = 0;
  let totalPages = 1;

  while (page < totalPages) {
    const separator = path.includes('?') ? '&' : '?';
    const result = await api<PageResult<T>>(
      `${path}${separator}page=${page}&size=${pageSize}`,
    );

    if (!result || !Array.isArray(result.content)) {
      throw new Error('Invalid paginated API response');
    }

    all.push(...result.content);
    totalPages = Math.max(1, Number(result.totalPages) || 1);

    if (result.content.length === 0) break;

    page += 1;

    // Safety guard against a malformed API response.
    if (page > 10000) {
      throw new Error('Pagination safety limit reached');
    }
  }

  return all;
}
