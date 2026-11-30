import { handleYoutubeSessionEndpoint } from '../../worker/sethjetEdgeProxy';

export default async function handler(req: any, res: any) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  const fullUrl = `${proto}://${host}${req.url || '/api/rh/youtube-session'}`;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers || {})) {
    if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
  }

  const webRes = await handleYoutubeSessionEndpoint(
    new Request(fullUrl, { method: req.method || 'GET', headers }),
    { RAMMERHEAD_ORIGIN: process.env.RAMMERHEAD_ORIGIN }
  );
  res.statusCode = webRes.status;
  webRes.headers.forEach((val, key) => res.setHeader(key, val));
  return res.end(await webRes.text());
}
