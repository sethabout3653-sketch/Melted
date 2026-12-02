// Safe Cloudflare Cache API (caches.default) helper for Workers and Pages Functions.
// Degrades cleanly to pass-through outside Cloudflare runtimes.

export async function withCloudflareEdgeCache(
  request: Request,
  compute: () => Promise<Response>,
  ttlSeconds = 86400
): Promise<Response> {
  if (request.method !== 'GET') {
    return compute();
  }

  let cache: Cache | null = null;
  let cacheKey: Request | null = null;

  try {
    const cfCaches = (globalThis as any).caches;
    if (cfCaches && cfCaches.default) {
      cache = cfCaches.default as Cache;
      cacheKey = new Request(request.url, { method: 'GET' });
      const cached = await cache.match(cacheKey);
      if (cached) {
        return cached;
      }
    }
  } catch {
    cache = null;
  }

  const response = await compute();

  if (cache && cacheKey && response.ok && response.status === 200) {
    try {
      const headers = new Headers(response.headers);
      if (!headers.has('Cache-Control')) {
        headers.set('Cache-Control', `public, max-age=${ttlSeconds}`);
      }
      const cacheable = new Response(response.clone().body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
      void cache.put(cacheKey, cacheable).catch(() => {});
    } catch {}
  }

  return response;
}
