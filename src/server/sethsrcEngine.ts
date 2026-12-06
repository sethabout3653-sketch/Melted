import express from 'express';
import path from 'path';
import fs from 'fs';
import { exec, spawn } from 'child_process';
import { Readable } from 'stream';
import { TV_CHANNELS } from '../data/channels';
import { initEpgRoutes, getMappedTvgId } from './epgService';
import {
  scrapeMovieStreams,
  scrapeMovieCaptions,
  handleMovieStreamProxy,
  handleMovieCaptionProxy,
  registerExtraMovieProviders,
  renderX8rrEmbedHtml,
  upstreamHeaders,
} from './x8rrMoviesEngine';
import { NODE_EXTRA_MOVIE_PROVIDERS, discoverXpassBuilds } from './x8rrNodeProviders';
import { initX8rrMusicEngine } from './x8rrMusicEngine';

export function initSethsrcEngine(app: express.Express, baseDir: string) {
  registerExtraMovieProviders(NODE_EXTRA_MOVIE_PROVIDERS, { discoverXpassBuilds });
  initEpgRoutes(app);
  initX8rrMusicEngine(app);
  const hlsOutputDir = path.resolve(baseDir, 'hls_output');
  if (!fs.existsSync(hlsOutputDir)) {
    fs.mkdirSync(hlsOutputDir, { recursive: true });
  }

  // 1. Expose the HLS Stream Directory (/stream)
  app.use('/stream', (req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
    res.header('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  }, express.static(hlsOutputDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.m3u8')) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.endsWith('.ts')) {
        res.setHeader('Content-Type', 'video/mp2t');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }
    }
  }));

  // Short-TTL redirect target cache to eliminate extra redirect hops on every live manifest poll
  const redirectCache = new Map<string, { resolvedUrl: string; expiresAt: number }>();

  const NON_ENGLISH_CODES = new Set([
    'es', 'spa', 'fr', 'fra', 'fre', 'de', 'deu', 'ger', 'it', 'ita',
    'pt', 'por', 'ru', 'rus', 'ar', 'ara', 'zh', 'zho', 'chi', 'hi', 'hin',
    'ja', 'jpn', 'ko', 'kor', 'nl', 'nld', 'dut', 'pl', 'pol', 'tr', 'tur',
    'vi', 'vie', 'sv', 'swe', 'no', 'nor', 'da', 'dan', 'fi', 'fin',
    'el', 'ell', 'gre', 'he', 'heb', 'th', 'tha', 'id', 'ind', 'uk', 'ukr',
    'ro', 'ron', 'rum', 'cs', 'ces', 'cze', 'hu', 'hun'
  ]);
  const NON_ENGLISH_NAME_REGEX =
    /\b(spanish|español|espanol|castellano|french|français|francais|german|deutsch|italian|italiano|portuguese|português|portugues|russian|arabic|chinese|mandarin|cantonese|hindi|japanese|korean|dutch|polish|turkish|vietnamese|ukrainian)\b/i;

  const isNonEnglishAudio = (line: string) => {
    if (!line.startsWith('#EXT-X-MEDIA:') || !line.includes('TYPE=AUDIO')) return false;
    const langMatch = line.match(/LANGUAGE="([^"]+)"/i);
    const nameMatch = line.match(/NAME="([^"]+)"/i);
    const lang = (langMatch ? langMatch[1] : '').toLowerCase().trim();
    const name = (nameMatch ? nameMatch[1] : '').toLowerCase().trim();
    if (lang) {
      const baseLang = lang.split(/[-_]/)[0];
      if (baseLang === 'en' || baseLang === 'eng') return false;
      if (NON_ENGLISH_CODES.has(lang) || NON_ENGLISH_CODES.has(baseLang)) return true;
    }
    if (name && NON_ENGLISH_NAME_REGEX.test(name)) {
      return true;
    }
    return false;
  };

  // 2. Stream Router / Reverse Proxy (/api/proxy-stream)
  app.options('/api/proxy-stream', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.sendStatus(200);
  });

  app.get('/api/proxy-stream', async (req, res) => {
    const targetUrl = req.query.url as string;
    if (!targetUrl) {
      return res.status(400).send('Missing target URL');
    }

    const clientAbort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAbort.abort();
      }
    });

    try {
      const explicitReferer = typeof req.query.referer === 'string' && req.query.referer.trim()
        ? req.query.referer.trim()
        : '';

      const actualTargetUrl = targetUrl;

      const cachedRedirect = redirectCache.get(targetUrl);
      const initialFetchUrl =
        cachedRedirect && cachedRedirect.expiresAt > Date.now()
          ? cachedRedirect.resolvedUrl
          : actualTargetUrl;

      const buildHeaders = (withOriginReferer?: string): Record<string, string> => {
        const h: Record<string, string> = {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept': '*/*',
        };
        if (typeof req.headers.range === 'string') {
          h['Range'] = req.headers.range;
        }
        if (withOriginReferer) {
          h['Referer'] = withOriginReferer;
          try {
            h['Origin'] = new URL(withOriginReferer).origin;
          } catch {
            h['Origin'] = withOriginReferer;
          }
        }
        if (targetUrl.includes('pluto.tv')) {
          h['plutotv-device-dnt'] = '1';
          h['plutotv-device-model'] = 'web';
        }
        return h;
      };

      const fetchWithTimeout = async (urlToFetch: string, withRef?: string) => {
        const headerController = new AbortController();
        const headerTimer = setTimeout(() => {
          headerController.abort(new Error('Upstream stream header timeout'));
        }, 12000);
        const onClientAbort = () => headerController.abort();
        clientAbort.signal.addEventListener('abort', onClientAbort, { once: true });
        try {
          const resp = await fetch(urlToFetch, {
            headers: buildHeaders(withRef),
            redirect: 'follow',
            signal: headerController.signal,
          });
          clearTimeout(headerTimer);
          return resp;
        } catch (err) {
          clearTimeout(headerTimer);
          throw err;
        } finally {
          clientAbort.signal.removeEventListener('abort', onClientAbort);
        }
      };

      let upstreamResponse: Response;
      try {
        upstreamResponse = await fetchWithTimeout(initialFetchUrl, explicitReferer || undefined);
        if (!upstreamResponse.ok && initialFetchUrl !== targetUrl) {
          redirectCache.delete(targetUrl);
          upstreamResponse = await fetchWithTimeout(targetUrl, explicitReferer || undefined);
        }
      } catch (err1) {
        try {
          upstreamResponse = await fetchWithTimeout(targetUrl, explicitReferer || undefined);
        } catch (err2) {
          return res.status(502).send('Upstream stream fetch failed');
        }
      }

      if (!upstreamResponse.ok && (targetUrl.includes('tooneast') || targetUrl.toLowerCase().includes('cartoon'))) {
        try {
          upstreamResponse = await fetchWithTimeout('https://cdn4.skygo.mn/live/disk1/Cartoon_Network/HLSv3-FTA/Cartoon_Network.m3u8');
          if (!upstreamResponse.ok) {
            upstreamResponse = await fetchWithTimeout('https://turnerlive.warnermediacdn.com/hls/live/2023160/tooneast/noslate/VIDEO_3_1928000.m3u8');
          }
        } catch {}
      }
      if (!upstreamResponse.ok && (targetUrl.toLowerCase().includes('adult') || targetUrl.includes('aswest'))) {
        try {
          upstreamResponse = await fetchWithTimeout('https://turnerlive.warnermediacdn.com/hls/live/2023185/aswest/noslate/VIDEO_1_5128000.m3u8');
        } catch {}
      }

      if (!upstreamResponse.ok) {
        return res.status(upstreamResponse.status).send(`Upstream returned status ${upstreamResponse.status}`);
      }

      const effectiveUrl = upstreamResponse.url || initialFetchUrl;
      if (effectiveUrl !== targetUrl && (effectiveUrl.includes('.m3u8') || effectiveUrl.includes('playlist'))) {
        if (redirectCache.size > 1500) {
          const oldestKey = redirectCache.keys().next().value;
          if (oldestKey) redirectCache.delete(oldestKey);
        }
        redirectCache.set(targetUrl, { resolvedUrl: effectiveUrl, expiresAt: Date.now() + 45000 });
      }

      const lowerUrl = effectiveUrl.toLowerCase().split('?')[0];
      const rawContentType = (upstreamResponse.headers.get('content-type') || '').toLowerCase();

      const isMediaOrKey =
        lowerUrl.endsWith('.ts') ||
        lowerUrl.endsWith('.m4s') ||
        lowerUrl.endsWith('.mp4') ||
        lowerUrl.endsWith('.m4v') ||
        lowerUrl.endsWith('.m4a') ||
        lowerUrl.endsWith('.cmfv') ||
        lowerUrl.endsWith('.cmfa') ||
        lowerUrl.endsWith('.aac') ||
        lowerUrl.endsWith('.mp3') ||
        lowerUrl.endsWith('.key') ||
        lowerUrl.endsWith('.bin') ||
        lowerUrl.includes('keyaes');

      const isSubtitle =
        lowerUrl.endsWith('.vtt') ||
        lowerUrl.endsWith('.webvtt') ||
        lowerUrl.endsWith('.ttml') ||
        rawContentType.includes('text/vtt');

      const isPlaylist =
        !isMediaOrKey &&
        !isSubtitle &&
        (lowerUrl.endsWith('.m3u8') ||
          lowerUrl.endsWith('.m3u') ||
          lowerUrl.includes('playlist') ||
          lowerUrl.includes('master') ||
          rawContentType.includes('mpegurl') ||
          rawContentType.includes('m3u'));

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

      if (isPlaylist) {
        const text = await upstreamResponse.text();
        // Verify it is actually an M3U8 playlist before rewriting
        if (text.includes('#EXTM3U') || text.includes('#EXTINF') || text.includes('#EXT-X-')) {
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

          const refSuffix = explicitReferer ? `&referer=${encodeURIComponent(explicitReferer)}` : '';
          const rewritten = text
            .split(/\r?\n/)
            .filter((line) => !isNonEnglishAudio(line.trim()))
            .map((line) => {
              const trimmed = line.trim();
              if (!trimmed) return line;

              // Ensure surviving audio tracks remain selectable
              if (trimmed.startsWith('#EXT-X-MEDIA:') && trimmed.includes('TYPE=AUDIO')) {
                let updated = line;
                if (updated.includes('DEFAULT=NO')) updated = updated.replace('DEFAULT=NO', 'DEFAULT=YES');
                if (updated.includes('AUTOSELECT=NO')) updated = updated.replace('AUTOSELECT=NO', 'AUTOSELECT=YES');
                line = updated;
              }

              // Rewrite tag URI attributes: URI="xyz" (e.g. #EXT-X-KEY, #EXT-X-MEDIA, #EXT-X-MAP)
              if (trimmed.startsWith('#')) {
                return line.replace(/URI="([^"]+)"/g, (_, uriValue) => {
                  try {
                    const abs = new URL(uriValue, effectiveUrl).href;
                    return `URI="/api/proxy-stream?url=${encodeURIComponent(abs)}${refSuffix}"`;
                  } catch {
                    return `URI="${uriValue}"`;
                  }
                });
              }

              try {
                const absolute = new URL(trimmed, effectiveUrl).href;
                return `/api/proxy-stream?url=${encodeURIComponent(absolute)}${refSuffix}`;
              } catch {
                return trimmed;
              }
            })
            .join('\n');

          return res.send(rewritten);
        }
        // Not a playlist; return raw text safely
        res.setHeader('Content-Type', rawContentType || 'text/plain; charset=utf-8');
        return res.send(text);
      }

      // Encryption key file (e.g. AES-128 key for Pluto TV and FAST streams)
      if (lowerUrl.endsWith('.key') || lowerUrl.includes('keyaes')) {
        const keyBuffer = Buffer.from(await upstreamResponse.arrayBuffer());
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', keyBuffer.length.toString());
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.send(keyBuffer);
      }

      // Binary media segment or subtitle track
      if (upstreamResponse.status === 206) {
        res.status(206);
      }
      const contentRange = upstreamResponse.headers.get('content-range');
      const contentLength = upstreamResponse.headers.get('content-length');
      const contentEncoding = upstreamResponse.headers.get('content-encoding');
      const acceptRanges = upstreamResponse.headers.get('accept-ranges');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      // Only forward Content-Length if upstream body was not decompressed by fetch
      if (contentLength && !contentEncoding) res.setHeader('Content-Length', contentLength);
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

      if (lowerUrl.endsWith('.ts')) {
        res.setHeader('Content-Type', 'video/mp2t');
        res.setHeader('Cache-Control', 'public, max-age=300');
      } else if (lowerUrl.endsWith('.m4s') || lowerUrl.endsWith('.cmfv') || lowerUrl.endsWith('.cmfa')) {
        res.setHeader('Content-Type', 'video/iso.segment');
        res.setHeader('Cache-Control', 'public, max-age=300');
      } else if (isSubtitle) {
        res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=120');
      } else {
        res.setHeader('Content-Type', rawContentType || 'application/octet-stream');
      }

      if (upstreamResponse.body) {
        const stream = Readable.fromWeb(upstreamResponse.body as any);
        stream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        res.on('error', () => {
          stream.destroy();
        });
        res.on('close', () => {
          stream.destroy();
        });
        stream.pipe(res);
      } else {
        res.end();
      }
    } catch (error: any) {
      if (error?.name === 'AbortError' || clientAbort.signal.aborted) {
        if (!res.headersSent) res.status(499).end();
        return;
      }
      console.error('Sethsrc proxy stream error:', error?.message || error);
      if (!res.headersSent) {
        res.status(502).send('Proxy error streaming file.');
      }
    }
  });

  // 2.1 Image Proxy Endpoint (/api/proxy-image)
  app.get('/api/proxy-image', async (req, res) => {
    const targetUrl = req.query.url as string;
    if (!targetUrl) {
      return res.status(400).send('Missing url parameter');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    try {
      const upstream = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!upstream.ok) {
        return res.status(upstream.status).send('Upstream image error');
      }
      const cType = upstream.headers.get('content-type') || 'image/png';
      res.setHeader('Content-Type', cType);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (upstream.body) {
        const imgStream = Readable.fromWeb(upstream.body as any);
        imgStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        res.on('close', () => {
          imgStream.destroy();
        });
        imgStream.pipe(res);
      } else {
        res.end();
      }
    } catch {
      clearTimeout(timer);
      if (!res.headersSent) {
        res.status(502).send('Image proxy failed');
      }
    }
  });

  // 3. Transcode Trigger Endpoint (/api/transcode-hls)
  app.post('/api/transcode-hls', async (req, res) => {
    try {
      const { inputPath, outputFolder } = req.body;
      const targetInput = inputPath || path.resolve(baseDir, 'public/assets/aistudio/lv_0_20261105150314_03d32ede.mp4');
      const targetOutputDir = outputFolder ? path.resolve(hlsOutputDir, outputFolder) : hlsOutputDir;

      if (!fs.existsSync(targetOutputDir)) {
        fs.mkdirSync(targetOutputDir, { recursive: true });
      }

      const outputM3u8 = path.join(targetOutputDir, 'index.m3u8');
      const cmd = `ffmpeg -y -i "${targetInput}" -codec:v libx264 -codec:a aac -f hls -hls_time 3 -hls_list_size 0 "${outputM3u8}"`;

      exec(cmd, (err, stdout, stderr) => {
        if (err) {
          console.error('FFmpeg transcode error:', err, stderr);
          return res.status(500).json({ success: false, error: err.message });
        }
        res.json({
          success: true,
          playlistUrl: outputFolder ? `/stream/${outputFolder}/index.m3u8` : '/stream/index.m3u8'
        });
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // 4. x8rr/movies Stream API, Subtitles API, Caption Proxy & CORS/HLS/Range Proxy Routes
  app.get('/api/movie-server/stream/movie/:tmdbId', async (req, res) => {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      const bypassCache = req.query.refresh === '1';
      const streams = await scrapeMovieStreams('movie', req.params.tmdbId, undefined, undefined, bypassCache);
      res.json({ streams });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Stream scrape failed' });
    }
  });

  app.get('/api/movie-server/stream/tv/:tmdbId/:season/:episode', async (req, res) => {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      const { tmdbId, season, episode } = req.params;
      const bypassCache = req.query.refresh === '1';
      const streams = await scrapeMovieStreams('tv', tmdbId, season, episode, bypassCache);
      res.json({ streams });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Stream scrape failed' });
    }
  });

  app.get('/api/movie-server/subtitles/movie/:tmdbId', async (req, res) => {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      const captions = await scrapeMovieCaptions('movie', req.params.tmdbId);
      res.json({ captions });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Subtitles fetch failed' });
    }
  });

  app.get('/api/movie-server/subtitles/tv/:tmdbId/:season/:episode', async (req, res) => {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      const { tmdbId, season, episode } = req.params;
      const captions = await scrapeMovieCaptions('tv', tmdbId, season, episode);
      res.json({ captions });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Subtitles fetch failed' });
    }
  });

  app.options('/api/movie-server/caption', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.sendStatus(204);
  });

  app.get('/api/movie-server/caption', async (req, res) => {
    try {
      const fullUrl = `${req.protocol}://${req.get('host') || 'localhost:3000'}${req.originalUrl}`;
      const webReq = new Request(fullUrl, { method: req.method });
      const webRes = await handleMovieCaptionProxy(webReq);
      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      res.send(await webRes.text());
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(502).json({ error: err?.message || 'Caption proxy failed' });
      }
    }
  });

  app.options('/api/movie-server/proxy', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.sendStatus(204);
  });

  app.get('/api/movie-server/proxy', async (req, res) => {
    try {
      const fullUrl = `${req.protocol}://${req.get('host') || 'localhost:3000'}${req.originalUrl}`;
      const webHeaders = new Headers();
      if (typeof req.headers.range === 'string') {
        webHeaders.set('range', req.headers.range);
      }
      const webReq = new Request(fullUrl, { method: req.method, headers: webHeaders });
      const webRes = await handleMovieStreamProxy(webReq);

      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });

      if (!webRes.body) {
        return res.end();
      }
      const stream = Readable.fromWeb(webRes.body as any);
      stream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      res.on('close', () => {
        stream.destroy();
      });
      stream.pipe(res);
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(502).json({ error: err?.message || 'Movie proxy failed' });
      }
    }
  });

  // 4.1 Movie/Series Stream Download Endpoint (/api/movie-server/download)
  app.get('/api/movie-server/download', async (req, res) => {
    const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawTarget) {
      return res.status(400).send('Stream URL required');
    }

    const title = typeof req.query.title === 'string' && req.query.title.trim()
      ? req.query.title.trim()
      : 'video';
    const quality = typeof req.query.quality === 'string' ? req.query.quality.trim().toLowerCase() : '';
    const initialType = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : '';
    const safeTitle = title.replace(/[^\w\s.-]/g, '').trim().replace(/\s+/g, '_') || 'video';
    const filename = `${safeTitle}.mp4`;

    let customHeaders: Record<string, string | null> = {};
    if (typeof req.query.headers === 'string') {
      try {
        const parsed = JSON.parse(req.query.headers);
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'string' || v === null) customHeaders[k] = v;
          }
        }
      } catch {}
    }

    type DownloadCandidate = {
      url: string;
      type?: string;
      headers?: Record<string, string | null>;
    };

    let altList: DownloadCandidate[] = [];
    if (typeof req.query.altUrls === 'string') {
      try {
        const parsed = JSON.parse(req.query.altUrls);
        if (Array.isArray(parsed)) altList = parsed;
      } catch {}
    }

    const localPort = (req.socket as any)?.localPort || Number(process.env.PORT || 3000) || 3000;
    const localBase = `http://127.0.0.1:${localPort}`;

    const setDownloadHeaders = (contentLength?: string | null) => {
      if (res.headersSent) return;
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('Cache-Control', 'no-transform, no-store');
      res.setHeader('CF-Cache-Status', 'BYPASS');
      res.setHeader('CDN-Cache-Control', 'no-store');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
    };

    const runFfmpeg = (
      localM3u8Url: string,
      useAdtsBsf: boolean
    ): Promise<{ ok: boolean; wroteBytes: boolean }> => {
      return new Promise((resolve) => {
        const args = [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-allowed_extensions',
          'ALL',
          '-protocol_whitelist',
          'file,http,https,tcp,tls,crypto,data',
          '-reconnect',
          '1',
          '-reconnect_streamed',
          '1',
          '-reconnect_delay_max',
          '4',
          '-i',
          localM3u8Url,
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-c:v',
          'copy',
          ...(useAdtsBsf ? ['-c:a', 'copy', '-bsf:a', 'aac_adtstoasc'] : ['-c:a', 'aac', '-b:a', '192k']),
          '-movflags',
          'frag_keyframe+empty_moov+default_base_moof',
          '-f',
          'mp4',
          'pipe:1',
        ];

        const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
        let wroteBytes = false;
        let settled = false;

        const onClientClose = () => {
          try {
            if (!ff.killed) ff.kill('SIGKILL');
          } catch {}
        };
        res.once('close', onClientClose);

        ff.stdout.on('data', (chunk: Buffer) => {
          if (!wroteBytes) {
            wroteBytes = true;
            setDownloadHeaders();
          }
          if (!res.writableEnded) {
            res.write(chunk);
          }
        });

        ff.stdout.on('end', () => {
          if (wroteBytes && !res.writableEnded) {
            res.end();
          }
        });

        ff.on('error', () => {
          res.removeListener('close', onClientClose);
          if (!settled) {
            settled = true;
            resolve({ ok: wroteBytes, wroteBytes });
          }
        });

        ff.on('close', (code) => {
          res.removeListener('close', onClientClose);
          if (!settled) {
            settled = true;
            if (wroteBytes && !res.writableEnded) res.end();
            resolve({ ok: wroteBytes || code === 0, wroteBytes });
          }
        });
      });
    };

    const candidates: DownloadCandidate[] = [
      { url: rawTarget, type: initialType, headers: customHeaders },
      ...altList,
    ];

    for (const candidate of candidates) {
      if (res.writableEnded || res.destroyed) return;

      const streamUrl = (candidate?.url || '').trim();
      if (!streamUrl) continue;
      const hdrMap = candidate.headers || {};
      const looksLikeM3u8 = /\.m3u8?(\?|$)|playlist|master/i.test(streamUrl);
      const isDirectFile =
        candidate.type === 'file' ||
        (!looksLikeM3u8 && /\.(mp4|m4v|mov|webm|mkv)(\?|$)/i.test(streamUrl));

      if (isDirectFile) {
        const connectCtrl = new AbortController();
        const connectTimer = setTimeout(() => connectCtrl.abort(), 15000);
        const onClientAbort = () => connectCtrl.abort();
        res.once('close', onClientAbort);
        try {
          const headers = upstreamHeaders(streamUrl, hdrMap);
          const upstream = await fetch(streamUrl, {
            headers,
            redirect: 'follow',
            signal: connectCtrl.signal,
          });
          clearTimeout(connectTimer);
          res.removeListener('close', onClientAbort);

          const ct = (upstream.headers.get('content-type') || '').toLowerCase();
          if (upstream.ok && upstream.body && !ct.includes('mpegurl') && !ct.includes('text/html')) {
            const len = !upstream.headers.get('content-encoding')
              ? upstream.headers.get('content-length')
              : null;
            setDownloadHeaders(len);
            const s = Readable.fromWeb(upstream.body as any);
            await new Promise<void>((resolve) => {
              s.on('error', () => {
                if (!res.writableEnded) res.end();
                resolve();
              });
              s.on('end', () => resolve());
              res.once('close', () => {
                s.destroy();
                resolve();
              });
              s.pipe(res);
            });
            return;
          }
          try { await upstream.body?.cancel(); } catch {}
        } catch {
          clearTimeout(connectTimer);
          res.removeListener('close', onClientAbort);
        }
        // If direct fetch actually returned HLS playlist or failed, fall through only if HLS-capable
        if (!looksLikeM3u8 && candidate.type === 'file') {
          continue;
        }
      }

      // HLS download path: route through our exact local /api/movie-server/proxy
      // so Cloudflare/Referer/Origin/HostToken/disguised extensions match playback 100%.
      const headersParam =
        Object.keys(hdrMap).length > 0 ? `&headers=${encodeURIComponent(JSON.stringify(hdrMap))}` : '';
      let localProxyM3u8 = `${localBase}/api/movie-server/proxy?url=${encodeURIComponent(streamUrl)}${headersParam}`;

      try {
        const probeRes = await fetch(localProxyM3u8, { signal: AbortSignal.timeout(10000) });
        if (!probeRes.ok) continue;
        const manifestText = await probeRes.text();
        if (!manifestText.includes('#EXTM3U') && !manifestText.includes('#EXTINF')) {
          continue;
        }

        if (manifestText.includes('#EXT-X-STREAM-INF')) {
          const lines = manifestText.split(/\r?\n/).map((l) => l.trim());
          const targetHeight =
            quality && quality !== 'auto' ? parseInt(quality.replace(/\D/g, ''), 10) || 1080 : 1080;
          let bestDiff = Infinity;
          let chosenPath = '';
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
              const resMatch = lines[i].match(/RESOLUTION=\d+x(\d+)/i);
              const height = resMatch ? parseInt(resMatch[1], 10) : 0;
              const nextLine = lines[i + 1];
              if (nextLine && !nextLine.startsWith('#')) {
                const diff = height > 0 ? Math.abs(height - targetHeight) : 9999;
                if (diff < bestDiff) {
                  bestDiff = diff;
                  chosenPath = nextLine;
                }
              }
            }
          }
          if (chosenPath) {
            localProxyM3u8 = new URL(chosenPath, localBase).href;
          }
        }
      } catch {
        continue;
      }

      // Pass 1: fast stream copy with ADTS->ASC filter (works for .ts HLS without re-encoding)
      const pass1 = await runFfmpeg(localProxyM3u8, true);
      if (pass1.wroteBytes || res.writableEnded || res.destroyed) return;

      // Pass 2: copy video + transcode audio cleanly (works for CMAF/fMP4/AC3/Opus streams)
      const pass2 = await runFfmpeg(localProxyM3u8, false);
      if (pass2.wroteBytes || res.writableEnded || res.destroyed) return;
    }

    if (!res.headersSent) {
      res.status(502).send('Unable to download movie stream');
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  // 5. Single-Server Embed Routes powered by x8rr/movies (/embed/movie/:id, /embed/tv/:id/:season?/:episode?)
  app.get('/embed/movie/:id', (req, res) => {
    const tmdbId = req.params.id;
    const html = renderX8rrEmbedHtml(`Movie #${tmdbId}`, false, tmdbId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(html);
  });

  app.get('/embed/tv/:id/:season?/:episode?', (req, res) => {
    const tmdbId = req.params.id;
    const season = parseInt(req.params.season || '1', 10);
    const episode = parseInt(req.params.episode || '1', 10);
    const html = renderX8rrEmbedHtml(`Series #${tmdbId}`, true, tmdbId, season, episode);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(html);
  });

  // 8. Dynamic M3U Playlist Export for LG TV / VLC / IPTV Players (/api/playlist.m3u)
  app.get(['/api/playlist.m3u', '/api/playlist.m3u8'], (req, res) => {
    const host = req.get('host') || 'localhost:3000';
    const protocol = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
    const baseUrl = `${protocol}://${host}`;

    let m3u = `#EXTM3U url-tvg="https://i.mjh.nz/PlutoTV/all.xml.gz,https://i.mjh.nz/SamsungTVPlus/all.xml.gz,https://epgshare01.online/epgshare01/epg_ripper_US2.xml.gz"\n`;
    for (const channel of TV_CHANNELS) {
      let streamUrl = channel.url;
      if (streamUrl.startsWith('/')) {
        streamUrl = `${baseUrl}${streamUrl}`;
      }
      const displayCat = (channel.category === 'Family' || channel.category === 'Kids' || channel.category === 'Family & Kids') ? 'Family & Kids' : channel.category;
      const tvgId = getMappedTvgId(channel);
      const logoAttr = channel.logo ? ` tvg-logo="${channel.logo}"` : '';
      const groupAttr = displayCat ? ` group-title="${displayCat}"` : '';
      m3u += `#EXTINF:-1 tvg-id="${tvgId}" tvg-name="${channel.name}"${logoAttr}${groupAttr},${channel.name}\n`;
      m3u += `${streamUrl}\n`;
    }

    res.setHeader('Content-Type', 'application/x-mpegURL; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="livetv_playlist.m3u"');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(m3u);
  });

  // 9. Stream Validator / Frame-rate & Health Check API (/api/validate-streams)
  app.get('/api/validate-streams', async (req, res) => {
    const channelId = req.query.channel as string;
    const channelsToCheck = channelId
      ? TV_CHANNELS.filter(c => c.id === channelId)
      : TV_CHANNELS.slice(0, 20);

    const results = await Promise.all(
      channelsToCheck.map(async (c) => {
        try {
          const testUrl = c.url.startsWith('/')
            ? `http://localhost:${process.env.PORT || 3000}${c.url}`
            : c.url;

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4000);

          const resp = await fetch(testUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: controller.signal
          });
          clearTimeout(timeout);

          const isOnline = resp.ok;
          let has60fps = false;
          if (isOnline) {
            const body = await resp.text();
            has60fps = body.includes('FRAME-RATE=60') || body.includes('FRAME-RATE=59.94') || body.includes('60fps');
          }

          return {
            id: c.id,
            name: c.name,
            status: isOnline ? 'online' : 'error',
            httpCode: resp.status,
            native60fps: has60fps,
            category: c.category
          };
        } catch (e: any) {
          return {
            id: c.id,
            name: c.name,
            status: 'unreachable',
            error: e.name === 'AbortError' ? 'timeout' : e.message,
            category: c.category
          };
        }
      })
    );

    res.json({
      timestamp: new Date().toISOString(),
      checkedCount: results.length,
      onlineCount: results.filter(r => r.status === 'online').length,
      channels: results
    });
  });

  console.log('🚀 Sethsrc Streaming & Transcoding Engine initialized successfully');
  console.log(`📺 Sethsrc Stream directory: /stream`);
  console.log(`🎬 Sethsrc Movie Embed: /embed/movie/:id`);
  console.log(`📺 Sethsrc TV Embed: /embed/tv/:id/:season/:episode`);
  console.log(`📑 Sethsrc Live M3U Playlist: /api/playlist.m3u`);
}
