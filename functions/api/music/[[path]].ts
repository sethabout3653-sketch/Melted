import { handleMusicWorkerRequest } from '../../../src/server/x8rrMusicWorker';

export async function onRequest(context: {
  request: Request;
  env?: Record<string, string | undefined>;
  params?: { path?: string | string[] };
}): Promise<Response> {
  const url = new URL(context.request.url);
  const rawPath = context.params?.path
    ? Array.isArray(context.params.path)
      ? context.params.path.join('/')
      : context.params.path
    : url.pathname.replace(/^\/api\/music\/?/, '');
  return handleMusicWorkerRequest(context.request, rawPath, context.env);
}
