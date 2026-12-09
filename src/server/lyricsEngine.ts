// Runtime-agnostic multi-provider synced lyrics selector for x8rr/music (Node & Cloudflare Workers).
// Queries LyricsPlus (Apple Music / Musixmatch / Spotify word & syllable sync),
// BetterLyrics (Apple Music TTML), LRCLIB (duration-matched LRC + word YAML), and Lyrics.ovh,
// then picks the highest-precision, best-duration-matched candidate.

import { isBogusArtistName } from './musicFallbackResolver';

export interface LyricSyllable {
  text: string;
  romanized?: string;
  startMs: number;
  endMs: number;
}

export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
  spaceAfter?: boolean;
  syllables?: LyricSyllable[];
}

export interface LyricLine {
  text: string;
  startMs: number;
  endMs: number;
  words: LyricWord[];
  romanization?: string;
  translation?: string;
}

export interface LyricsResponse {
  ok: boolean;
  found: boolean;
  syncType: 'syllable' | 'word' | 'line' | 'plain' | 'none';
  trackName?: string;
  artistName?: string;
  albumName?: string;
  source?: string;
  language?: string;
  hasRomanization?: boolean;
  hasTranslation?: boolean;
  instrumental?: boolean;
  lines: LyricLine[];
  plainLyrics?: string;
  matchedDuration?: number;
  estimatedSync?: boolean;
  adaptedToDuration?: boolean;
}

const UA = 'FrostHubMusic/1.0 (https://github.com/x8rr/music)';

const LYRICSPLUS_BASES = [
  'https://lyricsplus.binimum.org',
];

function decodeXmlEntities(str: string): string {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)));
}

export function cleanTrackTitleForLyrics(title: string, artist?: string): string {
  let clean = decodeXmlEntities(title)
    .replace(/\s*\((feat\.?|ft\.?|with)\s+[^)]+\)/gi, '')
    .replace(/\s*\[(feat\.?|ft\.?|with)\s+[^\]]+\]/gi, '')
    .replace(
      /\s*\((?:official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|audio|visualizer|clean(?:\s*version)?|explicit(?:\s*version)?|remaster(?:ed)?[^)]*|deluxe[^)]*|bonus\s*track|hq|hd|4k|1080p)\)/gi,
      ''
    )
    .replace(
      /\s*\[(?:official\s*(?:music\s*)?(?:audio|video|lyric\s*video|visualizer)|music\s*video|lyric\s*video|lyrics?|audio|visualizer|clean(?:\s*version)?|explicit(?:\s*version)?|remaster(?:ed)?[^\]]*|deluxe[^\]]*|bonus\s*track|free\s*dl|hq|hd|4k|1080p)\]/gi,
      ''
    )
    .replace(/\s*\((?:feat\.?|ft\.?|featuring|with)\s+[^)]+\)/gi, '')
    .replace(/\s*\[(?:feat\.?|ft\.?|featuring|with)\s+[^\]]+\]/gi, '')
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, '')
    .replace(/\s*\(prod\.?\s+by\s+[^)]+\)/gi, '')
    .replace(/\s*\([^)]*\b(?:edit|remix|flip|version|demo|mix|instrumental|sped|slowed|reverb|mashup|bootleg)\b[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\b(?:edit|remix|flip|version|demo|mix|instrumental|sped|slowed|reverb|mashup|bootleg)\b[^\]]*\]/gi, '')
    .replace(/\s*-\s*(remastered.*|single version|album version|radio edit|explicit|clean|official\s*audio|audio|lyrics?|lyric video)$/gi, '')
    .replace(/\s*\|\s*official.*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading "Artist - Track Title" formatting common on YouTube Music & SoundCloud uploads
  if (artist) {
    const firstArtist = artist.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i)[0].replace(/\s*-\s*topic$/i, '').trim();
    if (firstArtist && clean.toLowerCase().startsWith(`${firstArtist.toLowerCase()} - `)) {
      clean = clean.slice(firstArtist.length + 3).trim();
    }
  }
  return clean;
}

