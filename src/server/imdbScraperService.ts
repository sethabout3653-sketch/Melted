// TypeScript port of https://github.com/omkarcloud/imdb-scraper
// Uses IMDb's public GraphQL endpoint (https://api.graphql.imdb.com/) and
// typeahead suggestion API (https://v3.sg.media-imdb.com/suggestion/x/...)
// so all catalog browsing, search, title details, cast, seasons, episodes,
// and recommendations use canonical IMDb IDs (tt...) directly.

const GRAPHQL_URL = 'https://api.graphql.imdb.com/';
const SUGGESTION_URL = 'https://v3.sg.media-imdb.com/suggestion/x/{query}.json?includeVideos=1';

const TITLE_ID_RE = /^tt\d{4,10}$/i;
const TITLE_URL_RE = /imdb\.com\/[^ ]*?\/?title\/(tt\d{4,10})/i;

export const IMDB_TITLE_TYPE_IDS: Record<string, string[]> = {
  movie: ['movie', 'tvMovie'],
  tv: ['tvSeries', 'tvMiniSeries'],
};

export const IMDB_SEARCH_SORTS: Record<string, { sortBy: string; sortOrder: 'ASC' | 'DESC' }> = {
  popularity: { sortBy: 'POPULARITY', sortOrder: 'ASC' },
  rating: { sortBy: 'USER_RATING', sortOrder: 'DESC' },
  vote_count: { sortBy: 'USER_RATING_COUNT', sortOrder: 'DESC' },
  release_date: { sortBy: 'RELEASE_DATE', sortOrder: 'DESC' },
  alphabetical: { sortBy: 'TITLE_REGIONAL', sortOrder: 'ASC' },
};

export const IMDB_TITLE_CHARTS: Record<string, string> = {
  'top-movies': 'TOP_RATED_MOVIES',
  'top-tv': 'TOP_RATED_TV_SHOWS',
  'popular-movies': 'MOST_POPULAR_MOVIES',
  'popular-tv': 'MOST_POPULAR_TV_SHOWS',
};

export const IMDB_GENRES = [
  'Action',
  'Adventure',
  'Animation',
  'Biography',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'Film-Noir',
  'Game-Show',
  'History',
  'Horror',
  'Music',
  'Musical',
  'Mystery',
  'News',
  'Reality-TV',
  'Romance',
  'Sci-Fi',
  'Short',
  'Sport',
  'Talk-Show',
  'Thriller',
  'War',
  'Western',
] as const;

const TITLE_CARD_FRAGMENT = `fragment TitleCard on Title {
  id
  titleText { text }
  originalTitleText { text }
  titleType { id text canHaveEpisodes }
  releaseYear { year endYear }
  primaryImage { url width height }
  stillImages: images(first: 6, filter: { types: ["still_frame", "publicity"] }) {
    edges { node { url width height } }
  }
  ratingsSummary { aggregateRating voteCount }
  runtime { seconds }
  plot { plotText { plainText } }
  titleGenres { genres(limit: 3) { genre { text } } }
}`;

const QUERY_TITLE_DETAILS = `${TITLE_CARD_FRAGMENT}
query TitleDetails($id: ID!) {
  title(id: $id) {
    id
    canonicalUrl
    titleText { text }
    originalTitleText { text }
    titleType { id text canHaveEpisodes isSeries isEpisode }
    releaseYear { year endYear }
    releaseDate { day month year }
    runtime { seconds }
    certificate { rating }
    ratingsSummary { aggregateRating voteCount topRanking { rank } }
    plot { plotText { plainText } }
    titleGenres { genres { genre { text } } }
    primaryImage { url width height }
    stillImages: images(first: 10, filter: { types: ["still_frame", "publicity"] }) {
      edges { node { url width height } }
    }
    credits(first: 15, filter: { categories: ["cast"] }) {
      total
      edges {
        node {
          name { id nameText { text } primaryImage { url } }
          ... on Cast { characters(limit: 3) { name } }
        }
      }
    }
    moreLikeThisTitles(first: 12) { edges { node { ...TitleCard } } }
    episodes {
      isOngoing
      displayableSeasons(first: 100) { total edges { node { season } } }
      episodes(first: 1) { total }
    }
    spokenLanguages { spokenLanguages(limit: 10) { id text } }
  }
}`;

