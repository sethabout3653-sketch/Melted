import { handleMovieStreamProxy } from '../../src/server/providers';

export const config = {
  maxDuration: 30,
};

async function toWebRequest(req: any): Promise<Request> {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  const urlObj = new URL(req.url || '/', `${proto}://${host}`);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (v === undefined) continue;
    headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
  }
  return new Request(urlObj.href, {
    method: req.method || 'GET',
    headers,
  });
}

export default async function handler(req: any, res: any) {
  try {
    const webReq = await toWebRequest(req);
    const webRes = await handleMovieStreamProxy(webReq);
    res.statusCode = webRes.status;
    webRes.headers.forEach((val: string, key: string) => {
      if (key.toLowerCase() === 'transfer-encoding') return;
      res.setHeader(key, val);
    });
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    const outBuf = Buffer.from(await webRes.arrayBuffer());
    return res.end(outBuf);
  } catch (err: any) {
    res.statusCode = 502;
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.end(err?.message || 'Movie stream proxy error');
  }
}
