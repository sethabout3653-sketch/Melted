import { proxyFirebaseAuthRequest } from '../../utils/firebaseAuthProxy';

export async function onRequest(context: { request: Request }): Promise<Response> {
  return proxyFirebaseAuthRequest(context.request);
}
