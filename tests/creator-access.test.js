import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, webcrypto} from 'node:crypto';
import {resolveCreatorAccess} from '../src/game/creator-access.js';

const testKey = 'A'.repeat(43);
const testDigest = createHash('sha256').update(testKey).digest('hex');

function browser() {
  const values = new Map();
  const location = new URL('https://example.test/kill-the-doctor/?test=1');
  return {
    location,
    crypto: webcrypto,
    history: {
      state: {example: true},
      replaceState(state, title, url) { location.href = new URL(url, location).href; },
    },
    localStorage: {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)},
  };
}

test('creator activation is browser-local and removes the key from the address', async () => {
  const owner = browser();
  owner.location.hash = 'creator=' + testKey;
  assert.equal(await resolveCreatorAccess(owner, testDigest), true);
  assert.equal(owner.location.href, 'https://example.test/kill-the-doctor/?test=1');
  assert.equal(await resolveCreatorAccess(owner, testDigest), true);
  assert.equal(await resolveCreatorAccess(browser(), testDigest), false);
});

test('an invalid link stays locked and does not replace an existing grant', async () => {
  const owner = browser();
  const invalidHash = 'creator=' + 'B'.repeat(43);
  owner.location.hash = invalidHash;
  assert.equal(await resolveCreatorAccess(owner, testDigest), false);
  assert.equal(owner.location.hash, '');
  owner.location.hash = 'creator=' + testKey;
  assert.equal(await resolveCreatorAccess(owner, testDigest), true);
  owner.location.hash = invalidHash;
  assert.equal(await resolveCreatorAccess(owner, testDigest), true);
  assert.equal(await resolveCreatorAccess(owner, '0'.repeat(64)), false);
});

test('creator access can open once when the browser denies storage', async () => {
  const owner = browser();
  Object.defineProperty(owner, 'localStorage', {get() { throw Error('Storage blocked'); }});
  owner.location.hash = 'creator=' + testKey;
  assert.equal(await resolveCreatorAccess(owner, testDigest), true);
  assert.equal(await resolveCreatorAccess(owner, testDigest), false);
});
