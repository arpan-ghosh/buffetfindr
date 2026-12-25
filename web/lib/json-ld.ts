/** JSON for a <script> tag. "<" is escaped so a value such as "</script>" cannot end the tag. */
export function jsonLdHtml(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
