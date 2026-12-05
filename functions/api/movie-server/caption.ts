import { handleMovieCaptionProxy } from '../../../src/server/x8rrMoviesEngine';

export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleMovieCaptionProxy(context.request);
}
