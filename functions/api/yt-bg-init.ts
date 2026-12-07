import { createYoutubeBotguardChallenge } from '../../src/server/youtubeBoost';

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

export async function onRequest(context: { request: Request }) {
  if (context.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    });
  }

  try {
    const edgeFetch: typeof fetch = (input, init) => fetch(input, init);
    const challenge = await createYoutubeBotguardChallenge(edgeFetch);
    if (!challenge) {
      return Response.json({ ok: false }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    const scriptRes = await fetch(challenge.interpreterUrl, {
      headers: { 'User-Agent': CHROME_UA },
    });
    if (!scriptRes.ok) {
      return Response.json({ ok: false }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    const interpreterJs = await scriptRes.text();
    return Response.json(
      {
        ok: true,
        visitorData: challenge.visitorData,
        requestKey: challenge.requestKey || 'O43z0dpjhgX20SCx4KAo',
        globalName: challenge.globalName,
        program: challenge.program,
        interpreterJs,
      },
      { headers: { 'Access-Control-Allow-Origin': '*' } }
    );
  } catch {
    return Response.json({ ok: false }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  }
}
