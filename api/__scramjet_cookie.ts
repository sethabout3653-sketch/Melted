import { handleScramjetCookieEndpoint } from '../worker/scramjetEdgeProxy';

export default async function handler(req: any, res: any) {
  try {
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
    const fullUrl = `${proto}://${host}${req.url || '/__scramjet_cookie'}`;

    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers || {})) {
      if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    }

    let bodyStr: string | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (req.body && typeof req.body === 'object') {
        bodyStr = JSON.stringify(req.body);
      } else if (typeof req.body === 'string') {
        bodyStr = req.body;
      }
    }

    const webRes = await handleScramjetCookieEndpoint(
      new Request(fullUrl, { method: req.method || 'POST', headers, body: bodyStr })
    );
    res.statusCode = webRes.status;
    webRes.headers.forEach((val: string, key: string) => res.setHeader(key, val));
    return res.end(await webRes.text());
  } catch {
    res.statusCode = 400;
    return res.end(JSON.stringify({ ok: false }));
  }
}
