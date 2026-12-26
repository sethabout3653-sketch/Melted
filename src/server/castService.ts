import dgram from 'node:dgram';
import net from 'node:net';
import crypto from 'node:crypto';
import type express from 'express';

export type CastDeviceProtocol =
  | 'chromecast'
  | 'roku'
  | 'newline'
  | 'airplay'
  | 'dlna'
  | 'dial';

export interface DiscoveredCastDevice {
  id: string;
  name: string;
  protocol: CastDeviceProtocol;
  ip: string;
  port: number;
  model?: string;
  manufacturer?: string;
  serviceType?: string;
  avTransportUrl?: string;
  renderingControlUrl?: string;
  capabilities: Array<'video' | 'hls' | 'audio'>;
  source: 'mdns' | 'ssdp' | 'probe';
}

export interface CastCaptionTrack {
  id: string;
  url: string;
  label: string;
  lang?: string;
}

export interface CastRoomMedia {
  url: string;
  directUrl?: string;
  streamType?: 'hls' | 'file';
  title: string;
  subtitle?: string;
  artwork?: string;
  isLive?: boolean;
  captions?: CastCaptionTrack[];
  activeCaptionId?: string;
}

export interface CastRoomState {
  code: string;
  createdAt: number;
  updatedAt: number;
  receiversCount: number;
  media: CastRoomMedia | null;
  paused: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  commandSeq: number;
  pendingSeek?: number | null;
  pendingSeekSeq?: number;
}

// ---------- LAN Safety Helpers ----------

export function isAllowedLanHost(rawHost: string): boolean {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal')
  ) {
    return false;
  }

  const ipVer = net.isIP(host);
  if (ipVer === 4) {
    const parts = host.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
    const [a, b] = parts;
    // Block loopback (127.0.0.0/8), unspecified (0.0.0.0/8), cloud metadata/link-local (169.254.0.0/16), multicast (224+)
    if (a === 0 || a === 127 || (a === 169 && b === 254) || a >= 224) return false;
    // Strictly allow RFC1918 LAN IPv4 addresses
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }

  if (ipVer === 6) {
    // Allow ULA fc00::/7 only (no ::1 or fe80:: link-local)
    return (host.startsWith('fc') || host.startsWith('fd')) && host !== '::1';
  }

  // Allow valid mDNS .local hostnames (e.g., living-room-tv.local)
  if (/^[a-z0-9][a-z0-9-]{0,62}\.local$/i.test(host)) {
    return true;
  }

  return false;
}

