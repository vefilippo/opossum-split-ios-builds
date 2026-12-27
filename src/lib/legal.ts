import { Marked } from 'marked';

import { type SiteLang, siteHref } from '~/components/Site/siteLang';
import { LEGAL_MARKDOWN, LEGAL_UPDATED } from '~/content/legal';

export type LegalDoc = keyof typeof LEGAL_MARKDOWN;
export type TocEntry = { id: string; text: string };

/** `1. Who is responsible` → `1-who-is-responsible`; accents dropped. */
const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * A legal text as HTML for its page: section headings get ids (listed in `toc`), tables scroll
 * sideways on phones, and links to site pages keep the page language. The Markdown is our own
 * fixed text, never user input.
 */
export const loadLegal = (doc: LegalDoc, lang: SiteLang) => {
  const toc: TocEntry[] = [];
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        if (2 !== depth) {
          return `<h${depth}>${inner}</h${depth}>\n`;
        }
        const id = slugify(text);
        toc.push({ id, text });
        return `<h2 id="${id}">${inner}</h2>\n`;
      },
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        const target = href.startsWith('/') ? siteHref(href, lang) : href;
        return `<a href="${target}">${text}</a>`;
      },
    },
  });
  const html = marked
    .parse(LEGAL_MARKDOWN[doc][lang], { async: false })
    .replace(/<table>/g, '<div class="tbl"><table>')
    .replace(/<\/table>/g, '</table></div>');
  return { html, toc, updated: LEGAL_UPDATED };
};
