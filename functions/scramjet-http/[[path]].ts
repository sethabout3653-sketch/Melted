import { handleScramjetEdgeProxy } from '../../worker/scramjetEdgeProxy';

export async function onRequest(context: {
  request: Request;
  env?: any;
  waitUntil?: (p: Promise<any>) => void;
}): Promise<Response> {
  return handleScramjetEdgeProxy(context.request, context.env, context.waitUntil);
}
