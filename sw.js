/* The service worker of a site (common/sw.js, copied as dist/sw.js by the build): it receives the Web Push messages
   of the followed teams (websites/push-worker) and shows them, then opens the game when the notification is touched.
   No fetch handler: nothing is cached, the pages load exactly as without it.
   The tournament sites register this same service worker (one subscription per device for every site).
   A message is {t: title, b: text, u: the game's address (#/… in the dashboard, or a path: /tournoi-…/?c=…#game-…),
   g: Spordle game id, gi: [from, to] (the new goals in alerts.json), f: that alerts.json (a path; default the
   dashboard's), i: a team's logo (a path, or a logo id of the dashboard: Android and computers; iOS always shows the
   app's icon), l: 'fr'|'en', tag}. The names of the scorers never go through the push server: for a goal,
   this file reads alerts.json from the site and adds them (as the page's banner does, common/alerts.js). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

const scorer = (x, fr) => !x[3] ? '' : x[3] + (x[4] && x[4].length
  ? ` (${fr ? (x[4].length > 1 ? 'passes' : 'passe') : (x[4].length > 1 ? 'assists' : 'assist')} : ${x[4].join(', ')})`
  : ` (${fr ? 'sans passe' : 'unassisted'})`);

async function goalLines(p) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
  try {
    const f = /^\/[\w\/.-]+\.json$/.test(p.f || '') ? p.f : 'alerts.json';
    const r = await fetch(`${f}?t=${Date.now()}`, { cache: 'no-store', signal: ac.signal });
    const row = r.ok && (await r.json()).g.find(x => String(x[0]) === String(p.g));
    return ((row && row[12]) || []).slice(p.gi[0], p.gi[1]).map(x => scorer(x, p.l !== 'en')).filter(Boolean);
  } catch (e) { return []; } finally { clearTimeout(t); }
}

self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (x) { p = { b: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    const lines = p.g && Array.isArray(p.gi) ? await goalLines(p) : [];
    // iOS stops the pushes of a site that receives one without showing a notification: always show one
    await self.registration.showNotification(p.t || (p.l === 'en' ? 'Hockey: my teams' : 'Hockey : mes équipes'), {
      body: [p.b, ...lines].filter(Boolean).join('\n'), icon: /^\/[\w\/.-]+\.png$/.test(p.i || '') ? p.i : /^[0-9a-f]{12}$/.test(p.i || '') ? `logos/${p.i}.png` : 'logos/icon-192.png', badge: 'logos/icon-192.png',
      lang: p.l || 'fr', tag: p.tag || undefined, data: { u: p.u || '' } });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.u) || '', self.registration.scope).href;
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) {
      try { await c.focus(); if (c.navigate) await c.navigate(url); return; } catch (x) { /* an uncontrolled page: a new window */ }
    }
    await self.clients.openWindow(url);
  })());
});