const QUERY_TITLE_CAST = `query TitleCast($id: ID!, $first: Int!, $after: ID) {
  title(id: $id) {
    id
    titleText { text }
    credits(first: $first, after: $after, filter: { categories: ["cast"] }) {
      total
      pageInfo { endCursor hasNextPage }
      edges {
        node {
          category { id text }
          name { id nameText { text } primaryImage { url width height } }
          ... on Cast { characters(limit: 5) { name } }
        }
      }
    }
  }
}`;

const QUERY_TITLE_SEASONS = `query TitleSeasons($id: ID!) {
  title(id: $id) {
    id
    titleText { text }
    titleType { id text canHaveEpisodes }
    episodes {
      isOngoing
      displayableSeasons(first: 100) { total edges { node { season text } } }
      episodes(first: 1) { total }
    }
  }
}`;

const QUERY_TITLE_EPISODES = `query TitleEpisodes($id: ID!, $first: Int!, $after: ID, $filter: EpisodesFilter) {
  title(id: $id) {
    id
    titleText { text }
    episodes {
      isOngoing
      episodes(first: $first, after: $after, filter: $filter) {
        total
        pageInfo { endCursor hasNextPage }
        edges {
          node {
            id
            titleText { text }
            releaseDate { day month year }
            primaryImage { url }
            ratingsSummary { aggregateRating voteCount }
            plot { plotText { plainText } }
            series { displayableEpisodeNumber { displayableSeason { season } episodeNumber { text } } }
          }
        }
      }
    }
  }
}`;

const QUERY_SEARCH_TITLES = `${TITLE_CARD_FRAGMENT}
query SearchTitles($first: Int!, $after: String, $constraints: AdvancedTitleSearchConstraints!, $sort: AdvancedTitleSearchSort) {
  advancedTitleSearch(first: $first, after: $after, constraints: $constraints, sort: $sort) {
    total
    pageInfo { endCursor hasNextPage }
    edges { node { title { ...TitleCard } } }
  }
}`;

const QUERY_CHART_TITLES = `${TITLE_CARD_FRAGMENT}
query ChartTitles($first: Int!, $after: String, $chartType: ChartTitleType!) {
  chartTitles(first: $first, after: $after, chart: { chartType: $chartType }) {
    total
    pageInfo { endCursor hasNextPage }
    edges {
      currentRank
      rankChange { changeDirection difference }
      node { ...TitleCard }
    }
  }
}`;

export interface ImdbTitleCard {
  id: string;
  title: string;
  original_title?: string | null;
  type: string;
  is_series: boolean;
  year: number | null;
  end_year: number | null;
  image: string | null;
  backdrop?: string | null;
  rating: number;
  vote_count: number;
  runtime_seconds: number | null;
  plot: string;
  genres: string[];
  rank?: number | null;
}

export interface ImdbTitleDetails extends ImdbTitleCard {
  release_date: string | null;
  certificate: string | null;
  backdrop: string | null;
  spoken_languages: Array<{ id: string; text: string }>;
  cast: Array<{ id: string; name: string; character: string; image: string | null }>;
  recommendations: ImdbTitleCard[];
  seasons: number[];
  episode_count: number;
  is_ongoing: boolean;
}

export interface ImdbEpisodeItem {
  id: string;
  title: string;
  season: number;
  episode: number;
  release_date: string | null;
  plot: string;
  rating: number | null;
  image: string | null;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; value: unknown }>();

function getCached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value as T;
  return null;
}

function setCached(key: string, value: unknown): void {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 300) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

let impitClientPromise: Promise<{ fetch: typeof fetch } | null> | null = null;
async function getHttpClient(): Promise<{ fetch: typeof fetch } | null> {
  if (typeof (globalThis as any).WebSocketPair !== 'undefined' || typeof process === 'undefined') {
    return null;
  }
  if (!impitClientPromise) {
    impitClientPromise = (async () => {
      try {
        const { Impit } = await import('impit');
        return new Impit({ browser: 'chrome' }) as unknown as { fetch: typeof fetch };
      } catch {
        return null;
      }
    })();
  }
  return impitClientPromise;
}

