const storageKey = 'ktd-creator-access-v1';
const creatorKeyDigest = '3c55e4a5d54ced4789cb3afad27f54380ba34b1f4dba00882747117583917fa3';

export function hasCreatorLink(location) {
  return location.hash.startsWith('#creator=');
}

async function matchesKey(subtle, key, expectedDigest) {
  if (!subtle || !key || !/^[\w-]{43}$/.test(key)) return false;
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(key));
  const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return hex === expectedDigest;
}

export async function resolveCreatorAccess(browser, expectedDigest = creatorKeyDigest) {
  try {
    const { location, history, crypto } = browser;
    let linkedKey = null;
    if (hasCreatorLink(location)) {
      linkedKey = new URLSearchParams(location.hash.slice(1)).get('creator');
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    if (await matchesKey(crypto?.subtle, linkedKey, expectedDigest)) {
      try { browser.localStorage.setItem(storageKey, linkedKey); } catch { /* Access lasts for this page when storage is unavailable. */ }
      return true;
    }
    return await matchesKey(crypto?.subtle, browser.localStorage.getItem(storageKey), expectedDigest);
  } catch {
    return false;
  }
}
