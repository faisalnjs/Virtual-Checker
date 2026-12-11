import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

test('built worker precaches the public shell and handles offline requests safely', async () => {
  const source = await readFile('dist/service-worker.js', 'utf8');
  const html = await readFile('dist/index.html', 'utf8');
  const events = new Map();
  const stores = new Map();
  const fetched = [];
  let offline = false;
  let claimed = false;
  let skipped = false;
  const origin = 'https://example.test';
  const key = value => new URL(typeof value === 'string' ? value : value.url, origin).href;
  const response = value => ({ ok: true, value, clone() { return response(this.value); } });
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async addAll(urls) {
          for (const url of urls) {
            fetched.push(key(url));
            store.set(key(url), response(key(url)));
          }
        },
        async match(request, options = {}) {
          const url = key(request);
          if (!options.ignoreSearch) return store.get(url);
          const target = new URL(url);
          return [...store].find(([saved]) => {
            const parsed = new URL(saved);
            return parsed.origin === target.origin && parsed.pathname === target.pathname;
          })?.[1];
        },
        async put(request, value) { store.set(key(request), value); },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  const self = {
    location: new URL(`${origin}/service-worker.js?v=6.0.0`),
    addEventListener(name, listener) { events.set(name, listener); },
    async skipWaiting() { skipped = true; },
    clients: { async claim() { claimed = true; } },
  };
  vm.runInNewContext(source, {
    self, caches, URL, Request, AbortSignal,
    fetch: async request => {
      if (offline) throw new Error('offline');
      fetched.push(key(request));
      return response(key(request));
    },
  });
  let lifecycle;
  events.get('install')({ waitUntil(promise) { lifecycle = promise; } });
  await lifecycle;
  assert.equal(skipped, true);
  assert.ok(!fetched.some(url => /\/(admin|ta)(\/|$)/.test(new URL(url).pathname)));
  const assetList = JSON.parse(source.match(/const PRECACHE_ASSETS = (\[[^\n]*\]);/)[1]);
  const external = JSON.parse(source.match(/const PRECACHE_EXTERNAL = (\[[^\n]*\]);/)[1]);
  assert.ok(assetList.length > 0);
  for (const match of html.matchAll(/\/(assets\/[^\s"'()<>?#]+)/g)) {
    assert.ok(assetList.includes(match[1]), `Missing public asset: ${match[1]}`);
  }
  await Promise.all(assetList.map(file => access(`dist/${file}`)));
  const cacheVersion = source.match(/const CACHE_VERSION = '([^']+)'/)[1];
  assert.notEqual(cacheVersion, '__BUILD_CACHE_VERSION__');
  stores.set('virtual-checker-pages-old', new Map());
  stores.set('virtual-clicker-assets-old', new Map());
  events.get('activate')({ waitUntil(promise) { lifecycle = promise; } });
  await lifecycle;
  assert.equal(claimed, true);
  const prefix = source.match(/const CACHE_PREFIX = '([^']+)'/)[1];
  assert.ok(!stores.has(`${prefix}-pages-old`) && !stores.has(`${prefix}-assets-old`));

  function request(path, mode = 'navigate', destination = 'document') {
    let result;
    events.get('fetch')({
      request: { url: path.startsWith('https://') ? path : `${origin}${path}`, method: 'GET', mode, destination },
      respondWith(promise) { result = promise; },
    });
    return result;
  }
  assert.equal(request('/admin/responses'), undefined);
  assert.equal(request('/ta/index.html'), undefined);
  assert.equal(request('/%61dmin/responses'), undefined);
  const runtime = '/assets/runtime-example.js';
  await request(runtime, 'cors', 'script');
  offline = true;
  assert.ok(await request('/'));
  assert.ok(await request('/index.html'));
  assert.ok(await request(`/${assetList.find(file => file.endsWith('.js'))}`, 'cors', 'script'));
  assert.ok(await request(runtime, 'cors', 'script'));
  if (external.length) assert.ok(await request(external[0], 'no-cors', 'script'));
  assert.equal(request('https://other.example/test.js', 'no-cors', 'script'), undefined);
  assert.equal(request('/api/private'), undefined);
});
