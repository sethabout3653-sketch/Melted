import { handleScramjetCookieEndpoint } from '../worker/scramjetEdgeProxy';

export async function onRequest(context: { request: Request; env?: any }): Promise<Response> {
  return handleScramjetCookieEndpoint(context.request, context.env);
}