export function stripVariantSuffixForBaseLyrics(title: string): string {
  return String(title || '')
    .replace(
      /\s*\((?:[^)]*\b(?:extended|long\s+version|full\s+version|full\s+length|album\s+version|club\s+mix|club\s+edit|radio\s+edit|single\s+edit|single\s+version|slowed(?:\s*(?:\+|&|and)\s*reverb)?|reverb|sped\s*-?\s*up|speed\s*-?\s*up|nightcore|chopped(?:\s*(?:\+|&|and)\s*screwed)?|8d|bass\s*boosted|acoustic(?:\s+version)?|live(?:\s+at[^)]*)?|unplugged|demo|vip|edit|version)\b[^)]*)\)/gi,
      ''
    )
    .replace(
      /\s*\[(?:[^\]]*\b(?:extended|long\s+version|full\s+version|full\s+length|album\s+version|club\s+mix|club\s+edit|radio\s+edit|single\s+edit|slowed(?:\s*(?:\+|&|and)\s*reverb)?|reverb|sped\s*-?\s*up|speed\s*-?\s*up|nightcore|chopped|8d|live|version)\b[^\]]*)\]/gi,
      ''
    )
    .replace(
      /\s*[-–—]\s*(?:extended(?:\s+(?:mix|version|cut|edit))?|long\s+version|full\s+version|club\s+mix|slowed(?:\s*(?:\+|&|and)?\s*reverb)?|sped\s*-?\s*up|speed\s*-?\s*up|nightcore|live(?:\s+at.*)?|single\s+edit|album\s+version).*$/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function isTempoScaledTitle(rawTitle: string): boolean {
  return /\b(?:slowed|reverb|sped[\s-]+up|speed[\s-]+up|nightcore|chopped|screwed|pitched)\b/i.test(rawTitle);
}

function normLyricMatchText(str: string): string {
  return decodeXmlEntities(str)
    .toLowerCase()
    .replace(/!/g, 'i')
    .replace(/\$/g, 's')
    .replace(/@/g, 'a')
    .replace(/[\x27\u2019`*.]/g, '')
    .replace(/\([^)]*(feat|ft|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric|extended|slowed|reverb|sped|nightcore|mix)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DERIVATIVE_LYRIC_TAGS = [
  'karaoke',
  'tribute',
  'cover',
  '8d audio',
  'slowed',
  'reverb',
  'sped up',
  'sped-up',
  'speed up',
  'nightcore',
  'instrumental',
  'ringtone',
  'remix',
  'mashup',
  'bass boosted',
  'acapella',
  'a cappella',
  'remake',
  'bootleg',
  '1 hour',
  'parody',
];

const ARTIST_ALIASES: Record<string, string[]> = {
  ye: ['kanye west', '¥$'],
  'kanye west': ['ye', '¥$'],
  '¥$': ['kanye west', 'ye'],
  'the weeknd': ['the weekend'],
  'the weekend': ['the weeknd'],
  nwa: ['n.w.a.', 'n.w.a'],
  'n.w.a.': ['nwa'],
  'n.w.a': ['nwa'],
  '2pac': ['tupac', 'tupac shakur'],
  tupac: ['2pac'],
  'snoop dogg': ['snoop doggy dogg'],
  'tyler the creator': ['tyler, the creator'],
  'tyler, the creator': ['tyler the creator'],
};

export function getLyricsSearchCandidates(
  rawTitle: string,
  rawArtist: string
): Array<{ title: string; artist: string; priority: number }> {
  const candidates: Array<{ title: string; artist: string; priority: number }> = [];
  const seen = new Set<string>();

  const add = (title: string, artist: string, priority = 50) => {
    const t = cleanTrackTitleForLyrics(title);
    let a = (artist || '')
      .replace(/\s*-\s*topic$/i, '')
      .replace(/vevo$/i, '')
      .replace(/\s*official$/i, '')
      .replace(/\s*music$/i, '')
      .trim();
    if (!t) return;
    if (isBogusArtistName(a)) a = '';
    const key = `${t.toLowerCase()}:::${a.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      candidates.push({ title: t, artist: a, priority });
    }
    const lowA = a.toLowerCase();
    const aliases = ARTIST_ALIASES[lowA];
    if (aliases) {
      for (const al of aliases) {
        const alKey = `${t.toLowerCase()}:::${al}`;
        if (!seen.has(alKey)) {
          seen.add(alKey);
          candidates.push({ title: t, artist: al, priority: priority - 4 });
        }
      }
    }
  };

  const cleanT = cleanTrackTitleForLyrics(rawTitle);
  const cleanA = (rawArtist || '').replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').trim();
  const artistIsBogus = isBogusArtistName(cleanA);

  // 1. Dash matching: "Artist - Title" or "Title - Artist"
  const dashMatch = rawTitle.match(/^([^-–—|:]{2,55})\s*[-–—|:]\s*(.+)$/);
  let titleHasArtist = false;
  if (dashMatch) {
    const p1 = cleanTrackTitleForLyrics(dashMatch[1].trim());
    let p2 = cleanTrackTitleForLyrics(dashMatch[2].trim());
    p2 = p2.replace(/\s+x\s+.*$/i, '').trim();

    const lowP1 = p1.toLowerCase();
    const lowP2 = p2.toLowerCase();
    const lowA = cleanA.toLowerCase();

    const artistMatchesP1 = lowA && (lowP1 === lowA || lowP1.includes(lowA) || lowA.includes(lowP1));
    const artistMatchesP2 = lowA && (lowP2 === lowA || lowP2.includes(lowA) || lowA.includes(lowP2));

    if (artistMatchesP1) {
      add(p2, p1, 100);
      titleHasArtist = true;
    } else if (artistMatchesP2) {
      add(p1, p2, 100);
      titleHasArtist = true;
    } else {
      // Neither part matches uploader artist -> uploader is probably a reposter!
      add(p2, p1, 95);
      add(p1, p2, 90);
      titleHasArtist = true;
    }
  }

  // 2. Title has "by Artist"
  const byMatch = rawTitle.match(/^(.+?)\s+(?:by|prod\.?\s+by)\s+([^-–—(]+)/i);
  if (byMatch) {
    add(cleanTrackTitleForLyrics(byMatch[1]), byMatch[2].trim(), 85);
  }

  // 3. Normal title & artist
  if (!artistIsBogus && cleanA) {
    add(cleanT, cleanA, titleHasArtist ? 80 : 100);
    // Don't split "Tyler, The Creator" on comma, only split on feat / ft / with / & / x
    const firstA = cleanA.split(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/i)[0].trim();
    if (firstA && firstA.toLowerCase() !== cleanA.toLowerCase()) {
      add(cleanT, firstA, titleHasArtist ? 78 : 95);
    }
  } else {
    add(cleanT, '', 30);
  }

  return candidates.sort((a, b) => b.priority - a.priority);
}

function scoreLyricTitleAndArtistMatch(
  candTitle: string | undefined,
  candArtist: string | undefined,
  wantTitle: string,
  wantArtist: string
): number {
  const wt = normLyricMatchText(wantTitle);
  const wa = normLyricMatchText(wantArtist);
  const ct = candTitle ? normLyricMatchText(candTitle) : '';
  const ca = candArtist ? normLyricMatchText(candArtist) : '';

  let score = 0;

  if (ct && wt) {
    if (ct === wt) score += 160;
    else if (ct.includes(wt) || wt.includes(ct)) score += 100;
    else {
      const wWords = wt.split(' ').filter((w) => w.length > 1);
      const hits = wWords.filter((w) => ct.includes(w)).length;
      const ratio = wWords.length > 0 ? hits / wWords.length : 0;
      if (ratio < 0.45) return -700; // Completely different song title
      score += Math.round(ratio * 80);
    }
  }

  if (ca && wa) {
    if (ca === wa || ca.includes(wa) || wa.includes(ca)) score += 120;
    else {
      const aWords = wa.split(' ').filter((w) => w.length > 1);
      const hits = aWords.filter((w) => ca.includes(w) || (ct && ct.includes(w))).length;
      if (aWords.length > 0 && hits > 0) {
        score += Math.round((hits / aWords.length) * 80);
      } else if (ct.includes(wa) || wt.includes(ca)) {
        score += 40;
      } else if (isBogusArtistName(wantArtist)) {
        score -= 20;
      } else {
        score -= 320; // Wrong artist
      }
    }
  } else if (!wa && ct && wt) {
    score += 40;
  }

  const cLow = `${candTitle || ''} ${candArtist || ''}`.toLowerCase();
  const wLow = `${wantTitle} ${wantArtist}`.toLowerCase();
  for (const tag of DERIVATIVE_LYRIC_TAGS) {
    if (cLow.includes(tag) && !wLow.includes(tag)) {
      score -= 360;
    }
  }

  return score;
}

function parseClockDurationSec(raw?: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const s = String(raw || '').trim();
  if (!s) return undefined;
  if (/^\d+(?:\.\d+)?s?$/i.test(s)) {
    const val = parseFloat(s);
    return Number.isFinite(val) && val > 0 ? val : undefined;
  }
  const parts = s.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return undefined;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return undefined;
}

function parseTtmlTimestampMs(raw: string): number {
  const s = String(raw || '').trim();
  if (!s) return 0;
  if (s.endsWith('ms')) return Math.round(parseFloat(s) || 0);
  if (s.endsWith('s')) return Math.round((parseFloat(s) || 0) * 1000);
  if (!s.includes(':')) return Math.round((parseFloat(s) || 0) * 1000);
  const parts = s.split(':');
  if (parts.length === 2) {
    return Math.round((Number(parts[0]) * 60 + Number(parts[1])) * 1000);
  }
  if (parts.length === 3) {
    return Math.round((Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2])) * 1000);
  }
  return 0;
}

export function splitWordIntoSyllables(word: LyricWord): LyricSyllable[] {
  if (Array.isArray(word.syllables) && word.syllables.length > 0) {
    return word.syllables;
  }
  const clean = word.text;
  if (!clean) return [];
  const startMs = word.startMs;
  const endMs = Math.max(startMs + 50, word.endMs);

  let chunks: string[] = [];
  if (/[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(clean)) {
    chunks = Array.from(clean);
  } else {
    const latinMatches = clean.match(/[^aeiouyAEIOUY]*[aeiouyAEIOUY]+(?:[^aeiouyAEIOUY](?![aeiouyAEIOUY]))*|[^aeiouyAEIOUY]+/g);
    chunks = latinMatches && latinMatches.length > 0 ? latinMatches : [clean];
  }

  if (chunks.length <= 1) {
    return [{ text: clean, startMs, endMs }];
  }

  const totalWeight = chunks.reduce((acc, c) => acc + Math.max(1, c.length), 0);
  const span = Math.max(60, endMs - startMs);
  let cursor = startMs;

  return chunks.map((chunk, idx) => {
    const share = (Math.max(1, chunk.length) / totalWeight) * span;
    const sStart = Math.round(cursor);
    const sEnd = idx === chunks.length - 1 ? endMs : Math.round(cursor + share);
    cursor += share;
    return {
      text: chunk,
      startMs: sStart,
      endMs: Math.max(sStart + 25, sEnd),
    };
  });
}

function attachSyllablesToLines(lines: LyricLine[]): LyricLine[] {
  return lines.map((line) => ({
    ...line,
    words: line.words.map((w) => ({
      ...w,
      syllables: splitWordIntoSyllables(w),
    })),
  }));
}

function synthesizeWordsForLine(text: string, startMs: number, endMs: number): LyricWord[] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];
  const totalSpan = Math.max(400, endMs - startMs);
  const totalChars = parts.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cursor = startMs;
  return parts.map((word, idx) => {
    const share = (Math.max(1, word.length) / totalChars) * totalSpan;
    const wStart = Math.round(cursor);
    const wEnd = idx === parts.length - 1 ? Math.max(wStart + 80, endMs) : Math.round(cursor + share);
    cursor += share;
    const lw: LyricWord = { text: word, startMs: wStart, endMs: wEnd, spaceAfter: idx < parts.length - 1 };
    lw.syllables = splitWordIntoSyllables(lw);
    return lw;
  });
}