export function isAllowedLanControlUrl(rawUrl: string): URL | null {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    if (!isAllowedLanHost(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

const NEWLINE_KEYWORDS_RE = /\b(newline|displaynote|montage|trutouch|bytello|eshare|q-series|rs\+|naos|vega|elara)\b/i;

function classifyDeviceProtocol(
  hintText: string,
  defaultProto: CastDeviceProtocol
): CastDeviceProtocol {
  if (/\broku\b|roku:ecp/i.test(hintText)) return 'roku';
  if (NEWLINE_KEYWORDS_RE.test(hintText)) return 'newline';
  if (/chromecast|googlecast|google tv|android tv|shield/i.test(hintText)) return 'chromecast';
  if (/airplay|apple tv/i.test(hintText)) return 'airplay';
  return defaultProto;
}

// ---------- Pure-Node mDNS Discovery ----------

const MDNS_ADDR = '224.0.0.251';
const MDNS_PORT = 5353;

const MDNS_QUERIES = [
  '_googlecast._tcp.local',
  '_airplay._tcp.local',
  '_raop._tcp.local',
  '_roku._tcp.local',
  '_dial._tcp.local',
  '_newline._tcp.local',
  '_displaynote._tcp.local',
  '_screenbeam._tcp.local',
  '_eshare._tcp.local',
  '_bytello._tcp.local',
];

function encodeDnsName(name: string): Buffer {
  const parts = name.replace(/\.$/, '').split('.').filter(Boolean);
  const bufs: Buffer[] = [];
  for (const part of parts) {
    const b = Buffer.from(part, 'utf8');
    bufs.push(Buffer.from([b.length]));
    bufs.push(b);
  }
  bufs.push(Buffer.from([0]));
  return Buffer.concat(bufs);
}

function buildMdnsQueryPacket(serviceNames: string[]): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0); // Transaction ID
  header.writeUInt16BE(0, 2); // Standard query
  header.writeUInt16BE(serviceNames.length, 4); // QDCOUNT
  const questions: Buffer[] = [header];
  for (const svc of serviceNames) {
    const qname = encodeDnsName(svc);
    const tail = Buffer.alloc(4);
    tail.writeUInt16BE(12, 0); // QTYPE = PTR
    tail.writeUInt16BE(1, 2);  // QCLASS = IN (QU=0 multicast response)
    questions.push(qname, tail);
  }
  return Buffer.concat(questions);
}

function readDnsName(buf: Buffer, offset: number): { name: string; nextOffset: number } {
  const labels: string[] = [];
  let pos = offset;
  let jumped = false;
  let nextOffset = offset;
  let safety = 0;

  while (pos < buf.length && safety++ < 64) {
    const len = buf[pos];
    if (len === 0) {
      if (!jumped) nextOffset = pos + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (pos + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[pos + 1];
      if (!jumped) nextOffset = pos + 2;
      jumped = true;
      pos = ptr;
      continue;
    }
    pos += 1;
    if (pos + len > buf.length) break;
    labels.push(buf.toString('utf8', pos, pos + len));
    pos += len;
    if (!jumped) nextOffset = pos;
  }

  return { name: labels.join('.'), nextOffset };
}

interface ParsedMdnsInfo {
  ptrs: Array<{ service: string; instance: string }>;
  srvs: Map<string, { target: string; port: number }>;
  txts: Map<string, Record<string, string>>;
  as: Map<string, string>;
}

function parseMdnsPacket(buf: Buffer, out: ParsedMdnsInfo): void {
  if (buf.length < 12) return;
  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);
  const nsCount = buf.readUInt16BE(8);
  const arCount = buf.readUInt16BE(10);

  let offset = 12;
  for (let i = 0; i < qdCount && offset < buf.length; i++) {
    const q = readDnsName(buf, offset);
    offset = q.nextOffset + 4;
  }

  const totalRecords = anCount + nsCount + arCount;
  for (let i = 0; i < totalRecords && offset + 10 <= buf.length; i++) {
    const rrName = readDnsName(buf, offset);
    offset = rrName.nextOffset;
    if (offset + 10 > buf.length) break;
    const type = buf.readUInt16BE(offset);
    const rdLength = buf.readUInt16BE(offset + 8);
    offset += 10;
    const rdEnd = offset + rdLength;
    if (rdEnd > buf.length) break;

    if (type === 12) {
      // PTR
      const ptrTarget = readDnsName(buf, offset);
      out.ptrs.push({ service: rrName.name, instance: ptrTarget.name });
    } else if (type === 33 && rdLength >= 6) {
      // SRV
      const port = buf.readUInt16BE(offset + 4);
      const target = readDnsName(buf, offset + 6);
      out.srvs.set(rrName.name.toLowerCase(), { target: target.name, port });
    } else if (type === 16) {
      // TXT
      const txtMap: Record<string, string> = out.txts.get(rrName.name.toLowerCase()) || {};
      let tpos = offset;
      while (tpos < rdEnd) {
        const tlen = buf[tpos++];
        if (tlen === 0 || tpos + tlen > rdEnd) break;
        const entry = buf.toString('utf8', tpos, tpos + tlen);
        tpos += tlen;
        const eq = entry.indexOf('=');
        if (eq > 0) {
          txtMap[entry.slice(0, eq)] = entry.slice(eq + 1);
        }
      }
      out.txts.set(rrName.name.toLowerCase(), txtMap);
    } else if (type === 1 && rdLength === 4) {
      // A record
      const ip = `${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`;
      out.as.set(rrName.name.toLowerCase(), ip);
    }

    offset = rdEnd;
  }
}

export async function scanMdnsCastDevices(timeoutMs = 1500): Promise<DiscoveredCastDevice[]> {
  return new Promise((resolve) => {
    const parsed: ParsedMdnsInfo = {
      ptrs: [],
      srvs: new Map(),
      txts: new Map(),
      as: new Map(),
    };
    const senderIps = new Map<string, string>();
    let closed = false;
    let socket: dgram.Socket | null = null;

    const finish = () => {
      if (closed) return;
      closed = true;
      try { socket?.close(); } catch {}

      const devices: DiscoveredCastDevice[] = [];
      const seenIds = new Set<string>();

      for (const ptr of parsed.ptrs) {
        const instLower = ptr.instance.toLowerCase();
        const svcLower = ptr.service.toLowerCase();
        if (!MDNS_QUERIES.some((q) => svcLower.includes(q.replace('.local', '')))) {
          continue;
        }
        const srv = parsed.srvs.get(instLower);
        const txt = parsed.txts.get(instLower) || {};
        const targetHost = srv?.target?.toLowerCase() || '';
        const ip = (targetHost && parsed.as.get(targetHost)) || senderIps.get(instLower) || '';
        if (!ip || !isAllowedLanHost(ip)) continue;

        const port = srv?.port || (svcLower.includes('airplay') ? 7000 : 8009);
        const friendlyName =
          txt.fn ||
          txt.name ||
          ptr.instance.replace(/\._[^.]+\._(tcp|udp)\.local\.?$/i, '').replace(/-[a-f0-9]{16,}$/i, '') ||
          ip;
        const model = txt.md || txt.model || undefined;
        const manufacturer = txt.manufacturer || txt.mf || undefined;

        const hint = `${svcLower} ${friendlyName} ${model || ''} ${manufacturer || ''}`;
        const defaultProto: CastDeviceProtocol = svcLower.includes('roku')
          ? 'roku'
          : svcLower.includes('airplay') || svcLower.includes('raop')
            ? 'airplay'
            : svcLower.includes('googlecast')
              ? 'chromecast'
              : svcLower.includes('dial')
                ? 'dial'
                : 'newline';
        const protocol = classifyDeviceProtocol(hint, defaultProto);
        const id = `${protocol}:${ip}:${port}`;
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        devices.push({
          id,
          name: friendlyName,
          protocol,
          ip,
          port,
          model,
          manufacturer,
          serviceType: ptr.service,
          capabilities: ['video', 'hls', 'audio'],
          source: 'mdns',
        });
      }

      resolve(devices);
    };

    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      socket.on('error', finish);
      socket.on('message', (msg, rinfo) => {
        const beforePtrCount = parsed.ptrs.length;
        parseMdnsPacket(msg, parsed);
        for (let i = beforePtrCount; i < parsed.ptrs.length; i++) {
          senderIps.set(parsed.ptrs[i].instance.toLowerCase(), rinfo.address);
        }
      });

      socket.bind(0, () => {
        if (!socket || closed) return;
        try {
          socket.setMulticastTTL(255);
        } catch {}
        const packet = buildMdnsQueryPacket(MDNS_QUERIES);
        socket.send(packet, 0, packet.length, MDNS_PORT, MDNS_ADDR, () => {});
        const retryTimer = setTimeout(() => {
          if (!closed && socket) {
            try { socket.send(packet, 0, packet.length, MDNS_PORT, MDNS_ADDR); } catch {}
          }
        }, 450);
        retryTimer.unref?.();
      });

      const timer = setTimeout(finish, timeoutMs);
      timer.unref?.();
    } catch {
      finish();
    }
  });
}

