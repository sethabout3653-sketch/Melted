import { handleMovieStreamProxy } from '../../../src/server/x8rrMoviesEngine';

export async function onRequest(context: { request: Request }): Promise<Response> {
  return handleMovieStreamProxy(context.request);
}
