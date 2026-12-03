const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** CoinGecko descriptions can contain HTML (links, line breaks). Returns plain text with paragraphs kept. */
export function toPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/p>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
      const c = code.toLowerCase();
      if (!c.startsWith("#")) return ENTITIES[c] ?? m;
      const point = c.startsWith("#x") ? parseInt(c.slice(2), 16) : Number(c.slice(1));
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : m; // out of range would throw
    })
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** About 3 lines on a phone. Cuts at a word boundary and adds an ellipsis. */
export const EXCERPT_CHARS = 180;

export function excerpt(text: string, max = EXCERPT_CHARS): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  const cut = text.slice(0, max + 1);
  const lastSpace = cut.search(/\s\S*$/);
  const head = (lastSpace > 0 ? cut.slice(0, lastSpace) : text.slice(0, max)).replace(/[\s,.;:–-]+$/, "");
  return { text: `${head}…`, truncated: true };
}