// ---------- Pure-Node SSDP / UPnP / DLNA Discovery ----------

const SSDP_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;

function extractXmlTag(xml: string, tag: string): string {
  const re = new RegExp(`<(?:[a-z0-9_-]+:)?${tag}[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : '';
}

function findUpnpControlUrl(xml: string, baseLocationUrl: string, serviceNeedle: string): string | undefined {
  const serviceBlocks = xml.match(/<(?:[a-z0-9_-]+:)?service>[\s\S]*?<\/(?:[a-z0-9_-]+:)?service>/gi) || [];
  for (const block of serviceBlocks) {
    const sType = extractXmlTag(block, 'serviceType');
    if (sType.toLowerCase().includes(serviceNeedle.toLowerCase())) {
      const ctrl = extractXmlTag(block, 'controlURL');
      if (ctrl) {
        try {
          return new URL(ctrl, baseLocationUrl).toString();
        } catch {}
      }
    }
  }
  return undefined;
}

async function fetchRokuDeviceInfo(host: string, port = 8060, source: 'ssdp' | 'probe' = 'ssdp'): Promise<DiscoveredCastDevice | null> {
  if (!isAllowedLanHost(host)) return null;
  try {
    const resp = await fetch(`http://${host}:${port}/query/device-info`, {
      signal: AbortSignal.timeout(1500),
      headers: { Accept: 'text/xml, application/xml' },
    });
    if (!resp.ok) return null;
    const xml = await resp.text();
    if (!xml.includes('<device-info')) return null;
    const name =
      extractXmlTag(xml, 'user-device-name') ||
      extractXmlTag(xml, 'friendly-device-name') ||
      extractXmlTag(xml, 'default-device-name') ||
      `Roku (${host})`;
    const model =
      extractXmlTag(xml, 'friendly-model-name') ||
      extractXmlTag(xml, 'model-name') ||
      'Roku TV';
    const manufacturer = extractXmlTag(xml, 'vendor-name') || 'Roku';
    return {
      id: `roku:${host}:${port}`,
      name,
      protocol: 'roku',
      ip: host,
      port,
      model,
      manufacturer,
      serviceType: 'roku:ecp',
      capabilities: ['video', 'hls', 'audio'],
      source,
    };
  } catch {
    return null;
  }
}

async function fetchUpnpDescription(locationUrl: string, st: string, usn: string): Promise<DiscoveredCastDevice | null> {
  const validated = isAllowedLanControlUrl(locationUrl);
  if (!validated) return null;

  // Handle Roku ECP directly
  if (st.toLowerCase().includes('roku:ecp') || validated.port === '8060') {
    const rokuDev = await fetchRokuDeviceInfo(validated.hostname, validated.port ? Number(validated.port) : 8060, 'ssdp');
    if (rokuDev) return rokuDev;
  }

  try {
    const resp = await fetch(validated.toString(), {
      signal: AbortSignal.timeout(1500),
      headers: { Accept: 'text/xml, application/xml' },
    });
    if (!resp.ok) return null;
    const xml = await resp.text();
    const friendlyName = extractXmlTag(xml, 'friendlyName') || validated.hostname;
    const manufacturer = extractXmlTag(xml, 'manufacturer') || undefined;
    const model = extractXmlTag(xml, 'modelName') || extractXmlTag(xml, 'modelDescription') || undefined;
    const avTransportUrl = findUpnpControlUrl(xml, validated.toString(), 'AVTransport:1');
    const renderingControlUrl = findUpnpControlUrl(xml, validated.toString(), 'RenderingControl:1');

    const hint = `${friendlyName} ${manufacturer || ''} ${model || ''} ${st} ${usn}`;
    const isMediaDevice =
      Boolean(avTransportUrl) ||
      /MediaRenderer|AVTransport|dial|chromecast|newline|bravia|sony|webos|tizen|samsung|lg|vizio|tcl|roku|hisense|philips|panasonic|sharp|onn|fire\s*tv|firetv|amzn|google\s*tv|android\s*tv|smart\s*tv|shield|xbox|playstation|airplay|apple\s*tv/i.test(hint);
    if (!isMediaDevice) return null;

    const protocol = classifyDeviceProtocol(hint, avTransportUrl ? 'dlna' : st.includes('dial') ? 'dial' : 'dlna');
    const port = validated.port ? Number(validated.port) : 80;

    return {
      id: `${protocol}:${validated.hostname}:${port}:${usn || friendlyName}`,
      name: friendlyName,
      protocol,
      ip: validated.hostname,
      port,
      model,
      manufacturer,
      serviceType: st,
      avTransportUrl,
      renderingControlUrl,
      capabilities: avTransportUrl ? ['video', 'hls', 'audio'] : ['video'],
      source: 'ssdp',
    };
  } catch {
    return null;
  }
}

