// Lets the site open again without internet: keeps a copy of every file that was used. Online, the network always wins, so a new version shows at once
// and nothing has to be rebuilt before a deploy.
// shortcut: organs never opened are not there offline, and after a deploy an organ opened only in the old version can mix with new code while offline;
// a generated list of files with hashes would solve both.
const CACHE = 'files-1', WAIT = 4000; // ms a slow network gets before the copy is used
const keyOf = url => { const u = new URL(url); return u.origin + u.pathname; }; // main.js?v=59 and ?v=60 are one file
const ours = url => url.startsWith(self.registration.scope);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const keep = async (url, res) => (await caches.open(CACHE)).put(keyOf(url), res);
self.addEventListener('fetch', e => {
  const { request: r } = e;
  if (r.method !== 'GET' || !ours(r.url)) return;
  const net = fetch(r).then(res => { if (res.status === 200) e.waitUntil(keep(r.url, res.clone()).catch(() => {})); return res; }); // a full disk must not break the page
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const copy = await caches.match(keyOf(r.url));
    if (!copy) return net;
    return Promise.race([net.then(res => (res.status < 500 ? res : copy)), new Promise(ok => setTimeout(ok, WAIT, copy))]).catch(() => copy);
  })());
});

// The page lists what it loaded before this worker was in charge; the browser still has these files, so this costs next to nothing
self.addEventListener('message', e => Array.isArray(e.data) && e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  for (const url of new Set(e.data.filter(u => typeof u === 'string' && ours(u)))) {
    if (await c.match(keyOf(url))) continue;
    const res = await fetch(url).catch(() => null);
    if (res?.status === 200) await keep(url, res).catch(() => {});
  }
})()));