// Group syllable tokens (from LyricsPlus `syllabus` or BetterLyrics `<span>`) into LyricWord[] with preserved spacing
function groupSyllablesIntoWords(
  rawSyllables: Array<{ text: string; startMs: number; endMs: number; romanized?: string }>
): LyricWord[] {
  const words: LyricWord[] = [];
  let buf: Array<{ text: string; startMs: number; endMs: number; romanized?: string }> = [];

  const flushBuf = (spaceAfter: boolean) => {
    if (buf.length === 0) return;
    const wordText = buf.map((b) => b.text).join('').trim();
    if (wordText) {
      words.push({
        text: wordText,
        startMs: buf[0].startMs,
        endMs: Math.max(buf[0].startMs + 40, buf[buf.length - 1].endMs),
        spaceAfter,
        syllables: buf
          .map((b) => ({
            text: b.text.trim(),
            romanized: b.romanized,
            startMs: b.startMs,
            endMs: Math.max(b.startMs + 25, b.endMs),
          }))
          .filter((s) => s.text.length > 0),
      });
    }
    buf = [];
  };

  for (const s of rawSyllables) {
    if (!s.text) continue;
    const hasLeadingSpace = /^\s/.test(s.text);
    const hasTrailingSpace = /\s$/.test(s.text);
    if (hasLeadingSpace && buf.length > 0) flushBuf(true);
    const trimmed = s.text.trim();
    if (trimmed) {
      buf.push({ ...s, text: trimmed });
    }
    if (hasTrailingSpace) flushBuf(true);
  }
  flushBuf(false);

  if (words.length > 0) {
    words[words.length - 1].spaceAfter = false;
  }
  return words;
}

// ---------- Provider 1: LyricsPlus (Apple Music / Musixmatch / Spotify word & syllable sync) ----------

