/**
 * Accent-insensitive and case-insensitive normalization for instant customer & dish filtering.
 */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function rankAndFilterCustomers<T extends { name: string }>(
  items: T[],
  query: string,
): T[] {
  const q = normalizeSearch(query);
  if (!q) return items;

  const startsWith: T[] = [];
  const includes: T[] = [];

  for (const item of items) {
    const norm = normalizeSearch(item.name);
    if (norm.startsWith(q)) {
      startsWith.push(item);
    } else if (norm.includes(q)) {
      includes.push(item);
    }
  }

  return [...startsWith, ...includes];
}
