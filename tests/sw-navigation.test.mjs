import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('the service worker refreshes the video page once during migration', async () => {
  const stored = new Map();
  const navigated = [];
  let activate;
  const self = {
    location: { origin: 'https://example.com' },
    addEventListener: (_type, listener) => { activate = listener; },
    clients: { matchAll: async () => [
      { url: 'https://example.com/video', navigate: async url => navigated.push(url) },
      { url: 'https://example.com/photos', navigate: async url => navigated.push(url) },
    ] },
  };
  const cache = { match: async key => stored.get(key), put: async (key, value) => stored.set(key, value) };
  vm.runInNewContext(await readFile(new URL('../public/sw-navigation.js', import.meta.url), 'utf8'), {
    self, URL, Response, caches: { open: async () => cache },
  });
  const run = async () => { let done; activate({ waitUntil: promise => { done = promise; } }); await done; };
  await run();
  await run();
  assert.deepEqual(navigated, ['https://example.com/video']);
});