export function normalizeImdbTitleId(raw: string): string {
  const clean = String(raw || '').trim();
  if (TITLE_ID_RE.test(clean)) return clean.toLowerCase();
  const match = clean.match(TITLE_URL_RE);
  if (match) return match[1].toLowerCase();
  throw new Error(`title_id must be an IMDb id like tt0111161, got: ${clean}`);
}

export function isImdbId(raw: unknown): raw is string {
  return typeof raw === 'string' && TITLE_ID_RE.test(raw.trim());
}

function normalizeCountry(raw?: string | null): string {
  const clean = String(raw || 'US').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(clean) ? clean : 'US';
}

async function fetchGraphql<T = any>(
  query: string,
  variables: Record<string, unknown>,
  country = 'US'
): Promise<T> {
  const client = await getHttpClient();
  const fn = client ? client.fetch.bind(client) : fetch;
  const resp = await fn(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-imdb-client-name': 'imdb-web-next-localized',
      'x-imdb-user-country': normalizeCountry(country),
      'x-imdb-user-language': 'en-US',
      origin: 'https://www.imdb.com',
      referer: 'https://www.imdb.com/',
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12000),
  });
  if (!resp.ok) {
    throw new Error(`IMDb GraphQL HTTP ${resp.status}`);
  }
  const payload = (await resp.json()) as { data?: T; errors?: unknown[] };
  if (payload.errors?.length && !payload.data) {
    throw new Error(`IMDb GraphQL error: ${JSON.stringify(payload.errors).slice(0, 250)}`);
  }
  if (!payload.data) {
    throw new Error('IMDb GraphQL returned no data');
  }
  return payload.data;
}

