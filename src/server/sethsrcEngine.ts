import express from 'express';
import path from 'path';
import fs from 'fs';
import { exec } from 'child_process';
import { Readable } from 'stream';
import { TV_CHANNELS } from '../data/channels';
import { initEpgRoutes, getMappedTvgId } from './epgService';
import {
  scrapeMovieStreams,
  scrapeMovieCaptions,
  handleMovieStreamProxy,
  handleMovieCaptionProxy,
  listMovieProviders,
  listMovieProvidersAsync,
  toClientStreams,
  toClientProviders,
  isNonEnglishAudioLine,
  type ScrapeProgressEvent,
} from './providers';
import { fetchWithFast403Bypass } from './proxyBypass403';

import { initX8rrMusicEngine } from './x8rrMusicEngine';
import {
  getImdbChart,
  getImdbTitleCast,
  getImdbTitleDetails,
  getImdbTitleEpisodes,
  imdbAutocomplete,
  searchImdbTitles,
} from './imdbScraperService';
import { blaxPantherImdb } from './blaxpantherImdbApi';
import {
  omdbGetSeasonEpisodes,
  omdbGetTitleDetails,
  omdbRawQuery,
  omdbSearchTitles,
} from './omdbService';

export function initSethsrcEngine(app: express.Express, baseDir: string) {
  // MovieWeb/VidLink providers register lazily via the engine on first
  // movie scrape/list (keeps their heavy imports out of startup memory).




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

      if (!upstreamResponse.ok && (upstreamResponse.status === 401 || upstreamResponse.status === 403 || upstreamResponse.status === 407)) {
        upstreamResponse.body?.cancel?.().catch(() => {});
        const bypassed = await fetchWithFast403Bypass(
          initialFetchUrl,
          buildHeaders(explicitReferer || undefined),
          clientAbort.signal
        ).catch(() => null);
        if (bypassed?.response && bypassed.response.ok) {
          upstreamResponse = bypassed.response;
        }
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
          const rawLines = text.split(/\r?\n/);
          const strippedAudioGroups = new Set<string>();
          const survivingAudioGroups = new Set<string>();
          for (const rawLine of rawLines) {
            const trimmed = rawLine.trim();
            if (trimmed.startsWith('#EXT-X-MEDIA:') && trimmed.includes('TYPE=AUDIO')) {
              const gidMatch = trimmed.match(/GROUP-ID="([^"]+)"/i);
              const gid = gidMatch ? gidMatch[1] : '';
              if (isNonEnglishAudioLine(trimmed)) {
                if (gid) strippedAudioGroups.add(gid);
              } else if (gid) {
                survivingAudioGroups.add(gid);
              }
            }
          }
          for (const gid of survivingAudioGroups) {
            strippedAudioGroups.delete(gid);
          }

          let totalStreamInf = 0;
          let survivingStreamInf = 0;
          for (const rawLine of rawLines) {
            const trimmed = rawLine.trim();
            if (trimmed.startsWith('#EXT-X-STREAM-INF:')) {
              totalStreamInf++;
              const gid = trimmed.match(/AUDIO="([^"]+)"/i)?.[1];
              if (!gid || !strippedAudioGroups.has(gid)) {
                survivingStreamInf++;
              }
            }
          }
          const dropOrphanStreamInf = totalStreamInf > 1 && survivingStreamInf > 0;
          const fallbackSurvivingGroup = [...survivingAudioGroups][0] || '';

          const cleanedLines: string[] = [];
          let skipNextUriLine = false;
          for (const line of rawLines) {
            const trimmed = line.trim();
            if (skipNextUriLine) {
              if (!trimmed || !trimmed.startsWith('#')) {
                skipNextUriLine = false;
                continue;
              }
              skipNextUriLine = false;
            }
            if (isNonEnglishAudioLine(trimmed)) {
              continue;
            }
            if (trimmed.startsWith('#EXT-X-STREAM-INF:') && strippedAudioGroups.size > 0) {
              const audioGrpMatch = trimmed.match(/AUDIO="([^"]+)"/i);
              if (audioGrpMatch && strippedAudioGroups.has(audioGrpMatch[1])) {
                if (dropOrphanStreamInf) {
                  skipNextUriLine = true;
                  continue;
                }
                if (fallbackSurvivingGroup) {
                  cleanedLines.push(line.replace(/AUDIO="[^"]+"/i, `AUDIO="${fallbackSurvivingGroup}"`));
                  continue;
                }
              }
            }
            cleanedLines.push(line);
          }

          const rewritten = cleanedLines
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

  // 3b. IMDb Scraper API (omkarcloud/imdb-scraper port — IMDb IDs tt...)
  app.get('/api/imdb/charts/:kind', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const kind = String(req.params.kind || 'popular-movies') as
        | 'popular-movies'
        | 'popular-tv'
        | 'top-movies'
        | 'top-tv';
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      const country = typeof req.query.country === 'string' ? req.query.country : 'US';
      const data = await getImdbChart(kind, cursor, country);
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb chart failed' });
    }
  });

  app.get('/api/omdb', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const allowed = ['i', 't', 's', 'type', 'y', 'Season', 'Episode', 'page', 'plot'];
      const params: Record<string, string> = {};
      for (const k of allowed) {
        const v = req.query[k];
        if (typeof v === 'string' && v.trim()) params[k] = v.trim();
      }
      if (!Object.keys(params).length) {
        return res.status(400).json({ error: 'Missing OMDb query parameters' });
      }
      const data = await omdbRawQuery(params);
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'OMDb request failed' });
    }
  });

  app.get('/api/imdb/search', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';
      const typeParam =
        req.query.type === 'movie' || req.query.type === 'tv'
          ? (req.query.type as 'movie' | 'tv')
          : '';
      const page = Number(req.query.page) || 1;
      if (query) {
        const omdbRes = await omdbSearchTitles({ query, type: typeParam, page });
        if (omdbRes.results.length > 0 || page > 1) {
          return res.json({
            source: 'omdb',
            count: omdbRes.count,
            pagination: {
              has_next_page: omdbRes.hasMore,
              next_cursor: omdbRes.hasMore ? String(omdbRes.page + 1) : null,
              total: omdbRes.totalResults,
            },
            results: omdbRes.results,
          });
        }
      }
      const data = await searchImdbTitles({
        query: query || undefined,
        type: typeParam,
        genre: typeof req.query.genre === 'string' ? req.query.genre : undefined,
        sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
        cursor: typeof req.query.cursor === 'string' ? req.query.cursor : undefined,
        country: typeof req.query.country === 'string' ? req.query.country : 'US',
      });
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb search failed' });
    }
  });

  app.get('/api/imdb/autocomplete', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const query = typeof req.query.query === 'string' ? req.query.query : '';
      const omdb = await omdbSearchTitles({ query, page: 1 }).catch(() => null);
      if (omdb && omdb.results.length > 0) {
        return res.json({ count: omdb.results.length, results: omdb.results });
      }
      const results = await imdbAutocomplete(query);
      res.json({ count: results.length, results });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb autocomplete failed' });
    }
  });

  app.get('/api/imdb/title/details', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    try {
      const titleId = typeof req.query.title_id === 'string' ? req.query.title_id : '';
      const country = typeof req.query.country === 'string' ? req.query.country : 'US';
      const extraPromise = getImdbTitleDetails(titleId, country).catch(() => null);
      const omdbDetails = await omdbGetTitleDetails(titleId).catch(() => null);
      const extraDetails = omdbDetails
        ? await Promise.race([
            extraPromise,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 1400)),
          ])
        : await extraPromise;
      if (!omdbDetails && !extraDetails) return res.status(404).json({ error: 'Title not found' });
      const baseDetails = omdbDetails
        ? {
            ...omdbDetails,
            image: omdbDetails.image || extraDetails?.image || null,
            backdrop: extraDetails?.backdrop || omdbDetails.backdrop || omdbDetails.image,
            cast: extraDetails?.cast?.length ? extraDetails.cast : omdbDetails.cast,
            recommendations: extraDetails?.recommendations || [],
            seasons: omdbDetails.seasons.length ? omdbDetails.seasons : extraDetails?.seasons || [],
            episode_count: extraDetails?.episode_count || omdbDetails.episode_count,
          }
        : {
            ...extraDetails!,
            image: extraDetails!.image,
            backdrop: extraDetails!.backdrop || extraDetails!.image,
          };
      res.json(baseDetails);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb title details failed' });
    }
  });

  app.get('/api/imdb/title/episodes', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const titleId = typeof req.query.title_id === 'string' ? req.query.title_id : '';
      const season = typeof req.query.season === 'string' ? req.query.season : undefined;
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      const country = typeof req.query.country === 'string' ? req.query.country : 'US';
      const [omdbEps, extraEps] = await Promise.all([
        season ? omdbGetSeasonEpisodes(titleId, season).catch(() => null) : Promise.resolve(null),
        getImdbTitleEpisodes(titleId, season, cursor, country).catch(() => null),
      ]);
      if (!omdbEps && !extraEps) return res.status(404).json({ error: 'Title not found' });
      if (omdbEps && omdbEps.results.length > 0) {
        const extraMap = new Map((extraEps?.results || []).map((e) => [e.episode, e]));
        return res.json({
          id: omdbEps.id,
          title: omdbEps.title || extraEps?.title || '',
          totalSeasons: omdbEps.totalSeasons,
          results: omdbEps.results.map((ep) => {
            const ex = extraMap.get(ep.episode);
            return {
              ...ep,
              plot: ep.plot || ex?.plot || '',
              image: ep.image || ex?.image || null,
            };
          }),
        });
      }
      res.json(extraEps);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb episodes failed' });
    }
  });

  app.get('/api/imdb/title/cast', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const titleId = typeof req.query.title_id === 'string' ? req.query.title_id : '';
      const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
      const country = typeof req.query.country === 'string' ? req.query.country : 'US';
      const cast = await getImdbTitleCast(titleId, cursor, country);
      if (!cast) return res.status(404).json({ error: 'Title not found' });
      res.json(cast);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb cast failed' });
    }
  });

  // 3c. BlaxPanther/imdb-api compatible endpoints (getFeatures, getAll, getMedia, getCast, getIdFromSearch)
  app.get('/api/imdb/features', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const query = String(req.query.title_id || req.query.q || '').trim();
      if (!query) return res.status(400).json({ error: 'title_id or q is required' });
      const data = await blaxPantherImdb.getFeatures(query, req.query.seconds === '1', req.query.name_id === '1');
      if (!data) return res.status(404).json({ error: 'Title not found' });
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb features failed' });
    }
  });

  app.get('/api/imdb/all', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const query = String(req.query.title_id || req.query.q || '').trim();
      if (!query) return res.status(400).json({ error: 'title_id or q is required' });
      const data = await blaxPantherImdb.getAll(query, req.query.seconds === '1', Number(req.query.limit) || 15, req.query.name_id === '1');
      if (!data) return res.status(404).json({ error: 'Title not found' });
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb all failed' });
    }
  });

  app.get('/api/imdb/media', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const query = String(req.query.title_id || req.query.q || '').trim();
      if (!query) return res.status(400).json({ error: 'title_id or q is required' });
      const data = await blaxPantherImdb.getMedia(query);
      if (!data) return res.status(404).json({ error: 'Title not found' });
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'IMDb media failed' });
    }
  });

  // 4. x8rr/movies Stream API, Subtitles API, Caption Proxy & CORS/HLS/Range Proxy Routes
  // Live list of configured server IDs and names (GET /api/sources).
  const handleListSources = async (_req: express.Request, res: express.Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const { listMovieSourcesAsync } = await import('./providers');
      const sources = await listMovieSourcesAsync();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ sources, providers: sources });
    } catch {
      const fallback = listMovieProviders().map(({ id, name }) => ({ id, name }));
      res.json({ sources: fallback, providers: fallback });
    }
  };
  app.get('/api/sources', handleListSources);
  app.get('/api/movie-server/sources', handleListSources);

  app.get('/api/movie-server/providers', async (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const providers = await listMovieProvidersAsync();
      res.json({ providers: toClientProviders(providers) });
    } catch {
      res.json({ providers: toClientProviders(listMovieProviders()) });
    }
  });

  const parseScrapeParams = (req: express.Request) => {
    const bypassCache = req.query.refresh === '1';
    const requestedProvider =
      typeof req.query.provider === 'string'
        ? req.query.provider
        : typeof req.query.server === 'string'
          ? req.query.server
          : undefined;
    const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim().toLowerCase() : 'auto';
    const mode: 'auto' | 'pstream' | 'fallback' =
      rawMode === 'pstream' || rawMode === 'fallback' ? rawMode : 'auto';
    return { bypassCache, requestedProvider, mode };
  };

  const handleStreamEvents = async (
    req: express.Request,
    res: express.Response,
    type: 'movie' | 'tv',
    tmdbId: string,
    season?: string,
    episode?: string
  ) => {
    if (!tmdbId || !/^[a-zA-Z0-9_-]{1,32}$/.test(tmdbId)) {
      res.status(400).json({ error: 'Invalid media ID' });
      return;
    }

    req.setTimeout(520_000);
    res.setTimeout(520_000);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortCtrl = new AbortController();
    let closed = false;
    req.on('close', () => {
      closed = true;
      abortCtrl.abort();
    });

    const sendEvent = (event: string, payload: unknown) => {
      if (closed || res.writableEnded) return;
      try {
        res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
      } catch {}
    };

    const keepAlive = setInterval(() => {
      if (!closed && !res.writableEnded) {
        try { res.write(': ping\n\n'); } catch {}
      }
    }, 15_000);

    try {
      const { bypassCache, requestedProvider, mode } = parseScrapeParams(req);
      let partialSent = false;

      const streams = await scrapeMovieStreams(
        type,
        tmdbId,
        season,
        episode,
        bypassCache,
        requestedProvider,
        {
          mode,
          signal: abortCtrl.signal,
          onProgress: (evt: ScrapeProgressEvent) => {
            sendEvent('status', evt);
          },
          onPartialStreams: (partialStreams) => {
            if (partialStreams.length > 0) {
              partialSent = true;
              sendEvent('streams', { streams: toClientStreams(partialStreams), partial: true });
            }
          },
        }
      );

      if (!closed && !res.writableEnded) {
        sendEvent('done', { streams: toClientStreams(streams), partialSent, providers: toClientProviders(listMovieProviders()) });
        res.end();
      }
    } catch {
      if (!closed && !res.writableEnded) {
        sendEvent('error', { error: 'Stream resolution failed' });
        res.end();
      }
    } finally {
      clearInterval(keepAlive);
    }
  };

  app.get('/api/movie-server/stream-events/movie/:tmdbId', (req, res) => {
    void handleStreamEvents(req, res, 'movie', req.params.tmdbId);
  });

  app.get('/api/movie-server/stream-events/tv/:tmdbId/:season/:episode', (req, res) => {
    void handleStreamEvents(req, res, 'tv', req.params.tmdbId, req.params.season, req.params.episode);
  });

  app.get('/api/movie-server/stream/movie/:tmdbId', async (req, res) => {
    try {
      if (!req.params.tmdbId || !/^[a-zA-Z0-9_-]{1,32}$/.test(req.params.tmdbId)) {
        return res.status(400).json({ error: 'Invalid media ID' });
      }
      req.setTimeout(520_000);
      res.setTimeout(520_000);
      res.setHeader('Access-Control-Allow-Origin', '*');
      const { bypassCache, requestedProvider, mode } = parseScrapeParams(req);
      const streams = await scrapeMovieStreams('movie', req.params.tmdbId, undefined, undefined, bypassCache, requestedProvider, { mode });
      res.json({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Stream scrape failed' });
    }
  });

  app.get('/api/movie-server/stream/tv/:tmdbId/:season/:episode', async (req, res) => {
    try {
      const { tmdbId, season, episode } = req.params;
      if (!tmdbId || !/^[a-zA-Z0-9_-]{1,32}$/.test(tmdbId)) {
        return res.status(400).json({ error: 'Invalid media ID' });
      }
      req.setTimeout(520_000);
      res.setTimeout(520_000);
      res.setHeader('Access-Control-Allow-Origin', '*');
      const { bypassCache, requestedProvider, mode } = parseScrapeParams(req);
      const streams = await scrapeMovieStreams('tv', tmdbId, season, episode, bypassCache, requestedProvider, { mode });
      res.json({ streams: toClientStreams(streams), providers: toClientProviders(listMovieProviders()) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Stream scrape failed' });
    }
  });

  app.get('/api/movie-server/subtitles/movie/:tmdbId', async (req, res) => {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      const imdbId = typeof req.query.imdb === 'string' ? req.query.imdb : null;
      const title = typeof req.query.title === 'string' ? req.query.title : null;
      const captions = await scrapeMovieCaptions('movie', req.params.tmdbId, undefined, undefined, { imdbId, title });
      res.json({ captions });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Subtitles fetch failed' });
    }
  });

  app.get('/api/movie-server/subtitles/tv/:tmdbId/:season/:episode', async (req, res) => {
    try {
      res.setHeader('Access-Control-Allow-Origin', '*');
      const { tmdbId, season, episode } = req.params;
      const imdbId = typeof req.query.imdb === 'string' ? req.query.imdb : null;
      const title = typeof req.query.title === 'string' ? req.query.title : null;
      const captions = await scrapeMovieCaptions('tv', tmdbId, season, episode, { imdbId, title });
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
    const abortCtrl = new AbortController();
    const onReqClose = () => {
      if (!res.writableEnded) {
        abortCtrl.abort();
      }
    };
    req.on('aborted', onReqClose);
    res.on('close', onReqClose);

    try {
      const fullUrl = `${req.protocol}://${req.get('host') || 'localhost:3000'}${req.originalUrl}`;
      const webHeaders = new Headers();
      if (typeof req.headers.range === 'string') {
        webHeaders.set('range', req.headers.range);
      }
      const webReq = new Request(fullUrl, {
        method: req.method,
        headers: webHeaders,
        signal: abortCtrl.signal,
      });
      const webRes = await handleMovieStreamProxy(webReq);

      if (abortCtrl.signal.aborted || res.destroyed) {
        webRes.body?.cancel().catch(() => {});
        return;
      }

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
      res.once('close', () => {
        stream.destroy();
      });
      stream.pipe(res);
    } catch (err: any) {
      if (abortCtrl.signal.aborted || err?.name === 'AbortError') {
        if (!res.writableEnded) res.end();
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({ error: err?.message || 'Movie proxy failed' });
      }
    } finally {
      req.off('aborted', onReqClose);
      res.off('close', onReqClose);
    }
  });

  app.options('/api/cors-proxy', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.sendStatus(204);
  });

  app.get('/api/cors-proxy', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');

    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) return res.status(400).json({ error: 'url required' });
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).json({ error: 'invalid url' });
    }
    const host = parsed.hostname.toLowerCase();
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return res.status(403).json({ error: 'Disallowed target host' });
    }

    const abortCtrl = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) abortCtrl.abort();
    };
    req.on('aborted', onClose);
    res.on('close', onClose);

    try {
      const hdrs: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: '*/*',
      };
      if (typeof req.query.referer === 'string' && req.query.referer.trim()) {
        hdrs['Referer'] = req.query.referer.trim();
        try { hdrs['Origin'] = new URL(hdrs['Referer']).origin; } catch {}
      }
      if (typeof req.headers.range === 'string') {
        hdrs['Range'] = req.headers.range;
      }

      const result = await fetchWithFast403Bypass(rawUrl, hdrs, abortCtrl.signal);
      if (abortCtrl.signal.aborted || res.destroyed) {
        result.response?.body?.cancel?.().catch(() => {});
        return;
      }
      if (!result.response || !result.response.ok) {
        return res.status(result.response?.status || 502).json({ error: 'Upstream failed' });
      }
      res.status(result.response.status);
      for (const pass of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        const val = result.response.headers.get(pass);
        if (val) res.setHeader(pass, val);
      }
      if (!result.response.body) return res.end();
      const stream = Readable.fromWeb(result.response.body as any);
      stream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      res.once('close', () => stream.destroy());
      stream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502).json({ error: 'CORS proxy failed' });
    } finally {
      req.off('aborted', onClose);
      res.off('close', onClose);
    }
  });

  // Helper for anti-bot download headers
  const buildDownloadHeaders = (targetUrl: string, customHeadersRaw?: string) => {
    let custom: Record<string, string> = {};
    if (customHeadersRaw) {
      try {
        custom = JSON.parse(customHeadersRaw);
      } catch {}
    }
    let targetOrigin = '';
    try {
      const u = new URL(targetUrl);
      targetOrigin = u.origin;
    } catch {}

    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      Accept: '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Fetch-Dest': 'video',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'cross-site',
      ...custom,
    };
    if (!headers.Referer && targetOrigin) {
      headers.Referer = `${targetOrigin}/`;
    }
    return headers;
  };

  // Helper to pipe HLS segments as a single combined TS stream
  const pipeHlsSegmentsToRes = async (
    m3u8Content: string,
    basePlaylistUrl: string,
    headers: Record<string, string>,
    filename: string,
    res: express.Response
  ) => {
    const segmentUrls: string[] = [];
    const lines = m3u8Content.split(/\r?\n/).map((l) => l.trim());

    for (const line of lines) {
      if (!line || line.startsWith('#')) continue;
      try {
        const fullSeg = new URL(line, basePlaylistUrl).href;
        segmentUrls.push(fullSeg);
      } catch {}
    }

    if (segmentUrls.length === 0) {
      return res.status(404).send('No video segments found in playlist');
    }

    res.setHeader('Content-Type', 'video/mp2t');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`
    );
    res.setHeader('Access-Control-Allow-Origin', '*');

    let isAborted = false;
    res.on('close', () => {
      isAborted = true;
    });

    for (const segUrl of segmentUrls) {
      if (isAborted) break;
      try {
        const segRes = await fetch(segUrl, { headers, redirect: 'follow' });
        if (segRes.ok && segRes.body) {
          const reader = segRes.body.getReader();
          while (true) {
            if (isAborted) break;
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              const canWrite = res.write(Buffer.from(value));
              if (!canWrite) {
                await new Promise((resolve) => res.once('drain', resolve));
              }
            }
          }
        }
      } catch {}
    }

    if (!isAborted) {
      res.end();
    }
  };

  // 4b. Cloudflare & CORS-Proof Video Downloader (/api/movie-server/download)
  app.get('/api/movie-server/download', async (req, res) => {
    try {
      const targetUrl = (req.query.url as string) || '';
      const rawTitle = (req.query.filename as string) || (req.query.title as string) || 'video';
      const customHeadersRaw = req.query.headers as string;

      if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
        return res.status(400).send('Invalid or missing stream url');
      }

      const headers = buildDownloadHeaders(targetUrl, customHeadersRaw);
      const isM3U8 = targetUrl.includes('.m3u8') || req.query.type === 'hls';

      const safeBase = rawTitle
        .replace(/[^\w\s.-]/g, '')
        .replace(/\s+/g, '.')
        .replace(/\.{2,}/g, '.')
        .trim();

      if (!isM3U8) {
        // Direct MP4 / MKV video stream
        const filename = safeBase.endsWith('.mp4') || safeBase.endsWith('.mkv') ? safeBase : `${safeBase}.mp4`;
        const upstream = await fetch(targetUrl, { headers, redirect: 'follow' });
        if (!upstream.ok) {
          return res.status(upstream.status).send(`Upstream download failed (${upstream.status})`);
        }

        const ct = upstream.headers.get('content-type') || 'video/mp4';
        if (ct.includes('mpegurl') || ct.includes('m3u8')) {
          const m3u8Text = await upstream.text();
          const baseUrl = upstream.url || targetUrl;
          const tsFilename = safeBase.endsWith('.ts') ? safeBase : `${safeBase.replace(/\.mp4$/i, '')}.ts`;
          return pipeHlsSegmentsToRes(m3u8Text, baseUrl, headers, tsFilename, res);
        }
        const cl = upstream.headers.get('content-length');

        res.setHeader('Content-Type', ct);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${encodeURIComponent(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`
        );
        if (cl) res.setHeader('Content-Length', cl);
        res.setHeader('Access-Control-Allow-Origin', '*');

        if (!upstream.body) {
          return res.end();
        }
        const stream = Readable.fromWeb(upstream.body as any);
        stream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        res.on('close', () => {
          stream.destroy();
        });
        stream.pipe(res);
        return;
      }

      // HLS (.m3u8) Stream Downloader
      const filename = safeBase.endsWith('.ts') ? safeBase : `${safeBase.replace(/\.mp4$/i, '')}.ts`;
      const m3u8Res = await fetch(targetUrl, { headers, redirect: 'follow' });
      if (!m3u8Res.ok) {
        return res.status(m3u8Res.status).send(`Failed to read HLS playlist (${m3u8Res.status})`);
      }
      const m3u8Text = await m3u8Res.text();
      const baseUrl = m3u8Res.url || targetUrl;

      // Check if master playlist
      const lines = m3u8Text.split(/\r?\n/).map((l) => l.trim());
      const isMaster = lines.some((l) => l.startsWith('#EXT-X-STREAM-INF'));

      if (isMaster) {
        let bestBw = -1;
        let bestUri = '';
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
            const bwMatch = lines[i].match(/BANDWIDTH=(\d+)/);
            const bw = bwMatch ? parseInt(bwMatch[1], 10) : 0;
            const nextLine = lines[i + 1];
            if (nextLine && !nextLine.startsWith('#') && bw > bestBw) {
              bestBw = bw;
              bestUri = nextLine;
            }
          }
        }
        if (bestUri) {
          const variantUrl = new URL(bestUri, baseUrl).href;
          const varRes = await fetch(variantUrl, { headers, redirect: 'follow' });
          if (varRes.ok) {
            const varText = await varRes.text();
            return pipeHlsSegmentsToRes(varText, varRes.url || variantUrl, headers, filename, res);
          }
        }
      }

      return pipeHlsSegmentsToRes(m3u8Text, baseUrl, headers, filename, res);
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(500).send(`Download failed: ${err?.message || 'Server error'}`);
      }
    }
  });

  // 4c. Auto-Scrape & Download API (/api/movie-server/download-media)
  app.get('/api/movie-server/download-media', async (req, res) => {
    try {
      const tmdbId = String(req.query.id || '');
      const type = (req.query.type as 'movie' | 'tv') || 'movie';
      const season = parseInt(String(req.query.season || '1'), 10);
      const episode = parseInt(String(req.query.episode || '1'), 10);
      const rawTitle = (req.query.title as string) || (type === 'tv' ? `Series.${tmdbId}.S${season}E${episode}` : `Movie.${tmdbId}`);

      if (!tmdbId) {
        return res.status(400).send('Missing media id');
      }

      const streams = await scrapeMovieStreams(
        type,
        tmdbId,
        type === 'tv' ? season : undefined,
        type === 'tv' ? episode : undefined,
        false,
        'all',
        { mode: 'auto' }
      );

      if (!streams || streams.length === 0) {
        return res.status(404).send('No downloadable streams found for this title');
      }

      const best = streams.find((s) => s.type === 'file') || streams[0];
      const headersParam = best.headers ? encodeURIComponent(JSON.stringify(best.headers)) : '';
      const redirectUrl = `/api/movie-server/download?url=${encodeURIComponent(best.url)}&filename=${encodeURIComponent(rawTitle)}&headers=${headersParam}&type=${best.type}`;

      res.redirect(redirectUrl);
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(500).send(`Failed to prepare media download: ${err?.message || 'Server error'}`);
      }
    }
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
  console.log(`📑 Sethsrc Live M3U Playlist: /api/playlist.m3u`);
}
