import { handleMovieStreamProxy } from '../../../src/server/providers';

export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleMovieStreamProxy(context.request);
}
