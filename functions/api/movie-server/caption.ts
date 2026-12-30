import { handleMovieCaptionProxy } from '../../../src/server/providers';

export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleMovieCaptionProxy(context.request);
}
