import { handleYoutubeSessionEndpoint } from '../../../worker/sethjetEdgeProxy';

export async function onRequest(context: { request: Request; env?: any }): Promise<Response> {
  return handleYoutubeSessionEndpoint(context.request, context.env);
}
