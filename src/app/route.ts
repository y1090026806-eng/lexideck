/**
 * Lightweight hash routing for the LexiDeck pages.
 *
 * We deliberately avoid a router dependency: routes are encoded in
 * `window.location.hash` (`#/library`, `#/ingest`, `#/teach/<materialId>`) so a
 * browser refresh keeps the current page and material.
 */

export type AppRoute = 'library' | 'ingest' | 'teach' | 'analytics';

export interface RouteLocation {
  route: AppRoute;
  materialId: string | null;
}

/** Parse a `window.location.hash` value into a route location. */
export function parseHash(hash: string): RouteLocation {
  const raw = hash.replace(/^#\/?/, '').trim();
  if (raw === '') {
    return { route: 'library', materialId: null };
  }
  const slash = raw.indexOf('/');
  const head = slash === -1 ? raw : raw.slice(0, slash);
  if (head === 'ingest') {
    return { route: 'ingest', materialId: null };
  }
  if (head === 'analytics') {
    return { route: 'analytics', materialId: null };
  }
  if (head === 'teach') {
    const encoded = slash === -1 ? '' : raw.slice(slash + 1);
    if (encoded === '') {
      return { route: 'teach', materialId: null };
    }
    try {
      return { route: 'teach', materialId: decodeURIComponent(encoded) };
    } catch {
      return { route: 'teach', materialId: encoded };
    }
  }
  return { route: 'library', materialId: null };
}

/** Serialize a route location to a hash string (always starts with `#/`). */
export function formatHash(location: RouteLocation): string {
  if (location.route === 'ingest') {
    return '#/ingest';
  }
  if (location.route === 'analytics') {
    return '#/analytics';
  }
  if (location.route === 'teach' && location.materialId !== null) {
    return `#/teach/${encodeURIComponent(location.materialId)}`;
  }
  return '#/library';
}

/** Read the current hash without throwing outside a browser. */
export function currentHash(): string {
  return typeof window === 'undefined' ? '' : window.location.hash;
}

/** Write a hash only when it actually changes, avoiding redundant events. */
export function writeHash(hash: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (window.location.hash !== hash) {
    window.location.hash = hash;
  }
}
