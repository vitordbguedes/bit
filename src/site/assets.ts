/** Resolve a file next to the site, including when Bit is embedded in another page. */
export function assetUrl(base: string, path: string): string {
  return new URL(path.replace(/^\.\//, ''), base.endsWith('/') ? base : `${base}/`).href;
}

export function siteBase(): string {
  const fromEmbed = (window as Window & { __BIT_BASE__?: string }).__BIT_BASE__;
  if (fromEmbed) return fromEmbed;
  return new URL('.', window.location.href).href;
}
