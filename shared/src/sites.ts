import { DEFAULT_SITES } from './defaults';

function parseHttpUrl(input: string): URL | null {
  try {
    const url = new URL(input);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Turns what a user typed into `host/path`, or null if it is not a site. */
export function normalizeSite(input: string): string | null {
  const text = input.trim();
  const url = parseHttpUrl(
    /^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`
  );
  if (!url) return null;

  const host = url.hostname.replace(/^www\./, '');
  if (!/^[^.]+(\.[^.]+)+$/.test(host)) return null;

  return host + url.pathname.replace(/\/+$/, '');
}

/** The ID of the listed site that covers this address, subdomains included. */
export function matchSite(
  url: string,
  sites: Record<string, string>
): string | null {
  const target = parseHttpUrl(url);
  if (!target) return null;

  for (const [id, entry] of Object.entries(sites)) {
    const site = normalizeSite(entry);
    if (!site) continue;

    const slash = site.indexOf('/');
    const host = slash === -1 ? site : site.slice(0, slash);
    const path = slash === -1 ? '' : site.slice(slash);

    const hostMatches =
      target.hostname === host || target.hostname.endsWith(`.${host}`);
    const pathMatches = `${target.pathname}/`.startsWith(`${path}/`);
    if (hostMatches && pathMatches) return id;
  }
  return null;
}

export function effectiveSites(
  sites: Record<string, string>
): Record<string, string> {
  return Object.keys(sites).length === 0 ? DEFAULT_SITES : sites;
}
