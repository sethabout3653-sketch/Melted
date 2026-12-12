// Same-origin proxy for Steam store search (their API sends no CORS
// headers, so browsers can't call it directly). Returns slim items only.
export async function handleSteamCover(req: Request): Promise<Response> {
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'Content-Type': 'application/json',
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const urlObj = new URL(req.url);
  const title = String(urlObj.searchParams.get('title') || '').trim();
  if (!title) return new Response(JSON.stringify({ items: [] }), { status: 400, headers: cors });
  try {
    const r = await fetch(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=en&cc=US`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!r.ok) return new Response(JSON.stringify({ items: [] }), { status: 502, headers: cors });
    const data: any = await r.json().catch(() => null);
    const items = (Array.isArray(data?.items) ? data.items : []).map((i: any) => ({
      name: String(i?.name || ''),
      tiny_image: i?.tiny_image ? String(i.tiny_image) : undefined,
      capsule_image: i?.capsule_image ? String(i.capsule_image) : undefined,
    }));
    return new Response(JSON.stringify({ items }), {
      status: 200,
      headers: { ...cors, 'Cache-Control': 'public, max-age=86400' },
    });
  } catch {
    return new Response(JSON.stringify({ items: [] }), { status: 502, headers: cors });
  }
}

export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleSteamCover(context.request);
}