async function fetchFromLyricsPlus(params: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  sourceList?: string;
}): Promise<LyricsResponse | null> {
  const qs = new URLSearchParams({
    title: params.title,
    artist: params.artist,
    source: params.sourceList || 'apple,lyricsplus,musixmatch,spotify',
  });
  if (params.album) qs.set('album', params.album);
  if (params.duration && params.duration > 0) qs.set('duration', String(Math.round(params.duration)));

  for (const base of LYRICSPLUS_BASES) {
    try {
      const resp = await fetch(`${base}/v2/lyrics/get?${qs}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) continue;
      const data = (await resp.json()) as any;
      if (!data || !Array.isArray(data.lyrics) || data.lyrics.length === 0) continue;

      const rawType = String(data.type || '').toLowerCase();
      const lines: LyricLine[] = [];
      let hasSyllableTiming = false;
      let hasRomanization = false;
      let hasTranslation = false;

      for (let i = 0; i < data.lyrics.length; i++) {
        const item = data.lyrics[i];
        const text = String(item?.text || '').trim();
        if (!text) continue;
        const startMs = Math.max(0, Math.round(Number(item.time ?? 0)));
        const nextItem = data.lyrics[i + 1];
        const nextStart = nextItem ? Math.round(Number(nextItem.time ?? startMs + 3000)) : startMs + 3500;
        const itemDur = Number(item.duration ?? 0);
        const endMs = Math.max(startMs + 200, itemDur > 0 ? startMs + Math.round(itemDur) : nextStart);

        let words: LyricWord[] = [];
        if (Array.isArray(item.syllabus) && item.syllabus.length > 0) {
          hasSyllableTiming = true;
          const rawSyls = item.syllabus.map((s: any, sIdx: number) => {
            const sStart = Math.max(startMs, Math.round(Number(s?.time ?? startMs + sIdx * 100)));
            const sDur = Number(s?.duration ?? 0);
            const sEnd = Math.max(sStart + 25, sDur > 0 ? sStart + Math.round(sDur) : sStart + 180);
            return {
              text: String(s?.text || ''),
              startMs: sStart,
              endMs: sEnd,
              romanized: s?.transliteration ? String(s.transliteration) : undefined,
            };
          });
          words = groupSyllablesIntoWords(rawSyls);
        }

        if (words.length === 0) {
          words = synthesizeWordsForLine(text, startMs, endMs);
        }

        const romanization = item?.transliteration ? String(item.transliteration).trim() : undefined;
        const translation = item?.translation ? String(item.translation).trim() : undefined;
        if (romanization) hasRomanization = true;
        if (translation) hasTranslation = true;

        lines.push({
          text,
          startMs,
          endMs,
          words,
          romanization,
          translation,
        });
      }

      if (lines.length === 0) continue;
      lines.sort((a, b) => a.startMs - b.startMs);

      const syncType: LyricsResponse['syncType'] =
        hasSyllableTiming || rawType === 'word'
          ? 'syllable'
          : rawType === 'line'
            ? 'line'
            : 'line';

      const upstreamSrc = data?.metadata?.source ? String(data.metadata.source) : 'LyricsPlus';
      const matchedDuration = parseClockDurationSec(data?.metadata?.totalDuration);

      return {
        ok: true,
        found: true,
        syncType,
        trackName: data?.metadata?.title || params.title,
        artistName: data?.metadata?.artist || params.artist,
        albumName: data?.metadata?.album || params.album,
        source: `${upstreamSrc} via LyricsPlus`,
        language: data?.metadata?.language ? String(data.metadata.language) : undefined,
        hasRomanization,
        hasTranslation,
        matchedDuration,
        lines,
        plainLyrics: lines.map((l) => l.text).join('\n'),
      };
    } catch {}
  }
  return null;
}

// ---------- Provider 2: BetterLyrics (Apple Music TTML) ----------

// Properly strip nested <span ttm:role="x-bg">...</span> blocks (Apple Music background vocals often wrap nested <span> syllables)
function stripTtmlBackgroundSpans(inner: string): string {
  let out = '';
  let i = 0;
  while (i < inner.length) {
    const startIdx = inner.indexOf('<span', i);
    if (startIdx === -1) {
      out += inner.slice(i);
      break;
    }
    const openEnd = inner.indexOf('>', startIdx);
    if (openEnd === -1) {
      out += inner.slice(i);
      break;
    }
    const tagHeader = inner.slice(startIdx, openEnd + 1);
    if (!/ttm:role\s*=\s*["']x-bg["']|itunes:role\s*=\s*["']x-bg["']/i.test(tagHeader)) {
      out += inner.slice(i, openEnd + 1);
      i = openEnd + 1;
      continue;
    }
    out += inner.slice(i, startIdx);
    let depth = 1;
    let cursor = openEnd + 1;
    while (cursor < inner.length && depth > 0) {
      const nextOpen = inner.indexOf('<span', cursor);
      const nextClose = inner.indexOf('</span>', cursor);
      if (nextClose === -1) {
        cursor = inner.length;
        break;
      }
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        cursor = nextOpen + 5;
      } else {
        depth--;
        cursor = nextClose + 7;
      }
    }
    i = cursor;
  }
  return out;
}

function parseAppleTtml(
  ttml: string,
  meta: { title: string; artist: string; album?: string }
): LyricsResponse | null {
  if (!ttml || !ttml.includes('<p')) return null;

  const timingAttr = ttml.match(/itunes:timing="([^"]+)"/i)?.[1]?.toLowerCase() || '';
  const bodyDurStr = ttml.match(/<body[^>]*\bdur="([^"]+)"/i)?.[1];
  const matchedDuration = parseClockDurationSec(bodyDurStr);
  const lang = ttml.match(/\bxml:lang="([^"]+)"/i)?.[1];

  const lines: LyricLine[] = [];
  let hasWordSpans = false;

  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = pRegex.exec(ttml)) !== null) {
    const attrs = pm[1] || '';
    const cleanInner = stripTtmlBackgroundSpans(pm[2] || '');
    const beginStr = attrs.match(/\bbegin="([^"]+)"/i)?.[1];
    const endStr = attrs.match(/\bend="([^"]+)"/i)?.[1];
    if (!beginStr) continue;

    const startMs = parseTtmlTimestampMs(beginStr);
    const parsedEnd = endStr ? parseTtmlTimestampMs(endStr) : startMs + 3000;
    const endMs = Math.max(startMs + 200, parsedEnd);

    const spanMatches = [...cleanInner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>(\s*)/gi)];
    const timedSpans = spanMatches
      .map((sm) => {
        const sAttrs = sm[1] || '';
        const sBegin = sAttrs.match(/\bbegin="([^"]+)"/i)?.[1];
        const sEnd = sAttrs.match(/\bend="([^"]+)"/i)?.[1];
        if (!sBegin) return null;
        const rawTxt = decodeXmlEntities(sm[2].replace(/<[^>]+>/g, ''));
        const trailing = sm[3] || '';
        const sStartMs = parseTtmlTimestampMs(sBegin);
        const sEndMs = Math.max(sStartMs + 25, sEnd ? parseTtmlTimestampMs(sEnd) : sStartMs + 200);
        return {
          text: rawTxt + trailing,
          startMs: sStartMs,
          endMs: sEndMs,
        };
      })
      .filter((x): x is { text: string; startMs: number; endMs: number } => Boolean(x && x.text.trim()));

    const fullText = decodeXmlEntities(cleanInner.replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (!fullText) continue;

    let words: LyricWord[];
    if (timedSpans.length > 0) {
      hasWordSpans = true;
      words = groupSyllablesIntoWords(timedSpans);
      if (words.length === 0) words = synthesizeWordsForLine(fullText, startMs, endMs);
    } else {
      words = synthesizeWordsForLine(fullText, startMs, endMs);
    }

    lines.push({
      text: fullText,
      startMs,
      endMs,
      words,
    });
  }

  if (lines.length === 0) return null;
  lines.sort((a, b) => a.startMs - b.startMs);

  const syncType: LyricsResponse['syncType'] =
    hasWordSpans || timingAttr === 'word' ? 'syllable' : 'line';

  return {
    ok: true,
    found: true,
    syncType,
    trackName: meta.title,
    artistName: meta.artist,
    albumName: meta.album,
    source: 'Apple Music via BetterLyrics',
    language: lang,
    matchedDuration,
    lines,
    plainLyrics: lines.map((l) => l.text).join('\n'),
  };
}

async function fetchFromBetterLyrics(params: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}): Promise<LyricsResponse | null> {
  // BetterLyrics requires a positive duration parameter `d` (returns HTTP 401 if omitted)
  if (!params.duration || params.duration <= 0) return null;
  try {
    const qs = new URLSearchParams({
      s: params.title,
      a: params.artist,
      d: String(Math.round(params.duration)),
    });
    if (params.album) qs.set('al', params.album);
    const resp = await fetch(`https://lyrics-api.boidu.dev/getLyrics?${qs}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(4200),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { ttml?: string };
    if (typeof data?.ttml !== 'string' || !data.ttml) return null;
    return parseAppleTtml(data.ttml, params);
  } catch {
    return null;
  }
}

// ---------- Provider 3: LRCLIB (Word YAML + Line Synced LRC) ----------

function unquoteYamlString(raw: string): string {
  const s = raw.trim();
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return s;
}

function parseLrcLibWordYaml(yaml: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const rawLines = yaml.split(/\r?\n/);
  let currentLine: LyricLine | null = null;
  let currentWord: { text?: string; startMs?: number; endMs?: number } | null = null;
  let inLines = false;
  let inWords = false;

  const flushWord = () => {
    if (currentLine && currentWord && typeof currentWord.text === 'string') {
      const rawText = currentWord.text;
      const text = rawText.trim();
      if (text) {
        currentLine.words.push({
          text,
          startMs: currentWord.startMs ?? currentLine.startMs,
          endMs: currentWord.endMs ?? -1,
          spaceAfter: /\s$/.test(rawText),
        });
      }
    }
    currentWord = null;
  };

  const flushLine = () => {
    flushWord();
    if (currentLine && currentLine.text.trim()) {
      currentLine.text = currentLine.text.trim();
      if (currentLine.words.length === 0) {
        currentLine.words = synthesizeWordsForLine(currentLine.text, currentLine.startMs, currentLine.endMs);
      } else {
        const lineEnd =
          currentLine.endMs > currentLine.startMs
            ? currentLine.endMs
            : (currentLine.words[currentLine.words.length - 1]?.startMs || currentLine.startMs) + 800;
        currentLine.endMs = lineEnd;

        for (let i = 0; i < currentLine.words.length; i++) {
          const w = currentLine.words[i];
          const next = currentLine.words[i + 1];
          const maxAllowedEnd = next && next.startMs > w.startMs ? next.startMs : lineEnd;
          if (w.endMs <= w.startMs) {
            w.endMs = Math.max(w.startMs + 60, maxAllowedEnd);
          } else if (next && w.endMs > next.startMs && next.startMs > w.startMs) {
            w.endMs = next.startMs;
          }
          if (i === currentLine.words.length - 1) {
            w.spaceAfter = false;
          }
          w.syllables = splitWordIntoSyllables(w);
        }
      }
      lines.push(currentLine);
    }
    currentLine = null;
    inWords = false;
  };

  for (const line of rawLines) {
    if (!inLines) {
      if (line.trim() === 'lines:') inLines = true;
      continue;
    }
    if (/^- text:\s*(.*)$/.test(line)) {
      flushLine();
      const match = line.match(/^- text:\s*(.*)$/);
      currentLine = {
        text: unquoteYamlString(match?.[1] || ''),
        startMs: 0,
        endMs: 0,
        words: [],
      };
      inWords = false;
      continue;
    }
    if (!currentLine) continue;

    if (!inWords) {
      const sm = line.match(/^\s{2}start_ms:\s*(\d+)/);
      if (sm) { currentLine.startMs = Number(sm[1]); continue; }
      const em = line.match(/^\s{2}end_ms:\s*(\d+)/);
      if (em) { currentLine.endMs = Number(em[1]); continue; }
      if (/^\s{2}words:\s*$/.test(line)) { inWords = true; continue; }
    } else {
      const wm = line.match(/^\s{2}- text:\s*(.*)$/);
      if (wm) {
        flushWord();
        currentWord = { text: unquoteYamlString(wm[1]) };
        continue;
      }
      if (currentWord) {
        const wsm = line.match(/^\s{4}start_ms:\s*(\d+)/);
        if (wsm) { currentWord.startMs = Number(wsm[1]); continue; }
        const wem = line.match(/^\s{4}end_ms:\s*(\d+)/);
        if (wem) { currentWord.endMs = Number(wem[1]); continue; }
      }
    }
  }
  flushLine();
  lines.sort((a, b) => a.startMs - b.startMs);
  return lines;
}

function parseTimestampMs(mins: string, secs: string, frac?: string): number {
  const m = Number(mins);
  const s = Number(secs);
  const f = frac || '0';
  const ms = f.length === 3 ? Number(f) : f.length === 2 ? Number(f) * 10 : Number(f) * 100;
  return m * 60_000 + s * 1000 + ms;
}

function parseEnhancedWords(rawBody: string, lineStartMs: number, lineEndMs: number): LyricWord[] | null {
  const tokenRegex = /<(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?>([^<]*)/g;
  const matches = [...rawBody.matchAll(tokenRegex)];
  if (matches.length === 0) return null;

  const rawWords: Array<{ text: string; startMs: number; spaceAfter: boolean }> = [];
  for (const m of matches) {
    const startMs = parseTimestampMs(m[1], m[2], m[3]);
    const text = (m[4] || '').trim();
    if (!text) continue;
    rawWords.push({
      text,
      startMs,
      spaceAfter: /\s$/.test(m[4] || '') || true,
    });
  }
  if (rawWords.length === 0) return null;

  const effLineEnd = Math.max(lineEndMs, (rawWords[rawWords.length - 1]?.startMs || lineStartMs) + 400);
  return rawWords.map((w, idx) => {
    const next = rawWords[idx + 1];
    const endMs = next ? Math.max(w.startMs + 50, next.startMs) : effLineEnd;
    const lw: LyricWord = {
      text: w.text,
      startMs: w.startMs,
      endMs,
      spaceAfter: idx < rawWords.length - 1 ? w.spaceAfter : false,
    };
    lw.syllables = splitWordIntoSyllables(lw);
    return lw;
  });
}

function parseStandardLrc(lrc: string, durationSec?: number): { lines: LyricLine[]; hasEnhancedWords: boolean } {
  const entries: Array<{ startMs: number; rawBody: string; text: string }> = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const tags = [...rawLine.matchAll(/\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (tags.length === 0) continue;
    const rawBody = rawLine.replace(/\[[^\]]+\]/g, '').trim();
    const text = rawBody.replace(/<\d{1,3}:\d{2}(?:\.\d{1,3})?>/g, '').trim();
    if (!text) continue;
    for (const tag of tags) {
      entries.push({ startMs: parseTimestampMs(tag[1], tag[2], tag[3]), rawBody, text });
    }
  }
  entries.sort((a, b) => a.startMs - b.startMs);

  let hasEnhancedWords = false;
  const fallbackEndMs = durationSec && durationSec > 0 ? durationSec * 1000 : (entries[entries.length - 1]?.startMs || 0) + 5000;
  const lines = entries.map((entry, idx) => {
    const nextStart = entries[idx + 1]?.startMs;
    const endMs = nextStart ? Math.max(entry.startMs + 350, nextStart - 60) : Math.max(entry.startMs + 2500, fallbackEndMs);
    const enhanced = parseEnhancedWords(entry.rawBody, entry.startMs, endMs);
    if (enhanced && enhanced.length > 0) hasEnhancedWords = true;
    return {
      text: entry.text,
      startMs: entry.startMs,
      endMs,
      words: enhanced && enhanced.length > 0 ? enhanced : synthesizeWordsForLine(entry.text, entry.startMs, endMs),
    };
  });
  return { lines, hasEnhancedWords };
}

function hasLrcTimestampTags(raw?: unknown): raw is string {
  return typeof raw === 'string' && /\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]/.test(raw);
}

function mapLrcRecordToResponse(record: any, source: string, fallbackDuration?: number): LyricsResponse | null {
  if (!record) return null;
  const matchedDuration = Number(record.duration || fallbackDuration || 0) || undefined;
  if (record.instrumental) {
    return {
      ok: true,
      found: true,
      syncType: 'plain',
      trackName: record.trackName,
      artistName: record.artistName,
      albumName: record.albumName,
      source,
      instrumental: true,
      matchedDuration,
      lines: [],
      plainLyrics: 'Instrumental track',
    };
  }
  if (record.hasWordSync && typeof record.lyricsfile === 'string' && record.lyricsfile.includes('words:')) {
    const lines = attachSyllablesToLines(parseLrcLibWordYaml(record.lyricsfile));
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        syncType: 'word',
        trackName: record.trackName,
        artistName: record.artistName,
        albumName: record.albumName,
        source: `${source} (Word Sync)`,
        matchedDuration,
        lines,
        plainLyrics: record.plainLyrics || lines.map((l) => l.text).join('\n'),
      };
    }
  }
  if (hasLrcTimestampTags(record.syncedLyrics)) {
    const { lines, hasEnhancedWords } = parseStandardLrc(record.syncedLyrics, record.duration || fallbackDuration);
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        syncType: hasEnhancedWords ? 'word' : 'line',
        trackName: record.trackName,
        artistName: record.artistName,
        albumName: record.albumName,
        source: `${source} (${hasEnhancedWords ? 'Enhanced Word Sync' : 'Line Sync'})`,
        matchedDuration,
        lines,
        plainLyrics: record.plainLyrics || lines.map((l) => l.text).join('\n'),
      };
    }
  }
  if (typeof record.plainLyrics === 'string' && record.plainLyrics.trim()) {
    return {
      ok: true,
      found: true,
      syncType: 'plain',
      trackName: record.trackName,
      artistName: record.artistName,
      albumName: record.albumName,
      source,
      matchedDuration,
      lines: [],
      plainLyrics: record.plainLyrics,
    };
  }
  return null;
}