export async function scanSsdpCastDevices(timeoutMs = 1500): Promise<DiscoveredCastDevice[]> {
  return new Promise((resolve) => {
    const locations = new Map<string, { st: string; usn: string }>();
    let closed = false;
    let socket: dgram.Socket | null = null;

    const finish = async () => {
      if (closed) return;
      closed = true;
      try { socket?.close(); } catch {}

      const entries = Array.from(locations.entries()).slice(0, 18);
      const settled = await Promise.all(
        entries.map(([loc, meta]) => fetchUpnpDescription(loc, meta.st, meta.usn))
      );
      const results = settled.filter((d): d is DiscoveredCastDevice => Boolean(d));
      resolve(results);
    };

    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      socket.on('error', () => { void finish(); });
      socket.on('message', (msg) => {
        const text = msg.toString('utf8');
        const locMatch = text.match(/^LOCATION:\s*(.+)$/im);
        if (!locMatch) return;
        const loc = locMatch[1].trim();
        const stMatch = text.match(/^ST:\s*(.+)$/im);
        const usnMatch = text.match(/^USN:\s*(.+)$/im);
        if (!locations.has(loc)) {
          locations.set(loc, {
            st: stMatch ? stMatch[1].trim() : '',
            usn: usnMatch ? usnMatch[1].trim() : '',
          });
        }
      });

      const targets = [
        'roku:ecp',
        'urn:schemas-upnp-org:device:MediaRenderer:1',
        'urn:schemas-upnp-org:service:AVTransport:1',
        'urn:dial-multiscreen-org:service:dial:1',
        'urn:samsung.com:device:RemoteControlReceiver:1',
        'urn:lge-com:service:webos-second-screen:1',
        'urn:schemas-sony-com:service:ScalarWebAPI:1',
        'ssdp:all',
      ];

      const sendAll = () => {
        if (!socket || closed) return;
        for (const st of targets) {
          const payload = Buffer.from(
            [
              'M-SEARCH * HTTP/1.1',
              `HOST: ${SSDP_ADDR}:${SSDP_PORT}`,
              'MAN: "ssdp:discover"',
              'MX: 1',
              `ST: ${st}`,
              '',
              '',
            ].join('\r\n')
          );
          try {
            socket.send(payload, 0, payload.length, SSDP_PORT, SSDP_ADDR);
          } catch {}
        }
      };

      socket.bind(0, () => {
        if (!socket || closed) return;
        try {
          socket.setMulticastTTL(2);
        } catch {}
        sendAll();
        const retryTimer = setTimeout(sendAll, 350);
        retryTimer.unref?.();
      });

      const timer = setTimeout(() => { void finish(); }, timeoutMs);
      timer.unref?.();
    } catch {
      void finish();
    }
  });
}

export async function discoverLanCastDevices(): Promise<DiscoveredCastDevice[]> {
  const [mdnsDevices, ssdpDevices] = await Promise.all([
    scanMdnsCastDevices(1600),
    scanSsdpCastDevices(1600),
  ]);

  const byIp = new Map<string, DiscoveredCastDevice>();
  const rank = (d: DiscoveredCastDevice) => {
    let score = 0;
    if (d.avTransportUrl) score += 4;
    if (d.protocol === 'roku') score += 5;
    if (d.protocol === 'chromecast') score += 4;
    if (d.protocol === 'airplay') score += 3;
    if (d.source === 'mdns') score += 1;
    return score;
  };
  for (const dev of [...mdnsDevices, ...ssdpDevices]) {
    const key = dev.ip;
    const existing = byIp.get(key);
    if (!existing) {
      byIp.set(key, dev);
    } else {
      const winner = rank(dev) > rank(existing) ? dev : existing;
      const other = winner === dev ? existing : dev;
      byIp.set(key, {
        ...winner,
        avTransportUrl: winner.avTransportUrl || other.avTransportUrl,
        renderingControlUrl: winner.renderingControlUrl || other.renderingControlUrl,
        model: winner.model || other.model,
        manufacturer: winner.manufacturer || other.manufacturer,
        protocol:
          winner.protocol === 'roku' || other.protocol === 'roku'
            ? 'roku'
            : winner.protocol === 'newline' || other.protocol === 'newline'
              ? 'newline'
              : winner.protocol,
      });
    }
  }
  return Array.from(byIp.values());
}

// ---------- Manual IP Probe ----------

function checkTcpPort(host: string, port: number, timeoutMs = 900): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      try { sock.destroy(); } catch {}
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    sock.connect(port, host);
  });
}

