importScripts('/controller/controller.sw.js');
importScripts('/uv/uv.bundle.js');
importScripts('/uv/uv.config.js');
importScripts('/uv/uv.sw.js');

const uvServiceWorker = new self.UVServiceWorker(self.__uv$config);

let cachedYtPoContext = null;

self.addEventListener('message', (event) => {
  const data = event?.data;
  if (data && data.type === 'FROST_YT_PO_CONTEXT') {
    cachedYtPoContext = {
      visitorData: String(data.visitorData || '').trim(),
      poToken: String(data.poToken || '').trim(),
      expiresAt: Date.now() + 20 * 60 * 1000,
    };
  }
});

function isYtHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    host.endsWith('.youtu.be') ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com') ||
    host === 'youtubei.googleapis.com' ||
    host === 'googlevideo.com' ||
    host.endsWith('.googlevideo.com')
  );
}

function uint8ToBase64Sw(bytes) {
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return btoa(binary);
}

async function fallbackUvFetchViaServer(url, init) {
  const remoteUrl = url instanceof URL ? url : new URL(String(url));
  if (remoteUrl.protocol === 'blob:') {
    const blobRes = await fetch(remoteUrl.href);
    const hdrObj = Object.fromEntries(blobRes.headers.entries());
    const wrapped = new Response(blobRes.body, {
      status: blobRes.status,
      statusText: blobRes.statusText,
      headers: blobRes.headers,
    });
    wrapped.rawHeaders = hdrObj;
    wrapped.finalURL = remoteUrl.href;
    return wrapped;
  }

  const method = String(init?.method || 'GET').toUpperCase();
  const hdrEntries = [];
  if (init?.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((v, k) => hdrEntries.push([k, v]));
    } else if (Array.isArray(init.headers)) {
      for (const [k, v] of init.headers) hdrEntries.push([String(k), String(v)]);
    } else {
      for (const [k, v] of Object.entries(init.headers)) {
        if (v != null) hdrEntries.push([k, Array.isArray(v) ? v.join(', ') : String(v)]);
      }
    }
  }

  if (
    isYtHost(remoteUrl.hostname) &&
    cachedYtPoContext &&
    cachedYtPoContext.expiresAt > Date.now()
  ) {
    if (cachedYtPoContext.poToken && !hdrEntries.some(([k]) => k.toLowerCase() === 'x-yt-potoken')) {
      hdrEntries.push(['x-yt-potoken', cachedYtPoContext.poToken]);
    }
    if (cachedYtPoContext.visitorData && !hdrEntries.some(([k]) => k.toLowerCase() === 'x-yt-visitor-data')) {
      hdrEntries.push(['x-yt-visitor-data', cachedYtPoContext.visitorData]);
    }
  }

  let bodyBase64 = null;
  if (init?.body != null && method !== 'GET' && method !== 'HEAD') {
    const buf =
      init.body instanceof Blob
        ? new Uint8Array(await init.body.arrayBuffer())
        : init.body instanceof ArrayBuffer
          ? new Uint8Array(init.body)
          : typeof init.body === 'string'
            ? new TextEncoder().encode(init.body)
            : new Uint8Array(await new Response(init.body).arrayBuffer());
    if (buf.byteLength > 0) {
      bodyBase64 = uint8ToBase64Sw(buf);
    }
  }

  const res = await fetch('/api/scramjet-http-fallback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: remoteUrl.href,
      method,
      headers: hdrEntries,
      bodyBase64,
    }),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`HTTP fallback status ${res.status}`);
  }

  const rawBytes = new Uint8Array(await res.arrayBuffer());
  const view = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
  const metaLen = view.getUint32(0, false);
  const meta = JSON.parse(new TextDecoder().decode(rawBytes.subarray(4, 4 + metaLen)));
  const payload = rawBytes.subarray(4 + metaLen);

  const rawHeaders = {};
  const setCookies = [];
  for (const [k, v] of meta.headers || []) {
    const lower = String(k || '').toLowerCase().trim();
    if (!lower) continue;
    if (lower === 'set-cookie') {
      setCookies.push(String(v));
    } else if (typeof rawHeaders[lower] === 'string') {
      rawHeaders[lower] = `${rawHeaders[lower]}, ${String(v)}`;
    } else {
      rawHeaders[lower] = String(v);
    }
  }
  if (setCookies.length === 1) rawHeaders['set-cookie'] = setCookies[0];
  else if (setCookies.length > 1) rawHeaders['set-cookie'] = setCookies;

  const isNullBody = meta.status === 101 || meta.status === 204 || meta.status === 205 || meta.status === 304 || method === 'HEAD';
  const wrapped = new Response(isNullBody ? null : payload, {
    status: meta.status,
    statusText: meta.statusText || '',
    headers: new Headers(rawHeaders),
  });
  wrapped.rawHeaders = rawHeaders;
  wrapped.finalURL = remoteUrl.href;
  return wrapped;
}

if (uvServiceWorker.bareClient && typeof uvServiceWorker.bareClient.fetch === 'function') {
  const origBareFetch = uvServiceWorker.bareClient.fetch.bind(uvServiceWorker.bareClient);
  uvServiceWorker.bareClient.fetch = async (url, init) => {
    try {
      return await Promise.race([
        origBareFetch(url, init),
        new Promise((_, reject) => setTimeout(() => reject(new Error('bare-mux timeout')), 3500)),
      ]);
    } catch {
      return fallbackUvFetchViaServer(url, init);
    }
  };
}

uvServiceWorker.on('request', (event) => {
  try {
    const reqData = event?.data;
    const remoteUrl = reqData?.url;
    if (!remoteUrl || !cachedYtPoContext || cachedYtPoContext.expiresAt <= Date.now()) {
      return;
    }
    if (!isYtHost(remoteUrl.hostname)) return;

    if (cachedYtPoContext.poToken && !reqData.headers['x-yt-potoken']) {
      reqData.headers['x-yt-potoken'] = cachedYtPoContext.poToken;
    }
    if (cachedYtPoContext.visitorData && !reqData.headers['x-yt-visitor-data']) {
      reqData.headers['x-yt-visitor-data'] = cachedYtPoContext.visitorData;
    }
  } catch {}
});

self.addEventListener('fetch', (event) => {
  if (uvServiceWorker.route(event)) {
    event.respondWith(uvServiceWorker.fetch(event));
    return;
  }
  if (self.$scramjetController.shouldRoute(event)) {
    event.respondWith(self.$scramjetController.route(event));
  }
});

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
