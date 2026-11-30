import { handleSethjetCookieEndpoint } from '../worker/sethjetEdgeProxy';

export async function onRequest(context: { request: Request; env?: any }): Promise<Response> {
  return handleSethjetCookieEndpoint(context.request, context.env);
}
