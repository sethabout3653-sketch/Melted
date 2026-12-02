export async function onRequest(context: {
  request: Request;
  next: () => Promise<Response>;
}): Promise<Response> {
  const url = new URL(context.request.url);
  if (/\.(js|wasm|map|css)$/i.test(url.pathname)) {
    return context.next();
  }
  const rest = url.pathname.slice('/scramjet/'.length);
  return Response.redirect(`${url.origin}/scramjet-http/${rest}${url.search}`, 307);
}
