// Cloudflare Workers & Pages /api/upload endpoint (unlimited chunked & streaming upload via Edge Cache)

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': '*',
};

interface UploadManifest {
  id: string;
  filename: string;
  mimeType: string;
  totalChunks: number;
  size: number;
}

const memoryFallbackStore = new Map<string, { manifest: UploadManifest; chunks: Uint8Array[] }>();

async function putCacheEntry(keyUrl: string, body: BodyInit, contentType: string): Promise<void> {
  try {
    const cache = (caches as any)?.default;
    if (cache) {
      await cache.put(
        keyUrl,
        new Response(body, {
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=31536000',
          },
        })
      );
    }
  } catch {}
}

async function getCacheEntry(keyUrl: string): Promise<Response | undefined> {
  try {
    const cache = (caches as any)?.default;
    if (cache) {
      const hit = await cache.match(keyUrl);
      if (hit) return hit;
    }
  } catch {}
  return undefined;
}

export async function onRequest(context: {
  request: Request;
  params?: { path?: string | string[] };
}): Promise<Response> {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const rawPath = context.params?.path
    ? Array.isArray(context.params.path)
      ? context.params.path.join('/')
      : context.params.path
    : url.pathname.replace(/^\/api\/upload\/?/, '');
  const uploadIdParam = decodeURIComponent(rawPath.split('/')[0] || '').trim();

  if (request.method === 'GET' || request.method === 'HEAD') {
    if (!uploadIdParam) {
      return new Response(JSON.stringify({ error: 'Missing upload id' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const memEntry = memoryFallbackStore.get(uploadIdParam);
    let manifest: UploadManifest | null = memEntry?.manifest || null;
    if (!manifest) {
      const metaRes = await getCacheEntry(`https://edge-uploads.internal/meta/${encodeURIComponent(uploadIdParam)}`);
      if (metaRes) {
        manifest = (await metaRes.json().catch(() => null)) as UploadManifest | null;
      }
    }

    if (!manifest) {
      return new Response('Upload not found', { status: 404, headers: CORS_HEADERS });
    }

    const safeDownloadName = manifest.filename.replace(/["\r\n]/g, '_');
    const outHeaders = {
      ...CORS_HEADERS,
      'Content-Type': manifest.mimeType || 'application/octet-stream',
      'Content-Length': String(manifest.size),
      'Content-Disposition': `inline; filename="${safeDownloadName}"`,
      'Cache-Control': 'public, max-age=86400',
    };

    if (request.method === 'HEAD') {
      return new Response(null, { status: 200, headers: outHeaders });
    }

    const { readable, writable } = new TransformStream();
    void (async () => {
      const writer = writable.getWriter();
      try {
        for (let i = 0; i < manifest!.totalChunks; i++) {
          if (memEntry?.chunks[i]) {
            await writer.write(memEntry.chunks[i]);
            continue;
          }
          const chunkRes = await getCacheEntry(
            `https://edge-uploads.internal/chunk/${encodeURIComponent(uploadIdParam)}/${i}`
          );
          if (chunkRes?.body) {
            const reader = chunkRes.body.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) await writer.write(value);
            }
          }
        }
      } catch {
      } finally {
        writer.close().catch(() => {});
      }
    })();

    return new Response(readable, { status: 200, headers: outHeaders });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }

  try {
    const ct = (request.headers.get('content-type') || '').toLowerCase();
    let filename = String(request.headers.get('x-filename') || url.searchParams.get('filename') || 'upload.bin');
    try {
      filename = decodeURIComponent(filename);
    } catch {}
    let mimeType = String(
      request.headers.get('x-mime-type') || url.searchParams.get('mimeType') || 'application/octet-stream'
    );

    if (ct.includes('application/json')) {
      const body = (await request.json().catch(() => ({}))) as any;
      filename = String(body?.filename || filename);
      mimeType = String(body?.mimeType || mimeType);
      const cleanBase64 = String(body?.base64Data || '').replace(/^data:[^;]+;base64,/, '');
      const binStr = atob(cleanBase64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      const id = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const manifest: UploadManifest = { id, filename, mimeType, totalChunks: 1, size: bytes.byteLength };
      await putCacheEntry(`https://edge-uploads.internal/chunk/${id}/0`, bytes, 'application/octet-stream');
      await putCacheEntry(`https://edge-uploads.internal/meta/${id}`, JSON.stringify(manifest), 'application/json');
      if (bytes.byteLength <= 16 * 1024 * 1024) {
        memoryFallbackStore.set(id, { manifest, chunks: [bytes] });
      }
      return new Response(
        JSON.stringify({ success: true, url: `/api/upload/${id}`, filename, size: bytes.byteLength, mimeType }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const rawUploadId = String(request.headers.get('x-upload-id') || url.searchParams.get('uploadId') || '').replace(
      /[^a-zA-Z0-9_-]/g,
      ''
    );
    const chunkIndex = Number(request.headers.get('x-chunk-index') ?? url.searchParams.get('chunkIndex') ?? -1);
    const totalChunks = Number(request.headers.get('x-total-chunks') ?? url.searchParams.get('totalChunks') ?? -1);
    const declaredTotalSize = Number(request.headers.get('x-total-size') ?? url.searchParams.get('totalSize') ?? 0);

    const chunkBytes = new Uint8Array(await request.arrayBuffer());

    if (rawUploadId && chunkIndex >= 0 && totalChunks >= 1) {
      await putCacheEntry(
        `https://edge-uploads.internal/chunk/${encodeURIComponent(rawUploadId)}/${chunkIndex}`,
        chunkBytes,
        'application/octet-stream'
      );

      if (chunkIndex < totalChunks - 1) {
        return new Response(
          JSON.stringify({
            success: true,
            partial: true,
            chunkIndex,
            totalChunks,
            chunkBytes: chunkBytes.byteLength,
          }),
          { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const manifest: UploadManifest = {
        id: rawUploadId,
        filename,
        mimeType,
        totalChunks,
        size: declaredTotalSize || chunkBytes.byteLength * totalChunks,
      };
      await putCacheEntry(
        `https://edge-uploads.internal/meta/${encodeURIComponent(rawUploadId)}`,
        JSON.stringify(manifest),
        'application/json'
      );

      return new Response(
        JSON.stringify({
          success: true,
          url: `/api/upload/${rawUploadId}`,
          filename,
          size: manifest.size,
          mimeType,
        }),
        { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const id = `up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const manifest: UploadManifest = { id, filename, mimeType, totalChunks: 1, size: chunkBytes.byteLength };
    await putCacheEntry(`https://edge-uploads.internal/chunk/${id}/0`, chunkBytes, 'application/octet-stream');
    await putCacheEntry(`https://edge-uploads.internal/meta/${id}`, JSON.stringify(manifest), 'application/json');
    if (chunkBytes.byteLength <= 16 * 1024 * 1024) {
      memoryFallbackStore.set(id, { manifest, chunks: [chunkBytes] });
    }

    return new Response(
      JSON.stringify({
        success: true,
        url: `/api/upload/${id}`,
        filename,
        size: chunkBytes.byteLength,
        mimeType,
      }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Upload failed' }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
}
