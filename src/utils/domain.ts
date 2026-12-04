const NON_TRACKABLE_PROTOCOLS = new Set(['chrome:', 'chrome-extension:', 'edge:', 'about:', 'file:', 'data:', 'view-source:']);

export function getDomain(url: string | undefined): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);
    if (NON_TRACKABLE_PROTOCOLS.has(parsed.protocol) || !parsed.hostname) return null;
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return null;
  }
}

export function isExcludedDomain(domain: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => {
    const normalized = pattern.trim().toLowerCase().replace(/^www\./, '');
    if (!normalized) return false;
    if (normalized.startsWith('*.')) {
      const root = normalized.slice(2);
      return domain === root || domain.endsWith(`.${root}`);
    }
    return domain === normalized;
  });
}

export function titleForDomain(title: string | undefined, domain: string): string {
  return title?.trim().slice(0, 240) || domain;
}
