// Node-safe stub for `marked`, aliased in by mcp/build.mjs.
//
// `src/lib/ergo/markdown.ts` runs a comment's text through a `Marked` reader to render
// CommonMark to HTML for the web DOM. An MCP/REST consumer wants the underlying DATA,
// not rendered HTML, so this passthrough returns the raw text unchanged (the on-chain
// bytes). The caller's `await reader.parse(text)` still works. This is the documented
// choice: the headless surface returns raw text, not HTML, which is also why the
// `dompurify` alias is a passthrough.
export class Marked {
  constructor(..._options) {}
  parse(src) {
    return src;
  }
}
export const marked = (src) => src;
export default marked;
