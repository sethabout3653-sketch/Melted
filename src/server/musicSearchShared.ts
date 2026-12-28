// Shared SoundCloud-only music search expansion + relevance ranking used by both
// the Express music engine and the Cloudflare Worker handler.

import {
  isBogusArtistName,
  searchSoundCloudTracks,
  type SoundCloudSearchTrack,
} from './musicFallbackResolver';

export function normalizeSearchText(input: string): string {
  return String(input || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*(feat|ft|with|remaster|deluxe|explicit|clean|version|edit|bonus|official|audio|video|lyric)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWorldCupQuery(qNorm: string): boolean {
  return /(world\s*cup|fifa|worldcup)/.test(qNorm);
}

function isIShowSpeedQuery(qNorm: string): boolean {
  return /(ishow\s*speed|ishowspeed)/.test(qNorm);
}

/**
 * Build the list of SoundCloud queries to run for a user search.
 * Primary query first, then intent-specific expansions for World Cup / FIFA / IShowSpeed
 * and an official-audio refinement for regular artist/song searches.
 */
export function expandSoundCloudQueries(query: string): string[] {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const qNorm = normalizeSearchText(raw);
  const queries: string[] = [raw];

  if (isWorldCupQuery(qNorm)) {
    queries.push('IShowSpeed World Cup Champions', 'FIFA World Cup 2026 official song', 'World Cup official song');
  } else if (isIShowSpeedQuery(qNorm)) {
    queries.push('IShowSpeed World Cup Champions official', 'IShowSpeed Shake', 'IShowSpeed Headshot');
  } else {
    queries.push(`${raw} official audio`);
  }
  return Array.from(new Set(queries.filter(Boolean)));
}

/**
 * Search SoundCloud with the primary query plus intent expansions, returning a deduped pool.
 */
export async function searchSoundCloudExpanded(query: string, limit = 24): Promise<SoundCloudSearchTrack[]> {
  const queries = expandSoundCloudQueries(query);
  if (queries.length === 0) return [];
  const batches = await Promise.all(
    queries.map((q, idx) =>
      searchSoundCloudTracks(q, idx === 0 ? Math.max(limit * 2, 30) : Math.min(30, Math.max(15, limit)))
        .catch(() => [] as SoundCloudSearchTrack[])
    )
  );
  const seen = new Set<string>();
  const out: SoundCloudSearchTrack[] = [];
  for (const batch of batches) {
    for (const track of batch) {
      if (!track?.scId || seen.has(track.scId)) continue;
      seen.add(track.scId);
      out.push(track);
    }
  }
  return out;
}

const SPAM_TERMS = [
  'karaoke',
  'tribute',
  'cover',
  '8d audio',
  '3d audio',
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
  'remake',
  'bootleg',
  '1 hour',
  'type beat',
  'reaction',
  'credits',
  'end credit',
  'pilot',
  'live',
  'concert',
  'fortnite',
  'lofi',
  'lo-fi',
  'parody',
  'drill remix',
  'phonk remix',
  'hardstyle',
  'looped',
  'bass boosted',
];

const NON_SONG_TERMS = [
  'podcast',
  'episode',
  'interview',
  'documentary',
  'debunking',
  'allegations',
  'explained',
  'audiobook',
  'news',
  'trailer',
  'teaser',
  'review',
];

/**
 * Relevance score for a SoundCloud search hit against the user's query.
 * Strongly favors real songs by the queried artist and official uploads while
 * demoting covers, remixes, slowed/sped-up edits, podcasts, and mega-mixes.
 */
export function scoreSoundCloudTrack(track: SoundCloudSearchTrack, query: string): number {
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return 0;

  const rawTitle = String(track?.title || '');
  const rawArtist = String(track?.artist || '').trim();
  const uploader = String(track?.uploader || '').trim();
  const artist = rawArtist && !isBogusArtistName(rawArtist) ? rawArtist : uploader;
  const tNorm = normalizeSearchText(rawTitle);
  const aNorm = normalizeSearchText(artist);
  const uNorm = normalizeSearchText(uploader);
  const qLow = query.toLowerCase();
  const titleLow = rawTitle.toLowerCase();
  const combinedLow = `${rawTitle} ${artist} ${uploader}`.toLowerCase();
  const qWords = qNorm.split(' ').filter((w) => w.length > 1);

  let score = 0;

  if (tNorm === qNorm) score += 75;
  else if (`${aNorm} ${tNorm}` === qNorm || `${tNorm} ${aNorm}` === qNorm) score += 88;
  else if (tNorm.startsWith(qNorm)) score += 55;
  else if (tNorm.includes(qNorm)) score += 48;

  if (qWords.length > 0) {
    const combined = `${tNorm} ${aNorm}`;
    const matched = qWords.filter((w) => combined.includes(w)).length;
    score += Math.round((matched / qWords.length) * 44);
  }

  // Artist-name queries: reward tracks actually attributed to that artist.
  // Skip this for topic queries where the "artist" is just the topic (e.g. "World Cup").
  const topicArtist = isWorldCupQuery(qNorm) && aNorm && qNorm.includes(aNorm) && aNorm.length <= qNorm.length;
  if (aNorm && qWords.length > 0 && !topicArtist) {
    const artistHits = qWords.filter((w) => aNorm.includes(w)).length;
    if (artistHits === qWords.length) score += 60;
    else if (artistHits > 0) score += Math.round((artistHits / qWords.length) * 35);
    if (aNorm === qNorm) score += 25;
  }
  if (uNorm && qWords.length > 0 && uNorm === qNorm) score += 20;

  // Penalize junk variants unless the user asked for them.
  for (const spam of SPAM_TERMS) {
    if (combinedLow.includes(spam) && !qLow.includes(spam)) score -= 90;
  }
  for (const junk of NON_SONG_TERMS) {
    if (combinedLow.includes(junk) && !qLow.includes(junk)) score -= 70;
  }

  // Long uploads are usually compilations/mixes; very short ones are snippets.
  const duration = Number(track?.duration || 0);
  if (duration > 0) {
    if (duration < 45) score -= 70;
    else if (duration > 720 && !/mix|mega|compilation|hour/.test(qLow)) score -= 45;
  }
  if (rawTitle.length > 85 && !titleLow.includes(qLow)) score -= 35;

  // World Cup / FIFA / IShowSpeed intent boosts.
  if (isWorldCupQuery(qLow) || isIShowSpeedQuery(qLow)) {
    const mentionsWorldCup = /(world\s*cup|fifa|champions)/.test(combinedLow);
    const mentionsIShowSpeed = /(ishow\s*speed|ishowspeed)/.test(combinedLow);
    if (isWorldCupQuery(qLow) && mentionsWorldCup) score += 30;
    if (isIShowSpeedQuery(qLow) && mentionsIShowSpeed) score += 20;
    if (mentionsIShowSpeed && mentionsWorldCup) score += 55;
    if (/(official audio|official song|official video|\(official\))/.test(titleLow)) score += 20;
  }

  // Mild popularity tie-breaker so widely played uploads rise among equals.
  const plays = Number(track?.playbackCount || 0);
  if (plays > 0) score += Math.min(12, Math.log10(plays + 1) * 2.4);

  return score;
}