export async function probeCastDeviceByHost(rawHostOrIp: string): Promise<DiscoveredCastDevice[]> {
  let host = String(rawHostOrIp || '').trim();
  host = host.replace(/^https?:\/\//i, '').split('/')[0].split(':')[0].trim();
  if (!isAllowedLanHost(host)) {
    throw new Error('Enter a valid local network IP (e.g. 192.168.1.50) or .local device hostname.');
  }

  const found: DiscoveredCastDevice[] = [];

  // 1. Probe Google Cast eureka_info (port 8008)
  const castProbe = fetch(`http://${host}:8008/setup/eureka_info?options=detail`, {
    signal: AbortSignal.timeout(1300),
  })
    .then(async (r) => {
      if (!r.ok) return;
      const data: any = await r.json().catch(() => null);
      if (!data) return;
      const name = String(data.name || data.device_info?.model_name || `Cast Device (${host})`);
      const model = String(data.device_info?.model_name || data.cast_build_revision || 'Chromecast');
      const mfg = String(data.device_info?.manufacturer || 'Google');
      const protocol = classifyDeviceProtocol(`${name} ${model} ${mfg}`, 'chromecast');
      found.push({
        id: `${protocol}:${host}:8009`,
        name,
        protocol,
        ip: host,
        port: 8009,
        model,
        manufacturer: mfg,
        capabilities: ['video', 'hls', 'audio'],
        source: 'probe',
      });
    })
    .catch(() => {});

  // 1b. Probe Roku ECP (port 8060)
  const rokuProbe = fetchRokuDeviceInfo(host, 8060, 'probe').then((dev) => {
    if (dev) found.push(dev);
  });

  // 2. Probe AirPlay (port 7000) & Newline/Cast ports (8009, 8080, 50000, 19000)
  const portProbes = Promise.all([
    checkTcpPort(host, 8009, 900),
    checkTcpPort(host, 7000, 900),
    checkTcpPort(host, 8080, 900),
    checkTcpPort(host, 50000, 900),
    checkTcpPort(host, 49152, 900),
    checkTcpPort(host, 1400, 900),
  ]);

  // 3. Probe common UPnP description XML paths
  const upnpUrls = [
    `http://${host}:49152/description.xml`,
    `http://${host}:49153/description.xml`,
    `http://${host}:8200/rootDesc.xml`,
    `http://${host}:1400/xml/device_description.xml`,
    `http://${host}:7676/smp_2_`,
    `http://${host}:9197/dmr`,
  ];
  const upnpProbes = Promise.all(
    upnpUrls.map((u) => fetchUpnpDescription(u, 'urn:schemas-upnp-org:device:MediaRenderer:1', `probe:${u}`))
  );

  const [, , ports, upnpResults] = await Promise.all([castProbe, rokuProbe, portProbes, upnpProbes]);
  for (const dev of upnpResults) {
    if (dev) found.push({ ...dev, source: 'probe' });
  }

  const [has8009, has7000, has8080, has50000] = ports;
  if (found.length === 0) {
    if (has8009) {
      found.push({
        id: `chromecast:${host}:8009`,
        name: `Google Cast (${host})`,
        protocol: 'chromecast',
        ip: host,
        port: 8009,
        model: 'Cast Receiver',
        capabilities: ['video', 'hls', 'audio'],
        source: 'probe',
      });
    } else if (has50000 || has8080) {
      found.push({
        id: `newline:${host}:${has50000 ? 50000 : 8080}`,
        name: `Newline / Wireless Display (${host})`,
        protocol: 'newline',
        ip: host,
        port: has50000 ? 50000 : 8080,
        model: 'Interactive Flat Panel',
        capabilities: ['video', 'hls', 'audio'],
        source: 'probe',
      });
    } else if (has7000) {
      found.push({
        id: `airplay:${host}:7000`,
        name: `AirPlay Receiver (${host})`,
        protocol: 'airplay',
        ip: host,
        port: 7000,
        capabilities: ['video', 'hls', 'audio'],
        source: 'probe',
      });
    }
  }

  return found;
}

// ---------- DLNA / UPnP SOAP Control ----------

function escapeXml(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatDlnaTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function sendSoapAction(
  controlUrl: string,
  serviceUrn: string,
  action: string,
  innerBodyXml: string
): Promise<{ ok: boolean; status: number; body: string }> {
  const safeUrl = isAllowedLanControlUrl(controlUrl);
  if (!safeUrl) {
    throw new Error('Blocked non-LAN DLNA control URL');
  }

  const envelope = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">',
    '<s:Body>',
    `<u:${action} xmlns:u="${serviceUrn}">`,
    innerBodyXml,
    `</u:${action}>`,
    '</s:Body>',
    '</s:Envelope>',
  ].join('');

  const resp = await fetch(safeUrl.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset="utf-8"',
      SOAPACTION: `"${serviceUrn}#${action}"`,
    },
    body: envelope,
    signal: AbortSignal.timeout(4500),
  });

  return {
    ok: resp.ok,
    status: resp.status,
    body: await resp.text().catch(() => ''),
  };
}

