// Runtime-agnostic multi-provider synced lyrics selector for x8rr/music (Node & Cloudflare Workers).
// Queries LyricsPlus (Apple Music / Musixmatch / Spotify word & syllable sync),
// BetterLyrics (Apple Music TTML), LRCLIB (duration-matched LRC + word YAML), and Lyrics.ovh,
// then picks the highest-precision, best-duration-matched candidate.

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
}

const UA = 'FrostHubMusic/1.0 (https://github.com/x8rr/music)';

const LYRICSPLUS_BASES = [
  'https://lyricsplus.binimum.org',
  'https://lyricsplus.atomix.one',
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

export function cleanTrackTitleForLyrics(title: string): string {
  return decodeXmlEntities(title)
    .replace(/\s*\((feat\.?|ft\.?|with)\s+[^)]+\)/gi, '')
    .replace(/\s*\[(explicit|clean|remastered|deluxe|bonus track)\]/gi, '')
    .replace(/\s*-\s*(remastered.*|single version|album version|radio edit|explicit)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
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
}): Promise<LyricsResponse | null> {
  const qs = new URLSearchParams({
    title: params.title,
    artist: params.artist,
    source: 'apple,lyricsplus,musixmatch,spotify',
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
    const inner = pm[2] || '';
    const beginStr = attrs.match(/\bbegin="([^"]+)"/i)?.[1];
    const endStr = attrs.match(/\bend="([^"]+)"/i)?.[1];
    if (!beginStr) continue;

    const startMs = parseTtmlTimestampMs(beginStr);
    const parsedEnd = endStr ? parseTtmlTimestampMs(endStr) : startMs + 3000;
    const endMs = Math.max(startMs + 200, parsedEnd);

    const spanMatches = [...inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>(\s*)/gi)];
    const timedSpans = spanMatches
      .map((sm) => {
        const sAttrs = sm[1] || '';
        if (/ttm:role="x-bg"|itunes:role/i.test(sAttrs)) return null;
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

    const fullText = decodeXmlEntities(
      inner
        .replace(/<span[^>]*ttm:role="x-bg"[^>]*>[\s\S]*?<\/span>/gi, '')
        .replace(/<[^>]+>/g, '')
    )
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
}): Promise<LyricsResponse | null> {
  try {
    const qs = new URLSearchParams({ s: params.title, a: params.artist });
    if (params.album) qs.set('al', params.album);
    const resp = await fetch(`https://lyrics-api.boidu.dev/getLyrics?${qs}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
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

  try {
    const sr = await fetch(
      `https://lrclib.net/api/search?track_name=${encodeURIComponent(params.cleanTitle)}&artist_name=${encodeURIComponent(params.firstArtist)}`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(4500) }
    );
    if (sr.ok) {
      const list = (await sr.json()) as any[];
      if (Array.isArray(list) && list.length > 0) {
        const sorted = [...list].sort((a, b) => {
          const score = (r: any) =>
            (r.hasWordSync && typeof r.lyricsfile === 'string'
              ? 400
              : hasLrcTimestampTags(r.syncedLyrics)
                ? 250
                : r.plainLyrics
                  ? 40
                  : 0) -
            (targetDur && r.duration ? Math.min(45, Math.abs(Number(r.duration) - targetDur)) : 0);
          return score(b) - score(a);
        });
        const best = mapLrcRecordToResponse(sorted[0], 'LRCLIB', targetDur);
        if (best && (best.syncType === 'word' || best.syncType === 'line' || !mapped)) {
          mapped = best;
        }
      }
    }
  } catch {}

  return mapped;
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

function scoreLyricsCandidate(cand: LyricsResponse, targetDuration?: number): number {
  let score = 0;
  if (cand.syncType === 'syllable') score += 500;
  else if (cand.syncType === 'word') score += 400;
  else if (cand.syncType === 'line') score += 200;
  else if (cand.syncType === 'plain') score += 20;

  const src = (cand.source || '').toLowerCase();
  if (src.includes('apple') || src.includes('betterlyrics')) score += 180;
  else if (src.includes('lyricsplus') || src.includes('musixmatch') || src.includes('spotify')) score += 150;
  else if (src.includes('lrclib')) score -= 100;

  if (cand.lines.length >= 4) score += 30;

  if (targetDuration && targetDuration > 20 && cand.matchedDuration && cand.matchedDuration > 20) {
    const diff = Math.abs(cand.matchedDuration - targetDuration);
    if (diff <= 3) score += 45;
    else if (diff <= 7) score += 20;
    else if (diff > 12) score -= Math.min(80, Math.round(diff * 2));
  }

  return score;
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
  const rawTitle = params.title.trim();
  const rawArtist = params.artist.replace(/\s*-\s*topic$/i, '').trim();
  const cleanTitle = cleanTrackTitleForLyrics(rawTitle) || rawTitle;
  const firstArtist = rawArtist
    .split(/[,&]|feat\.|ft\.| x /i)[0]
    .replace(/\s*-\s*topic$/i, '')
    .replace(/vevo$/i, '')
    .trim() || rawArtist;
  const targetDuration =
    (params.audioDuration && params.audioDuration > 0 ? params.audioDuration : undefined) ||
    (params.duration && params.duration > 0 ? params.duration : undefined) ||
    (params.catalogDuration && params.catalogDuration > 0 ? params.catalogDuration : undefined);

  // 1. Query dedicated studio lyric services (Apple Music, Musixmatch, Spotify via LyricsPlus and BetterLyrics)
  const [lpRes, blRes] = await Promise.allSettled([
    fetchFromLyricsPlus({
      title: cleanTitle,
      artist: firstArtist,
      album: params.album,
      duration: targetDuration,
    }),
    fetchFromBetterLyrics({
      title: cleanTitle,
      artist: firstArtist,
      album: params.album,
    }),
  ]);

  const studioCandidates: LyricsResponse[] = [];
  if (lpRes.status === 'fulfilled' && lpRes.value?.found && lpRes.value.lines.length > 0) {
    studioCandidates.push(lpRes.value);
  }
  if (blRes.status === 'fulfilled' && blRes.value?.found && blRes.value.lines.length > 0) {
    studioCandidates.push(blRes.value);
  }

  if (studioCandidates.length > 0) {
    studioCandidates.sort((a, b) => scoreLyricsCandidate(b, targetDuration) - scoreLyricsCandidate(a, targetDuration));
    const winner = studioCandidates[0];
    return enrichLyricsWithTranslationAndRomanization(winner, {
      wantTranslation: Boolean(params.translate),
      wantRomanization: Boolean(params.romanize),
    });
  }

  // 2. Only if studio lyric services returned nothing, query LRCLIB as a backup
  try {
    const lrc = await fetchFromLrcLib({
      rawTitle,
      rawArtist,
      cleanTitle,
      firstArtist,
      album: params.album,
      audioDuration: params.audioDuration || params.duration,
      catalogDuration: params.catalogDuration,
    });
    if (lrc && lrc.found && lrc.lines.length > 0) {
      return enrichLyricsWithTranslationAndRomanization(lrc, {
        wantTranslation: Boolean(params.translate),
        wantRomanization: Boolean(params.romanize),
      });
    }
  } catch {}

  // Fallback: Lyrics.ovh plain lyrics
  try {
    const ovhResp = await fetch(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(firstArtist)}/${encodeURIComponent(cleanTitle)}`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (ovhResp.ok) {
      const ovh = (await ovhResp.json()) as { lyrics?: string };
      if (ovh?.lyrics?.trim()) {
        return enrichLyricsWithTranslationAndRomanization(
          {
            ok: true,
            found: true,
            syncType: 'plain',
            trackName: cleanTitle,
            artistName: firstArtist,
            source: 'Lyrics.ovh',
            lines: [],
            plainLyrics: ovh.lyrics.trim(),
          },
          {
            wantTranslation: Boolean(params.translate),
            wantRomanization: Boolean(params.romanize),
          }
        );
      }
    }
  } catch {}

  return { ok: true, found: false, syncType: 'none', lines: [] };
}
