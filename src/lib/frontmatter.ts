/** Front matter of the Markdown content in src/content (What's new entries). */
export const parseFrontmatter = (raw: string) => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) {
    return { data: {} as Record<string, string>, body: raw };
  }
  const data: Record<string, string> = {};
  (match[1] ?? '').split(/\r?\n/).forEach((line) => {
    const separator = line.indexOf(':');
    if (separator > 0) {
      const key = line.slice(0, separator).trim();
      const value = line
        .slice(separator + 1)
        .trim()
        .replace(/^['"]|['"]$/g, '');
      data[key] = value;
    }
  });
  return { data, body: raw.slice(match[0].length) };
};

/** Accepts 2024/3/17 or 2024-03-17 and returns 2024-03-17. */
export const normalizeDate = (value: string | undefined, slug: string) => {
  const parts = (value ?? '').split(/[-/]/).map((part) => Number.parseInt(part, 10));
  const [year, month, day] = parts;
  if (!year || !month || !day) {
    throw new Error(`"${slug}" has a missing or invalid date: ${value ?? ''}`);
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
