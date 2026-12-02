import { handleScramjetEdgeProxy } from '../worker/scramjetEdgeProxy';

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req: any): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

export default async function handler(req: any, res: any) {
  try {
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
    const urlObj = new URL(req.url || '/', `${proto}://${host}`);

    const sjPrefix = urlObj.searchParams.get('__sj_prefix');
    const sjRest = urlObj.searchParams.get('__sj_rest');
    if (sjPrefix !== null && sjRest !== null) {
      urlObj.searchParams.delete('__sj_prefix');
      urlObj.searchParams.delete('__sj_rest');
      const cleanPrefix = sjPrefix.endsWith('/') ? sjPrefix : `${sjPrefix}/`;
      urlObj.pathname = `${cleanPrefix}${sjRest.replace(/^\/+/, '')}`;
    }

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers || {})) {
      if (v === undefined) continue;
      headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }

    const body = await readRawBody(req);
    const webReq = new Request(urlObj.href, {
      method: req.method || 'GET',
      headers,
      body: body && body.length > 0 ? new Uint8Array(body) : undefined,
    });

    const webRes = await handleScramjetEdgeProxy(webReq);
    res.statusCode = webRes.status;
    webRes.headers.forEach((val: string, key: string) => {
      if (key.toLowerCase() === 'transfer-encoding') return;
      res.setHeader(key, val);
    });
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    return res.end(outBuf);
  } catch (err: any) {
    res.statusCode = 502;
    return res.end(err?.message || 'Scramjet Vercel proxy error');
  }
}