export async function dlnaPlayMedia(opts: {
  controlUrl: string;
  mediaUrl: string;
  title?: string;
  isLive?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const mediaUrl = String(opts.mediaUrl || '').trim();
  if (!/^https?:\/\//i.test(mediaUrl)) {
    return { ok: false, error: 'Invalid cast stream URL' };
  }
  const title = escapeXml(opts.title || 'Frosted Stream');
  const isHls = /\.m3u8(\?|$)/i.test(mediaUrl) || mediaUrl.includes('/api/proxy-stream');
  const mime = isHls ? 'application/x-mpegURL' : 'video/mp4';
  const didl = escapeXml(
    `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="0" parentID="-1" restricted="1"><dc:title>${title}</dc:title><upnp:class>object.item.videoItem</upnp:class><res protocolInfo="http-get:*:${mime}:*">${escapeXml(mediaUrl)}</res></item></DIDL-Lite>`
  );

  const urn = 'urn:schemas-upnp-org:service:AVTransport:1';
  const setUriRes = await sendSoapAction(
    opts.controlUrl,
    urn,
    'SetAVTransportURI',
    `<InstanceID>0</InstanceID><CurrentURI>${escapeXml(mediaUrl)}</CurrentURI><CurrentURIMetaData>${didl}</CurrentURIMetaData>`
  );
  if (!setUriRes.ok) {
    return { ok: false, error: `TV rejected SetAVTransportURI (HTTP ${setUriRes.status})` };
  }

  const playRes = await sendSoapAction(
    opts.controlUrl,
    urn,
    'Play',
    '<InstanceID>0</InstanceID><Speed>1</Speed>'
  );
  if (!playRes.ok) {
    return { ok: false, error: `TV rejected Play command (HTTP ${playRes.status})` };
  }
  return { ok: true };
}

export async function dlnaSendControl(opts: {
  controlUrl?: string;
  renderingControlUrl?: string;
  action: 'play' | 'pause' | 'stop' | 'seek' | 'volume' | 'mute';
  seekSeconds?: number;
  volume?: number;
  muted?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const avUrn = 'urn:schemas-upnp-org:service:AVTransport:1';
  const rcUrn = 'urn:schemas-upnp-org:service:RenderingControl:1';

  if (opts.action === 'play' && opts.controlUrl) {
    const r = await sendSoapAction(opts.controlUrl, avUrn, 'Play', '<InstanceID>0</InstanceID><Speed>1</Speed>');
    return { ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` };
  }
  if (opts.action === 'pause' && opts.controlUrl) {
    const r = await sendSoapAction(opts.controlUrl, avUrn, 'Pause', '<InstanceID>0</InstanceID>');
    return { ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` };
  }
  if (opts.action === 'stop' && opts.controlUrl) {
    const r = await sendSoapAction(opts.controlUrl, avUrn, 'Stop', '<InstanceID>0</InstanceID>');
    return { ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` };
  }
  if (opts.action === 'seek' && opts.controlUrl) {
    const target = formatDlnaTime(opts.seekSeconds || 0);
    const r = await sendSoapAction(
      opts.controlUrl,
      avUrn,
      'Seek',
      `<InstanceID>0</InstanceID><Unit>REL_TIME</Unit><Target>${target}</Target>`
    );
    return { ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` };
  }
  if (opts.action === 'volume' && opts.renderingControlUrl) {
    const vol = Math.max(0, Math.min(100, Math.round((opts.volume ?? 1) * 100)));
    const r = await sendSoapAction(
      opts.renderingControlUrl,
      rcUrn,
      'SetVolume',
      `<InstanceID>0</InstanceID><Channel>Master</Channel><DesiredVolume>${vol}</DesiredVolume>`
    );
    return { ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` };
  }
  if (opts.action === 'mute' && opts.renderingControlUrl) {
    const m = opts.muted ? 1 : 0;
    const r = await sendSoapAction(
      opts.renderingControlUrl,
      rcUrn,
      'SetMute',
      `<InstanceID>0</InstanceID><Channel>Master</Channel><DesiredMute>${m}</DesiredMute>`
    );
    return { ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` };
  }
  return { ok: false, error: 'Missing required control URL or unsupported action' };
}

// ---------- Real-Time Display Receiver Cast Rooms (SSE) ----------

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;

interface InternalCastRoom {
  state: CastRoomState;
  listeners: Set<express.Response>;
}

const castRooms = new Map<string, InternalCastRoom>();

function cleanupExpiredRooms() {
  const now = Date.now();
  for (const [code, entry] of castRooms.entries()) {
    if (now - entry.state.updatedAt > ROOM_TTL_MS && entry.listeners.size === 0) {
      castRooms.delete(code);
    }
  }
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 16; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
    }
    if (!castRooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

export function normalizeRoomCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
}

function getOrCreateRoom(requestedCode?: string): InternalCastRoom {
  cleanupExpiredRooms();
  const normalized = requestedCode ? normalizeRoomCode(requestedCode) : '';
  if (normalized.length >= 4 && castRooms.has(normalized)) {
    return castRooms.get(normalized)!;
  }
  const code = normalized.length >= 4 ? normalized : generateRoomCode();
  const now = Date.now();
  const entry: InternalCastRoom = {
    state: {
      code,
      createdAt: now,
      updatedAt: now,
      receiversCount: 0,
      media: null,
      paused: false,
      currentTime: 0,
      duration: 0,
      volume: 1,
      muted: false,
      playbackRate: 1,
      commandSeq: 0,
      pendingSeek: null,
      pendingSeekSeq: 0,
    },
    listeners: new Set(),
  };
  castRooms.set(code, entry);
  return entry;
}

function broadcastRoomState(entry: InternalCastRoom): void {
  const payload = `event: state\ndata: ${JSON.stringify(entry.state)}\n\n`;
  for (const res of entry.listeners) {
    try {
      res.write(payload);
    } catch {
      entry.listeners.delete(res);
    }
  }
}

export function registerCastRoutes(app: express.Application): void {
  app.get('/api/cast/discover', async (_req, res) => {
    try {
      const devices = await discoverLanCastDevices();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ devices });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Discovery failed', devices: [] });
    }
  });

  app.post('/api/cast/probe-ip', async (req, res) => {
    try {
      const host = String(req.body?.host || req.body?.ip || '').trim();
      if (!host) {
        return res.status(400).json({ error: 'Missing device IP or hostname', devices: [] });
      }
      const devices = await probeCastDeviceByHost(host);
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ devices });
    } catch (err: any) {
      return res.status(400).json({ error: err?.message || 'Invalid LAN device IP', devices: [] });
    }
  });

  app.post('/api/cast/dlna/play', async (req, res) => {
    try {
      const { controlUrl, mediaUrl, title, isLive } = req.body || {};
      if (!controlUrl || !mediaUrl) {
        return res.status(400).json({ ok: false, error: 'Missing controlUrl or mediaUrl' });
      }
      const result = await dlnaPlayMedia({
        controlUrl: String(controlUrl),
        mediaUrl: String(mediaUrl),
        title: title ? String(title) : undefined,
        isLive: Boolean(isLive),
      });
      return res.status(result.ok ? 200 : 502).json(result);
    } catch (err: any) {
      return res.status(400).json({ ok: false, error: err?.message || 'DLNA play failed' });
    }
  });

  app.post('/api/cast/roku/play', async (req, res) => {
    try {
      const ip = String(req.body?.ip || '').trim();
      const port = Number(req.body?.port || 8060);
      const mediaUrl = String(req.body?.mediaUrl || '').trim();
      const title = String(req.body?.title || 'Stream').trim();
      if (!isAllowedLanHost(ip) || !mediaUrl) {
        return res.status(400).json({ ok: false, error: 'Invalid Roku host or media URL' });
      }
      const isHls = /\.m3u8(\?|$)/i.test(mediaUrl) || mediaUrl.includes('/api/proxy-stream') || mediaUrl.includes('/api/movie-server/proxy');
      const fmt = isHls ? 'hls' : 'mp4';
      const builtInTarget = `http://${ip}:${port}/input/15985?t=v&u=${encodeURIComponent(mediaUrl)}&videoFormat=${fmt}&videoName=${encodeURIComponent(title)}`;
      try {
        const r = await fetch(builtInTarget, { method: 'POST', signal: AbortSignal.timeout(2500) });
        if (r.ok || r.status === 204) {
          return res.json({ ok: true });
        }
      } catch {}
      return res.status(502).json({
        ok: false,
        error: 'Roku blocks direct website links without mirroring. Press Win + K (Windows) or use AirPlay (iPhone/Mac) to mirror directly — no app needed.',
      });
    } catch (err: any) {
      return res.status(400).json({ ok: false, error: err?.message || 'Roku playback failed' });
    }
  });

  app.post('/api/cast/roku/control', async (req, res) => {
    try {
      const ip = String(req.body?.ip || '').trim();
      const port = Number(req.body?.port || 8060);
      const action = String(req.body?.action || '').trim();
      if (!isAllowedLanHost(ip)) {
        return res.status(400).json({ ok: false, error: 'Invalid Roku host' });
      }
      const keyMap: Record<string, string> = {
        play: 'Play',
        pause: 'Play',
        stop: 'Home',
        mute: 'VolumeMute',
        volup: 'VolumeUp',
        voldown: 'VolumeDown',
        fwd: 'Fwd',
        rev: 'Rev',
      };
      const rokuKey = keyMap[action];
      if (!rokuKey) {
        return res.status(400).json({ ok: false, error: 'Unsupported Roku action' });
      }
      const r = await fetch(`http://${ip}:${port}/keypress/${rokuKey}`, {
        method: 'POST',
        signal: AbortSignal.timeout(2000),
      });
      return res.status(r.ok || r.status === 204 ? 200 : 502).json({ ok: r.ok || r.status === 204 });
    } catch (err: any) {
      return res.status(400).json({ ok: false, error: err?.message || 'Roku control failed' });
    }
  });

  app.post('/api/cast/dlna/control', async (req, res) => {
    try {
      const { controlUrl, renderingControlUrl, action, seekSeconds, volume, muted } = req.body || {};
      const validActions = new Set(['play', 'pause', 'stop', 'seek', 'volume', 'mute']);
      if (!validActions.has(String(action))) {
        return res.status(400).json({ ok: false, error: 'Unsupported DLNA action' });
      }
      const result = await dlnaSendControl({
        controlUrl: controlUrl ? String(controlUrl) : undefined,
        renderingControlUrl: renderingControlUrl ? String(renderingControlUrl) : undefined,
        action,
        seekSeconds: typeof seekSeconds === 'number' ? seekSeconds : undefined,
        volume: typeof volume === 'number' ? volume : undefined,
        muted: typeof muted === 'boolean' ? muted : undefined,
      });
      return res.status(result.ok ? 200 : 502).json(result);
    } catch (err: any) {
      return res.status(400).json({ ok: false, error: err?.message || 'DLNA control failed' });
    }
  });

  // Create or get a paired Display Cast Room
  app.post('/api/cast/room', (req, res) => {
    const requested = req.body?.code ? String(req.body.code) : undefined;
    const entry = getOrCreateRoom(requested);
    entry.state.updatedAt = Date.now();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ room: entry.state });
  });

  app.get('/api/cast/room/:code', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (code.length < 4) {
      return res.status(400).json({ error: 'Invalid room code' });
    }
    const entry = getOrCreateRoom(code);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ room: entry.state });
  });

  app.get('/api/cast/room/:code/events', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (code.length < 4) {
      return res.status(400).end();
    }
    const isReceiver = req.query.role === 'receiver';
    const entry = getOrCreateRoom(code);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    (res as any).__isCastReceiver = isReceiver;
    entry.listeners.add(res);
    entry.state.receiversCount = Array.from(entry.listeners).filter(
      (l) => Boolean((l as any).__isCastReceiver)
    ).length;
    entry.state.updatedAt = Date.now();

    res.write(`event: state\ndata: ${JSON.stringify(entry.state)}\n\n`);
    if (isReceiver) {
      broadcastRoomState(entry);
    }

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      entry.listeners.delete(res);
      const prevCount = entry.state.receiversCount;
      entry.state.receiversCount = Array.from(entry.listeners).filter(
        (l) => Boolean((l as any).__isCastReceiver)
      ).length;
      if (isReceiver && prevCount !== entry.state.receiversCount) {
        broadcastRoomState(entry);
      }
    });
  });

  app.post('/api/cast/room/:code/command', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (code.length < 4) {
      return res.status(400).json({ error: 'Invalid room code' });
    }
    const entry = getOrCreateRoom(code);
    const body = req.body || {};
    const type = String(body.type || '').trim();
    const s = entry.state;
    s.updatedAt = Date.now();

    if (type === 'load') {
      const m = body.media;
      if (!m || typeof m.url !== 'string' || !m.url.trim()) {
        return res.status(400).json({ error: 'Missing media URL' });
      }
      s.media = {
        url: String(m.url).trim(),
        directUrl: m.directUrl ? String(m.directUrl).trim() : undefined,
        streamType: m.streamType === 'hls' || m.streamType === 'file' ? m.streamType : undefined,
        title: String(m.title || 'Frosted Stream').slice(0, 200),
        subtitle: m.subtitle ? String(m.subtitle).slice(0, 200) : undefined,
        artwork: m.artwork ? String(m.artwork).slice(0, 600) : undefined,
        isLive: Boolean(m.isLive),
        captions: Array.isArray(m.captions) ? m.captions.slice(0, 25) : undefined,
        activeCaptionId: m.activeCaptionId ? String(m.activeCaptionId) : 'off',
      };
      s.paused = Boolean(body.paused);
      const startAt = typeof body.currentTime === 'number' && Number.isFinite(body.currentTime) ? Math.max(0, body.currentTime) : 0;
      s.currentTime = startAt;
      s.pendingSeek = startAt > 1 ? startAt : null;
      s.commandSeq += 1;
      s.pendingSeekSeq = s.commandSeq;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }

    if (type === 'play') {
      s.paused = false;
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'pause') {
      s.paused = true;
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'toggle') {
      s.paused = !s.paused;
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'seek') {
      const target = Math.max(0, Number(body.currentTime) || 0);
      s.currentTime = target;
      s.pendingSeek = target;
      s.commandSeq += 1;
      s.pendingSeekSeq = s.commandSeq;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'volume') {
      s.volume = Math.max(0, Math.min(1, Number(body.volume ?? 1)));
      if (s.volume > 0 && typeof body.muted === 'boolean') s.muted = body.muted;
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'mute') {
      s.muted = typeof body.muted === 'boolean' ? body.muted : !s.muted;
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'caption') {
      if (s.media) {
        s.media.activeCaptionId = String(body.captionId || 'off');
      }
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'stop') {
      s.media = null;
      s.paused = false;
      s.currentTime = 0;
      s.duration = 0;
      s.pendingSeek = null;
      s.commandSeq += 1;
      broadcastRoomState(entry);
      return res.json({ ok: true, room: s });
    }
    if (type === 'telemetry') {
      let changed = false;
      if (typeof body.currentTime === 'number' && Number.isFinite(body.currentTime)) {
        s.currentTime = Math.max(0, body.currentTime);
        changed = true;
      }
      if (typeof body.duration === 'number' && Number.isFinite(body.duration)) {
        s.duration = Math.max(0, body.duration);
        changed = true;
      }
      if (typeof body.paused === 'boolean' && s.paused !== body.paused) {
        s.paused = body.paused;
        changed = true;
      }
      if (changed) {
        broadcastRoomState(entry);
      }
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: 'Unknown cast command' });
  });
}
