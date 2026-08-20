// Notes are tied to the site, not the URL: SPAs (X, Gmail, Maps) mutate the
// path/query constantly while the interface stays put, and per-URL notes felt
// broken there. Host (minus www.) keeps products separate — mail.google.com
// is not maps.google.com — while surviving route changes.
export function pageKey(href: string = location.href): string {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return href;
  }
}
