import { describe, expect, it } from 'vitest';
import { renderCommonMark } from './markdown';

describe('CommonMark of a comment', () => {
    it('renders CommonMark', async () => {
        const html = await renderCommonMark('Hello **world**');
        expect(html).toContain('<strong>world</strong>');
    });

    it('shows an HTML block as text', async () => {
        const html = await renderCommonMark('<script>alert(1)</script>\n\n<div onclick="x()">hi</div>');
        expect(html).not.toContain('<script');
        expect(html).not.toContain('<div');
        expect(html).toContain('&lt;script&gt;');
        expect(html).toContain('&lt;div onclick=');
    });

    it('shows raw HTML in a line as text', async () => {
        const html = await renderCommonMark('a <img src=x onerror=alert(1)> b <b>bold</b>');
        expect(html).not.toContain('<img');
        expect(html).not.toContain('<b>');
        expect(html).toContain('&lt;img');
    });

    it('does not make a link with a scheme that runs code', async () => {
        const html = await renderCommonMark('[click](javascript:alert(1)) and [ok](https://example.com)');
        expect(html).not.toContain('javascript:');
        expect(html).toContain('href="https://example.com"');
        expect(html).toContain('click');
    });
});
