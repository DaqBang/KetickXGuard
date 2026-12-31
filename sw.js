// KETICK OS service worker — app shell offline.
// Fail sendiri: network-first (sentiasa versi terkini bila online).
// CDN (tailwind, fontawesome, chart.js...): stale-while-revalidate.
const CACHE = 'ketick-v2';
const SHELL = [
    './', './index.html', './core.js', './core.css', './neutral.css', './ketick-db.js', './manifest.json', './icon.svg',
    './setup.html', './setting.html', './staff.html',
    './pos/index.html', './sales/index.html', './stock/index.html', './my-invoice/index.html', './contact/index.html',
    './accounting/index.html', './bank/index.html', './report/index.html', './HR/index.html',
    './LHDNxZAKAT/index.html', './GUARDIAN/index.html', './setting/index.html'
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET' || new URL(req.url).pathname === '/api') return;
    const url = new URL(req.url);

    if (url.origin === location.origin) {
        e.respondWith(
            fetch(req).then(res => {
                const copy = res.clone();
                caches.open(CACHE).then(c => c.put(req, copy));
                return res;
            }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || Response.error()))
        );
        return;
    }

    e.respondWith(
        caches.match(req).then(hit => {
            const net = fetch(req).then(res => {
                const copy = res.clone();
                caches.open(CACHE).then(c => c.put(req, copy));
                return res;
            }).catch(() => hit || Response.error());
            return hit || net;
        })
    );
});

