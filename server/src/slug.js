const ALPHABET =
  'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/l/I to avoid ambiguity

export function randomSlug(length = 6) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

// Slugs are used directly in a URL path segment, so keep them to a safe,
// human-typeable charset. Reserve a couple of path prefixes we use ourselves.
const SLUG_RE = /^[a-zA-Z0-9_-]{3,64}$/;
const RESERVED = new Set(['api', 'r', 'health']);

export function isValidSlug(slug) {
  return typeof slug === 'string' && SLUG_RE.test(slug) && !RESERVED.has(slug);
}

export function isValidUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
