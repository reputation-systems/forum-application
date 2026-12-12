import { Marked } from 'marked';
import DOMPurify from 'dompurify';

const SAFE_SCHEME = /^(https?:|mailto:)/i;

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * A CommonMark reader for the text of a comment. The HTML blocks and the raw HTML of the text
 * are not HTML: the reader shows them as text. A link with a scheme other than http, https or
 * mailto shows only its text.
 */
const reader = new Marked({
    renderer: {
        html({ text }) {
            return escapeHtml(text);
        },
        link(token) {
            if (SAFE_SCHEME.test(token.href.trim()) || /^[^:]*$/.test(token.href.trim())) return false;
            return this.parser.parseInline(token.tokens);
        }
    }
});

/**
 * The HTML that a browser can show for the text of a comment.
 * DOMPurify cleans the result a second time. It needs a DOM: with no DOM (for example on a
 * server) the result is the output of the reader, which has no HTML of the author.
 */
export async function renderCommonMark(text: string): Promise<string> {
    const html = await reader.parse(text);
    return typeof DOMPurify.sanitize === 'function' ? DOMPurify.sanitize(html) : html;
}
