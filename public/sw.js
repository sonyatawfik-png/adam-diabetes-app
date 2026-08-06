/**
 * GlucoTrack service worker — offline app shell + Web Push + actions.
 * iOS (16.4+, installed to Home Screen) and Android both route through here,
 * so offline behaviour and banners are identical on both platforms.
 */
const CACHE = "glucotrack-v3.0.7";

/** Precache the shell so the app opens with no network at all. */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll([
      "/", "/icons/icon-192.png", "/icons/icon-512.png",
      // Safety Centre is precached in full: the moment the app has been
      // opened ONCE, the emergency screen and both guides work with no
      // network — that's the promise on the Safety Centre footer.
      "/safety", "/safety/emergency", "/safety/hypo", "/safety/hyper", "/safety/plan"
    ])).then(() => self.skipWaiting())
  );
});

/** Drop caches from older versions on activate. */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

/**
 * Fetch strategy:
 *  - Navigations: network-first, cache fallback (fresh when online, working
 *    when not — the store renders the data either way).
 *  - Static assets (_next, icons): cache-first, backfilled on first fetch.
 *  - Everything else (API, sync): straight to network — never cache health data.
 */
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return;                 // never cache data

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(event.request, copy)); return res; })
        .catch(() => caches.match(event.request).then((hit) => hit || caches.match("/")))
    );
    return;
  }
  if (url.pathname.startsWith("/_next/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(event.request).then((hit) =>
        hit || fetch(event.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(event.request, copy)); return res; })
      )
    );
  }
});

/** Report a delivery-funnel event; keepalive survives the SW winding down. */
function track(id, eventName) {
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return Promise.resolve();
  return fetch("/api/notify/track", {
    method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, event: eventName })
  }).catch(() => {});
}

/** Show incoming push payloads as system notifications (with Snooze). */
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || "GlucoTrack", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { link: data.link || "/", rule: data.rule || null },
      tag: data.tag || data.link || "glucotrack",
      actions: data.rule && data.rule !== "low_glucose" ? [{ action: "snooze", title: "Snooze" }] : [],
      ...(data.rule === "low_glucose" ? { requireInteraction: true, vibrate: [200, 100, 200] } : {})
    }).then(() => track(data.tag, "delivered"))
  );
});

/**
 * Notification interactions.
 * - Snooze action: tell an open app tab to snooze the rule; if none is open,
 *   open the app with ?snooze=<rule> and the notifications page applies it.
 * - Body tap: focus (or open) the app at the deep link.
 */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { link = "/", rule } = event.notification.data || {};
  event.waitUntil(track(event.notification.tag, "opened"));

  if (event.action === "snooze" && rule) {
    event.waitUntil(
      clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
        if (tabs.length > 0) {
          tabs[0].postMessage({ type: "snooze", rule });
          return;                                   // silent — no focus steal
        }
        return clients.openWindow(`/notifications?snooze=${rule}`);
      })
    );
    return;
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
      for (const tab of tabs) {
        if ("focus" in tab) { tab.navigate(link); return tab.focus(); }
      }
      return clients.openWindow(link);
    })
  );
});