async function fetchFromLrcLib(params: {
  rawTitle: string;
  rawArtist: string;
  cleanTitle: string;
  firstArtist: string;
  album?: string;
  audioDuration?: number;
  catalogDuration?: number;
}): Promise<LyricsResponse | null> {
  const tryGet = async (artistName: string, trackName: string, dur?: number) => {
    const qs = new URLSearchParams({ artist_name: artistName, track_name: trackName });
    if (params.album) qs.set('album_name', params.album);
    if (dur && dur > 0) qs.set('duration', String(Math.round(dur)));
    const resp = await fetch(`https://lrclib.net/api/get?${qs}`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as any;
  };

  const targetDur = params.audioDuration || params.catalogDuration;
  let rec = await tryGet(params.rawArtist || params.firstArtist, params.rawTitle || params.cleanTitle, targetDur).catch(() => null);
  if ((!rec || (!hasLrcTimestampTags(rec.syncedLyrics) && !rec.hasWordSync)) && (params.cleanTitle !== params.rawTitle || params.firstArtist !== params.rawArtist)) {
    const cleanRec = await tryGet(params.firstArtist, params.cleanTitle, targetDur).catch(() => null);
    if (cleanRec && (hasLrcTimestampTags(cleanRec.syncedLyrics) || cleanRec.hasWordSync || !rec)) rec = cleanRec;
  }

  let mapped = mapLrcRecordToResponse(rec, 'LRCLIB', targetDur);
  if (mapped && (mapped.syncType === 'word' || mapped.syncType === 'line')) {
    return mapped;
  }

  for (const searchUrl of [
    `https://lrclib.net/api/search?track_name=${encodeURIComponent(params.cleanTitle)}&artist_name=${encodeURIComponent(params.firstArtist)}`,
    `https://lrclib.net/api/search?q=${encodeURIComponent(`${params.cleanTitle} ${params.firstArtist}`.trim())}`,
  ]) {
    try {
      const sr = await fetch(searchUrl, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(4200),
      });
      if (!sr.ok) continue;
      const list = (await sr.json()) as any[];
      if (Array.isArray(list) && list.length > 0) {
        const sorted = [...list]
          .map((r: any) => {
            const metaMatch = scoreLyricTitleAndArtistMatch(
              r.trackName,
              r.artistName,
              params.cleanTitle,
              params.firstArtist
            );
            const syncPts =
              r.hasWordSync && typeof r.lyricsfile === 'string'
                ? 320
                : hasLrcTimestampTags(r.syncedLyrics)
                  ? 220
                  : r.plainLyrics
                    ? 30
                    : 0;
            const durPenalty =
              targetDur && r.duration
                ? Math.abs(Number(r.duration) - targetDur) <= 3
                  ? -80
                  : Math.min(350, Math.abs(Number(r.duration) - targetDur) * 12)
                : 0;
            return { r, total: metaMatch + syncPts - durPenalty };
          })
          .filter((x) => x.total > -180)
          .sort((a, b) => b.total - a.total);
        if (sorted.length > 0) {
          const best = mapLrcRecordToResponse(sorted[0].r, 'LRCLIB', targetDur);
          if (best && (best.syncType === 'word' || best.syncType === 'line' || !mapped)) {
            mapped = best;
            if (best.syncType === 'word' || best.syncType === 'line') return best;
          }
        }
      }
    } catch {}
  }

  return mapped;
}

// ---------- Provider 4: NetEase Cloud Music (LRC fallback) ----------

