export function slugify(input: string) {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .replace(/[łŁ]/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export function normalizeUsername(input: string) {
  return input.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
}

export function normalizeList(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const clean = value.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }

  return result;
}

export function splitListInput(value: string | null | undefined) {
  if (!value) return [];
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function cleanTags(raw: string | null | undefined) {
  const map = new Map<string, {slug: string; name: string}>();
  for (const item of splitListInput(raw)) {
    const slug = slugify(item);
    if (!slug || slug.length > 40) continue;
    if (!map.has(slug)) {
      map.set(slug, {slug, name: item.replace(/\s+/g, ' ').slice(0, 40)});
    }
  }
  return [...map.values()];
}
