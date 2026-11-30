import { handleSethjetEdgeProxy } from '../../worker/sethjetEdgeProxy';

export async function onRequest(context: {
  request: Request;
  env?: any;
  waitUntil?: (p: Promise<any>) => void;
}): Promise<Response> {
  return handleSethjetEdgeProxy(context.request, context.env, context.waitUntil);
}
