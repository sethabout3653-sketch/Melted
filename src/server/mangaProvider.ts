import * as cheerio from 'cheerio';

// Fast Express/Node MangaPill + MangaDex provider based on x8rr/manga
// Features in-memory HTML + image buffer caching, single-request browse/search,
// and single-roundtrip /pill/quick/:id/:slug for instant straight-to-reading playback.

const MD_API = 'https://api.mangadex.org';
const MD_COVERS = 'https://uploads.mangadex.org/covers';
const MD_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MD_PAGE_SIZE = 24;
const MD_MAX_OFFSET = 9000;
const MD_RATINGS = ['safe'] as const;

const PILL_SITE = 'https://mangapill.com';
const PILL_IMAGE_HOST = 'cdn.readdetectiveconan.com';
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PILL_NUM_RE = /^\d{1,7}$/;
const PILL_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,200}$/i;
const PILL_CHAPTER_ID_RE = /^\d{1,7}-\d{1,12}$/;
const PILL_MAX_PAGE = 200;
const BLOCKED_GENRES = new Set([
  'hentai',
  'adult',
  'mature',
  'smut',
  'ecchi',
  'erotica',
  'pornographic',
  'sexual violence',
]);
const BLOCKED_SLUG_RE = /\b(hentai|smut|ecchi|erotica|porn|nsfw|18\+)\b/i;

const HTML_LIST_TTL_MS = 5 * 60 * 1000;
const HTML_DETAIL_TTL_MS = 30 * 60 * 1000;
const HTML_CACHE_MAX = 400;
const IMG_CACHE_MAX = 350;
const IMG_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const htmlCache = new Map<string, { html: string; at: number; ttl: number }>();
const htmlInFlight = new Map<string, Promise<string | null>>();

const imgCache = new Map<string, { contentType: string; buffer: Buffer; at: number }>();
const imgInFlight = new Map<string, Promise<{ status: number; contentType: string; buffer?: Buffer; error?: string }>>();

type MdRel = { id: string; type: string; attributes?: Record<string, any> };
type MdEntity = {
  id: string;
  attributes: Record<string, any>;
  relationships?: MdRel[];
};

export interface MangaListItem {
  id: string;
  title: string;
  cover: string;
  source?: 'mangadex' | 'mangapill';
  year?: number | null;
  status?: string;
}

export interface MangaDetail {
  id: string;
  title: string;
  cover: string;
  description: string;
  status: string;
  year: number | null;
  tags: string[];
  authors: string[];
}

export interface MangaChapterItem {
  id: string;
  chapter: string;
  title: string;
  pages: number;
}

export type ProxyResult = { status: number; body: unknown };

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export function isAllowedMangaImage(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || isPrivateOrBlockedHost(url.hostname)) return null;
  const host = url.hostname.toLowerCase();
  if (host === PILL_IMAGE_HOST && url.pathname.startsWith('/file/')) return url;
  if (host === 'uploads.mangadex.org' || host.endsWith('.mangadex.org') || host.endsWith('.mangadex.network')) {
    return url;
  }
  if (/^\/(data|data-saver)\/[0-9a-f]{16,}\//i.test(url.pathname)) {
    return url;
  }
  return null;
}

export function proxiedImage(url: string, prefix = '/api/manga/img'): string {
  if (!url) return '';
  return `${prefix}?u=${encodeURIComponent(url)}`;
}

// ---------- MangaDex (kept for API compatibility) ----------

function mdOffsetOf(params: URLSearchParams): number {
  const offset = Number(params.get('offset') || 0);
  return Number.isInteger(offset) && offset >= 0 && offset <= MD_MAX_OFFSET ? offset : 0;
}

function mdLocalized(map: Record<string, string> | undefined): string {
  if (!map) return '';
  return map.en || Object.values(map)[0] || '';
}

