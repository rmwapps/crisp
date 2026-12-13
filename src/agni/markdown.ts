/** The shared CommonMark/GFM renderer, loaded from /markdown.js. */

interface AgniMarkdownGlobal {
  toHTML(text: string): string;
  escape(text: string): string;
}

declare global {
  interface Window {
    AgniMarkdown?: AgniMarkdownGlobal;
  }
}

function escapeHTML(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * CommonMark/GFM: headings, lists, quotes, rules, fenced code, `code`, bold,
 * italic, strike, links and images. Nothing here interprets raw HTML — the
 * renderer escapes first, so a message can never inject markup into the host
 * page.
 */
export function renderMarkdown(text: string): string {
  const markdown = window.AgniMarkdown;
  if (!markdown) return escapeHTML(text);
  try {
    return markdown.toHTML(text);
  } catch {
    return escapeHTML(text);
  }
}
