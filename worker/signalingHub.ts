import { CfHubCore, type CfDurableObjectState } from './cfHubCore';

// Durable Object: Hibernation-enabled WebSocket & REST presence/signaling hub for Cloudflare Workers & Pages
export class SignalingHub {
  private readonly hub: CfHubCore;
  public readonly ctx?: CfDurableObjectState;
  public readonly env?: unknown;

  constructor(ctx?: CfDurableObjectState, env?: unknown) {
    this.ctx = ctx;
    this.env = env;
    this.hub = new CfHubCore(ctx);

    const reqRespCtor = (globalThis as any).WebSocketRequestResponsePair;
    if (reqRespCtor && typeof this.ctx?.setWebSocketAutoResponse === 'function') {
      try {
        this.ctx.setWebSocketAutoResponse(new reqRespCtor('{"type":"PING"}', '{"type":"PONG"}'));
      } catch {}
    }

    if (typeof this.ctx?.blockConcurrencyWhile === 'function') {
      void this.ctx.blockConcurrencyWhile(async () => {
        await this.hub.hydrate();
      });
    }
  }

  async fetch(request: Request): Promise<Response> {
    await this.hub.ensureHydrated();
    return this.hub.handleRequest(request);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.hub.ensureHydrated();
    await this.hub.handleWebSocketMessage(ws, message);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, _wasClean: boolean): Promise<void> {
    await this.hub.ensureHydrated();
    await this.hub.handleWebSocketClose(ws, code, reason);
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    await this.hub.ensureHydrated();
    await this.hub.handleWebSocketClose(ws, 1011, 'WebSocket error');
  }

  async alarm(): Promise<void> {
    await this.hub.ensureHydrated();
    await this.hub.handleAlarm();
  }
}
