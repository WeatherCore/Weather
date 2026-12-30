import type { APIRoute } from 'astro';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// 离线兜底页（/offline/）在断网时可能被直接返回，它的样式表也必须离线可用。
// 构建后从 dist/offline/index.html 里读出它实际引用的 CSS 文件，并放进预缓存。
function offlineAssets(): string[] {
  try {
    const html = readFileSync(join(process.cwd(), 'dist', 'offline', 'index.html'), 'utf8');
    const assets = new Set<string>();
    for (const m of html.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)) assets.add(m[1]);
    for (const a of assets) {
      if (!existsSync(join(process.cwd(), 'dist', a))) assets.delete(a);
    }
    return [...assets];
  } catch {
    return [];
  }
}

// 每次构建生成新的版本号；浏览器会收到一个新的 Service Worker 并替换旧缓存。
// 不缓存音频流（/audio/ 可能发 Range 请求）和 sw.js 自身。
export const GET: APIRoute = () => {
  const version = new Date().toISOString();
  const extra = offlineAssets();
  const script = `/* 湖之利耶尼亚 · Service Worker（构建时生成） */
const VERSION = ${JSON.stringify(version)};
const CACHE_NAME = 'liyenia-' + VERSION;
const PRECACHE = [
  '/',
  '/offline/',
  ${extra.map((a) => `${JSON.stringify(a)},`).join('\n  ')}
  '/manifest.webmanifest',
  '/favicon.svg',
  '/pwa-192.png',
  '/pwa-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('liyenia-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

async function networkFirst(event) {
  const request = event.request;
  const cache = await caches.open(CACHE_NAME);
  // 页面导航按 pathname 缓存：/radio/?ep=xxx 的离线兜底应命中已访问过的 /radio/，
  // 而不是因为查询串不同而落到 /offline/。
  const isNav = request.mode === 'navigate';
  const navKey = new URL(new URL(request.url).pathname, self.location.origin).href;
  const cacheKey = isNav ? navKey : request;
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      event.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
    }
    return response;
  } catch (error) {
    const cached = await cache.match(cacheKey, isNav ? { ignoreSearch: true } : undefined);
    if (cached) return cached;
    const offline = await cache.match('/offline/');
    if (offline) return offline;
    return new Response('离线，且页面尚未缓存。', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function staleWhileRevalidate(event) {
  const request = event.request;
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok && response.type === 'basic') {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(network.then(() => undefined, () => undefined));
    return cached;
  }
  const fresh = await network;
  if (fresh) return fresh;
  return new Response('离线，且资源尚未缓存。', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname.startsWith('/audio/') || request.headers.has('range')) return;
  // 离线页的连通性探针不进缓存，也不走缓存优先：它只关心此刻能不能打到网络。
  if (url.searchParams.has('offline-probe')) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(event));
  } else {
    event.respondWith(staleWhileRevalidate(event));
  }
});
`;
  return new Response(script, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });
};
