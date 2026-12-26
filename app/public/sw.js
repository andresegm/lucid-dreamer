/*
 * Keeps a whole copy of the app on the device, so it opens without a connection.
 * The build fills in the version and the file list (vite.config.ts). Every deploy is a new version with its own
 * cache, saved in one go, so the page and its scripts always belong together.
 */
const CACHE = 'lucid-__VERSION__'
const FILES = ['__FILES__']
const PAGE = '/index.html'
const SHELL = [PAGE, '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', ...FILES]
/** On a connection this slow, open the saved copy instead of waiting. */
const SLOW_MS = 4000

const isPage = (res) => (res.headers.get('content-type') || '').includes('text/html')
const saved = (key) => caches.open(CACHE).then((c) => c.match(key))

async function saveAll() {
  const cache = await caches.open(CACHE)
  await Promise.all(SHELL.map(async (path) => {
    const res = await fetch(path, { cache: 'no-cache' })
    // The site answers a missing file with the page itself. Mid-deploy that can happen, and the page can be another
    // version's: give up, and the browser tries again on a later visit.
    if (!res.ok || isPage(res) !== (path === PAGE)) throw new Error(`Not ready: ${path}`)
    if (path === PAGE) {
      const wanted = (await res.clone().text()).match(/\/assets\/[^"')\s]+/g) || []
      if (!wanted.every((f) => FILES.includes(f))) throw new Error('Page from another version')
    }
    await cache.put(path, res)
  }))
}

self.addEventListener('install', (event) => {
  event.waitUntil(saveAll().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

/** Network first, so deploys show up; the saved page when offline or slow. React Router handles the address. */
function openPage(req) {
  const live = fetch(req).then(async (res) =>
    // A redirect (the site moved to another address) arrives as an opaque response that is never `ok`: let it through.
    res.ok || res.type === 'opaqueredirect' ? res : (await saved(PAGE)) || res,
  )
  const slow = new Promise((done) => setTimeout(done, SLOW_MS)).then(() => saved(PAGE)).then((hit) => hit || live)
  slow.catch(() => {})
  return Promise.race([live, slow]).catch(async () => (await saved(PAGE)) || Response.error())
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (req.mode === 'navigate') {
    event.respondWith(openPage(req))
  } else if (FILES.includes(url.pathname)) {
    // The name changes with the content, so the saved one is always right
    event.respondWith(saved(url.pathname).then((hit) => hit || fetch(req)))
  } else if (SHELL.includes(url.pathname)) {
    event.respondWith(fetch(req).catch(async () => (await saved(url.pathname)) || Response.error()))
  }
})