function mdTitleOf(attributes: Record<string, any>): string {
  const alt = (attributes.altTitles || []).find((entry: Record<string, string>) => entry?.en);
  return attributes.title?.en || alt?.en || mdLocalized(attributes.title) || 'Untitled';
}

function mdCoverOf(manga: MdEntity, size = 256, imgPrefix = '/api/manga/img'): string {
  const file = manga.relationships?.find((rel) => rel.type === 'cover_art')?.attributes?.fileName;
  if (!file) return '';
  return proxiedImage(`${MD_COVERS}/${manga.id}/${file}.${size}.jpg`, imgPrefix);
}

function mdSummarizeManga(manga: MdEntity, imgPrefix = '/api/manga/img'): MangaListItem {
  return {
    id: manga.id,
    title: mdTitleOf(manga.attributes || {}),
    cover: mdCoverOf(manga, 256, imgPrefix),
    source: 'mangadex',
    year: manga.attributes?.year || null,
    status: manga.attributes?.status || '',
  };
}

function mdDetailManga(manga: MdEntity, imgPrefix = '/api/manga/img'): MangaDetail {
  const attrs = manga.attributes || {};
  return {
    id: manga.id,
    title: mdTitleOf(attrs),
    cover: mdCoverOf(manga, 512, imgPrefix),
    description: mdLocalized(attrs.description).split('\n---')[0].trim(),
    status: attrs.status || '',
    year: attrs.year || null,
    tags: (attrs.tags || [])
      .map((tag: MdRel) => mdLocalized(tag.attributes?.name))
      .filter(Boolean)
      .slice(0, 8),
    authors: (manga.relationships || [])
      .filter((rel) => rel.type === 'author')
      .map((rel) => rel.attributes?.name)
      .filter(Boolean),
  };
}

function mdSummarizeChapters(entries: MdEntity[]): MangaChapterItem[] {
  const seen = new Set<string>();
  const chapters: MangaChapterItem[] = [];
  for (const { id, attributes } of entries) {
    if (!attributes?.pages || attributes?.externalUrl) continue;
    const chapter = String(attributes.chapter ?? '');
    const key = chapter || id;
    if (seen.has(key)) continue;
    seen.add(key);
    chapters.push({
      id,
      chapter,
      title: attributes.title || '',
      pages: Number(attributes.pages) || 0,
    });
  }
  return chapters;
}

function mdSummarizePages(
  data: {
    baseUrl: string;
    chapter?: { hash?: string; dataSaver?: string[]; data?: string[] };
  },
  imgPrefix = '/api/manga/img',
  quality: 'data-saver' | 'data' = 'data-saver'
): string[] {
  const hash = data?.chapter?.hash;
  if (!data?.baseUrl || !hash) return [];
  const saver = Array.isArray(data.chapter?.dataSaver) ? data.chapter!.dataSaver : [];
  const full = Array.isArray(data.chapter?.data) ? data.chapter!.data : [];
  const useFull = quality === 'data' ? full.length > 0 : saver.length === 0 && full.length > 0;
  const files = useFull ? full : saver;
  const folder = useFull ? 'data' : 'data-saver';
  return files.map((file) => proxiedImage(`${data.baseUrl}/${folder}/${hash}/${file}`, imgPrefix));
}

