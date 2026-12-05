/** Finding links in text people typed (posts, comments, chat). */

export type LinkSegment = { text: string; url?: string };

// http(s) and www addresses, email addresses, and bare domains ("site.com/x").
// Bare domains need a known ending, so "e.g." or "file.pdf" stay plain text.
// Only web and mail links are recognised: other schemes could open anything.
const LINK =
  /(https?:\/\/[^\s<>]+|www\.[^\s<>]+|[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}|(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|co|app|dev|ai|edu|gov|info|biz|me|xyz|online|site|tech|store|shop)(?![a-z0-9_-]|\.[a-z0-9])(?:[/?#:][^\s<>]*)?)/gi;

/** Drops the punctuation that ends a sentence, not the address. */
function trimLink(link: string) {
  let out = link.replace(/[.,;:!?'"\]}*_]+$/, '');
  while (out.endsWith(')') && out.split(')').length > out.split('(').length) {
    out = out.slice(0, -1).replace(/[.,;:!?'"]+$/, '');
  }
  return out;
}

function toUrl(link: string) {
  if (/^https?:\/\//i.test(link)) return link.replace(/^[a-z]+/i, (s) => s.toLowerCase());
  if (!link.includes('/') && link.includes('@')) return `mailto:${link}`;
  return `https://${link}`;
}

/** `text` cut into plain and link pieces, in order. */
export function splitLinks(text: string): LinkSegment[] {
  const out: LinkSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(LINK)) {
    const start = match.index;
    // Part of a longer word or another scheme: leave it alone.
    if (start > 0 && /[a-z0-9_@.\-/]/i.test(text[start - 1])) continue;
    const link = trimLink(match[0]);
    if (!link || /^(https?:\/\/|www\.)$/i.test(link)) continue;
    // "Done.In two days" is a missing space, not an address.
    const bare = !/^(https?:|www\.)|@/i.test(link);
    if (bare && /\.[A-Z][a-z]+$/.test(link.split(/[/?#:]/)[0])) continue;
    if (start > cursor) out.push({ text: text.slice(cursor, start) });
    out.push({ text: link, url: toUrl(link) });
    cursor = start + link.length;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor) });
  return out;
}