async function fetchFromNetEase(params: {
  title: string;
  artist: string;
  duration?: number;
}): Promise<LyricsResponse | null> {
  try {
    const q = `${params.title} ${params.artist}`.trim();
    if (!q) return null;
    const sResp = await fetch(
      `https://music.163.com/api/search/get?s=${encodeURIComponent(q)}&type=1&limit=5`,
      {
        headers: { 'User-Agent': UA, Referer: 'https://music.163.com/' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!sResp.ok) return null;
    const sJson = (await sResp.json()) as any;
    const songs = Array.isArray(sJson?.result?.songs) ? sJson.result.songs : [];
    const ranked = songs
      .map((song: any) => {
        const sArtist = Array.isArray(song?.artists) ? song.artists.map((a: any) => a?.name || '').join(', ') : '';
        const sDur = Number(song?.duration || 0) / 1000;
        let score = scoreLyricTitleAndArtistMatch(song?.name, sArtist, params.title, params.artist);
        if (params.duration && params.duration > 15 && sDur > 15) {
          const diff = Math.abs(sDur - params.duration);
          if (diff > Math.max(15, params.duration * 0.24)) score -= 450;
          else if (diff <= 4) score += 80;
        }
        return { song, sArtist, sDur, score };
      })
      .filter((x: any) => x.score > -180 && x.song?.id)
      .sort((a: any, b: any) => b.score - a.score);

    const pick = ranked[0];
    if (!pick) return null;

    const lResp = await fetch(
      `https://music.163.com/api/song/lyric?id=${pick.song.id}&lv=1&kv=1&tv=-1`,
      {
        headers: { 'User-Agent': UA, Referer: 'https://music.163.com/' },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!lResp.ok) return null;
    const lJson = (await lResp.json()) as any;
    const rawLrc = String(lJson?.lrc?.lyric || '');
    if (!hasLrcTimestampTags(rawLrc)) return null;
    const { lines, hasEnhancedWords } = parseStandardLrc(rawLrc, pick.sDur || params.duration);
    if (lines.length < 3) return null;
    return {
      ok: true,
      found: true,
      syncType: hasEnhancedWords ? 'word' : 'line',
      trackName: pick.song.name || params.title,
      artistName: pick.sArtist || params.artist,
      source: 'NetEase Cloud Music',
      matchedDuration: pick.sDur > 0 ? Math.round(pick.sDur) : undefined,
      lines,
      plainLyrics: lines.map((l) => l.text).join('\n'),
    };
  } catch {
    return null;
  }
}

// Fast canonical track metadata lookup (fills missing track duration so BetterLyrics works reliably)
async function lookupCanonicalTrackDuration(title: string, artist: string): Promise<number | undefined> {
  try {
    const q = `${title} ${artist}`.trim();
    if (!q) return undefined;
    const resp = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=4`,
      { signal: AbortSignal.timeout(2200) }
    );
    if (!resp.ok) return undefined;
    const json = (await resp.json()) as { results?: any[] };
    const results = Array.isArray(json?.results) ? json.results : [];
    const best = results
      .map((r) => ({
        dur: Number(r?.trackTimeMillis || 0) / 1000,
        sc: scoreLyricTitleAndArtistMatch(r?.trackName, r?.artistName, title, artist),
      }))
      .filter((x) => x.dur > 15 && x.sc > 0)
      .sort((a, b) => b.sc - a.sc)[0];
    return best ? Math.round(best.dur) : undefined;
  } catch {
    return undefined;
  }
}

// Proportionally pace plain lyrics across the track duration so every song with lyrics syncs cleanly
function buildAutoSyncedLinesFromPlain(plainText: string, durationSec?: number): LyricLine[] {
  const rawLines = plainText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[(?:verse|chorus|bridge|intro|outro|pre-chorus|hook|refrain|instrumental).*\]$/i.test(l));
  if (rawLines.length === 0) return [];

  const totalMs = Math.max(40_000, Math.round((durationSec && durationSec > 20 ? durationSec : Math.max(90, rawLines.length * 3.8)) * 1000));
  const introPadMs = Math.min(8000, Math.round(totalMs * 0.055));
  const outroPadMs = Math.min(7000, Math.round(totalMs * 0.045));
  const activeSpanMs = Math.max(15_000, totalMs - introPadMs - outroPadMs);

  const weights = rawLines.map((l) => Math.max(6, Math.min(90, l.replace(/\s+/g, '').length + 4)));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursor = introPadMs;
  return rawLines.map((text, idx) => {
    const share = (weights[idx] / totalWeight) * activeSpanMs;
    const startMs = Math.round(cursor);
    const endMs = Math.max(startMs + 600, Math.round(cursor + share - 60));
    cursor += share;
    return {
      text,
      startMs,
      endMs,
      words: synthesizeWordsForLine(text, startMs, endMs),
    };
  });
}

// ---------- Translation & Romanization Enrichment ----------

const NON_LATIN_REGEX = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u0e00-\u0e7f\u0370-\u03ff]/;

async function enrichLyricsWithTranslationAndRomanization(
  resp: LyricsResponse,
  opts: { wantTranslation: boolean; wantRomanization: boolean }
): Promise<LyricsResponse> {
  if (!resp.found || resp.instrumental) return resp;

  const sampleText =
    resp.lines.length > 0
      ? resp.lines.slice(0, 10).map((l) => l.text).join('\n')
      : (resp.plainLyrics || '').split('\n').slice(0, 10).join('\n');
  const hasNonLatin = NON_LATIN_REGEX.test(sampleText);

  const needTranslation = opts.wantTranslation && !resp.hasTranslation;
  const needRomanization = (opts.wantRomanization || hasNonLatin) && !resp.hasRomanization && hasNonLatin;

  if (!needTranslation && !needRomanization) return resp;

  const translateLinesBatch = async (texts: string[]) => {
    const joined = texts.join('\n');
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&dt=rm&q=${encodeURIComponent(joined)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!r.ok) return null;
    const json = (await r.json()) as any;
    const segments = Array.isArray(json?.[0]) ? (json[0] as any[]) : [];
    const detectedLang = typeof json?.[2] === 'string' ? json[2] : undefined;

    let fullTrans = '';
    let fullRom = '';
    for (const seg of segments) {
      if (typeof seg?.[0] === 'string') fullTrans += seg[0];
      if (typeof seg?.[3] === 'string') fullRom += (fullRom && !fullRom.endsWith('\n') && !seg[3].startsWith('\n') ? ' ' : '') + seg[3];
    }
    return {
      detectedLang,
      translations: fullTrans ? fullTrans.split('\n') : [],
      romanizations: fullRom ? fullRom.split('\n') : [],
    };
  };

  if (resp.lines.length > 0) {
    try {
      const batchSize = 28;
      let detectedLang = resp.language;
      const updatedLines = [...resp.lines];

      const tasks: Promise<void>[] = [];
      for (let start = 0; start < updatedLines.length; start += batchSize) {
        const end = Math.min(updatedLines.length, start + batchSize);
        const slice = updatedLines.slice(start, end).map((l) => l.text.replace(/\n/g, ' '));
        tasks.push(
          translateLinesBatch(slice)
            .then((res) => {
              if (!res) return;
              if (res.detectedLang && !detectedLang) detectedLang = res.detectedLang;
              for (let offset = 0; offset < slice.length; offset++) {
                const targetIdx = start + offset;
                const tr = res.translations[offset]?.trim();
                const rm = res.romanizations[offset]?.trim();
                updatedLines[targetIdx] = {
                  ...updatedLines[targetIdx],
                  translation:
                    opts.wantTranslation && tr && tr.toLowerCase() !== updatedLines[targetIdx].text.toLowerCase()
                      ? tr
                      : updatedLines[targetIdx].translation,
                  romanization:
                    (opts.wantRomanization || hasNonLatin) && rm && rm.toLowerCase() !== updatedLines[targetIdx].text.toLowerCase()
                      ? rm
                      : updatedLines[targetIdx].romanization,
                };
              }
            })
            .catch(() => {})
        );
      }
      await Promise.all(tasks);

      const hasRom = updatedLines.some((l) => Boolean(l.romanization));
      const hasTr = updatedLines.some((l) => Boolean(l.translation));
      return {
        ...resp,
        language: detectedLang,
        hasRomanization: resp.hasRomanization || hasRom,
        hasTranslation: resp.hasTranslation || hasTr,
        lines: updatedLines,
      };
    } catch {
      return resp;
    }
  }

  if (resp.plainLyrics) {
    try {
      const plainLines = resp.plainLyrics.split(/\r?\n/).slice(0, 60);
      const res = await translateLinesBatch(plainLines);
      if (res) {
        const mappedLines: LyricLine[] = plainLines.map((txt, idx) => ({
          text: txt,
          startMs: 0,
          endMs: 0,
          words: [],
          translation: opts.wantTranslation ? res.translations[idx]?.trim() : undefined,
          romanization: opts.wantRomanization || hasNonLatin ? res.romanizations[idx]?.trim() : undefined,
        }));
        return {
          ...resp,
          language: res.detectedLang || resp.language,
          hasRomanization: mappedLines.some((l) => Boolean(l.romanization)),
          hasTranslation: mappedLines.some((l) => Boolean(l.translation)),
          lines: mappedLines,
        };
      }
    } catch {}
  }

  return resp;
}

// ---------- Candidate Scorer: Automatically Pick the Best Lyric Service ----------

// Adapt real synced lyrics timestamps when the playing track is extended, slowed/sped up, or trimmed vs studio duration
function adaptLyricsTimingToDuration(
  resp: LyricsResponse,
  rawTitle: string,
  targetDuration?: number
): LyricsResponse {
  if (!resp.found || resp.instrumental || resp.estimatedSync || resp.lines.length === 0) {
    return resp;
  }
  if (!targetDuration || targetDuration <= 15) return resp;

  const lastLineEnd = resp.lines[resp.lines.length - 1]?.endMs || 0;
  const srcDurSec =
    resp.matchedDuration && resp.matchedDuration > 15
      ? resp.matchedDuration
      : lastLineEnd > 15_000
        ? lastLineEnd / 1000
        : targetDuration;

  const diffSec = targetDuration - srcDurSec;
  if (Math.abs(diffSec) <= 4) return resp;

  const ratio = targetDuration / srcDurSec;
  const scalePoint = (ms: number, scale: number, shift = 0) => Math.max(0, Math.round(ms * scale + shift));

  // Case A: Tempo-scaled track (Slowed + Reverb, Sped Up, Nightcore, or subtle stretch within 0.65x..1.45x when tempo keyword present)
  if (isTempoScaledTitle(rawTitle) && ratio >= 0.55 && ratio <= 1.75) {
    const scaledLines = resp.lines.map((line) => ({
      ...line,
      startMs: scalePoint(line.startMs, ratio),
      endMs: Math.max(scalePoint(line.startMs, ratio) + 120, scalePoint(line.endMs, ratio)),
      words: line.words.map((w) => {
        const ws = scalePoint(w.startMs, ratio);
        const we = Math.max(ws + 40, scalePoint(w.endMs, ratio));
        return {
          ...w,
          startMs: ws,
          endMs: we,
          syllables: w.syllables?.map((s) => {
            const ss = scalePoint(s.startMs, ratio);
            const se = Math.max(ss + 25, scalePoint(s.endMs, ratio));
            return { ...s, startMs: ss, endMs: se };
          }),
        };
      }),
    }));
    return {
      ...resp,
      lines: scaledLines,
      matchedDuration: Math.round(targetDuration),
      adaptedToDuration: true,
    };
  }

  // Case B: Extended mix / full version / music video with longer intro, instrumental interludes, or outro
  if (diffSec > 4 && ratio <= 2.8) {
    const srcDurMs = srcDurSec * 1000;
    const extraMs = Math.round(diffSec * 1000);
    const lines = resp.lines;

    // Distribute extra time across instrumental breaks (>= 2.2s), meaningful intros (>= 1.5s), and the outro tail
    const regionWeights: number[] = [];
    const introMs = lines[0]?.startMs || 0;
    regionWeights.push(introMs >= 1500 ? Math.min(25_000, introMs) : 0);

    for (let i = 1; i < lines.length; i++) {
      const gap = lines[i].startMs - lines[i - 1].endMs;
      regionWeights.push(gap >= 2200 ? gap : 0);
    }
    const rawOutro = Math.max(0, srcDurMs - (lines[lines.length - 1]?.endMs || srcDurMs));
    const outroWeight = Math.max(12_000, rawOutro);
    const totalWeight = regionWeights.reduce((a, b) => a + b, 0) + outroWeight;

    let cumulativeShiftMs = 0;
    const adaptedLines = lines.map((line, i) => {
      if (totalWeight > 0 && regionWeights[i] > 0) {
        cumulativeShiftMs += Math.round((regionWeights[i] / totalWeight) * extraMs);
      }
      const sOff = cumulativeShiftMs;
      return {
        ...line,
        startMs: line.startMs + sOff,
        endMs: line.endMs + sOff,
        words: line.words.map((w) => ({
          ...w,
          startMs: w.startMs + sOff,
          endMs: w.endMs + sOff,
          syllables: w.syllables?.map((s) => ({
            ...s,
            startMs: s.startMs + sOff,
            endMs: s.endMs + sOff,
          })),
        })),
      };
    });

    return {
      ...resp,
      lines: adaptedLines,
      matchedDuration: Math.round(targetDuration),
      adaptedToDuration: true,
    };
  }

  // Case C: Shorter radio/trimmed cut — trim outro slack first, only lightly compress if lines exceed targetDuration
  if (diffSec < -5 && ratio >= 0.45) {
    const targetMaxMs = Math.max(10_000, Math.round((targetDuration - 1.5) * 1000));
    if (lastLineEnd <= targetMaxMs) {
      return { ...resp, matchedDuration: Math.round(targetDuration) };
    }
    const fitScale = targetMaxMs / Math.max(1, lastLineEnd);
    const fittedLines = resp.lines.map((line) => ({
      ...line,
      startMs: scalePoint(line.startMs, fitScale),
      endMs: Math.max(scalePoint(line.startMs, fitScale) + 100, scalePoint(line.endMs, fitScale)),
      words: line.words.map((w) => {
        const ws = scalePoint(w.startMs, fitScale);
        const we = Math.max(ws + 40, scalePoint(w.endMs, fitScale));
        return {
          ...w,
          startMs: ws,
          endMs: we,
          syllables: w.syllables?.map((s) => {
            const ss = scalePoint(s.startMs, fitScale);
            const se = Math.max(ss + 25, scalePoint(s.endMs, fitScale));
            return { ...s, startMs: ss, endMs: se };
          }),
        };
      }),
    }));
    return {
      ...resp,
      lines: fittedLines,
      matchedDuration: Math.round(targetDuration),
      adaptedToDuration: true,
    };
  }

  return resp;
}

function scoreLyricsCandidate(
  cand: LyricsResponse,
  wantTitle: string,
  wantArtist: string,
  targetDuration?: number
): number {
  let score = 0;
  if (cand.syncType === 'syllable') score += 520;
  else if (cand.syncType === 'word') score += 420;
  else if (cand.syncType === 'line' && !cand.estimatedSync) score += 260;
  else if (cand.syncType === 'line' && cand.estimatedSync) score += 40;
  else if (cand.syncType === 'plain') score += 10;

  const src = (cand.source || '').toLowerCase();
  if (src.includes('apple') || src.includes('betterlyrics')) score += 140;
  else if (src.includes('lyricsplus') || src.includes('musixmatch') || src.includes('spotify')) score += 110;
  else if (src.includes('lrclib')) score += 45;
  else if (src.includes('netease')) score += 25;

  const metaScore = scoreLyricTitleAndArtistMatch(cand.trackName, cand.artistName, wantTitle, wantArtist);
  score += metaScore;

  if (cand.lines.length >= 4) score += 30;

  if (targetDuration && targetDuration > 15 && cand.matchedDuration && cand.matchedDuration > 15) {
    const diff = Math.abs(cand.matchedDuration - targetDuration);
    if (diff <= 2.5) score += 260;
    else if (diff <= 6) score += 150;
    else if (diff <= 11) score += 40;
    else if (metaScore >= 140) score -= 50; // Strong exact song match adaptable to extended/slowed cut
    else score -= Math.min(500, Math.round(diff * 15));
  }

  return score;
}

function isAcceptableLyricsMatch(
  cand: LyricsResponse,
  wantTitle: string,
  wantArtist: string,
  targetDuration?: number
): boolean {
  if (!cand.found) return false;
  if (cand.lines.length === 0 && !cand.plainLyrics?.trim()) return false;
  const metaScore = scoreLyricTitleAndArtistMatch(cand.trackName, cand.artistName, wantTitle, wantArtist);
  if (metaScore < -180) return false;

  if (targetDuration && targetDuration > 15 && cand.matchedDuration && cand.matchedDuration > 15) {
    const diff = Math.abs(cand.matchedDuration - targetDuration);
    const maxMin = Math.max(15, Math.min(targetDuration, cand.matchedDuration));
    const ratio = Math.max(targetDuration, cand.matchedDuration) / maxMin;
    if (diff > Math.max(15, targetDuration * 0.28)) {
      // Allow song matches whose duration differs because user is playing an Extended, Edit, or Trimmed version
      if (!(metaScore >= 65 && ratio <= 3.2)) {
        return false;
      }
    }
  }
  return true;
}

const capProvider = <T,>(p: Promise<T>, ms = 3200): Promise<T | null> =>
  Promise.race([
    p.catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);

async function fetchSingleQueryLyrics(params: {
  searchTitle: string;
  searchArtist: string;
  rawTitle: string;
  rawArtist: string;
  album?: string;
  duration?: number;
  audioDuration?: number;
  catalogDuration?: number;
}): Promise<LyricsResponse | null> {
  const cleanTitle = cleanTrackTitleForLyrics(params.searchTitle, params.searchArtist) || params.searchTitle;
  const baseTitle = stripVariantSuffixForBaseLyrics(cleanTitle) || cleanTitle;
  const firstArtist = params.searchArtist;
  const isVariantTrack = baseTitle.toLowerCase() !== cleanTitle.toLowerCase() || isTempoScaledTitle(params.rawTitle);

  let targetDuration =
    (params.audioDuration && params.audioDuration > 0 ? params.audioDuration : undefined) ||
    (params.duration && params.duration > 0 ? params.duration : undefined) ||
    (params.catalogDuration && params.catalogDuration > 0 ? params.catalogDuration : undefined);

  let canonicalStudioDuration: number | undefined =
    params.catalogDuration && params.catalogDuration > 15 ? params.catalogDuration : undefined;

  if ((!targetDuration || isVariantTrack) && baseTitle && firstArtist) {
    const lookedUpDur = await Promise.race([
      lookupCanonicalTrackDuration(baseTitle, firstArtist),
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1600)),
    ]);
    if (!canonicalStudioDuration && lookedUpDur) canonicalStudioDuration = lookedUpDur;
    if (!targetDuration && lookedUpDur) targetDuration = lookedUpDur;
  }

  const lookupDurForBase = isVariantTrack && canonicalStudioDuration ? canonicalStudioDuration : targetDuration;

  // Query BetterLyrics (Apple TTML), LyricsPlus (Apple/Musixmatch/Spotify), LRCLIB, and NetEase concurrently
  const [lpRes, blRes, lrcRes, neRes, lrcBaseRes] = await Promise.allSettled([
    capProvider(
      fetchFromLyricsPlus({
        title: baseTitle,
        artist: firstArtist,
        album: params.album,
        duration: lookupDurForBase,
      }),
      2800
    ),
    capProvider(
      fetchFromBetterLyrics({
        title: baseTitle,
        artist: firstArtist,
        album: params.album,
        duration: lookupDurForBase,
      }),
      2800
    ),
    capProvider(
      fetchFromLrcLib({
        rawTitle: params.searchTitle,
        rawArtist: params.searchArtist,
        cleanTitle,
        firstArtist,
        album: params.album,
        audioDuration: params.audioDuration || targetDuration,
        catalogDuration: params.catalogDuration || targetDuration,
      }),
      2800
    ),
    capProvider(
      fetchFromNetEase({
        title: baseTitle,
        artist: firstArtist,
        duration: targetDuration,
      }),
      2500
    ),
    isVariantTrack && firstArtist
      ? capProvider(
          fetchFromLrcLib({
            rawTitle: baseTitle,
            rawArtist: firstArtist,
            cleanTitle: baseTitle,
            firstArtist,
            album: params.album,
            audioDuration: canonicalStudioDuration,
            catalogDuration: canonicalStudioDuration,
          }),
          2500
        )
      : Promise.resolve(null),
  ]);

  const candidates: LyricsResponse[] = [];
  let lpRejected = false;
  for (const [idx, r] of [lpRes, blRes, lrcRes, neRes, lrcBaseRes].entries()) {
    if (r.status === 'fulfilled' && r.value) {
      if (isAcceptableLyricsMatch(r.value, baseTitle, firstArtist, targetDuration)) {
        candidates.push(r.value);
      } else if (idx === 0) {
        lpRejected = true;
      }
    }
  }

  // If LyricsPlus primary match was rejected (e.g., Apple returned a Slowed edit for a normal track), check Musixmatch + Spotify
  if (lpRejected) {
    const mxmCand = await capProvider(
      fetchFromLyricsPlus({
        title: baseTitle,
        artist: firstArtist,
        album: params.album,
        duration: lookupDurForBase,
        sourceList: 'musixmatch,spotify,lyricsplus',
      }),
      2200
    );
    if (mxmCand && isAcceptableLyricsMatch(mxmCand, baseTitle, firstArtist, targetDuration)) {
      candidates.push(mxmCand);
    }
  }

  if (candidates.length > 0) {
    candidates.sort(
      (a, b) =>
        scoreLyricsCandidate(b, baseTitle, firstArtist, targetDuration) -
        scoreLyricsCandidate(a, baseTitle, firstArtist, targetDuration)
    );
    const winner = candidates[0];
    if (winner.syncType !== 'plain' && !winner.instrumental) {
      return adaptLyricsTimingToDuration(winner, params.rawTitle, targetDuration);
    }
    return winner;
  }

  return null;
}

export async function fetchBestSyncedLyrics(params: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
  audioDuration?: number;
  catalogDuration?: number;
  translate?: boolean;
  romanize?: boolean;
}): Promise<LyricsResponse> {
  const rawTitle = String(params?.title || '').trim();
  const rawArtist = String(params?.artist || '').trim();
  const targetDuration =
    (params.audioDuration && params.audioDuration > 0 ? params.audioDuration : undefined) ||
    (params.duration && params.duration > 0 ? params.duration : undefined) ||
    (params.catalogDuration && params.catalogDuration > 0 ? params.catalogDuration : undefined);

  // Generate prioritized candidates (extracted from dash in title, aliases, cleaned metadata)
  const candidatePairs = getLyricsSearchCandidates(rawTitle, rawArtist);

  let bestCandidate: LyricsResponse | null = null;

  // Try top candidate first (fast path ~500ms)
  if (candidatePairs.length > 0) {
    const top = candidatePairs[0];
    const topRes = await fetchSingleQueryLyrics({
      searchTitle: top.title,
      searchArtist: top.artist,
      rawTitle,
      rawArtist,
      album: params.album,
      duration: params.duration,
      audioDuration: params.audioDuration,
      catalogDuration: params.catalogDuration,
    });
    if (topRes && topRes.found && (topRes.lines.length > 0 || topRes.instrumental)) {
      bestCandidate = topRes;
    }
  }

  // If top candidate didn't find lyrics, try remaining candidates (e.g. reversed dash, alias, or base query)
  if (!bestCandidate && candidatePairs.length > 1) {
    const remaining = candidatePairs.slice(1, 4);
    for (const alt of remaining) {
      const altRes = await fetchSingleQueryLyrics({
        searchTitle: alt.title,
        searchArtist: alt.artist,
        rawTitle,
        rawArtist,
        album: params.album,
        duration: params.duration,
        audioDuration: params.audioDuration,
        catalogDuration: params.catalogDuration,
      });
      if (altRes && altRes.found && (altRes.lines.length > 0 || altRes.instrumental)) {
        bestCandidate = altRes;
        break;
      }
    }
  }

  // Fallback: If still no result, try plain lyrics from Lyrics.ovh for top candidates
  if (!bestCandidate && (!targetDuration || targetDuration <= 900)) {
    for (const cand of candidatePairs.slice(0, 3)) {
      if (!cand.artist || !cand.title) continue;
      try {
        const ovhResp = await fetch(
          `https://api.lyrics.ovh/v1/${encodeURIComponent(cand.artist)}/${encodeURIComponent(cand.title)}`,
          { signal: AbortSignal.timeout(2000) }
        );
        if (ovhResp.ok) {
          const ovh = (await ovhResp.json()) as { lyrics?: string };
          if (ovh?.lyrics?.trim()) {
            bestCandidate = {
              ok: true,
              found: true,
              syncType: 'plain',
              trackName: cand.title,
              artistName: cand.artist,
              source: 'Lyrics.ovh',
              matchedDuration: targetDuration,
              lines: [],
              plainLyrics: ovh.lyrics.trim(),
            };
            break;
          }
        }
      } catch {}
    }
  }

  // If we have plain lyrics, auto-sync them across targetDuration
  if (bestCandidate?.plainLyrics?.trim() && (!bestCandidate.lines || bestCandidate.lines.length === 0)) {
    const autoLines = buildAutoSyncedLinesFromPlain(
      bestCandidate.plainLyrics,
      targetDuration || bestCandidate.matchedDuration
    );
    if (autoLines.length > 0) {
      bestCandidate = {
        ...bestCandidate,
        syncType: 'line',
        estimatedSync: true,
        adaptedToDuration: Boolean(targetDuration),
        source: `${bestCandidate.source || 'Lyrics'} (Auto Sync)`,
        lines: autoLines,
      };
    }
  }

  if (bestCandidate && bestCandidate.found) {
    return enrichLyricsWithTranslationAndRomanization(bestCandidate, {
      wantTranslation: Boolean(params.translate),
      wantRomanization: Boolean(params.romanize),
    });
  }

  return { ok: true, found: false, syncType: 'none', lines: [] };
}