export async function proxyMangadex(
  pathname: string,
  params: URLSearchParams,
  imgPrefix = '/api/manga/img'
): Promise<ProxyResult> {
  const parts = pathname
    .replace(/^\/?(mangadex)\/?/, '')
    .split('/')
    .filter(Boolean);

  const upstream = new URL(MD_API);
  const addRatings = () =>
    MD_RATINGS.forEach((rating) => upstream.searchParams.append('contentRating[]', rating));

  let shape: ((body: any) => unknown) | null = null;

  if (parts.length === 1 && parts[0] === 'search') {
    upstream.pathname = '/manga';
    const title = (params.get('title') || '').trim().slice(0, 100);
    if (title) upstream.searchParams.set('title', title);
    else upstream.searchParams.set('order[followedCount]', 'desc');
    upstream.searchParams.set('limit', String(MD_PAGE_SIZE));
    const start = mdOffsetOf(params);
    upstream.searchParams.set('offset', String(start));
    upstream.searchParams.append('includes[]', 'cover_art');
    upstream.searchParams.append('availableTranslatedLanguage[]', 'en');
    upstream.searchParams.set('hasAvailableChapters', 'true');
    addRatings();
    shape = (body) => {
      const items = (body.data || []).map((m: MdEntity) => mdSummarizeManga(m, imgPrefix));
      const end = start + items.length;
      return {
        total: body.total ?? items.length,
        items,
        next: items.length && end < Math.min(body.total ?? 0, MD_MAX_OFFSET) ? end : null,
      };
    };
  } else if (parts.length === 1 && MD_UUID_RE.test(parts[0])) {
    upstream.pathname = `/manga/${parts[0]}`;
    upstream.searchParams.append('includes[]', 'cover_art');
    upstream.searchParams.append('includes[]', 'author');
    shape = (body) => mdDetailManga(body.data, imgPrefix);
  } else if (parts.length === 2 && parts[1] === 'chapters' && MD_UUID_RE.test(parts[0])) {
    upstream.pathname = `/manga/${parts[0]}/feed`;
    upstream.searchParams.set('limit', '500');
    upstream.searchParams.set('offset', String(mdOffsetOf(params)));
    upstream.searchParams.append('translatedLanguage[]', 'en');
    upstream.searchParams.set('order[chapter]', 'asc');
    upstream.searchParams.set('includeExternalUrl', '0');
    addRatings();
    shape = (body) => ({
      total: body.total ?? 0,
      chapters: mdSummarizeChapters(body.data || []),
    });
  } else if (parts.length === 3 && parts[0] === 'chapter' && parts[2] === 'pages' && MD_UUID_RE.test(parts[1])) {
    upstream.pathname = `/at-home/server/${parts[1]}`;
    const quality = params.get('quality') === 'data' ? 'data' : 'data-saver';
    shape = (body) => ({ pages: mdSummarizePages(body, imgPrefix, quality) });
  }

  if (!shape) return { status: 404, body: { error: 'not found' } };

  try {
    const response = await fetch(upstream.toString(), {
      headers: { accept: 'application/json', 'user-agent': 'frosted-manga/1.0' },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 404) return { status: 404, body: { error: 'not found' } };
    if (!response.ok) return { status: 502, body: { error: 'mangadex request failed' } };
    return { status: 200, body: shape(await response.json()) };
  } catch {
    return { status: 502, body: { error: 'mangadex is unreachable' } };
  }
}

// ---------- MangaPill Scraper (x8rr/manga/mangapill.ts + high-speed caching) ----------

const cleanText = (value: string | undefined) => (value || '').replace(/\s+/g, ' ').trim();

function isAllowedPillImage(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const ok =
    url.protocol === 'https:' &&
    url.hostname === PILL_IMAGE_HOST &&
    url.pathname.startsWith('/file/');
  return ok ? url : null;
}

function parsePillList(html: string, pageNo: number, imgPrefix = '/api/manga/img') {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const items: MangaListItem[] = [];
  $("a[href^='/manga/']").each((_, link) => {
    const href = $(link).attr('href') || '';
    const match = href.match(/^\/manga\/(\d+)\/([^/?#]+)$/);
    if (!match || seen.has(href)) return;
    if (BLOCKED_SLUG_RE.test(match[2])) return;
    const card = $(link).parent();
    const img = card.find('figure img').first();
    const fallbackImg = img.length ? img : $(link).find('img').first();
    if (!fallbackImg.length) return;
    seen.add(href);
    const title =
      cleanText(card.find('.font-black').first().text()) ||
      cleanText(fallbackImg.attr('alt')) ||
      match[2].replace(/-/g, ' ');
    if (BLOCKED_SLUG_RE.test(title)) return;
    const src = fallbackImg.attr('data-src') || fallbackImg.attr('src') || '';
    items.push({
      id: `${match[1]}/${match[2]}`,
      title,
      cover: isAllowedPillImage(src) ? proxiedImage(src, imgPrefix) : '',
      source: 'mangapill',
    });
  });
  return {
    total: items.length,
    items,
    next: items.length && pageNo < PILL_MAX_PAGE ? pageNo + 1 : null,
  };
}

function parsePillLatest(html: string, imgPrefix = '/api/manga/img') {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const items: MangaListItem[] = [];
  $("a[href^='/chapters/'] img[data-src], a[href^='/chapters/'] img[src]").each((_, img) => {
    const link = $(img)
      .closest('a')
      .parent()
      .find("a[href^='/manga/']")
      .first();
    const match = (link.attr('href') || '').match(/^\/manga\/(\d+)\/([^/?#]+)$/);
    if (!match || seen.has(match[0])) return;
    if (BLOCKED_SLUG_RE.test(match[2])) return;
    seen.add(match[0]);
    const title = cleanText(link.text()) || match[2].replace(/-/g, ' ');
    if (BLOCKED_SLUG_RE.test(title)) return;
    const src = $(img).attr('data-src') || $(img).attr('src') || '';
    items.push({
      id: `${match[1]}/${match[2]}`,
      title,
      cover: isAllowedPillImage(src) ? proxiedImage(src, imgPrefix) : '',
      source: 'mangapill',
    });
  });
  return { total: items.length, items, next: null };
}

function parsePillDetail(html: string, id: string, imgPrefix = '/api/manga/img'): MangaDetail | null {
  const $ = cheerio.load(html);
  const genres = $("a[href*='genre=']")
    .map((_, a) => cleanText($(a).text()))
    .get()
    .filter(Boolean);
  if (genres.some((genre) => BLOCKED_GENRES.has(genre.toLowerCase()))) return null;

  const labels = new Map<string, string>();
  $('label').each((_, label) => {
    labels.set(cleanText($(label).text()).toLowerCase(), cleanText($(label).next().text()));
  });
  const cover = $('img[data-src]').first().attr('data-src') || $('img[src*="mangapill"]').first().attr('src') || '';
  return {
    id,
    title: cleanText($('h1').first().text()) || id,
    cover: isAllowedPillImage(cover) ? proxiedImage(cover, imgPrefix) : '',
    description: cleanText($('p.text-sm').first().text()),
    status: labels.get('status') || '',
    year: Number(labels.get('year')) || null,
    tags: [...new Set(genres)].slice(0, 8),
    authors: [],
  };
}

function parsePillChapters(html: string): { total: number; chapters: MangaChapterItem[] } {
  const $ = cheerio.load(html);
  const chapters: MangaChapterItem[] = [];
  const seen = new Set<string>();
  $("#chapters a[href^='/chapters/']").each((_, link) => {
    const match = ($(link).attr('href') || '').match(/^\/chapters\/(\d+-\d+)\/([^/?#]+)$/);
    if (!match) return;
    const id = `${match[1]}/${match[2]}`;
    if (seen.has(id)) return;
    seen.add(id);
    const label = cleanText($(link).text());
    chapters.push({
      id,
      chapter: label.match(/Chapter\s+([\d.]+)/i)?.[1] ?? label,
      title: label.replace(/^Chapter\s+[\d.]+\s*:?\s*/i, ''),
      pages: 0,
    });
  });
  return { total: chapters.length, chapters: chapters.reverse() };
}

function parsePillPages(html: string, imgPrefix = '/api/manga/img'): string[] {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const pages: string[] = [];
  $('img[data-src], img[src]').each((_, img) => {
    const src = $(img).attr('data-src') || $(img).attr('src') || '';
    if (!isAllowedPillImage(src)) return;
    if (!src.includes('/file/mangap/')) return;
    if (seen.has(src)) return;
    seen.add(src);
    pages.push(proxiedImage(src, imgPrefix));
  });
  return pages;
}

async function fetchPillPage(path: string, ttl = HTML_DETAIL_TTL_MS): Promise<string | null> {
  const cached = htmlCache.get(path);
  if (cached && Date.now() - cached.at < cached.ttl) {
    return cached.html;
  }

  const inflight = htmlInFlight.get(path);
  if (inflight) return inflight;

  const job = (async () => {
    try {
      const response = await fetch(`${PILL_SITE}${path}`, {
        headers: {
          'user-agent': UA,
          accept: 'text/html,application/xhtml+xml',
          'accept-language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`mangapill ${response.status}`);
      const html = await response.text();
      if (htmlCache.size >= HTML_CACHE_MAX) {
        const oldestKey = htmlCache.keys().next().value;
        if (oldestKey !== undefined) htmlCache.delete(oldestKey);
      }
      htmlCache.set(path, { html, at: Date.now(), ttl });
      return html;
    } finally {
      htmlInFlight.delete(path);
    }
  })();

  htmlInFlight.set(path, job);
  return job;
}

export async function proxyPill(
  pathname: string,
  params: URLSearchParams,
  imgPrefix = '/api/manga/img'
): Promise<ProxyResult> {
  const parts = pathname
    .replace(/^\/?(pill)\/?/, '')
    .split('/')
    .filter(Boolean);
  const notFound: ProxyResult = { status: 404, body: { error: 'not found' } };

  try {
    if (parts.length === 1 && parts[0] === 'search') {
      const pageNo = Math.min(Math.max(Number(params.get('page')) || 1, 1), PILL_MAX_PAGE);
      const title = (params.get('title') || '').trim().slice(0, 100);
      if (!title) {
        if (pageNo > 1) return { status: 200, body: { total: 0, items: [], next: null } };
        const home = await fetchPillPage('/', HTML_LIST_TTL_MS);
        if (!home) return notFound;
        const featured = parsePillList(home, 1, imgPrefix);
        const latest = parsePillLatest(home, imgPrefix);
        const merged = new Map<string, MangaListItem>();
        for (const it of [...featured.items, ...latest.items]) {
          if (!merged.has(it.id)) merged.set(it.id, it);
        }
        const items = Array.from(merged.values());
        return {
          status: 200,
          body: { total: items.length, items, next: null },
        };
      }
      const html = await fetchPillPage(
        `/search?q=${encodeURIComponent(title)}&page=${pageNo}`,
        HTML_LIST_TTL_MS
      );
      if (!html) return notFound;
      return { status: 200, body: parsePillList(html, pageNo, imgPrefix) };
    }

    // Fast single-roundtrip endpoint: fetches manga chapters + target/first chapter pages in one call
    if (
      parts[0] === 'quick' &&
      PILL_NUM_RE.test(parts[1] || '') &&
      PILL_SLUG_RE.test(parts[2] || '')
    ) {
      const mangaId = `${parts[1]}/${parts[2]}`;
      const html = await fetchPillPage(`/manga/${mangaId}`, HTML_DETAIL_TTL_MS);
      if (!html) return notFound;
      const detail = parsePillDetail(html, mangaId, imgPrefix);
      if (!detail) return { status: 403, body: { error: 'This series is filtered for safety.' } };
      const { chapters } = parsePillChapters(html);
      if (chapters.length === 0) {
        return {
          status: 200,
          body: { id: mangaId, title: detail.title, cover: detail.cover, chapters: [], activeChapter: null, pages: [] },
        };
      }
      const requestedChId = (params.get('chapterId') || '').trim();
      const targetChapter =
        (requestedChId ? chapters.find((c) => c.id === requestedChId) : undefined) || chapters[0];

      const chParts = targetChapter.id.split('/');
      let pages: string[] = [];
      if (chParts.length === 2 && PILL_CHAPTER_ID_RE.test(chParts[0]) && PILL_SLUG_RE.test(chParts[1])) {
        const chHtml = await fetchPillPage(`/chapters/${chParts[0]}/${chParts[1]}`, HTML_DETAIL_TTL_MS);
        if (chHtml) pages = parsePillPages(chHtml, imgPrefix);
      }
      return {
        status: 200,
        body: {
          id: mangaId,
          title: detail.title,
          cover: detail.cover,
          chapters,
          activeChapter: targetChapter,
          pages,
        },
      };
    }

    if (parts[0] === 'title' && PILL_NUM_RE.test(parts[1] || '') && PILL_SLUG_RE.test(parts[2] || '')) {
      const html = await fetchPillPage(`/manga/${parts[1]}/${parts[2]}`, HTML_DETAIL_TTL_MS);
      if (!html) return notFound;
      if (parts.length === 3) {
        const detail = parsePillDetail(html, `${parts[1]}/${parts[2]}`, imgPrefix);
        return detail ? { status: 200, body: detail } : notFound;
      }
      if (parts.length === 4 && parts[3] === 'chapters') {
        const detail = parsePillDetail(html, `${parts[1]}/${parts[2]}`, imgPrefix);
        return detail ? { status: 200, body: parsePillChapters(html) } : notFound;
      }
    }

    if (
      parts.length === 4 &&
      parts[0] === 'chapter' &&
      parts[3] === 'pages' &&
      PILL_CHAPTER_ID_RE.test(parts[1]) &&
      PILL_SLUG_RE.test(parts[2])
    ) {
      const html = await fetchPillPage(`/chapters/${parts[1]}/${parts[2]}`, HTML_DETAIL_TTL_MS);
      return html ? { status: 200, body: { pages: parsePillPages(html, imgPrefix) } } : notFound;
    }
  } catch {
    return { status: 502, body: { error: 'mangapill is unreachable' } };
  }

  return notFound;
}

export async function fetchProxiedMangaImage(rawUrl: string): Promise<{
  status: number;
  contentType: string;
  buffer?: Buffer;
  error?: string;
}> {
  const url = isAllowedMangaImage(rawUrl);
  if (!url) {
    return { status: 400, contentType: 'text/plain', error: 'Invalid manga image URL' };
  }

  const key = url.toString();
  const cached = imgCache.get(key);
  if (cached && Date.now() - cached.at < IMG_CACHE_TTL_MS) {
    return { status: 200, contentType: cached.contentType, buffer: cached.buffer };
  }

  const inflight = imgInFlight.get(key);
  if (inflight) return inflight;

  const isPill = url.hostname.toLowerCase() === PILL_IMAGE_HOST;
  const referer = isPill ? `${PILL_SITE}/` : 'https://mangadex.org/';

  const job = (async () => {
    try {
      const upstream = await fetch(key, {
        headers: {
          'user-agent': UA,
          referer,
          accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(15_000),
      });
      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !contentType.startsWith('image/')) {
        return { status: 502, contentType: 'text/plain', error: 'Upstream image failed' };
      }
      const ab = await upstream.arrayBuffer();
      const buffer = Buffer.from(ab);
      if (buffer.length > 0 && buffer.length <= 6 * 1024 * 1024) {
        if (imgCache.size >= IMG_CACHE_MAX) {
          const oldestKey = imgCache.keys().next().value;
          if (oldestKey !== undefined) imgCache.delete(oldestKey);
        }
        imgCache.set(key, { contentType, buffer, at: Date.now() });
      }
      return { status: 200, contentType, buffer };
    } catch {
      return { status: 502, contentType: 'text/plain', error: 'Upstream image unreachable' };
    } finally {
      imgInFlight.delete(key);
    }
  })();

  imgInFlight.set(key, job);
  return job;
}
