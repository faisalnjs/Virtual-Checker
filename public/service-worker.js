const DEVELOPMENT = new URL(self.location.href).searchParams.get('dev') === '1';
const CACHE_PREFIX = 'virtual-checker';
const CACHE_VERSION = '__BUILD_CACHE_VERSION__';
const PAGE_CACHE = `${CACHE_PREFIX}-pages-${CACHE_VERSION}`;
const ASSET_CACHE = `${CACHE_PREFIX}-assets-${CACHE_VERSION}`;
const STATIC_DESTINATIONS = new Set(['style', 'script', 'worker', 'image', 'font', 'video', 'audio', 'manifest']);
const PRECACHE_ASSETS = /* __BUILD_PRECACHE_ASSETS__ */[];
const PRECACHE_EXTERNAL = /* __BUILD_PRECACHE_EXTERNAL__ */[];
const PRECACHE_URLS = ['/', '/manifest.webmanifest', '/banner-meta.png', '/favicon.ico', ...PRECACHE_ASSETS];
const PUBLIC_PAGES = new Set(['/', '/index', '/index.html', '/404', '/404.html', '/resetcookies', '/resetcookies.html', '/manifest.webmanifest']);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    if (DEVELOPMENT) {
      await self.skipWaiting();
      return;
    }
    const cache = await caches.open(PAGE_CACHE);
    await cache.addAll(PRECACHE_URLS);
    await Promise.all(PRECACHE_EXTERNAL.map(async url => {
      try {
        const response = await fetch(new Request(url, { mode: 'no-cors', signal: AbortSignal.timeout(10000) }));
        if (response.ok || response.type === 'opaque') await cache.put(url, response);
      } catch { }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    if (DEVELOPMENT) {
      await self.clients.claim();
      return;
    }
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames.map((cacheName) => {
      if (cacheName.startsWith(CACHE_PREFIX) && (cacheName !== PAGE_CACHE) && (cacheName !== ASSET_CACHE)) {
        return caches.delete(cacheName);
      }
      return Promise.resolve();
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (DEVELOPMENT) return;
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) {
    if ((request.mode === 'no-cors') && ['script', 'style'].includes(request.destination) && PRECACHE_EXTERNAL.includes(request.url)) {
      event.respondWith(networkFirstExternal(request));
    }
    return;
  }
  const path = new URL(request.url).pathname;
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    return;
  }
  if (/^\/(admin|ta)(?:\/|$)/i.test(decodedPath)) return;
  if ((request.mode === 'navigate') || (path === '/manifest.webmanifest')) {
    if (PUBLIC_PAGES.has(path)) event.respondWith(networkFirst(request));
    return;
  }
  if (!STATIC_DESTINATIONS.has(request.destination)) return;
  event.respondWith(path.startsWith('/assets/') ? cacheFirst(request) : networkFirst(request, ASSET_CACHE));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/';
  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const matchingClient = allClients.find((client) => {
      const url = new URL(client.url);
      return (url.origin === self.location.origin) && (!['suggestions', 'bugs', 'feedback', 'segment_due'].includes(event.notification?.data?.type) || ['/', '/index.html'].includes(url.pathname));
    });
    if (matchingClient) {
      await matchingClient.focus();
      if (['suggestions', 'bugs', 'feedback'].includes(event.notification?.data?.type)) {
        matchingClient.postMessage({ type: event.notification.data.type === 'feedback' ? 'open-feedback' : event.notification.data.type === 'bugs' ? 'open-bug-reports' : 'open-suggestions', seatCode: event.notification.data.seatCode });
        return;
      }
      if ('navigate' in matchingClient) await matchingClient.navigate(targetUrl);
      return;
    }
    await self.clients.openWindow(targetUrl);
  })());
});

async function networkFirst(request, cacheName = PAGE_CACHE) {
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: cacheName === PAGE_CACHE }) ||
      ((cacheName === PAGE_CACHE && ['/index', '/index.html'].includes(new URL(request.url).pathname)) ? await cache.match('/') : null) ||
      (cacheName !== PAGE_CACHE ? await (await caches.open(PAGE_CACHE)).match(request) : null);
    if (cached) return cached;
    throw error;
  }
  if (response.ok) await cache.put(request, response.clone()).catch(() => { });
  return response;
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request) || await (await caches.open(PAGE_CACHE)).match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => { });
  return response;
}

async function networkFirstExternal(request) {
  const cache = await caches.open(PAGE_CACHE);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
  if (response.ok || response.type === 'opaque') await cache.put(request, response.clone()).catch(() => { });
  return response;
}

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let payload;
    try {
      payload = event.data?.json();
    } catch {
      return;
    }
    if (!['suggestions', 'bugs', 'feedback', 'segment_due'].includes(payload?.type)) return;
    const feedback = payload.type === 'feedback';
    const bug = payload.type === 'bugs';
    const reminder = payload.type === 'segment_due';
    const feedbackBody = (typeof payload.body === 'string' && payload.body.trim()) || 'Your response has been reviewed. Open History to see the feedback.';
    await self.registration.showNotification(reminder ? 'Segment due soon' : feedback ? 'Question feedback' : bug ? 'Reply to bug report' : 'Reply to suggestion', {
      body: `Seat ${payload.seatCode}: ` + (reminder ? ((typeof payload.body === 'string' && payload.body.trim()) || 'You have an unfinished segment due in 2 hours.') : feedback ? feedbackBody : bug ? 'Your bug report has been replied to. Open My Bug Reports to read it.' : 'Your suggestion has been replied to. Open My Suggestions to read it.'),
      icon: '/banner-meta.png', badge: '/favicon.ico',
      tag: `${reminder ? 'segment-due' : feedback ? 'response-feedback' : bug ? 'bug-report-replies' : 'suggestion-responses'}-${payload.seatCode}${reminder ? `-${payload.segmentId}` : feedback && payload.responseId ? `-${payload.responseId}` : ''}`,
      data: { type: payload.type, url: reminder ? `/#segment-${encodeURIComponent(payload.segmentId)}` : feedback ? '/#history' : bug ? '/#bug-reports' : '/#suggestions', seatCode: payload.seatCode },
    });
    if (reminder) return;
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(client => client.postMessage({ type: feedback ? 'feedback-updated' : bug ? 'bug-reports-updated' : 'suggestions-updated', seatCode: payload.seatCode }));
  })());
});
