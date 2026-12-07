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
    const body = (await context.request.json().catch(() => ({}))) as {
      requestKey?: string;
      botguardResponse?: string;
    };
    const requestKey = String(body?.requestKey || 'O43z0dpjhgX20SCx4KAo');
    const botguardResponse = String(body?.botguardResponse || '');
    if (!botguardResponse) {
      return Response.json(
        { ok: false },
        { status: 400, headers: { 'Access-Control-Allow-Origin': '*' } }
      );
    }

    const waaRes = await fetch(
      'https://jnn-pa.googleapis.com/$rpc/google.internal.waa.v1.Waa/GenerateIT',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json+protobuf',
          'x-goog-api-key': 'AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw',
          'x-user-agent': 'grpc-web-javascript/0.1',
        },
        body: JSON.stringify([requestKey, botguardResponse]),
      }
    );
    if (!waaRes.ok) {
      return Response.json({ ok: false }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    const data = (await waaRes.json()) as [string?, number?, number?, string?];
    return Response.json(
      {
        ok: Boolean(data?.[0] || data?.[3]),
        integrityToken: data?.[0] || undefined,
        estimatedTtlSecs: data?.[1] || 43200,
        mintRefreshThreshold: data?.[2] || 0,
        websafeFallbackToken: data?.[3] || undefined,
      },
      { headers: { 'Access-Control-Allow-Origin': '*' } }
    );
  } catch {
    return Response.json({ ok: false }, { headers: { 'Access-Control-Allow-Origin': '*' } });
  }
}
