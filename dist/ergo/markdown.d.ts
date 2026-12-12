/**
 * The HTML that a browser can show for the text of a comment.
 * DOMPurify cleans the result a second time. It needs a DOM: with no DOM (for example on a
 * server) the result is the output of the reader, which has no HTML of the author.
 */
export declare function renderCommonMark(text: string): Promise<string>;