function isoDate(dc?: { year?: number; month?: number; day?: number } | null): string | null {
  if (!dc?.year) return null;
  const y = String(dc.year).padStart(4, '0');
  const m = String(dc.month || 1).padStart(2, '0');
  const d = String(dc.day || 1).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Reject video-transcode / trailer thumbnail artifacts ("Only in Cinemas", Fox logos, MPAA green bands)
function isTrailerTranscodeImage(url: string): boolean {
  return /QXRyYW5zY29kZS13b3JrZmxvdw|QVRoaXJkUGFydHlJbWFnZUluZ2VzdGlvbldvcmtmbG93/i.test(url);
}

function pickCleanBackdropUrl(node: any, fallbackPoster: string | null): string | null {
  const edges: any[] = node?.stillImages?.edges || [];
  let bestUrl: string | null = null;
  let bestScore = -1;

  for (const edge of edges) {
    const img = edge?.node;
    const url = typeof img?.url === 'string' ? img.url.trim() : '';
    if (!url || isTrailerTranscodeImage(url)) continue;
    const w = Number(img?.width) || 0;
    const h = Number(img?.height) || 0;
    if (w <= 0 || h <= 0 || w <= h * 1.15) continue; // Only true widescreen landscape stills
    const aspect = w / h;
    const aspectBonus = aspect >= 1.4 && aspect <= 2.5 ? 2000 : 0;
    const score = aspectBonus + Math.min(w, 4096);
    if (score > bestScore) {
      bestScore = score;
      bestUrl = url;
    }
  }

  return bestUrl || fallbackPoster || null;
}

function parseCard(node: any, rank?: number | null): ImdbTitleCard | null {
  if (!node?.id) return null;
  const typeId = String(node.titleType?.id || '');
  const isSeries = Boolean(node.titleType?.canHaveEpisodes) || /series/i.test(typeId);
  const primaryUrl = node.primaryImage?.url || null;
  const backdropUrl = pickCleanBackdropUrl(node, primaryUrl);
  return {
    id: String(node.id),
    title: String(node.titleText?.text || node.originalTitleText?.text || 'Untitled'),
    original_title: node.originalTitleText?.text || null,
    type: typeId || (isSeries ? 'tvSeries' : 'movie'),
    is_series: isSeries,
    year: node.releaseYear?.year ?? null,
    end_year: node.releaseYear?.endYear ?? null,
    image: primaryUrl,
    backdrop: backdropUrl,
    rating: Number(node.ratingsSummary?.aggregateRating || 0),
    vote_count: Number(node.ratingsSummary?.voteCount || 0),
    runtime_seconds: node.runtime?.seconds ?? null,
    plot: String(node.plot?.plotText?.plainText || ''),
    genres: (node.titleGenres?.genres || [])
      .map((g: any) => g?.genre?.text)
      .filter((x: unknown): x is string => typeof x === 'string' && x.length > 0),
    ...(rank != null ? { rank } : {}),
  };
}

export async function getImdbChart(
  kind: 'popular-movies' | 'popular-tv' | 'top-movies' | 'top-tv',
  cursor?: string,
  country = 'US'
): Promise<{
  chart: string;
  count: number;
  pagination: { has_next_page: boolean; next_cursor: string | null; total: number | null };
  results: ImdbTitleCard[];
}> {
  const chartType = IMDB_TITLE_CHARTS[kind];
  if (!chartType) {
    throw new Error(`Invalid IMDb chart kind: ${kind}`);
  }
  const cacheKey = `chart:${kind}:${cursor || ''}:${country}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const variables: Record<string, unknown> = { first: 40, chartType };
  if (cursor) variables.after = cursor;

  const data = await fetchGraphql<any>(QUERY_CHART_TITLES, variables, country);
  const conn = data?.chartTitles || {};
  const results: ImdbTitleCard[] = [];
  for (const edge of conn.edges || []) {
    const card = parseCard(edge?.node, edge?.currentRank ?? null);
    if (card) results.push(card);
  }
  const out = {
    chart: kind,
    count: results.length,
    pagination: {
      has_next_page: Boolean(conn.pageInfo?.hasNextPage),
      next_cursor: conn.pageInfo?.endCursor || null,
      total: conn.total ?? null,
    },
    results,
  };
  setCached(cacheKey, out);
  return out;
}

export async function searchImdbTitles(params: {
  query?: string;
  type?: 'movie' | 'tv' | '';
  genre?: string;
  sort?: string;
  cursor?: string;
  country?: string;
}): Promise<{
  count: number;
  pagination: { has_next_page: boolean; next_cursor: string | null; total: number | null };
  results: ImdbTitleCard[];
}> {
  const query = String(params.query || '').trim();
  const type = params.type && IMDB_TITLE_TYPE_IDS[params.type] ? params.type : '';
  const genreMatched = params.genre
    ? IMDB_GENRES.find((g) => g.toLowerCase() === String(params.genre).trim().toLowerCase()) || null
    : null;
  const sortKey = (params.sort || 'popularity').trim().toLowerCase();
  const sort = IMDB_SEARCH_SORTS[sortKey] || IMDB_SEARCH_SORTS.popularity;
  const country = normalizeCountry(params.country);

  // Direct IMDb ID lookup if the user searched "tt0111161"
  if (TITLE_ID_RE.test(query)) {
    const details = await getImdbTitleDetails(query, country);
    const results = details ? [details] : [];
    return {
      count: results.length,
      pagination: { has_next_page: false, next_cursor: null, total: results.length },
      results,
    };
  }

  const cacheKey = `search:${query}:${type}:${genreMatched || ''}:${sortKey}:${params.cursor || ''}:${country}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const constraints: Record<string, unknown> = {};
  if (query) constraints.titleTextConstraint = { searchTerm: query };
  if (type) constraints.titleTypeConstraint = { anyTitleTypeIds: IMDB_TITLE_TYPE_IDS[type] };
  else constraints.titleTypeConstraint = { anyTitleTypeIds: ['movie', 'tvMovie', 'tvSeries', 'tvMiniSeries'] };
  if (genreMatched) constraints.genreConstraint = { allGenreIds: [genreMatched] };

  const variables: Record<string, unknown> = {
    first: 40,
    constraints,
    sort,
  };
  if (params.cursor) variables.after = params.cursor;

  try {
    const data = await fetchGraphql<any>(QUERY_SEARCH_TITLES, variables, country);
    const conn = data?.advancedTitleSearch || {};
    const results: ImdbTitleCard[] = [];
    for (const edge of conn.edges || []) {
      const card = parseCard(edge?.node?.title);
      if (card) results.push(card);
    }
    const out = {
      count: results.length,
      pagination: {
        has_next_page: Boolean(conn.pageInfo?.hasNextPage),
        next_cursor: conn.pageInfo?.endCursor || null,
        total: conn.total ?? null,
      },
      results,
    };
    setCached(cacheKey, out);
    return out;
  } catch (err) {
    // Fallback to IMDb autocomplete endpoint when query text is present
    if (query) {
      const auto = await imdbAutocomplete(query);
      const filtered = auto.filter((item) => {
        if (type === 'movie') return !item.is_series;
        if (type === 'tv') return item.is_series;
        return true;
      });
      return {
        count: filtered.length,
        pagination: { has_next_page: false, next_cursor: null, total: filtered.length },
        results: filtered,
      };
    }
    throw err;
  }
}

export async function imdbAutocomplete(query: string): Promise<ImdbTitleCard[]> {
  const clean = String(query || '').trim();
  if (!clean) return [];
  const cacheKey = `auto:${clean.toLowerCase()}`;
  const cached = getCached<ImdbTitleCard[]>(cacheKey);
  if (cached) return cached;

  const url = SUGGESTION_URL.replace('{query}', encodeURIComponent(clean));
  const client = await getHttpClient();
  const fn = client ? client.fetch.bind(client) : fetch;
  const resp = await fn(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return [];
  const payload = (await resp.json()) as { d?: any[] };
  const items = Array.isArray(payload?.d) ? payload.d : [];
  const results: ImdbTitleCard[] = [];
  for (const entry of items) {
    const id = String(entry?.id || '');
    if (!TITLE_ID_RE.test(id)) continue;
    const qid = String(entry?.qid || '');
    const isSeries = qid === 'tvSeries' || qid === 'tvMiniSeries';
    results.push({
      id,
      title: String(entry?.l || 'Untitled'),
      type: qid || (isSeries ? 'tvSeries' : 'movie'),
      is_series: isSeries,
      year: entry?.y ?? null,
      end_year: null,
      image: entry?.i?.imageUrl || null,
      rating: 0,
      vote_count: 0,
      runtime_seconds: null,
      plot: entry?.s ? String(entry.s) : '',
      genres: [],
    });
  }
  setCached(cacheKey, results);
  return results;
}

export async function getImdbTitleDetails(titleId: string, country = 'US'): Promise<ImdbTitleDetails | null> {
  const id = normalizeImdbTitleId(titleId);
  const cacheKey = `details:${id}:${normalizeCountry(country)}`;
  const cached = getCached<ImdbTitleDetails>(cacheKey);
  if (cached) return cached;

  const data = await fetchGraphql<any>(QUERY_TITLE_DETAILS, { id }, country);
  const node = data?.title;
  if (!node?.id || !node?.titleText?.text) return null;

  const base = parseCard(node)!;
  const seasons = (node.episodes?.displayableSeasons?.edges || [])
    .map((e: any) => Number(e?.node?.season))
    .filter((n: number) => Number.isFinite(n) && n > 0)
    .sort((a: number, b: number) => a - b);

  const cast = (node.credits?.edges || [])
    .map((e: any) => {
      const c = e?.node;
      if (!c?.name?.id) return null;
      return {
        id: String(c.name.id),
        name: String(c.name.nameText?.text || ''),
        character: (c.characters || []).map((ch: any) => ch?.name).filter(Boolean).join(', '),
        image: c.name.primaryImage?.url || null,
      };
    })
    .filter(Boolean) as Array<{ id: string; name: string; character: string; image: string | null }>;

  const recommendations = (node.moreLikeThisTitles?.edges || [])
    .map((e: any) => parseCard(e?.node))
    .filter((x: ImdbTitleCard | null): x is ImdbTitleCard => Boolean(x));

  const spoken_languages = (node.spokenLanguages?.spokenLanguages || [])
    .map((l: any) => ({ id: String(l?.id || ''), text: String(l?.text || '') }))
    .filter((l: { id: string; text: string }) => l.id || l.text);

  const details: ImdbTitleDetails = {
    ...base,
    release_date: isoDate(node.releaseDate) || (base.year ? `${base.year}-01-01` : null),
    certificate: node.certificate?.rating ? String(node.certificate.rating) : null,
    backdrop: pickCleanBackdropUrl(node, base.image) || base.image || null,
    spoken_languages,
    cast,
    recommendations,
    seasons,
    episode_count: Number(node.episodes?.episodes?.total || 0),
    is_ongoing: Boolean(node.episodes?.isOngoing),
  };

  setCached(cacheKey, details);
  return details;
}

export async function getImdbTitleCast(titleId: string, cursor?: string, country = 'US') {
  const id = normalizeImdbTitleId(titleId);
  const variables: Record<string, unknown> = { id, first: 40 };
  if (cursor) variables.after = cursor;
  const data = await fetchGraphql<any>(QUERY_TITLE_CAST, variables, country);
  const node = data?.title;
  if (!node?.id) return null;
  const conn = node.credits || {};
  const results = (conn.edges || []).map((e: any) => {
    const c = e?.node;
    return {
      id: String(c?.name?.id || ''),
      name: String(c?.name?.nameText?.text || ''),
      character: (c?.characters || []).map((ch: any) => ch?.name).filter(Boolean).join(', '),
      image: c?.name?.primaryImage?.url || null,
    };
  });
  return {
    id: String(node.id),
    title: String(node.titleText?.text || ''),
    results,
    pagination: {
      has_next_page: Boolean(conn.pageInfo?.hasNextPage),
      next_cursor: conn.pageInfo?.endCursor || null,
    },
  };
}

export async function getImdbTitleEpisodes(
  titleId: string,
  season?: number | string,
  cursor?: string,
  country = 'US'
): Promise<{
  id: string;
  title: string;
  seasons?: number[];
  results: ImdbEpisodeItem[];
  pagination?: { has_next_page: boolean; next_cursor: string | null };
} | null> {
  const id = normalizeImdbTitleId(titleId);
  if (season == null || season === '') {
    const data = await fetchGraphql<any>(QUERY_TITLE_SEASONS, { id }, country);
    const node = data?.title;
    if (!node?.id) return null;
    const seasons = (node.episodes?.displayableSeasons?.edges || [])
      .map((e: any) => Number(e?.node?.season))
      .filter((n: number) => Number.isFinite(n) && n > 0)
      .sort((a: number, b: number) => a - b);
    return { id: String(node.id), title: String(node.titleText?.text || ''), seasons, results: [] };
  }

  const seasonNum = Math.max(1, Number(season) || 1);
  const cacheKey = `episodes:${id}:${seasonNum}:${cursor || ''}:${normalizeCountry(country)}`;
  const cached = getCached<any>(cacheKey);
  if (cached) return cached;

  const variables: Record<string, unknown> = {
    id,
    first: 50,
    filter: { includeSeasons: [String(seasonNum)] },
  };
  if (cursor) variables.after = cursor;

  const data = await fetchGraphql<any>(QUERY_TITLE_EPISODES, variables, country);
  const node = data?.title;
  if (!node?.id) return null;
  const conn = node.episodes?.episodes || {};
  const results: ImdbEpisodeItem[] = [];
  for (const edge of conn.edges || []) {
    const ep = edge?.node;
    if (!ep) continue;
    const epNumRaw = ep.series?.displayableEpisodeNumber?.episodeNumber?.text;
    const epNum = Number(epNumRaw);
    if (!Number.isFinite(epNum) || epNum <= 0) continue;
    const sNum = Number(ep.series?.displayableEpisodeNumber?.displayableSeason?.season) || seasonNum;
    results.push({
      id: String(ep.id || `${id}-s${sNum}e${epNum}`),
      title: String(ep.titleText?.text || `Episode ${epNum}`),
      season: sNum,
      episode: epNum,
      release_date: isoDate(ep.releaseDate),
      plot: String(ep.plot?.plotText?.plainText || ''),
      rating: ep.ratingsSummary?.aggregateRating ?? null,
      image: ep.primaryImage?.url || null,
    });
  }
  results.sort((a, b) => a.episode - b.episode);

  const out = {
    id: String(node.id),
    title: String(node.titleText?.text || ''),
    results,
    pagination: {
      has_next_page: Boolean(conn.pageInfo?.hasNextPage),
      next_cursor: conn.pageInfo?.endCursor || null,
    },
  };
  setCached(cacheKey, out);
  return out;
}
