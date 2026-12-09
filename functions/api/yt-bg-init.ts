export async function onRequest(_context: { request: Request }): Promise<Response> {
  return new Response(JSON.stringify({ ok: false, disabled: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
