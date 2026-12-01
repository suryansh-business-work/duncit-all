/* Duncit Service Worker */
const CACHE_NAME = 'duncit-shell-v2';
// The two names src/lib/app-campaign.ts reads: a push's campaign on an address
// of ours, and where one whose link left the app is kept.
const CAMPAIGN_PARAM = 'dcn';
const CLICKS_CACHE = 'duncit-campaign-clicks';
const SHELL = ['/', '/index.html', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => globalThis.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== CLICKS_CACHE).map((k) => caches.delete(k)))
      )
      .then(() => globalThis.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Network-first for API & cross-origin
  if (url.pathname.startsWith('/graphql') || url.origin !== self.location.origin) return;

  // Navigation: network-first, fallback to cached shell
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match('/index.html').then((r) => r ?? caches.match('/')))
        // Nothing cached — a first visit, or the install-time addAll() failed
        // and swallowed it. Resolving `undefined` here is what turned an
        // ordinary offline navigation into "Failed to convert value to
        // 'Response'"; the network error itself is the honest answer, and it
        // leaves the browser to handle the navigation exactly as it would
        // with no service worker at all.
        .then((res) => res ?? Response.error())
    );
    return;
  }

  // Static assets: stale-while-revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res?.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        // Same rule as the navigation branch: an uncached asset whose fetch
        // fails must still resolve to a Response.
        .catch(() => cached ?? Response.error());
      return cached || fetchPromise;
    })
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Duncit', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Duncit';
  const options = {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    image: data.image || undefined,
    data: { link: data.link || '/', id: data.id || null, campaign_id: data.campaign_id || null },
    vibrate: [120, 60, 120],
    requireInteraction: false,
    // A tagged push (a chat room) replaces the room's last one and still alerts.
    tag: data.tag || undefined,
    renotify: !!data.tag,
  };
  event.waitUntil(
    globalThis.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
      for (const c of cs) {
        c.postMessage({ type: 'PUSH_RECEIVED', payload: { title, ...data } });
      }
      // A pod or club room push while a tab is open and in front: that tab has
      // already pinged and shown the in-app toast for it (chat:new), so a
      // system notification on top would be the same alert twice.
      const inFront = cs.some((c) => c.visibilityState === 'visible' && c.focused);
      if (String(data.tag || '').startsWith('chat:') && inFront) return undefined;
      return globalThis.registration.showNotification(title, options);
    })
  );
});

/** The page of ours a link opens, or null for one that leaves the app. */
function ownPage(link) {
  try {
    const url = new URL(link, self.location.origin);
    return url.origin === self.location.origin ? url : null;
  } catch {
    return null;
  }
}

/** A campaign's link on one of our own pages says which campaign it is, so the
 * page can report that it was followed. Any other link is opened as it is. */
function campaignLink(link, campaignId) {
  const url = campaignId && ownPage(link);
  if (!url) return link;
  url.searchParams.set(CAMPAIGN_PARAM, campaignId);
  return url.pathname + url.search + url.hash;
}

/** One that leaves the app has no page of ours to report it: kept until the app
 * is next open. Opening the link never fails over it. */
function keepClick(link, campaignId) {
  if (!campaignId || ownPage(link)) return undefined;
  return caches
    .open(CLICKS_CACHE)
    .then((c) => c.put(`/?${CAMPAIGN_PARAM}=${encodeURIComponent(campaignId)}`, new Response('')))
    .catch(() => undefined);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { link: sent, campaign_id: campaignId } = event.notification.data ?? {};
  const link = sent || '/';
  const target = campaignLink(link, campaignId);
  event.waitUntil(
    Promise.all([
      keepClick(link, campaignId),
      globalThis.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
        for (const c of clientsArr) {
          if ('focus' in c) {
            c.navigate(target).catch(() => undefined);
            return c.focus();
          }
        }
        if (globalThis.clients.openWindow) return globalThis.clients.openWindow(target);
      }),
    ])
  );
});
