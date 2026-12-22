/** Public contact addresses. Change them here only. */
export const SUPPORT_EMAIL = "support@indianbuffetfinder.com"; // listings, privacy, opt-outs
export const SALES_EMAIL = "sales@indianbuffetfinder.com"; // sponsored pilot

/** mailto link with the subject and body already filled in. */
export function mailtoLink(to: string, subject: string, bodyLines: string[]): string {
  const body = bodyLines.join("\r\n");
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
