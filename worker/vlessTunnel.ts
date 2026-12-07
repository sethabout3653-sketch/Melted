// VLESS-over-WebSocket handler for Cloudflare Workers (EdgeTunnel protocol)
// Only active for /ws-tunnel* and /107d40d6-e26e-4491-8a1d-d9856434f899

export const VLESS_USER_ID = '107d40d6-e26e-4491-8a1d-d9856434f899';
export const VLESS_CONFIG_PATH = `/${VLESS_USER_ID}`;
export const VLESS_WS_PREFIX = '/ws-tunnel';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidBytesToString(arr: Uint8Array, offset = 0): string {
  const hex: string[] = [];
  for (let i = 0; i < 16; i++) {
    hex.push(arr[offset + i].toString(16).padStart(2, '0'));
  }
  const s = `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
  if (!UUID_REGEX.test(s)) throw new Error('Invalid UUID');
  return s.toLowerCase();
}

function base64ToArrayBuffer(b64Str: string): { earlyData?: ArrayBuffer; error?: Error } {
  if (!b64Str) return {};
  try {
    const normalized = b64Str.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return { earlyData: bytes.buffer };
  } catch (error) {
    return { error: error as Error };
  }
}

function safeCloseWebSocket(socket: WebSocket) {
  try {
    if (socket.readyState === 1 || socket.readyState === 0) {
      socket.close();
    }
  } catch {}
}

function makeReadableWebSocketStream(
  webSocketServer: WebSocket,
  earlyDataHeader: string
): ReadableStream<Uint8Array> {
  let canceled = false;
  return new ReadableStream<Uint8Array>({
    start(controller) {
      webSocketServer.addEventListener('message', (event) => {
        if (canceled) return;
        const data = event.data;
        if (data instanceof ArrayBuffer) {
          controller.enqueue(new Uint8Array(data));
        } else if (ArrayBuffer.isView(data)) {
          controller.enqueue(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
        }
      });
      webSocketServer.addEventListener('close', () => {
        safeCloseWebSocket(webSocketServer);
        if (!canceled) {
          canceled = true;
          try { controller.close(); } catch {}
        }
      });
      webSocketServer.addEventListener('error', (err) => {
        if (!canceled) {
          canceled = true;
          try { controller.error(err); } catch {}
        }
      });

      const { earlyData, error } = base64ToArrayBuffer(earlyDataHeader);
      if (error) {
        canceled = true;
        try { controller.error(error); } catch {}
      } else if (earlyData) {
        controller.enqueue(new Uint8Array(earlyData));
      }
    },
    cancel() {
      canceled = true;
      safeCloseWebSocket(webSocketServer);
    },
  });
}

function parseVlessHeader(chunk: Uint8Array, expectedUserId: string) {
  if (chunk.byteLength < 24) {
    return { hasError: true as const, message: 'invalid data' };
  }

  const version = chunk[0];
  let isValidUser = false;
  try {
    const parsedUuid = uuidBytesToString(chunk, 1);
    isValidUser = parsedUuid === expectedUserId.toLowerCase();
  } catch {
    isValidUser = false;
  }

  if (!isValidUser) {
    return { hasError: true as const, message: 'invalid user' };
  }

  const optLength = chunk[17];
  const commandIdx = 18 + optLength;
  if (commandIdx + 4 > chunk.byteLength) {
    return { hasError: true as const, message: 'invalid command header' };
  }

  const command = chunk[commandIdx];
  const isUDP = command === 2;
  if (command !== 1 && command !== 2) {
    return { hasError: true as const, message: `command ${command} is not supported` };
  }

  const portIndex = commandIdx + 1;
  const portRemote = (chunk[portIndex] << 8) | chunk[portIndex + 1];
  const addressIndex = portIndex + 2;
  const addressType = chunk[addressIndex];

  let addressValueIndex = addressIndex + 1;
  let addressLength = 0;
  let addressValue = '';

  switch (addressType) {
    case 1: {
      addressLength = 4;
      if (addressValueIndex + addressLength > chunk.byteLength) {
        return { hasError: true as const, message: 'invalid ipv4 length' };
      }
      addressValue = Array.from(chunk.subarray(addressValueIndex, addressValueIndex + addressLength)).join('.');
      break;
    }
    case 2: {
      addressLength = chunk[addressValueIndex];
      addressValueIndex += 1;
      if (addressValueIndex + addressLength > chunk.byteLength) {
        return { hasError: true as const, message: 'invalid domain length' };
      }
      addressValue = new TextDecoder().decode(
        chunk.subarray(addressValueIndex, addressValueIndex + addressLength)
      );
      break;
    }
    case 3: {
      addressLength = 16;
      if (addressValueIndex + addressLength > chunk.byteLength) {
        return { hasError: true as const, message: 'invalid ipv6 length' };
      }
      const view = new DataView(chunk.buffer, chunk.byteOffset + addressValueIndex, 16);
      const parts: string[] = [];
      for (let i = 0; i < 8; i++) {
        parts.push(view.getUint16(i * 2).toString(16));
      }
      addressValue = parts.join(':');
      break;
    }
    default:
      return { hasError: true as const, message: `invalid addressType ${addressType}` };
  }

  if (!addressValue) {
    return { hasError: true as const, message: 'addressValue is empty' };
  }

  return {
    hasError: false as const,
    addressRemote: addressValue,
    addressType,
    portRemote,
    rawDataIndex: addressValueIndex + addressLength,
    vlessVersion: new Uint8Array([version]),
    isUDP,
  };
}

async function openCfSocket(hostname: string, port: number) {
  // @ts-ignore resolved by Cloudflare Workers runtime
  const cf = await import('cloudflare:sockets');
  return cf.connect({ hostname, port });
}

async function pipeRemoteToWs(
  remoteSocket: any,
  webSocket: WebSocket,
  vlessResponseHeader: Uint8Array | null,
  retry: (() => Promise<void>) | null
) {
  let hasIncomingData = false;
  let headerSent = false;

  await remoteSocket.readable.pipeTo(
    new WritableStream<Uint8Array>({
      async write(chunk) {
        hasIncomingData = true;
        if (webSocket.readyState !== 1) return;
        if (!headerSent && vlessResponseHeader) {
          headerSent = true;
          const combined = new Uint8Array(vlessResponseHeader.length + chunk.length);
          combined.set(vlessResponseHeader, 0);
          combined.set(chunk, vlessResponseHeader.length);
          webSocket.send(combined);
        } else {
          webSocket.send(chunk);
        }
      },
      close() {
        if (!hasIncomingData && retry) return;
        safeCloseWebSocket(webSocket);
      },
      abort() {
        safeCloseWebSocket(webSocket);
      },
    })
  );

  if (!hasIncomingData && retry) {
    await retry();
  }
}

async function handleUdpDnsOutbound(webSocket: WebSocket, vlessResponseHeader: Uint8Array) {
  let isHeaderSent = false;
  const transformStream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      for (let i = 0; i < chunk.byteLength; ) {
        if (i + 2 > chunk.byteLength) break;
        const len = (chunk[i] << 8) | chunk[i + 1];
        if (i + 2 + len > chunk.byteLength) break;
        controller.enqueue(chunk.subarray(i + 2, i + 2 + len));
        i += 2 + len;
      }
    },
  });

  transformStream.readable
    .pipeTo(
      new WritableStream<Uint8Array>({
        async write(dnsQuery) {
          const resp = await fetch('https://1.1.1.1/dns-query', {
            method: 'POST',
            headers: { 'content-type': 'application/dns-message' },
            body: dnsQuery,
          });
          const buf = new Uint8Array(await resp.arrayBuffer());
          const lenBytes = new Uint8Array([(buf.byteLength >> 8) & 0xff, buf.byteLength & 0xff]);
          if (webSocket.readyState !== 1) return;
          if (!isHeaderSent) {
            isHeaderSent = true;
            const out = new Uint8Array(vlessResponseHeader.length + 2 + buf.length);
            out.set(vlessResponseHeader, 0);
            out.set(lenBytes, vlessResponseHeader.length);
            out.set(buf, vlessResponseHeader.length + 2);
            webSocket.send(out);
          } else {
            const out = new Uint8Array(2 + buf.length);
            out.set(lenBytes, 0);
            out.set(buf, 2);
            webSocket.send(out);
          }
        },
      })
    )
    .catch(() => {});

  const writer = transformStream.writable.getWriter();
  return {
    write(chunk: Uint8Array) {
      return writer.write(chunk);
    },
  };
}

function handleVlessWebSocket(request: Request, env: { PROXYIP?: string; UUID?: string }): Response {
  const userID = (env?.UUID || VLESS_USER_ID).trim();
  const proxyIP = (env?.PROXYIP || '').trim();

  const pair = new (globalThis as any).WebSocketPair();
  const client: WebSocket = pair[0];
  const server: WebSocket = pair[1];
  (server as any).accept();

  const earlyDataHeader = request.headers.get('sec-websocket-protocol') || '';
  const readableWs = makeReadableWebSocketStream(server, earlyDataHeader);

  let remoteSocketWrapper: { value: any } = { value: null };
  let udpWrite: ((chunk: Uint8Array) => Promise<void>) | null = null;
  let isDns = false;

  readableWs
    .pipeTo(
      new WritableStream<Uint8Array>({
        async write(chunk) {
          if (isDns && udpWrite) {
            return udpWrite(chunk);
          }
          if (remoteSocketWrapper.value) {
            const writer = remoteSocketWrapper.value.writable.getWriter();
            await writer.write(chunk);
            writer.releaseLock();
            return;
          }

          const parsed = parseVlessHeader(chunk, userID);
          if (parsed.hasError) {
            throw new Error(parsed.message);
          }

          const vlessResponseHeader = new Uint8Array([parsed.vlessVersion[0], 0]);
          const rawClientData = chunk.subarray(parsed.rawDataIndex);

          if (parsed.isUDP) {
            if (parsed.portRemote === 53) {
              isDns = true;
              const udp = await handleUdpDnsOutbound(server, vlessResponseHeader);
              udpWrite = udp.write;
              await udpWrite(rawClientData);
              return;
            }
            throw new Error('UDP proxy is only enabled for DNS (port 53)');
          }

          const connectAndWrite = async (address: string, port: number) => {
            const tcpSocket = await openCfSocket(address, port);
            remoteSocketWrapper.value = tcpSocket;
            const writer = tcpSocket.writable.getWriter();
            if (rawClientData.byteLength > 0) {
              await writer.write(rawClientData);
            }
            writer.releaseLock();
            return tcpSocket;
          };

          const retryViaProxyIp = async () => {
            if (!proxyIP) {
              safeCloseWebSocket(server);
              return;
            }
            const [pHost, pPort] = proxyIP.split(':');
            const tcpSocket = await connectAndWrite(
              pHost || parsed.addressRemote,
              pPort ? Number(pPort) : parsed.portRemote
            );
            tcpSocket.closed.catch(() => {}).finally(() => safeCloseWebSocket(server));
            await pipeRemoteToWs(tcpSocket, server, vlessResponseHeader, null);
          };

          const primarySocket = await connectAndWrite(parsed.addressRemote, parsed.portRemote);
          await pipeRemoteToWs(primarySocket, server, vlessResponseHeader, retryViaProxyIp);
        },
        close() {},
        abort() {},
      })
    )
    .catch(() => {
      safeCloseWebSocket(server);
    });

  return new Response(null, {
    status: 101,
    // @ts-ignore Cloudflare Workers ResponseInit.webSocket
    webSocket: client,
  });
}

function renderVlessConfigResponse(hostName: string, userID: string): Response {
  const wsPath = encodeURIComponent(VLESS_WS_PREFIX); // %2Fws-tunnel
  const vlessLink = `vless://${userID}@${hostName}:443?encryption=none&security=tls&sni=${hostName}&fp=randomized&type=ws&host=${hostName}&path=${wsPath}#${encodeURIComponent(hostName)}`;
  const body = `VLESS Configuration (${hostName})

URI:
${vlessLink}

UUID: ${userID}
Host / SNI: ${hostName}
Port: 443
Network: ws
Path: ${VLESS_WS_PREFIX}
TLS: true
`;
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function handleVlessTunnelRequest(
  request: Request,
  env: { PROXYIP?: string; UUID?: string }
): Promise<Response | null> {
  const url = new URL(request.url);
  const reqPath = url.pathname || '';
  const userID = (env?.UUID || VLESS_USER_ID).trim();

  if (reqPath.startsWith(VLESS_WS_PREFIX)) {
    const upgradeHeader = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgradeHeader === 'websocket') {
      return handleVlessWebSocket(request, env);
    }
    return new Response('Expected WebSocket Upgrade for VLESS tunnel', { status: 426 });
  }

  if (reqPath === VLESS_CONFIG_PATH || reqPath === `${VLESS_CONFIG_PATH}/`) {
    const hostName = request.headers.get('Host') || url.host;
    return renderVlessConfigResponse(hostName, userID);
  }

  return null;
}
