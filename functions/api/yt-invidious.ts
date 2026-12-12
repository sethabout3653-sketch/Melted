import { handleInvidiousExtract } from '../../src/server/youtubeInnertubeEngine';

export async function onRequest(context: {
  request: Request;
  env?: { INVIDIOUS_INSTANCE?: string };
  params?: any;
}): Promise<Response> {
  return handleInvidiousExtract(context.request, context.env?.INVIDIOUS_INSTANCE);
}
