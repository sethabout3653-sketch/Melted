import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { HlsJsVideo, type HlsJsAdapter } from '@videojs/react/media/hlsjs-video';
import '@videojs/react/video/skin.css';
import {
  BROWSER_MOVIE_SERVERS,
  getBrowserServerUrl,
  type BrowserMovieServer,
} from '../utils/browserMovieServers';
import { EXPANDED_MOVIE_SERVERS } from '../utils/expandedServers';
import { MORE_MOVIE_SERVERS } from '../utils/moreServers';
import { EXTRACTED_LIVE_SERVERS } from '../utils/extractedServers';
import { ADDITIONAL_MOVIE_SERVERS } from '../utils/additionalServers';
import { MEGA_MOVIE_SERVERS } from '../utils/megaServers';
import { ULTRA_MOVIE_SERVERS } from '../utils/ultraServers';
import { EXTRA_100_SERVERS } from '../utils/extra100Servers';
import { VIDROCK_VIDZEE_50_SERVERS } from '../utils/vidrockVidzee50Servers';
import { EVERYWHERE_59_SERVERS } from '../utils/everywhere59Servers';
import { SERVERS_500_EVERYWHERE } from '../utils/servers500Everywhere';
import { SERVERS_5000_EVERYWHERE } from '../utils/servers5000Everywhere';

const PRIORITY_SERVER_IDS = [
  'plus-zxc-vidstuckcc-orion', 'plus-bingeapi', 'plus-cinesrc-nebula', 'plus-vidstuck-milkyway', 'plus-vidcore-org',
  'plus-2embed-cc', 'plus-vidfast-pro', 'plus-vidlink-pro', 'plus-embedmaster',
  'ultra-vidsrc-zone', 'ultra-vidsrc-direct', 'ultra-autoembed-vip', 'ultra-vidlink-vip',
  'ultra-embedsu-cdn', 'ultra-smashy-f1', 'ultra-vidrock-fast', 'ultra-moviesapi-vip',
  'extracted-vidsrcsh', 'extracted-vidsrc2ru', 'extracted-vidsrcir', 'extracted-vidsrcnet',
  'extracted-vidstuckst-milkyway', 'extracted-cinesrc-nebula', 'extracted-vixsrc-cf1',
  'extracted-vixsrc-cf0', 'extracted-vidfastvc', 'extracted-playercinezo',
  'vidplus-player', 'moviesapi-to', 'moviesapi-club', 'vidsrc-pm', 'vidsrc-icu',
  'smashystream-embed', 'vidjoy-pro', '111movies-com', 'hexa-watch', 'autoembed-player',
  'vidsrc-sh', 'vidsrc2-ru', 'vidsrc-ir', 'vidsrcnet', 'vidstuck-milkyway',
  'zxcstreamcc-milkyway', 'vidboltst', 'vidfastvc', 'stellarconductornexus', 'playercinezo',
  'vixsrc-server1', 'vixsrc-server2', 'cinesrc-main', 'vidfast-pro', 'vidlink',
];
// VidStuck.cc family — Orion + two more (Atlas, Daedalus), no copies.
const VIDSTUCK_TEST_SERVERS: Array<[string, string, string]> = [
  ['zxcstream-orion', 'ZXCStream Orion (VidStuck.cc)', 'orion'],
  ['zxcstream-atlas', 'ZXCStream Atlas (VidStuck.cc)', 'atlas'],
  ['zxcstream-daedalus', 'ZXCStream Daedalus (VidStuck.cc)', 'daedalus'],
  ['zxcstream-icarus', 'ZXCStream Icarus (VidStuck.cc)', 'icarus'],
  ['zxcstream-berkas', 'ZXCStream Berkas (VidStuck.cc)', 'berkas'],
  ['zxcstream-athena', 'ZXCStream Athena (VidStuck.cc)', 'athena'],
];
const VIDSTUCK_SLUGS: Array<[string, string]> = [
  ['orion', 'Orion'], ['atlas', 'Atlas'], ['daedalus', 'Daedalus'],
  ['icarus', 'Icarus'], ['berkas', 'Berkas'], ['athena', 'Athena'],
  ['milkyway', 'Milky Way'], ['ursa', 'Ursa'], ['andromeda', 'Andromeda'], ['aquarius', 'Aquarius'],
];
const NEW_VDN_IDS = [
  'videasy-neon', 'videasy-yoru', 'videasy-sage', 'videasy-cypher', 'videasy-reyna', 'videasy-omen', 'videasy-breach', 'videasy-vyse',
  'videasy-lamda', 'videasy-primesrc', 'videasy-sigma', 'videasy-alfa', 'videasy-beta', 'videasy-gama', 'videasy-catflix', 'videasy-hexa', 'videasy-delta',
  'vidnest-primesrc', 'vidnest-voe', 'vidnest-luluvdoo', 'vidnest-vidara', 'vidnest-doodstream', 'vidnest-streamtape', 'vidnest-filemoon', 'vidnest-streamwish', 'vidnest-vidhide', 'vidnest-vupload', 'vidnest-mp4upload', 'vidnest-dailymotion', 'vidnest-okru', 'vidnest-vidsrc', 'vidnest-embedmaster', 'vidnest-smashystream', 'vidnest-vixsrc', 'vidnest-vidlink',
];
const NEW_VDN_SERVERS: BrowserMovieServer[] = NEW_VDN_IDS.map((id) => {
  const name = id.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  return {
    id,
    name,
    family: id.startsWith('vidnest') ? 'VidNest' : 'Videasy',
    movie: (tmdb: string) => `/api/movie-server/stream/movie/${encodeURIComponent(tmdb)}?provider=${encodeURIComponent(id)}`,
    tv: (tmdb: string, s: number, e: number) => `/api/movie-server/stream/tv/${encodeURIComponent(tmdb)}/${s}/${e}?provider=${encodeURIComponent(id)}`,
  };
});

function dedupeBrowserServers(lists: BrowserMovieServer[][]): BrowserMovieServer[] {
  const map = new Map<string, BrowserMovieServer>();
  for (const list of lists) {
    for (const srv of list) {
      if (!srv?.id || map.has(srv.id)) continue;
      map.set(srv.id, srv);
    }
  }
  return [...map.values()];
}

const ALL_BROWSER_SERVERS: BrowserMovieServer[] = dedupeBrowserServers([
  VIDSTUCK_TEST_SERVERS.map(([id, name, slug]) => ({
    id, name, family: 'VidStuck',
    movie: (tmdb: string) => `https://vidstuck.cc/embed/movie/${tmdb}/${slug}`,
    tv: (tmdb: string, s: number, e: number) => `https://vidstuck.cc/embed/tv/${tmdb}/${s}/${e}/${slug}`,
  })),
  VIDROCK_VIDZEE_50_SERVERS,
  EVERYWHERE_59_SERVERS,
  SERVERS_500_EVERYWHERE,
  SERVERS_5000_EVERYWHERE,
  NEW_VDN_SERVERS,
  EXTRA_100_SERVERS,
  ULTRA_MOVIE_SERVERS,
  MEGA_MOVIE_SERVERS,
  ADDITIONAL_MOVIE_SERVERS,
  EXTRACTED_LIVE_SERVERS,
  MORE_MOVIE_SERVERS,
  EXPANDED_MOVIE_SERVERS,
  BROWSER_MOVIE_SERVERS,
  VIDSTUCK_SLUGS.map(([slug, label]) => ({
    id: `zxccc-${slug}`, name: `ZXCStream ${label} (Backup)`, family: 'ZXCStream',
    movie: (tmdb: string) => `https://zxcstream.cc/embed/movie/${tmdb}/${slug}`,
    tv: (tmdb: string, s: number, e: number) => `https://zxcstream.cc/embed/tv/${tmdb}/${s}/${e}/${slug}`,
  })),
  [
    {
      id: 'playercinezo', name: 'Player Cinezo', family: 'Cinezo',
      movie: (tmdb: string) => `https://player.cinezo.live/movie/${tmdb}`,
      tv: (tmdb: string, s: number, e: number) => `https://player.cinezo.live/tv/${tmdb}/${s}/${e}`,
    },
    {
      id: 'playercinezo-embed', name: 'Player Cinezo Embed', family: 'Cinezo',
      movie: (tmdb: string) => `https://player.cinezo.live/embed/movie/${tmdb}`,
      tv: (tmdb: string, s: number, e: number) => `https://player.cinezo.live/embed/tv/${tmdb}/${s}/${e}`,
    },
    {
      id: 'vidfastvc', name: 'VidFast.vc', family: 'VidFast',
      movie: (tmdb: string) => `https://vidfast.vc/movie/${tmdb}`,
      tv: (tmdb: string, s: number, e: number) => `https://vidfast.vc/tv/${tmdb}/${s}/${e}`,
    },
    {
      id: 'vidboltst', name: 'VidBolt.st', family: 'VidBolt',
      movie: (tmdb: string) => `https://vidbolt.st/movie/${tmdb}`,
      tv: (tmdb: string, s: number, e: number) => `https://vidbolt.st/tv/${tmdb}/${s}/${e}`,
    },
  ],
]);

const SERVER_FAMILY_CHIPS = [
  'All',
  'ZXCStream',
  'VidStuck',
  'VidRock',
  'VidZee',
  'CineSrc',
  'Videasy',
  'VidNest',
  'FlixHQ',
  'VixSrc',
  'VidSrc',
  '2Embed',
  'VidFast',
  'VidLink',
] as const;
import { popoverVariants } from '../utils/animations';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Volume1,
  Maximize,
  Minimize,
  Subtitles,
  Settings,
  X,
  ArrowLeft,
  SkipForward,
  SkipBack,
  Check,
  AlertCircle,
  Sliders,
  Tv,
  Server,
  Clock,
  Keyboard,
  Moon,
  PictureInPicture2,
} from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Separator } from './ui/separator';
import { ShimmerButton, ShineBorder } from './magicui';
import { RippleButton, SlidingNumber } from './animate-ui';
import {
  WatchmodeMedia,
  WatchmodeEpisode,
  watchmodeService,
  handleWatchmodeImgError,
  getTitleReleaseAvailability,
  TitleReleaseAvailability,
} from '../services/watchmodeService';
import { watchHistoryService } from '../services/watchHistoryService';
import {
  detectPreroll,
  getPreloadedPrerollUrl,
  preloadPreroll,
  PrerollConfig,
} from '../services/prerollService';
import { extractChapterSkipSegments, fetchSkipSegments, type MediaSkipSegments } from '../services/skipSegmentsService';
import {
  fetchServerThumbnailFrame,
  fetchServerThumbnailIndex,
  flushScrubThumbnailQueues,
  getScrubBucket,
  getScrubBucketStep,
  loadEpisodeThumbnailsFromDb,
  makeScrubMediaKey,
  persistScrubFrameCanvas,
  triggerServerStoryboardGeneration,
  type ScrubDrawable,
  type ServerScrubIndex,
} from '../services/scrubThumbnailDb';
import {
  SubtitleAudioSyncEngine,
  buildSubtitleSyncStorageKey,
  loadSavedSubtitleOffset,
  saveSubtitleOffset,
} from '../services/subtitleAudioSync';

const PLAYBACK_RATES: number[] = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
const THUMBNAIL_MATCH_TOLERANCE_SECONDS = 1.25;

// Video.js 10 HLS engine controller — replaces direct hls.js usage.
// Mirrors the small surface the player's resilience logic needs while Video.js 10's
// HlsJsVideo adapter owns the actual MSE/HLS engine.
interface VideojsHlsHandle {
  levels: Array<{ height: number; bitrate: number }>;
  currentLevel: number;
  config: { backBufferLength: number };
  loadSource: (url: string) => void;
  startLoad: (pos?: number) => void;
  stopLoad: () => void;
  destroy: () => void;
  swapAudioCodec: () => void;
  recoverMediaError: () => void;
}

function makeVideojsHlsHandle(
  setSource: (s: any) => void,
  onProgress: () => void
): VideojsHlsHandle {
  const makeSource = (url: string, pos?: number) => ({
    src: url,
    type: 'application/vnd.apple.mpegurl',
    preferPlayback: 'mse',
    capRenditionToPlayerSize: false,
    startTime: pos && pos > 0 ? pos : undefined,
    engine: {
      hlsJs: {
        enableWorker: true,
        capLevelToPlayerSize: false,
        abrEwmaDefaultEstimate: 50_000_000,
        backBufferLength: 30,
        maxBufferLength: 30,
        maxMaxBufferLength: 90,
        maxBufferSize: 80 * 1000 * 1000,
        fragLoadingMaxRetry: 6,
        manifestLoadingMaxRetry: 4,
        levelLoadingMaxRetry: 5,
      },
    },
  });
  let urlCurrent = '';
  let lastPos = 0;
  return {
    levels: [],
    currentLevel: -1,
    config: { backBufferLength: 30 },
    loadSource(url) { urlCurrent = url; onProgress(); setSource(makeSource(url)); },
    startLoad(pos) {
      if (typeof pos === 'number') lastPos = pos;
      onProgress();
      if (urlCurrent) setSource(makeSource(urlCurrent, pos));
    },
    stopLoad() {},
    destroy() { urlCurrent = ''; setSource(null); },
    swapAudioCodec() {},
    recoverMediaError() { onProgress(); if (urlCurrent) setSource(makeSource(urlCurrent, lastPos)); },
  };
}

function pickForcedQualityLevel(
  levels: Array<{ id: number; height: number; bitrate: number }>,
  preferredHeight: number
): { id: number; height: number; bitrate: number } | null {
  if (!levels.length) return null;
  const sorted = [...levels].sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
  const exact = sorted.find((l) => l.height === preferredHeight);
  if (exact) return exact;
  const fourK = sorted.find((l) => l.height >= 2160);
  if (fourK && preferredHeight >= 2160) return fourK;
  const fhd = sorted.find((l) => l.height >= 1080);
  if (fhd) return fhd;
  return sorted[0];
}

export interface MovieCaption {
  id: string;
  url: string;
  label: string;
  lang: string;
  source?: string;
  release?: string;
}

export interface ResolvedMovieStream {
  url: string;
  type: 'hls' | 'file';
  provider: string;

  providerName: string;
  sourceProvider?: string;
  sourceProviderName?: string;
  quality?: string;
  headers?: Record<string, string | null>;
  captions?: MovieCaption[];
}

interface CustomMoviePlayerProps {
  media: WatchmodeMedia;
  isTV: boolean;
  providerHint?: string;
  season?: number;
  episode?: number;
  totalSeasons?: number;
  episodeCount?: number;
  seasons?: WatchmodeMedia['seasons'];
  skipPreroll?: boolean;
  prerollsEnabled?: boolean;
  initialResumeTime?: number;
  onClose: () => void;
  onNextEpisode?: () => void;
  onPrevEpisode?: () => void;
  onSelectSeasonEpisode?: (season: number, episode: number) => void;
  onPlayMedia?: (media: WatchmodeMedia) => void;
}

const BEAUTIFUL_SERVER_NAMES = [
  'HDRezka', 'Goojara', 'PrimeWire', 'Flixer', 'LookMovie', 'Solarmovie', 'Soap2Day', 'LosMovies',
  'YesMovies', 'Cineblog', 'MyFlixer', 'WatchSeries', 'Bflix', 'Putlocker', 'Afdah', '123Movies',
  'Movies7', 'Sflix', 'Zmovies', 'Hurawatch', 'Cimaclub', 'AniWave', 'VidCloud', 'UpCloud',
  'FileMoon', 'StreamWish', 'Voe', 'DoodStream', 'DropLoad', 'FileLions', 'MixDrop', 'Mp4Upload',
  'StreamTape', 'TurboVid', 'UpStream', 'Vidmoly', 'Vidcore', 'FrostCloud', 'StreamBucket', 'Wootly',
  'VTube', 'HydraX', 'CloseLoad', 'Ridoo', 'Maya', 'Celia', 'Vala', 'Echo', 'Nova', 'Atlas',
  'Aura', 'Lyra', 'Orion', 'Solara', 'Zenith', 'Vega', 'Seren', 'Aeris', 'Cora', 'Iris',
  'Kaya', 'Mira', 'Rhea', 'Sena', 'Talia', 'Vesper', 'Zara', 'Astrid', 'Calypso', 'Dione',
  'Electra', 'Freya', 'Helia', 'Juno', 'Kallisto', 'Leda', 'Nysa', 'Ophelia', 'Pandora', 'Selene',
  'Thalassa', 'Theia', 'Titania', 'Zaria', 'Elora', 'Nerina', 'Astra', 'Luna', 'Elara', 'Altair',
  'Cyra', 'Titan', 'Helix', 'Prime', 'Stella', 'Cosmo', 'Sol', 'Phoenix', 'Zephyr', 'Aether',
  'Apollo', 'Artemis', 'Athena', 'Boreas', 'Chronos', 'Demeter', 'Eos', 'Erebus', 'Gaia', 'Hades',
  'Hebe', 'Helios', 'Hera', 'Hermes', 'Hestia', 'Hyperion', 'Iapetus', 'Kratos', 'Metis', 'Morpheus',
  'Nemesis', 'Nike', 'Nyx', 'Oceanus', 'Pallas', 'Perseus', 'Phoebe', 'Plutus', 'Poseidon', 'Prometheus',
  'Semele', 'Thanatos', 'Triton', 'Tyche', 'Uranus', 'Zeus', 'Acacia', 'Adonis', 'Agate', 'Alabaster',
  'Alba', 'Alder', 'Amber', 'Amethyst', 'Andromeda', 'Aquila', 'Arcadia', 'Arden', 'Aries', 'Arion',
  'Aspen', 'Aster', 'Astoria', 'Avalon', 'Azalea', 'Azure', 'Balsam', 'Basalt', 'Bay', 'Beacon',
  'Beryl', 'Birch', 'Blaze', 'Bloom', 'Breeze', 'Briar', 'Brook', 'Callisto', 'Camellia', 'Canyon',
  'Capella', 'Carina', 'Caspian', 'Cedar', 'Celeste', 'Ceres', 'Chalice', 'Cirrus', 'Citrine', 'Clover',
  'Cobalt', 'Comet', 'Coral', 'Crescent', 'Crimson', 'Crystal', 'Cypress', 'Dahlia', 'Dawn', 'Delphi',
  'Delta', 'Drift', 'Dune', 'Eclipse', 'Eden', 'Ember', 'Emerald', 'Enigma', 'Equinox', 'Everest',
  'Fable', 'Falcon', 'Fathom', 'Fern', 'Fjord', 'Flame', 'Flint', 'Flora', 'Forest', 'Foster',
  'Freesia', 'Frost', 'Galaxy', 'Garnet', 'Grove', 'Halo', 'Harbor', 'Harmony', 'Haven', 'Hawk',
  'Hazel', 'Horizon', 'Indigo', 'Infinity', 'Ion', 'Ivory', 'Jade', 'Jasper', 'Juniper', 'Kestrel',
  'Lark', 'Laurel', 'Linden', 'Lotus', 'Lumen', 'Lunar', 'Lynx', 'Magnolia', 'Maple', 'Marble',
  'Mariner', 'meadow', 'Mercury', 'Mirage', 'Mistral', 'Monarch', 'Moonstone', 'Moss', 'Myrtle', 'Nectar',
  'Nimbus', 'North', 'Oasis', 'Obsidian', 'Ocean', 'Onyx', 'Opal', 'Orchid', 'Osprey', 'Pacific',
  'Palm', 'Peak', 'Pearl', 'Pebble', 'Pegasus', 'Petal', 'Pine', 'Pinnacle', 'Polaris', 'Prism',
  'Pulse', 'Quartz', 'Quest', 'Quill', 'Radiance', 'Rain', 'Raven', 'Reef', 'Reed', 'Ridge',
  'Ripple', 'River', 'Robin', 'Rowan', 'Ruby', 'Sable', 'Saffron', 'Sage', 'Sapphire', 'Scarlet',
  'Sequoia', 'Shadow', 'Shale', 'Shimmer', 'Sienna', 'Silver', 'Sky', 'Slate', 'Snow', 'Solstice',
  'Spark', 'Spectrum', 'Spire', 'Spruce', 'Starlight', 'Sterling', 'Stone', 'Storm', 'Stream', 'Summit',
  'Sunbeam', 'Sundance', 'Surge', 'Sylvan', 'Tango', 'Teal', 'Tempest', 'Terra', 'Thistle', 'Thunder'
];

const FRIENDLY_SERVER_NAMES: Record<string, string> = {
  vixsrc: 'Maya',
  'mw-vixsrc': 'Celia',
  vidrock: 'Vala',
  'vidrock-astra': 'Vala Astra',
  'vidrock-astra-1080p': 'Vala 1080p',
  'vidrock-astra-4k': 'Vala 4K',
  twoembed: 'Echo',
  vidprime: 'Nova',
  vidlink: 'Atlas',
  vidzee: 'Aura',
  'vidzee-v6english': 'Aura Direct',
  vidstuck: 'VidStuck (Main 4K)',
  'vidstuck-orion': 'VidStuck Orion 4K',
  'vidstuck-daedalus': 'VidStuck Daedalus',
  'vidstuck-atlas': 'VidStuck Atlas',
  'vidstuck-milkyway': 'VidStuck Milky Way 4K',
  'vidstuck-andromeda': 'VidStuck Andromeda',
  'vidstuck-ursa': 'VidStuck Ursa',
  'vidstuck-aquarius': 'VidStuck Aquarius',
  zxcstream: 'ZXCStream (VidStuck)',
  'zxcstream-orion': 'ZXCStream Orion (VidStuck.cc)',
  'plus-zxc-vidstuckcc-orion': 'ZXCStream Orion (VidStuck.cc)',
  'zxcstream-atlas': 'ZXCStream Atlas',
  'zxcstream-daedalus': 'ZXCStream Daedalus',
  'zxcstream-icarus': 'ZXCStream Icarus (VidStuck.cc)',
  'zxcstream-berkas': 'ZXCStream Berkas (VidStuck.cc)',
  'zxcstream-athena': 'ZXCStream Athena (VidStuck.cc)',
  'vedge-direct': 'Vedge Direct (4K/HD)',
  'vedge-4k': 'Vedge 4K Ultra',
  'vedge-1080p': 'Vedge 1080p HD',
  'vedge-720p': 'Vedge 720p Fast',
  'cursed-edge': 'CursedEdge Multi',
  'streamflux-direct': 'StreamFlux Direct',
  'streamflux-1080p': 'StreamFlux 1080p',
  'streamflux-720p': 'StreamFlux 720p',
  'novacore-master': 'NovaCore Direct',
  'novacore-1080p': 'NovaCore 1080p',
  'novacore-720p': 'NovaCore 720p',
  'cinesrc-nebula': 'CineSrc Nebula',
  'cinesrc-thunder': 'CineSrc Thunder',
  'cinesrc-erebus': 'CineSrc Erebus',
  'cinesrc-ember': 'CineSrc Ember',
  'cinesrc-comet': 'CineSrc Comet',
  'cinesrc-nova': 'CineSrc Nova',
  'cinesrc-vortex': 'CineSrc Vortex',
  'cinesrc-zenith': 'CineSrc Zenith',
  'vn-flixhq': 'Lyra',
  'vn-flixhq-4k': 'Lyra 4K',
  'vn-flixhq-1080p': 'Lyra 1080p',
  'vn-flixhq-720p': 'Lyra 720p',
  'vn-flixhq-480p': 'Lyra Fast',
  'vn-primesrc': 'Orion',
  'vn-primesrc-4k': 'Orion 4K',
  'vn-primesrc-1080p': 'Orion 1080p',
  'vn-primesrc-720p': 'Orion 720p',
  cinesrc: 'Aether',
  'cinesrc-light': 'Aether Light',
  'cinesrc-light-4k': 'Aether 4K',
  'cinesrc-light-1080p': 'Aether 1080p',
  'cinesrc-fast': 'Aether Fast',
  'cinesrc-ultra': 'Aether Ultra',
  'cinesrc-core': 'Aether Core',
  vidcore: 'VidCore',
  'vn-vidlink': 'Solara',
  'vn-yflix': 'Zenith',
  'vn-rogflix': 'Vega',
  'vn-vidzee': 'Selene',
  'vidsrc-scraper': 'VidSrc Scraper',
  'vidsrc-ts': 'VidSrc',
  xpass: 'Aeris',
  vidsrc: 'Cora',
  autoembed: 'Iris',
  'mw-vidrock-nova': 'Kaya',
  'mw-vidrock-atlas': 'Mira',
  'mw-vidrock-astra': 'Rhea',
  'mw-vidprime-titan': 'Sena',
  'mw-vidprime-helix': 'Talia',
  'vn-ophim': 'Vesper',
  'vn-allmovies': 'Zara',
  'vn-zeta': 'Astrid',
  'vn-hollymoviehd': 'Calypso',
  'mw-vidzee-english': 'Dione',
  'mw-vidlink': 'Electra',
  'mw-vidlink-hevc': 'Freya',
  'pstream-streambox': 'StreamBox',
  'pstream-rgshows': 'RGShows',
  'vg-flixhq': 'FlixGather',
  ...Object.fromEntries(BEAUTIFUL_SERVER_NAMES.map((name, i) => [`srv-${i + 30}`, name.charAt(0).toUpperCase() + name.slice(1)])),
};

const assignedNamesMap = new Map<string, string>();
const usedNamesSet = new Set<string>();

for (const [id, name] of Object.entries(FRIENDLY_SERVER_NAMES)) {
  assignedNamesMap.set(id, name);
  usedNamesSet.add(name);
}

function formatNormalSourceName(stream?: ResolvedMovieStream | null): string {
  if (!stream) return 'Source';
  const raw = (stream.providerName || '').trim();
  if (raw) {
    const cleaned = raw
      .replace(/\s*\(MovieWeb\)/gi, '')
      .replace(/\s*\(4K\/HD\)/gi, '')
      .replace(/\s*\((?:2160p|1080p|720p|480p)\)/gi, '')
      .replace(/^Source\s*29\b/i, 'VidSrc')
      .trim();
    if (cleaned) return cleaned;
  }
  return getPrettyServerName(stream.provider);
}

function getPrettyServerName(id: string): string {
  if (assignedNamesMap.has(id)) return assignedNamesMap.get(id)!;
  if (FRIENDLY_SERVER_NAMES[id] && !usedNamesSet.has(FRIENDLY_SERVER_NAMES[id])) {
    const name = FRIENDLY_SERVER_NAMES[id];
    assignedNamesMap.set(id, name);
    usedNamesSet.add(name);
    return name;
  }
  for (const candidate of BEAUTIFUL_SERVER_NAMES) {
    const formatted = candidate.charAt(0).toUpperCase() + candidate.slice(1);
    if (!usedNamesSet.has(formatted)) {
      usedNamesSet.add(formatted);
      assignedNamesMap.set(id, formatted);
      return formatted;
    }
  }
  const base = BEAUTIFUL_SERVER_NAMES[assignedNamesMap.size % BEAUTIFUL_SERVER_NAMES.length];
  const fallback = `${base.charAt(0).toUpperCase() + base.slice(1)} #${Math.floor(assignedNamesMap.size / BEAUTIFUL_SERVER_NAMES.length) + 1}`;
  assignedNamesMap.set(id, fallback);
  return fallback;
}

const DEFAULT_PRESET_SERVERS: Array<{ id: string; name: string }> = [
  { id: 'zxcstream-orion', name: 'ZXCStream Orion (VidStuck.cc)' },
  { id: 'zxcstream-atlas', name: 'ZXCStream Atlas (VidStuck.cc)' },
  { id: 'vr50-titan', name: 'VidRock Titan 4K' },
  { id: 'vr50-astra', name: 'VidRock Astra Ultra' },
  { id: 'vz50-v6-en', name: 'VidZee V6 English' },
  { id: 'ew59-cinesrc-nebula', name: 'CineSrc Nebula 4K' },
  { id: 'ew59-cinesrc-thunder', name: 'CineSrc Thunder' },
  { id: 'vedge-4k', name: 'Vedge 4K' },
  { id: 'vn-flixhq', name: 'FlixHQ Direct' },
  { id: 'vn-primesrc', name: 'PrimeSRC Direct' },
  { id: 'videasy-neon', name: 'Videasy Neon' },
  { id: 'ew59-vixsrc-1', name: 'VixSrc Node 1' },
  { id: 'ew59-2embed-cc', name: '2Embed.cc' },
  { id: 'ew59-vidprime-atlas', name: 'VidPrime Atlas 4K' },
];

const _REMOVED_DEFAULT_PRESET_SERVERS: Array<{ id: string; name: string }> = [
  { id: 'vidstuck', name: 'VidStuck (Main 4K/1080p)' },
  { id: 'vidstuck-orion', name: 'VidStuck Orion (4K/1080p)' },
  { id: 'vidstuck-daedalus', name: 'VidStuck Daedalus' },
  { id: 'vidstuck-atlas', name: 'VidStuck Atlas' },
  { id: 'vidstuck-milkyway', name: 'VidStuck Milky Way 4K' },
  { id: 'vidstuck-andromeda', name: 'VidStuck Andromeda' },
  { id: 'vidstuck-ursa', name: 'VidStuck Ursa' },
  { id: 'zxcstream', name: 'ZXCStream (VidStuck 4K)' },
  { id: 'zxcstream-orion', name: 'ZXCStream Orion (VidStuck.cc)' },
  { id: 'zxcstream-atlas', name: 'ZXCStream Atlas' },
  { id: 'zxcstream-daedalus', name: 'ZXCStream Daedalus' },
  { id: 'vedge-direct', name: 'Vedge Direct (4K/HD)' },
  { id: 'vedge-4k', name: 'Vedge Ultra 4K' },
  { id: 'vedge-1080p', name: 'Vedge 1080p Full HD' },
  { id: 'streamflux-direct', name: 'StreamFlux Direct (4K/HD)' },
  { id: 'novacore-master', name: 'NovaCore Direct' },
  { id: 'cinesrc', name: 'Aether (CineSrc 4K/HD)' },
  { id: 'cinesrc-nebula', name: 'CineSrc Nebula' },
  { id: 'cinesrc-thunder', name: 'CineSrc Thunder' },
  { id: 'cinesrc-erebus', name: 'CineSrc Erebus' },
  { id: 'cinesrc-ember', name: 'CineSrc Ember' },
  { id: 'cinesrc-comet', name: 'CineSrc Comet' },
  { id: 'cinesrc-light', name: 'Aether Light (CineSrc Light)' },
  { id: 'cinesrc-light-4k', name: 'Aether 4K (CineSrc 4K)' },
  { id: 'cinesrc-light-1080p', name: 'Aether 1080p (CineSrc 1080p)' },
  { id: 'cinesrc-fast', name: 'Aether Fast (CineSrc Fast)' },
  { id: 'cinesrc-ultra', name: 'Aether Ultra (CineSrc Ultra 4K)' },
  { id: 'cinesrc-core', name: 'Aether Core (CineSrc Core)' },
  { id: 'vn-flixhq', name: 'Lyra (FlixHQ 4K/HD)' },
  { id: 'vn-flixhq-4k', name: 'Lyra 4K (FlixHQ 4K)' },
  { id: 'vn-flixhq-1080p', name: 'Lyra 1080p (FlixHQ 1080p)' },
  { id: 'vn-flixhq-720p', name: 'Lyra 720p (FlixHQ 720p)' },
  { id: 'vn-flixhq-480p', name: 'Lyra Fast (FlixHQ Fast)' },
  { id: 'vn-primesrc', name: 'Orion (PrimeSrc Multi)' },
  { id: 'vn-primesrc-4k', name: 'Orion 4K (PrimeSrc 4K)' },
  { id: 'vn-primesrc-1080p', name: 'Orion 1080p (PrimeSrc 1080p)' },
  { id: 'vn-primesrc-720p', name: 'Orion 720p (PrimeSrc 720p)' },
  { id: 'vidcore', name: 'VidCore Direct' },
  { id: 'vidrock', name: 'Vala (VidRock Multi)' },
  { id: 'vidrock-astra', name: 'Vala Astra (VidRock Astra)' },
  { id: 'vidrock-astra-1080p', name: 'Vala 1080p (VidRock 1080p)' },
  { id: 'vidzee', name: 'Aura (VidZee English)' },
  { id: 'vidzee-v6english', name: 'Aura Direct (VidZee Direct)' },
  { id: 'vn-vidlink', name: 'Solara (FlixHQ Solara)' },
  { id: 'vn-yflix', name: 'Zenith (FlixHQ Zenith)' },
  { id: 'vn-rogflix', name: 'Vega (FlixHQ Vega)' },
  { id: 'vn-vidzee', name: 'Selene (FlixHQ Selene)' },
  { id: 'vn-ophim', name: 'Vesper (FlixHQ Vesper)' },
  { id: 'vn-allmovies', name: 'Zara (FlixHQ Zara)' },
  { id: 'vn-zeta', name: 'Astrid (FlixHQ Astrid)' },
  { id: 'vn-hollymoviehd', name: 'Calypso (FlixHQ Calypso)' },
  { id: 'twoembed', name: 'Echo (2Embed Multi)' },
  { id: 'xpass', name: 'Aeris (XPass English)' },
  { id: 'pstream-streambox', name: 'StreamBox (P-Stream)' },
  { id: 'pstream-rgshows', name: 'RGShows (P-Stream)' },
  { id: 'vg-flixhq', name: 'FlixGather (VideoGatherer)' },
  { id: 'vixsrc', name: 'Maya (VixSrc)' },
  { id: 'vidprime', name: 'Nova (VidPrime)' },
  { id: 'vidlink', name: 'Atlas (VidLink)' },
  { id: 'vidsrc-scraper', name: 'VidSrc Scraper' },
  { id: 'vidsrc-ts', name: 'VidSrc TS' },
  { id: 'mwsrc-ridomovies', name: 'RidoMovies' },
  { id: 'mwsrc-fsharetv', name: 'FShareTV' },
  { id: 'mzsrc-cloudnestra', name: 'CloudNestra' },
  { id: 'mzsrc-rgshows', name: 'RGShows' },
  { id: 'mzsrc-vidnest', name: 'VidNest' },
];

interface ParsedCue {
  start: number;
  end: number;
  text: string;
}

function streamMatchesProvider(stream: ResolvedMovieStream, providerId: string): boolean {
  if (!stream || !providerId) return false;
  const pid = providerId.toLowerCase();
  const sp = String(stream.provider || '').toLowerCase();
  return sp === pid || sp.startsWith(`${pid}-`);
}

function getStreamResolutionBadge(quality?: string, providerId?: string, providerName?: string): string {
  const combined = `${quality || ''} ${providerId || ''} ${providerName || ''}`.toLowerCase();
  if (/(?:^|[^0-9])(2160p?|4k)(?:[^0-9a-z]|$)/i.test(combined)) return '4K';
  if (/(?:^|[^0-9])1440p?(?:[^0-9a-z]|$)/i.test(combined)) return '1440p';
  if (/(?:^|[^0-9])1080p?(?:[^0-9a-z]|$)/i.test(combined)) return '1080p';
  if (/(?:^|[^0-9])720p?(?:[^0-9a-z]|$)/i.test(combined)) return '720p';
  if (/(?:^|[^0-9])480p?(?:[^0-9a-z]|$)/i.test(combined)) return '480p';
  if (/(?:^|[^0-9])360p?(?:[^0-9a-z]|$)/i.test(combined)) return '360p';
  if (quality && quality.trim() && !/^auto$/i.test(quality.trim())) return quality.trim();
  return '';
}

function getStreamResolutionHeight(stream?: ResolvedMovieStream | null): number | null {
  if (!stream) return null;
  const badge = getStreamResolutionBadge(stream.quality, stream.provider, stream.providerName);
  if (badge === '4K') return 2160;
  const m = badge.match(/(\d{3,4})p/i);
  if (m) return Number.parseInt(m[1], 10);
  return null;
}

function streamMatchesSameServer(a?: ResolvedMovieStream | null, b?: ResolvedMovieStream | null): boolean {
  if (!a || !b) return false;
  const srcA = String(a.sourceProvider || a.provider || '').toLowerCase().replace(/-(4k|2160p|1080p|720p|480p)$/i, '');
  const srcB = String(b.sourceProvider || b.provider || '').toLowerCase().replace(/-(4k|2160p|1080p|720p|480p)$/i, '');
  return Boolean(srcA && srcB && srcA === srcB);
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Minimal, calm wording for the loading state
function friendlyLoadingCopy(phase: 'pstream' | 'fallback' | 'player', elapsedSec: number): { headline: string; sub: string } {
  if (phase === 'player') {
    return { headline: 'Loading…', sub: 'Starting playback' };
  }
  if (elapsedSec < 8) {
    return { headline: 'Loading…', sub: '' };
  }
  if (elapsedSec < 20) {
    return { headline: 'Almost ready…', sub: 'Connecting to stream' };
  }
  return { headline: 'Still loading…', sub: 'This one is taking a moment' };
}

const CLIENT_SUB_SPAM_RE =
  /(?:opensubtitles\.org|opensubtitles\.com|subscene\.com|yts\.mx|yify|addic7ed\.com|podnapisi\.net|subdl\.com|advertise your product|support us and become vip|become a vip member|please rate this subtitle|synced?\s*(?:&|and)?\s*corrected by|resynch?(?:ed)? by|subtitles? by|captions? by|encoded by|downloaded from|www\.[a-z0-9-]+\.[a-z]{2,})/i;

function decodeCaptionEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    });
}

function replaceMusicHashtagsWithNote(line: string): string {
  let out = line;
  // Wrapped lyrics like "#La la la#" or "## Hey ##"
  out = out.replace(/^(\s*(?:[-–—]\s*)?)#{1,3}\s*([^#\n]*[A-Za-z][^#\n]*?)\s*#{1,3}\s*$/, '$1♪ $2 ♪');
  // Standalone line of hashtags like "#" / "##" / "# #"
  if (/^\s*(?:#{1,3}\s*)+$/.test(out)) {
    return out.replace(/#{1,3}/g, '♪').replace(/\s+/g, ' ').trim();
  }
  // Leading music cue hash(es): "# Song", "- # Song", "##Song"
  out = out.replace(/^(\s*(?:[-–—]\s*)?)#{2,3}(?=[^\s#])/g, '$1♪ ');
  out = out.replace(/^(\s*(?:[-–—]\s*)?)#{1,3}(?=\s|$)/g, '$1♪');
  // Inline standalone hash(es) between spaces: "oh yeah # oh yeah"
  out = out.replace(/(?<=\s)#{1,3}(?=\s)/g, '♪');
  // Trailing music cue hash(es): "all night #", "oh yeah...##"
  out = out.replace(/(?<=\s|[,.!?;:…"”’')\]])#{1,3}(?=\s*$)/g, '♪');
  // Neat spacing after punctuation before a trailing note
  out = out.replace(/([,.!?;:…"”’')\]])♪/g, '$1 ♪');
  return out;
}

function cleanCaptionText(raw: string): string {
  return decodeCaptionEntities(
    raw
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\N/gi, '\n')
      .replace(/\\n/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  )
    .split('\n')
    .map((l) => replaceMusicHashtagsWithNote(l.replace(/\s+/g, ' ').trim()))
    .filter(Boolean)
    .join('\n')
    .trim();
}

function parseVttCues(vttText: string): ParsedCue[] {
  const clean = vttText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = clean.split('\n');
  const cues: ParsedCue[] = [];

  // Accept both WebVTT/SRT timestamps with hours (00:00:01.250) and
  // timestamps without hours (00:01.250). Cue settings after the end time
  // are allowed, e.g. "align:start position:50%".
  const timeRegex = /^(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{1,3})\s*-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{1,3})(?:\s+.*)?$/;

  const parsePart = (hrs: string | undefined, mins: string, secs: string, ms: string) => {
    const h = hrs ? parseInt(hrs, 10) : 0;
    const min = parseInt(mins, 10);
    const sec = parseInt(secs, 10);
    const milli = parseInt(ms.padEnd(3, '0'), 10);
    return h * 3600 + min * 60 + sec + milli / 1000;
  };

  let pending: { start: number; end: number; lines: string[] } | null = null;

  const commitCue = () => {
    if (!pending) return;
    const text = cleanCaptionText(pending.lines.join('\n'));
    if (text && pending.end > pending.start) {
      const flat = text.replace(/\s+/g, ' ');
      if (!(flat.length <= 160 && CLIENT_SUB_SPAM_RE.test(flat))) {
        cues.push({ start: pending.start, end: pending.end, text });
      }
    }
    pending = null;
  };

  // Parse line-by-line instead of splitting only on blank blocks. Some
  // subtitle providers omit cue-separating blank lines; treating the whole
  // remainder as one cue makes the first subtitle stay on screen forever.
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex].trim();
    const match = line.match(timeRegex);

    if (match) {
      commitCue();
      const start = parsePart(match[1], match[2], match[3], match[4]);
      const end = parsePart(match[5], match[6], match[7], match[8]);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        pending = { start, end, lines: [] };
      }
      continue;
    }

    if (!line) {
      commitCue();
      continue;
    }

    // Headers, NOTE blocks and styling metadata are not subtitle dialogue.
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)\b/i.test(line)) {
      commitCue();
      continue;
    }

    // Cue identifiers can appear between a cue's text and the next
    // timestamp when a provider omits blank separators. Detect them by
    // looking ahead, so they never get appended to the previous dialogue.
    let nextNonEmptyIndex = lineIndex + 1;
    while (nextNonEmptyIndex < lines.length && !lines[nextNonEmptyIndex].trim()) {
      nextNonEmptyIndex++;
    }
    if (/^\d+$/.test(line) && nextNonEmptyIndex < lines.length && timeRegex.test(lines[nextNonEmptyIndex].trim())) {
      commitCue();
      continue;
    }

    if (pending) pending.lines.push(line);
  }
  commitCue();

  cues.sort((a, b) => a.start - b.start || a.end - b.end);

  // 1. Cap bogus ultra-long durations, collapse overlapping/near-touching exact
  //    duplicates, trim stale ends when a newer non-simultaneous cue arrives,
  //    and strip rolling carried-over lines/word prefixes.
  const cleaned: ParsedCue[] = [];
  for (const raw of cues) {
    const flatText = raw.text.replace(/\s+/g, ' ').trim();
    if (!flatText) continue;

    // Clean any repeated line or duplicate/rolling phrase inside a single cue
    const intraCleaned = stripIntraCueDuplicatePhrase(raw.text);
    const intraLines = deduplicateLiveCueLines(intraCleaned.split('\n'));
    const dedupedText = intraLines.join('\n').trim();
    if (!dedupedText) continue;

    const flatLen = dedupedText.replace(/\s+/g, ' ').length;
    const maxSaneDur = Math.max(5, Math.min(12, flatLen * 0.14 + 2.5));
    const cue: ParsedCue = {
      start: raw.start,
      end: raw.end - raw.start > maxSaneDur && flatLen < 120 ? raw.start + maxSaneDur : raw.end,
      text: dedupedText,
    };

    const previous = cleaned[cleaned.length - 1];
    if (previous) {
      const prevNorm = normalizeCueCompare(previous.text);
      const currNorm = normalizeCueCompare(cue.text);

      // Collapse exact duplicates whose time ranges overlap or sit nearly back-to-back
      if (prevNorm && prevNorm === currNorm && cue.start <= previous.end + 0.35) {
        previous.end = Math.max(previous.end, cue.end);
        continue;
      }

      // Drop partial echo cue when its text is already contained inside the previous cue
      if (
        prevNorm &&
        currNorm &&
        currNorm.length >= 8 &&
        cue.start <= previous.end + 0.5 &&
        prevNorm.includes(currNorm)
      ) {
        previous.end = Math.max(previous.end, cue.end);
        continue;
      }

      // If a simultaneous/near-simultaneous cue expands the previous cue, upgrade in place
      if (
        prevNorm &&
        currNorm &&
        prevNorm.length >= 8 &&
        cue.start - previous.start <= 0.15 &&
        currNorm.includes(prevNorm)
      ) {
        previous.text = cue.text;
        previous.end = Math.max(previous.end, cue.end);
        continue;
      }

      // Trim the previous cue's end when a genuinely new cue starts (>0.15s later)
      // so old words never linger behind or reappear after the newer cue finishes.
      if (cue.start - previous.start > 0.15 && previous.end > cue.start) {
        previous.end = cue.start;
      }

      // Strip rolling carried-over lines/word prefixes from consecutive cues
      if (cue.start - previous.start <= 6 && cue.start <= previous.end + 0.5) {
        const stripped = stripRollingOverlapFromNextCue(previous.text, cue.text);
        if (stripped) cue.text = stripIntraCueDuplicatePhrase(stripped);
        else continue;
      }
    }

    if (cue.end > cue.start + 0.04) {
      cleaned.push(cue);
    }
  }

  // 2. Split overly long single cues (>84 chars or >2 lines) proportionally into
  //    crisp sequential 1-2 line segments so long dialogue tracks speech instead
  //    of holding or repeating the same huge block of words on screen.
  const out: ParsedCue[] = [];
  for (const cue of cleaned) {
    const segments = splitLongCueText(cue.text);
    if (segments.length <= 1) {
      out.push(cue);
      continue;
    }
    const totalDur = cue.end - cue.start;
    const weights = segments.map((s) => Math.max(1, s.replace(/\s+/g, '').length));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let cursor = cue.start;
    for (let i = 0; i < segments.length; i++) {
      const segDur = i === segments.length - 1 ? cue.end - cursor : (totalDur * weights[i]) / totalWeight;
      const segEnd = i === segments.length - 1 ? cue.end : Math.min(cue.end, cursor + Math.max(0.25, segDur));
      if (segEnd > cursor + 0.04) {
        out.push({ start: cursor, end: segEnd, text: segments[i] });
      }
      cursor = segEnd;
    }
  }

  return out;
}

function isFlixHqStreamSynced(cap: MovieCaption): boolean {
  return (
    cap.source === 'vn-flixhq' ||
    /flixhq\s*stream\s*synced/i.test(cap.release || '')
  );
}

function isStreamSyncedCaption(cap: MovieCaption): boolean {
  return (
    cap.source === 'hls' ||
    cap.source === 'wyzie' ||
    isFlixHqStreamSynced(cap) ||
    /stream\s*synced|web-dl\s*synced/i.test(cap.release || '') ||
    /^vn-/i.test(cap.source || '')
  );
}

function sortCaptionsStreamSyncedFirst(list: MovieCaption[]): MovieCaption[] {
  return [...list].sort((a, b) => {
    const rank = (c: MovieCaption) => {
      const isOpenSub = c.source === 'opensubtitles' || /opensubtitles/i.test(c.label || '') || /opensubtitles/i.test(c.release || '');
      if (isOpenSub && !/forced/i.test(c.label || '')) return 0;
      if (isFlixHqStreamSynced(c) && !/forced/i.test(c.label || '')) return 1;
      if (c.source === 'hls' && !/forced/i.test(c.label || '')) return 2;
      if (isStreamSyncedCaption(c) && !/forced/i.test(c.label || '')) return 3;
      if (isStreamSyncedCaption(c)) return 4;
      if (/^(en|eng|english)$/i.test(c.lang || '') || /\benglish\b/i.test(c.label || '')) return 5;
      return 6;
    };
    return rank(a) - rank(b);
  });
}

function formatHumanCaptionLabel(label: string): string {
  return String(label || 'English')
    .replace(/\s*#\d+\b/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([)])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatHumanCaptionNote(cap: MovieCaption): string {
  const combined = `${cap.label || ''} ${cap.release || ''}`;
  if (/forced|foreign/i.test(combined)) return 'Foreign dialogue only';
  if (/\b(cc|sdh)\b|hearing|sound\s*descriptions/i.test(combined)) return 'Includes sound descriptions';
  if (isStreamSyncedCaption(cap)) return 'Matched to stream';
  if (/web[-._\s]?dl|webrip|web\s+release/i.test(combined)) return 'Web release';
  if (/bluray|blu-ray|disc/i.test(combined)) return 'Disc release';
  return 'Standard captions';
}

function normalizeCueCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripWordPrefixOverlap(prevText: string, nextText: string, minOverlapWords = 3): string {
  const prevWords = prevText.trim().split(/\s+/).filter(Boolean);
  const nextWords = nextText.trim().split(/\s+/).filter(Boolean);
  if (prevWords.length === 0 || nextWords.length <= 1) return nextText;

  const prevNorm = prevWords.map((w) => normalizeCueCompare(w));
  const nextNorm = nextWords.map((w) => normalizeCueCompare(w));
  const maxCheck = Math.min(prevNorm.length, nextNorm.length - 1, 14);

  for (let k = maxCheck; k >= minOverlapWords; k--) {
    let matches = true;
    for (let i = 0; i < k; i++) {
      const pw = prevNorm[prevNorm.length - k + i];
      const nw = nextNorm[i];
      if (!pw || !nw || pw !== nw) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return nextWords.slice(k).join(' ').trim();
    }
  }
  return nextText;
}

function stripRollingOverlapFromNextCue(prevText: string, nextText: string): string {
  const prevLines = prevText.split('\n').map((l) => l.trim()).filter(Boolean);
  const nextLines = nextText.split('\n').map((l) => l.trim()).filter(Boolean);
  if (prevLines.length === 0 || nextLines.length === 0) return nextText;

  const prevNormLines = new Set(prevLines.map(normalizeCueCompare).filter(Boolean));
  let filtered = nextLines;

  // Drop leading lines that duplicate the previous cue when newer lines exist
  if (filtered.length > 1) {
    let drop = 0;
    while (drop < filtered.length - 1) {
      const norm = normalizeCueCompare(filtered[drop]);
      if (norm && prevNormLines.has(norm)) drop++;
      else break;
    }
    if (drop > 0) filtered = filtered.slice(drop);
  }

  // Handle single-line progressive/rolling cues where the end of the previous
  // cue repeats at the start of the next cue (e.g. CEA-608/YT-style captions).
  const prevLast = prevLines[prevLines.length - 1] || '';
  const prevLastNorm = normalizeCueCompare(prevLast);
  const firstNorm = normalizeCueCompare(filtered[0] || '');
  if (prevLastNorm && firstNorm && firstNorm !== prevLastNorm) {
    if (filtered.length === 1 && firstNorm.startsWith(prevLastNorm) && firstNorm.length > prevLastNorm.length + 2) {
      const trimmed = stripWordPrefixOverlap(prevLast, filtered[0], 2);
      if (trimmed && trimmed !== filtered[0]) return trimmed;
    }
    const overlapped = stripWordPrefixOverlap(prevLast, filtered[0], 3);
    if (overlapped && overlapped !== filtered[0]) {
      filtered = [overlapped, ...filtered.slice(1)];
    }
  }

  return filtered.join('\n').trim();
}

function wrapIntoTwoBalancedLines(text: string, maxCharsPerLine = 42): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= maxCharsPerLine) return flat;
  const words = flat.split(' ');
  const mid = Math.ceil(flat.length / 2);
  let bestIdx = -1;
  let bestDist = Infinity;
  let acc = 0;
  for (let i = 0; i < words.length - 1; i++) {
    acc += words[i].length + (i > 0 ? 1 : 0);
    // Prefer splitting after punctuation near the midpoint
    const punctBonus = /[,;:.!?—-]$/.test(words[i]) ? 8 : 0;
    const dist = Math.abs(acc - mid) - punctBonus;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return flat;
  return `${words.slice(0, bestIdx + 1).join(' ')}\n${words.slice(bestIdx + 1).join(' ')}`;
}

function splitLongCueText(rawText: string, maxCharsPerCue = 84): string[] {
  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
  const flat = lines.join(' ').replace(/\s+/g, ' ').trim();
  if (!flat) return [];
  if (flat.length <= maxCharsPerCue && lines.length <= 2) {
    return [lines.join('\n')];
  }

  // Keep distinct multi-speaker dialogue lines together unless overly long
  const hasSpeakerDashes = lines.filter((l) => l.startsWith('-')).length >= 2;
  if (hasSpeakerDashes && flat.length <= 120 && lines.length <= 2) {
    return [lines.join('\n')];
  }

  // Break into natural sentence/clause chunks first, then pack into <=84 char beats
  const clauses = flat.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) || [flat];
  const chunks: string[] = [];
  let current = '';

  const pushWordSplit = (text: string) => {
    const words = text.split(/\s+/).filter(Boolean);
    let buf = '';
    for (const w of words) {
      const candidate = buf ? `${buf} ${w}` : w;
      if (candidate.length > maxCharsPerCue && buf) {
        chunks.push(wrapIntoTwoBalancedLines(buf));
        buf = w;
      } else {
        buf = candidate;
      }
    }
    if (buf) chunks.push(wrapIntoTwoBalancedLines(buf));
  };

  for (const clause of clauses) {
    const candidate = current ? `${current} ${clause}` : clause;
    if (candidate.length <= maxCharsPerCue) {
      current = candidate;
    } else {
      if (current) {
        chunks.push(wrapIntoTwoBalancedLines(current));
        current = '';
      }
      if (clause.length > maxCharsPerCue) {
        pushWordSplit(clause);
      } else {
        current = clause;
      }
    }
  }
  if (current) chunks.push(wrapIntoTwoBalancedLines(current));
  return chunks.length > 0 ? chunks : [wrapIntoTwoBalancedLines(flat)];
}

function getLongCueSegmentAtTime(rawText: string, start: number, end: number, now: number): string {
  const segments = splitLongCueText(rawText);
  if (segments.length <= 1 || !(end > start)) return segments[0] || rawText;
  const totalDur = end - start;
  const weights = segments.map((s) => Math.max(1, s.replace(/\s+/g, '').length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const progress = Math.max(0, Math.min(0.9999, (now - start) / totalDur));
  let acc = 0;
  for (let i = 0; i < segments.length; i++) {
    acc += weights[i] / totalWeight;
    if (progress < acc) return segments[i];
  }
  return segments[segments.length - 1];
}

function stripIntraCueDuplicatePhrase(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return '';

  type Tok = { raw: string; norm: string; lineIdx: number };
  const tokens: Tok[] = [];
  for (let li = 0; li < lines.length; li++) {
    const words = lines[li].split(/\s+/).filter(Boolean);
    for (const w of words) {
      const n = normalizeCueCompare(w);
      if (n) tokens.push({ raw: w, norm: n, lineIdx: li });
    }
  }
  if (tokens.length < 6) return lines.join('\n');

  const rebuild = (kept: Tok[]): string => {
    const outLines: string[] = [];
    let curLine = -1;
    let buf: string[] = [];
    for (const t of kept) {
      if (curLine !== -1 && t.lineIdx !== curLine) {
        if (buf.length > 0) outLines.push(buf.join(' '));
        buf = [];
      }
      curLine = t.lineIdx;
      buf.push(t.raw);
    }
    if (buf.length > 0) outLines.push(buf.join(' '));
    return outLines.join('\n').trim();
  };

  const normsEqual = (aStart: number, bStart: number, len: number): boolean => {
    for (let i = 0; i < len; i++) {
      if (tokens[aStart + i].norm !== tokens[bStart + i].norm) return false;
    }
    return true;
  };

  // 1. Exact back-to-back repeated half (e.g. "we need to go we need to go")
  if (tokens.length % 2 === 0) {
    const half = tokens.length / 2;
    if (half >= 3 && normsEqual(0, half, half)) {
      return rebuild(tokens.slice(0, half));
    }
  }

  // 2. Trailing phrase echoes the start of the SAME cue (min 3 words)
  //    Fixes: "That's what Kyle's little\nbrother is alright. That's what Kyle's little"
  //    ->     "That's what Kyle's little\nbrother is alright."
  const maxPrefixLen = Math.min(Math.floor(tokens.length / 2), 18);
  for (let len = maxPrefixLen; len >= 3; len--) {
    const tailStart = tokens.length - len;
    if (normsEqual(0, tailStart, len)) {
      const charCount = tokens
        .slice(tailStart)
        .map((t) => t.norm)
        .join(' ').length;
      if (charCount >= 8) {
        return rebuild(tokens.slice(0, tailStart));
      }
    }
  }

  // 3. Trailing phrase echoes the start of the preceding sentence inside the same cue
  for (let s = 1; s <= tokens.length - 3; s++) {
    if (!/[.!?]["'”’)\]]*$/.test(tokens[s - 1].raw)) continue;
    let sentStart = 0;
    for (let p = s - 2; p >= 0; p--) {
      if (/[.!?]["'”’)\]]*$/.test(tokens[p].raw)) {
        sentStart = p + 1;
        break;
      }
    }
    const tailLen = tokens.length - s;
    if (tailLen >= 3 && tailLen <= 14 && sentStart + tailLen <= s && normsEqual(sentStart, s, tailLen)) {
      const charCount = tokens
        .slice(s)
        .map((t) => t.norm)
        .join(' ').length;
      if (charCount >= 8) {
        return rebuild(tokens.slice(0, s));
      }
    }
  }

  // 4. Trailing phrase echoes the start of any earlier line in a multi-line cue
  const lineStartIndices: number[] = [0];
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i].lineIdx !== tokens[i - 1].lineIdx) lineStartIndices.push(i);
  }
  if (lineStartIndices.length > 1) {
    for (let len = Math.min(Math.floor(tokens.length / 2), 14); len >= 3; len--) {
      const tailStart = tokens.length - len;
      const charCount = tokens
        .slice(tailStart)
        .map((t) => t.norm)
        .join(' ').length;
      if (charCount < 8) continue;
      for (const startIdx of lineStartIndices) {
        if (startIdx + len <= tailStart && normsEqual(startIdx, tailStart, len)) {
          return rebuild(tokens.slice(0, tailStart));
        }
      }
    }
  }

  // 5. Exact adjacent repeated phrase (3+ words) anywhere inside the cue
  for (let len = Math.min(Math.floor(tokens.length / 2), 10); len >= 3; len--) {
    for (let i = 0; i + len * 2 <= tokens.length; i++) {
      if (normsEqual(i, i + len, len)) {
        const charCount = tokens
          .slice(i, i + len)
          .map((t) => t.norm)
          .join(' ').length;
        if (charCount >= 10) {
          return rebuild([...tokens.slice(0, i + len), ...tokens.slice(i + len * 2)]);
        }
      }
    }
  }

  return lines.join('\n');
}

function deduplicateRepeatedHalfLine(line: string): string {
  return stripIntraCueDuplicatePhrase(line);
}

function dropContainedCueItems<T extends { text: string }>(items: T[]): T[] {
  if (items.length <= 1) return items;
  const norms = items.map((c) => normalizeCueCompare(c.text));
  return items.filter((_item, idx) => {
    const n = norms[idx];
    if (!n) return false;
    return !norms.some((other, otherIdx) => {
      if (otherIdx === idx || !other) return false;
      if (other.length > n.length && other.includes(n) && n.length >= 6) return true;
      if (other.length === n.length && other === n && otherIdx < idx) return true;
      return false;
    });
  });
}

function getActiveCueTextAtTime(cues: ParsedCue[], effectiveTime: number): string | null {
  if (cues.length === 0) return null;
  // Binary search for the rightmost cue with start <= effectiveTime
  let lo = 0;
  let hi = cues.length - 1;
  let idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= effectiveTime) {
      idx = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (idx < 0) return null;

  // Strict [start, end) check prevents back-to-back cues from stacking.
  const active: ParsedCue[] = [];
  for (let i = idx; i >= 0 && effectiveTime - cues[i].start <= 15; i--) {
    if (effectiveTime >= cues[i].start && effectiveTime < cues[i].end) {
      active.unshift(cues[i]);
    }
  }
  if (active.length === 0) return null;

  // Only keep the latest active cue plus any genuine simultaneous cue within 0.15s
  const latestCue = active[active.length - 1];
  const primaryGroup = dropContainedCueItems(
    active.filter((c) => Math.abs(c.start - latestCue.start) <= 0.15)
  );

  const rawLines: string[] = [];
  for (const cue of primaryGroup) {
    const cleaned = stripIntraCueDuplicatePhrase(cue.text);
    for (const rawLine of cleaned.split('\n')) {
      const trimmed = rawLine.trim();
      if (trimmed) rawLines.push(trimmed);
    }
  }
  const deduped = deduplicateLiveCueLines(rawLines);
  return deduped.length > 0 ? stripIntraCueDuplicatePhrase(deduped.slice(-2).join('\n')) : null;
}

function deduplicateLiveCueLines(lines: string[]): string[] {
  const joinedCleaned = stripIntraCueDuplicatePhrase(lines.join('\n'));
  const sourceLines = joinedCleaned ? joinedCleaned.split('\n') : lines;
  const result: string[] = [];
  const seenNorm = new Set<string>();

  for (const raw of sourceLines) {
    const trimmed = deduplicateRepeatedHalfLine(raw.trim());
    if (!trimmed) continue;
    const norm = normalizeCueCompare(trimmed);
    if (!norm) continue;

    // Exact normalized duplicate anywhere in the current cue group
    if (seenNorm.has(norm)) continue;

    // Drop line if already contained inside any earlier longer line in the group
    const containedInEarlier = result.some((prev) => {
      const prevNorm = normalizeCueCompare(prev);
      return prevNorm.length >= norm.length && prevNorm.includes(norm);
    });
    if (containedInEarlier) continue;

    const last = result[result.length - 1];
    if (last) {
      const lastNorm = normalizeCueCompare(last);
      // Drop earlier partial line if the newer rolling line extends it
      if (norm.startsWith(lastNorm) && norm.length > lastNorm.length) {
        seenNorm.delete(lastNorm);
        seenNorm.add(norm);
        result[result.length - 1] = trimmed;
        continue;
      }
      // Trim rolling word overlap (min 3 words) so the start of the new line
      // does not repeat the end of the previous line.
      const withoutOverlap = stripWordPrefixOverlap(last, trimmed, 3);
      if (withoutOverlap !== trimmed) {
        const overNorm = normalizeCueCompare(withoutOverlap);
        if (!overNorm || seenNorm.has(overNorm)) continue;
        seenNorm.add(overNorm);
        result.push(withoutOverlap);
        continue;
      }
    }

    seenNorm.add(norm);
    result.push(trimmed);
  }

  return result.slice(-2);
}

function mergeUniqueCaptions(
  existing: MovieCaption[],
  incoming: MovieCaption[],
  replaceHls = false
): MovieCaption[] {
  const base = replaceHls ? existing.filter((c) => c.source !== 'hls') : existing;
  const hlsIncoming = replaceHls ? incoming : [];
  const otherIncoming = replaceHls ? [] : incoming;

  const out: MovieCaption[] = [];
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();

  const pushUnique = (cap: MovieCaption) => {
    if (!cap || !cap.url) return;
    if (seenUrls.has(cap.url)) return;
    seenUrls.add(cap.url);

    let uniqueId = String(cap.id || cap.url);
    if (seenIds.has(uniqueId)) {
      let suffix = 2;
      while (seenIds.has(`${uniqueId}__${suffix}`)) {
        suffix++;
      }
      uniqueId = `${uniqueId}__${suffix}`;
    }
    seenIds.add(uniqueId);
    out.push(uniqueId === cap.id ? cap : { ...cap, id: uniqueId });
  };

  if (replaceHls) {
    for (const c of hlsIncoming) pushUnique(c);
    for (const c of base) pushUnique(c);
  } else {
    for (const c of base) pushUnique(c);
    for (const c of otherIncoming) pushUnique(c);
  }

  return out;
}

export const CustomMoviePlayer: React.FC<CustomMoviePlayerProps> = ({
  media,
  isTV,
  providerHint,
  season = 1,
  episode = 1,
  totalSeasons = 1,
  episodeCount = 1,
  seasons,
  skipPreroll = false,
  prerollsEnabled = true,
  initialResumeTime,
  onClose,
  onNextEpisode,
  onPrevEpisode,
  onSelectSeasonEpisode,
  onPlayMedia,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsAdapterRef = useRef<HlsJsAdapter | null>(null);
  const hlsRef = useRef<VideojsHlsHandle | null>(null);
  const activePlaybackUrlRef = useRef<string | null>(null);
  const activeEpisodeKey = `${media.id}:${isTV ? `s${season}e${episode}` : 'movie'}`;
  const playingEpisodeKeyRef = useRef<string>('');

  // ---------- Preroll State & Engine ----------
  const [enrichedMedia, setEnrichedMedia] = useState<WatchmodeMedia>(media);
  useEffect(() => {
    setEnrichedMedia(media);
    let cancelled = false;
    const mType: 'movie' | 'tv' = isTV ? 'tv' : 'movie';
    const fetcher = isTV ? watchmodeService.getTVDetails(media.id) : watchmodeService.getMovieDetails(media.id);
    fetcher.then((details) => {
      if (cancelled) return;
      if (details) {
        setEnrichedMedia((prev) => ({
          ...prev,
          ...details,
          poster_path: details.poster_path || prev.poster_path,
          backdrop_path: details.backdrop_path || details.poster_path || prev.backdrop_path,
          provider_artwork_url: null,
          provider_artwork_source: null,
          sources: Array.isArray(details.sources) && details.sources.length > 0 ? details.sources : prev.sources,
        }));
      }
      if (!details?.sources?.length) {
        watchmodeService.getTitleSources(media.id, mType).then((srcs) => {
          if (!cancelled && Array.isArray(srcs) && srcs.length > 0) {
            setEnrichedMedia((prev) => ({ ...prev, sources: srcs }));
          }
        }).catch(() => {});
      }
    }).catch(() => {
      if (cancelled) return;
      watchmodeService.getTitleSources(media.id, mType).then((srcs) => {
        if (!cancelled && Array.isArray(srcs) && srcs.length > 0) {
          setEnrichedMedia((prev) => ({ ...prev, sources: srcs }));
        }
      }).catch(() => {});
    });
    return () => { cancelled = true; };
  }, [media.id, isTV]);

  const effectiveSkipPreroll = skipPreroll || !prerollsEnabled;

  const activePreroll: PrerollConfig | null = useMemo<PrerollConfig | null>(() => {
    return detectPreroll(enrichedMedia, providerHint);
  }, [enrichedMedia, providerHint]);
  const activePrerollRef = useRef<PrerollConfig | null>(activePreroll);
  activePrerollRef.current = activePreroll;

  const prerollVideoRef = useRef<HTMLVideoElement | null>(null);
  const [isPrerollActive, setIsPrerollActive] = useState(false);
  const isPrerollActiveRef = useRef(false);
  const hasPlayedPrerollRef = useRef<Record<string, boolean>>({});
  const streamsEpisodeKeyRef = useRef<string>('');
  const [isPrerollPlaying, setIsPrerollPlaying] = useState(true);
  const [isPrerollAutoMuted, setIsPrerollAutoMuted] = useState(false);
  const hasUserPausedPrerollRef = useRef(false);
  const hasUserPausedRef = useRef(false);
  const [skipSegments, setSkipSegments] = useState<MediaSkipSegments>({
    intro: null,
    recap: null,
    preview: null,
    credits: null,
    postCredits: null,
  });
  const [dismissedCreditsAutoplayKey, setDismissedCreditsAutoplayKey] = useState<string | null>(null);
  const [creditsCountdown, setCreditsCountdown] = useState<number | null>(null);
  const creditsAutoTriggeredRef = useRef<string | null>(null);
  const [hasVideoEnded, setHasVideoEnded] = useState(false);
  const [endedCountdown, setEndedCountdown] = useState<number | null>(null);
  const [dismissedEndedOverlayKey, setDismissedEndedOverlayKey] = useState<string | null>(null);
  const [upNextMovie, setUpNextMovie] = useState<WatchmodeMedia | null>(null);
  const endedAutoTriggeredRef = useRef<string | null>(null);

  const stopPrerollPlayback = useCallback(() => {
    isPrerollActiveRef.current = false;
    setIsPrerollActive(false);
    setIsPrerollPlaying(true);
    setIsPrerollAutoMuted(false);
    const pv = prerollVideoRef.current;
    if (pv) {
      try {
        pv.pause();
        pv.removeAttribute('src');
        pv.load();
      } catch {}
    }
  }, []);

  // Reset preroll overlay cleanly when switching episodes/media BEFORE auto-triggering the next one
  useEffect(() => {
    stopPrerollPlayback();
  }, [activeEpisodeKey, stopPrerollPlayback]);

  // Preload active preroll immediately AND launch instantly at t=0ms while the main stream resolves behind it
  useEffect(() => {
    if (!activePreroll) return;
    preloadPreroll(activePreroll);
    if (effectiveSkipPreroll) return;
    if (getTitleReleaseAvailability(media, enrichedMedia.sources).unavailable) return;
    if (isPrerollActiveRef.current) return;
    if (hasPlayedPrerollRef.current[activeEpisodeKey]) return;
    const saved = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
    const savedValid =
      saved && saved.currentTime >= 5 && (!isFinite(saved.duration) || saved.duration <= 0 || saved.currentTime < saved.duration - 15);
    if (savedValid) return;
    if (!initialResumeHandled.current && resumeTargetRef.current && resumeTargetRef.current >= 5) return;
    const v = videoRef.current;
    if (v && hasStartedPlayingRef.current && v.currentTime >= 15) return;
    if (v && isFinite(v.duration) && v.duration > 0) setDuration(v.duration);
    isPrerollActiveRef.current = true;
    hasUserPausedRef.current = false;
    hasUserPausedPrerollRef.current = false;
    try { v?.pause(); } catch {}
    setIsPrerollActive(true);
    setIsPrerollPlaying(true);
  }, [activePreroll, activeEpisodeKey, effectiveSkipPreroll, enrichedMedia.sources, media, isTV, season, episode]);

  const stopCurrentPlayback = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
        hlsRef.current = null;
      } catch {}
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {}
    }
    activePlaybackUrlRef.current = null;
    playingEpisodeKeyRef.current = '';
  }, []);

  // Guarantee that when player unmounts, all video/audio playback stops immediately
  useEffect(() => {
    return () => {
      stopPrerollPlayback();
      stopCurrentPlayback();
    };
  }, [stopCurrentPlayback, stopPrerollPlayback]);

  // Playback state
  const initialRuntimeSec = isTV
    ? 45 * 60
    : (((media as any).runtime || (enrichedMedia as any).runtime || 110) * 60);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialRuntimeSec > 0 ? initialRuntimeSec : 7200);
  const [bufferedTime, setBufferedTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    if (prerollVideoRef.current) {
      prerollVideoRef.current.volume = volume;
      prerollVideoRef.current.muted = isMuted;
    }
  }, [volume, isMuted, isPrerollActive]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const controlsTimeoutRef = useRef<number | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [selectedSleepMin, setSelectedSleepMin] = useState<number | null>(null);

  useEffect(() => {
    if (sleepRemainingSec === null) return;
    if (sleepRemainingSec <= 0) {
      setSleepRemainingSec(null);
      setSelectedSleepMin(null);
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
        setIsPlaying(false);
      }
      return;
    }
    const id = window.setTimeout(() => {
      setSleepRemainingSec((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [sleepRemainingSec]);

  const formatSleepTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  // Stream status & automatic failover
  const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [releaseGate, setReleaseGate] = useState<TitleReleaseAvailability | null>(() => {
    const init = getTitleReleaseAvailability(media, media.sources);
    return init.unavailable ? init : null;
  });

  const finishPreroll = useCallback(() => {
    const wasActive = isPrerollActiveRef.current;
    isPrerollActiveRef.current = false;
    hasUserPausedRef.current = false;
    hasPlayedPrerollRef.current[activeEpisodeKey] = true;
    if (prerollVideoRef.current) {
      try {
        prerollVideoRef.current.pause();
        prerollVideoRef.current.removeAttribute('src');
        prerollVideoRef.current.load();
      } catch {}
    }
    if (!wasActive) {
      setIsPrerollActive(false);
      return;
    }
    setIsPlaying(true);
    setIsPrerollActive(false);
    const v = videoRef.current;
    if (v) {
      v.muted = isMuted;
      v.volume = volume;
      if (v.readyState >= 2) {
        setStatus('playing');
      }
      void v.play().then(() => {
        hasUserPausedRef.current = false;
        setIsPlaying(true);
        setStatus('playing');
      }).catch(() => {
        setIsPlaying(false);
      });
    }
  }, [activeEpisodeKey, isMuted, volume]);

  const togglePrerollPlay = useCallback(() => {
    const pv = prerollVideoRef.current;
    if (!pv) return;
    if (pv.paused) {
      pv.play().catch(() => {});
      setIsPrerollPlaying(true);
      hasUserPausedPrerollRef.current = false;
    } else {
      pv.pause();
      setIsPrerollPlaying(false);
      hasUserPausedPrerollRef.current = true;
    }
  }, []);
  const [statusMessage, setStatusMessage] = useState('Finding the best source for you…');
  const [connectionPhase, setConnectionPhase] = useState<'pstream' | 'fallback' | 'player'>('pstream');
  const [serverAttempts, setServerAttempts] = useState<
    Array<{
      id: string;
      name: string;
      phase: 'pstream' | 'fallback';
      state: 'idle' | 'connecting' | 'checking' | 'connected' | 'unavailable';
    }>
  >(() =>
    DEFAULT_PRESET_SERVERS.map((s, idx) => ({
      id: s.id,
      name: s.name,
      phase: 'pstream',
      state: idx === 0 ? 'connecting' : 'idle',
    }))
  );
  const skipActiveJobRef = useRef<(() => void) | null>(null);

  const [switchingServerLabel, setSwitchingServerLabel] = useState<string | null>(null);
  const currentMediaKey = `${media.id}:${isTV ? `${season}:${episode}` : 'movie'}`;
  const [scanState, setScanState] = useState<{ key: string; mode: 'auto' | 'fallback' }>({
    key: currentMediaKey,
    mode: 'auto',
  });
  const scanMode = scanState.key === currentMediaKey ? scanState.mode : 'auto';
  const scanModeRef = useRef<'auto' | 'fallback'>(scanMode);
  scanModeRef.current = scanMode;
  const setScanMode = (nextMode: 'auto' | 'fallback') =>
    setScanState({ key: currentMediaKey, mode: nextMode });
  const [searchElapsedSec, setSearchElapsedSec] = useState(0);
  const [streams, setStreams] = useState<ResolvedMovieStream[]>([]);
  const [currentStreamIndex, setCurrentStreamIndex] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [manualServerReloadSeq, setManualServerReloadSeq] = useState(0);
  const manualServerReloadSeqRef = useRef(0);
  const handledManualReloadSeqRef = useRef(0);
  const manualSelectedUrlRef = useRef<string | null>(null);
  const connectedProviderIdRef = useRef<string | null>(null);
  const isScanActiveRef = useRef(false);
  const awaitingNextStreamRef = useRef(false);
  const failedStreamUrlsRef = useRef<Set<string>>(new Set());

  // Quality levels
  const [hlsLevels, setHlsLevels] = useState<Array<{ id: number; height: number; bitrate: number }>>([]);
  const [detectedHeight, setDetectedHeight] = useState<number | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<number | null>(null);
  const preferredQualityHeightRef = useRef<number>(720);
  const selectedQualityRef = useRef<number | null>(null);
  selectedQualityRef.current = selectedQuality;

  // Captions & Subtitles
  const [captionsList, setCaptionsList] = useState<MovieCaption[]>([]);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string>('off');
  const [captionCues, setCaptionCues] = useState<ParsedCue[]>([]);
  const [activeCueText, setActiveCueText] = useState<string | null>(null);
  const [captionFontSize, setCaptionFontSize] = useState<'small' | 'medium' | 'large'>('medium');
  const preferredSubtitleLangRef = useRef<string | null>(null);
  const selectedCaptionIdRef = useRef<string>('off');
  selectedCaptionIdRef.current = selectedCaptionId;

  // Automatic acoustic caption alignment (no manual controls; immune to scrubbing)
  const [subtitleOffset, setSubtitleOffset] = useState<number>(0);
  const subtitleOffsetRef = useRef<number>(0);
  subtitleOffsetRef.current = subtitleOffset;
  const syncEngineRef = useRef<SubtitleAudioSyncEngine | null>(null);
  const autoSyncAttemptedKeyRef = useRef<string>('');
  const lastDriftCheckAtRef = useRef<number>(0);
  const failedCaptionIdsRef = useRef<Set<string>>(new Set());

  const activeProviderForSync = streams[currentStreamIndex]?.provider;
  const subtitleSyncStorageKey = useMemo(
    () => buildSubtitleSyncStorageKey(media.id, isTV, season, episode, activeProviderForSync),
    [media.id, isTV, season, episode, activeProviderForSync]
  );

  const selectedCaptionMeta = useMemo(
    () => captionsList.find((c) => c.id === selectedCaptionId) || null,
    [captionsList, selectedCaptionId]
  );
  const isSelectedCaptionStreamSynced = useMemo(
    () => (selectedCaptionMeta ? isStreamSyncedCaption(selectedCaptionMeta) : false),
    [selectedCaptionMeta]
  );

  const applySubtitleOffset = useCallback(
    (nextOffset: number, persist = true) => {
      const clamped = Math.max(-0.3, Math.min(0.3, Math.round(nextOffset * 10) / 10));
      setSubtitleOffset(clamped);
      subtitleOffsetRef.current = clamped;
      syncEngineRef.current?.setCurrentOffset(clamped);
      if (persist) {
        saveSubtitleOffset(subtitleSyncStorageKey, clamped);
      }
    },
    [subtitleSyncStorageKey]
  );

  // Restore saved micro-offset (+/- 0.3s max) when caption track or stream changes
  useEffect(() => {
    if (selectedCaptionId === 'off') {
      return;
    }
    const saved = loadSavedSubtitleOffset(subtitleSyncStorageKey);
    if (saved !== null && Math.abs(saved) >= 0.05 && Math.abs(saved) <= 0.3) {
      setSubtitleOffset(saved);
      subtitleOffsetRef.current = saved;
      syncEngineRef.current?.setCurrentOffset(saved);
    } else {
      setSubtitleOffset(0);
      subtitleOffsetRef.current = 0;
      syncEngineRef.current?.setCurrentOffset(0);
    }
    syncEngineRef.current?.resetHistory();
    lastDriftCheckAtRef.current = 0;
  }, [subtitleSyncStorageKey, selectedCaptionId, isSelectedCaptionStreamSynced]);

  const syncEngineCues = useMemo(() => {
    if (selectedCaptionId === 'off') return [] as ParsedCue[];
    if (selectedCaptionId.startsWith('hls-sub-')) {
      const video = videoRef.current;
      const tracks = video?.textTracks;
      if (tracks && tracks.length > 0) {
        const targetIdx = parseInt(selectedCaptionId.replace('hls-sub-', ''), 10);
        const track = Number.isFinite(targetIdx) && tracks[targetIdx] ? tracks[targetIdx] : tracks[0];
        if (track?.cues && track.cues.length > 0) {
          const extracted: ParsedCue[] = [];
          for (let i = 0; i < track.cues.length; i++) {
            const c = track.cues[i] as VTTCue;
            if (Number.isFinite(c.startTime) && Number.isFinite(c.endTime) && c.text) {
              extracted.push({ start: c.startTime, end: c.endTime, text: cleanCaptionText(c.text) });
            }
          }
          return extracted;
        }
      }
      return [] as ParsedCue[];
    }
    return captionCues;
  }, [selectedCaptionId, captionCues]);

  useEffect(() => {
    if (syncEngineRef.current) {
      syncEngineRef.current.setCues(syncEngineCues);
    }
  }, [syncEngineCues]);

  // Smooth, scrub-immune automatic speech-to-subtitle alignment loop
  useEffect(() => {
    if (isPrerollActive || status !== 'playing' || selectedCaptionId === 'off' || !isPlaying) {
      return;
    }
    if (!syncEngineRef.current) {
      syncEngineRef.current = new SubtitleAudioSyncEngine();
    }
    const engine = syncEngineRef.current;
    engine.setCues(syncEngineCues);
    engine.setCurrentOffset(subtitleOffsetRef.current);

    const attemptKey = `${subtitleSyncStorageKey}:${selectedCaptionId}`;
    const maxSearch = 0.3;
    const minConfidence = isSelectedCaptionStreamSynced ? 0.68 : 0.62;
    const minDelta = 0.1;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.paused || video.ended) return;

      // Completely ignore audio sampling while seeking/scrubbing or during a 2.8s settle cooldown
      if (
        video.seeking ||
        isSeekingMainRef.current ||
        isScrubbingRef.current ||
        Date.now() - lastSeekAtRef.current < 2800
      ) {
        return;
      }

      const stats = engine.sample(video);
      if (stats.mode !== 'speech' || syncEngineCues.length < 3) return;

      const alreadyLocked = autoSyncAttemptedKeyRef.current === attemptKey;
      const now = Date.now();
      if (!alreadyLocked) {
        const res = engine.computeBestOffset({
          force: false,
          maxSearchSec: maxSearch,
          stepSec: 0.1,
          minConfidence,
          minDeltaSec: minDelta,
        });
        if (res && engine.isLocked()) {
          autoSyncAttemptedKeyRef.current = attemptKey;
          lastDriftCheckAtRef.current = now;
          const clampedOffset = Math.max(-0.3, Math.min(0.3, Math.round(res.offset * 10) / 10));
          const delta = clampedOffset - subtitleOffsetRef.current;
          if (Math.abs(delta) >= minDelta) {
            applySubtitleOffset(clampedOffset, true);
          }
        }
      } else if (
        now - lastDriftCheckAtRef.current >= 20_000 &&
        now - lastSeekAtRef.current >= 5_000
      ) {
        lastDriftCheckAtRef.current = now;
        const drift = engine.computeBestOffset({
          force: false,
          maxSearchSec: maxSearch,
          stepSec: 0.1,
          minConfidence: 0.70,
          minDeltaSec: 0.1,
        });
        if (drift && engine.isLocked()) {
          const clampedDrift = Math.max(-0.3, Math.min(0.3, Math.round(drift.offset * 10) / 10));
          const rawDelta = clampedDrift - subtitleOffsetRef.current;
          if (Math.abs(rawDelta) >= 0.1) {
            // Smooth 0.1s micro-step within [-0.3s, +0.3s]
            const step = rawDelta > 0 ? 0.1 : -0.1;
            const gentleNext = Math.max(-0.3, Math.min(0.3, Math.round((subtitleOffsetRef.current + step) * 10) / 10));
            applySubtitleOffset(gentleNext, true);
          }
        }
      }
    }, 180);

    return () => {
      window.clearInterval(timer);
    };
  }, [
    isPrerollActive,
    status,
    selectedCaptionId,
    isPlaying,
    syncEngineCues,
    subtitleSyncStorageKey,
    isSelectedCaptionStreamSynced,
    applySubtitleOffset,
  ]);

  useEffect(() => {
    return () => {
      syncEngineRef.current?.dispose();
      syncEngineRef.current = null;
    };
  }, []);

  // Menus & Dialogs
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showCaptionsMenu, setShowCaptionsMenu] = useState(false);
  const [showServersMenu, setShowServersMenu] = useState(false);
  const [isServerScanDone, setIsServerScanDone] = useState(false);

  // Volume scrubbing & tooltip
  const [isDraggingVolume, setIsDraggingVolume] = useState(false);
  const [isHoveringVolume, setIsHoveringVolume] = useState(false);
  const prevVolumeRef = useRef(1);
  const volumeTrackRef = useRef<HTMLDivElement>(null);

  // Scrubbing & Hover preview (YouTube-style frame thumbnail)
  const [isScrubbing, setIsScrubbing] = useState(false);
  const isScrubbingRef = useRef(false);
  const [hoverPosition, setHoverPosition] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number>(0);
  const [hasPreviewFrame, setHasPreviewFrame] = useState(false);
  const [videojsSource, setVideojsSource] = useState<any>(null);
  const [previewSource, setPreviewSource] = useState<any>(null);
  const [browserOnlyMode, setBrowserOnlyMode] = useState(false);
  const [browserServerIndex, setBrowserServerIndex] = useState(0);
  const [browserEmbedUrl, setBrowserEmbedUrl] = useState<string | null>(null);
  const [browserServerQuery, setBrowserServerQuery] = useState('');
  const [serverFamilyFilter, setServerFamilyFilter] = useState<string>('All');
  const [showLoadingServerPicker, setShowLoadingServerPicker] = useState(false);
  const [browserVisibleLimit, setBrowserVisibleLimit] = useState(80);
  const [failedServerIds, setFailedServerIds] = useState<Set<string>>(() => new Set());
  const browserAutoSkipCountRef = useRef(0);
  const isResolutionSwitchRef = useRef(false);
  useEffect(() => {
    setFailedServerIds(new Set());
    setBrowserVisibleLimit(80);
    setShowLoadingServerPicker(false);
    browserAutoSkipCountRef.current = 0;
  }, [activeEpisodeKey]);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewHlsRef = useRef<VideojsHlsHandle | null>(null);
  const previewTargetTimeRef = useRef<number | null>(null);
  const previewPendingTargetRef = useRef<number | null>(null);
  const previewSeekRetryRef = useRef<number | null>(null);
  const previewSeekingRef = useRef(false);
  const previewSeekWatchdogRef = useRef<number | null>(null);
  const thumbnailCacheRef = useRef<Map<number, { time: number; drawable: ScrubDrawable }>>(new Map());
  const serverScrubIndexRef = useRef<ServerScrubIndex | null>(null);
  const lastHarvestedBucketRef = useRef<number>(-1);
  const scrubMediaKey = useMemo(
    () => makeScrubMediaKey(media.id, isTV, season, episode),
    [media.id, isTV, season, episode]
  );
  const prevThumbnailEpisodeKeyRef = useRef<string>('');
  const hoverPositionRef = useRef<number | null>(null);
  const hoverTimeRef = useRef<number>(0);
  const hoverSeekTimerRef = useRef<number | null>(null);
  const lastPreviewHlsJumpRef = useRef<number>(-999);

  // Continue Watching & playback resilience
  const [resumeToast, setResumeToast] = useState<{ time: number } | null>(null);
  const initialResumeHandled = useRef(false);
  const resumeTargetRef = useRef<number | null>(null);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const prevEpisodeKeyRef = useRef<string>(activeEpisodeKey);
  const latestSnapshotRef = useRef<{
    episodeKey: string;
    currentTime: number;
    duration: number;
    season: number;
    episode: number;
  } | null>(null);
  const hasStartedPlayingRef = useRef(false);
  const lastSavedTime = useRef(0);
  const lastManualSeekRef = useRef<{ time: number; at: number } | null>(null);
  const lastSeekAtRef = useRef<number>(0);
  const isSeekingMainRef = useRef<boolean>(false);
  const lastHlsStartLoadAtRef = useRef<number>(0);
  const lastHlsProgressAtRef = useRef<number>(0);
  const effectiveDurationRef = useRef<number>(0);

  // Fetch real intro / recap / preview / credits / post-credits timestamps per episode/movie (never fake/guessed)
  const skipDurationBucket = duration > 60 && duration !== 7200 ? Math.round(duration / 15) : 0;
  useEffect(() => {
    let cancelled = false;
    const imdbIdHint = enrichedMedia.imdb_id || media.imdb_id || null;
    const tmdbIdHint = enrichedMedia.tmdb_id || media.tmdb_id || media.id || null;
    const durSec = duration > 60 && duration !== 7200 ? duration : undefined;
    fetchSkipSegments(media.id, isTV, season, episode, { imdbIdHint, tmdbIdHint, durationSec: durSec })
      .then((segs) => {
        if (cancelled) return;
        const chapterFallback = extractChapterSkipSegments(videoRef.current);
        const next: MediaSkipSegments = {
          intro: segs.intro ?? chapterFallback.intro,
          recap: segs.recap ?? chapterFallback.recap,
          preview: segs.preview ?? chapterFallback.preview,
          credits: segs.credits ?? chapterFallback.credits,
          postCredits: segs.postCredits ?? chapterFallback.postCredits,
          source: segs.source ?? chapterFallback.source,
          precision: segs.precision ?? null,
        };
        setSkipSegments((prev) => ({
          intro: next.intro ?? prev.intro,
          recap: next.recap ?? prev.recap,
          preview: next.preview ?? prev.preview,
          credits: next.credits ?? prev.credits,
          postCredits: next.postCredits ?? prev.postCredits,
          source: next.source ?? prev.source,
          precision: next.precision ?? prev.precision,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [media.id, media.imdb_id, enrichedMedia.imdb_id, media.tmdb_id, enrichedMedia.tmdb_id, isTV, season, episode, skipDurationBucket]);

  // Fetch a real Up Next movie suggestion so movies can show Up Next when the real end is reached
  useEffect(() => {
    if (isTV) {
      setUpNextMovie(null);
      return;
    }
    let cancelled = false;
    watchmodeService
      .getRecommendations(media.id, 'movie')
      .then((items) => {
        if (cancelled) return;
        const candidate = items.find(
          (item) => String(item.id) !== String(media.id) && (item.backdrop_path || item.poster_path || item.provider_artwork_url)
        );
        setUpNextMovie(candidate || null);
      })
      .catch(() => {
        if (!cancelled) setUpNextMovie(null);
      });
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV]);

  // Reset segments & end overlay strictly when switching episodes/titles (not when duration resolves)
  useEffect(() => {
    setSkipSegments({ intro: null, recap: null, preview: null, credits: null, postCredits: null, source: null });
    setCreditsCountdown(null);
    setDismissedCreditsAutoplayKey(null);
    creditsAutoTriggeredRef.current = null;
    setHasVideoEnded(false);
    setEndedCountdown(null);
    setDismissedEndedOverlayKey(null);
    endedAutoTriggeredRef.current = null;
  }, [media.id, isTV, season, episode]);

  // Re-check embedded stream chapter tracks once main video finishes loading
  useEffect(() => {
    if (isPrerollActive || status !== 'playing') return;
    const ch = extractChapterSkipSegments(videoRef.current);
    if (!ch.intro && !ch.recap && !ch.preview && !ch.credits && !ch.postCredits) return;
    setSkipSegments((prev) => {
      if (
        (prev.intro || !ch.intro) &&
        (prev.recap || !ch.recap) &&
        (prev.preview || !ch.preview) &&
        (prev.credits || !ch.credits) &&
        (prev.postCredits || !ch.postCredits)
      ) {
        return prev;
      }
      return {
        intro: prev.intro ?? ch.intro,
        recap: prev.recap ?? ch.recap,
        preview: prev.preview ?? ch.preview,
        credits: prev.credits ?? ch.credits,
        postCredits: prev.postCredits ?? ch.postCredits,
        source: prev.source ?? ch.source,
      };
    });
  }, [isPrerollActive, status, activeEpisodeKey]);

  const [fetchedSeasons, setFetchedSeasons] = useState<NonNullable<WatchmodeMedia['seasons']>>([]);
  const [activeSeasonEpisodes, setActiveSeasonEpisodes] = useState<WatchmodeEpisode[]>([]);
  const [seasonEpisodes, setSeasonEpisodes] = useState<WatchmodeEpisode[]>([]);
  const [modalSeason, setModalSeason] = useState<number>(season);
  const [loadingSeasonEpisodes, setLoadingSeasonEpisodes] = useState(false);
  const [showEpisodesModal, setShowEpisodesModal] = useState(false);

  // Clear failed-track state when the active episode or stream changes.
  useEffect(() => {
    failedCaptionIdsRef.current.clear();
  }, [activeEpisodeKey, currentStreamIndex]);

  useEffect(() => {
    setModalSeason(season);
  }, [season]);

  useEffect(() => {
    if (!isTV) return;
    if (seasons && seasons.length > 0) {
      setFetchedSeasons(seasons.filter((s) => s.season_number > 0).sort((a, b) => a.season_number - b.season_number));
      return;
    }
    let cancelled = false;
    watchmodeService.getTVDetails(media.id)
      .then((details) => {
        if (!cancelled && details?.seasons) {
          setFetchedSeasons(
            details.seasons.filter((s) => s.season_number > 0 && s.episode_count > 0).sort((a, b) => a.season_number - b.season_number)
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, seasons]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    watchmodeService.getTVSeason(media.id, season)
      .then((res) => {
        if (!cancelled) setActiveSeasonEpisodes(res?.episodes || []);
      })
      .catch(() => {
        if (!cancelled) setActiveSeasonEpisodes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, season]);

  useEffect(() => {
    if (!isTV) return;
    let cancelled = false;
    setLoadingSeasonEpisodes(true);
    watchmodeService.getTVSeason(media.id, modalSeason)
      .then((res) => {
        if (!cancelled) {
          setSeasonEpisodes(res?.episodes || []);
        }
      })
      .catch(() => {
        if (!cancelled) setSeasonEpisodes([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSeasonEpisodes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [media.id, isTV, modalSeason]);

  const resolvedSeasons = (fetchedSeasons.length > 0
    ? fetchedSeasons
    : Array.from({ length: Math.max(1, totalSeasons) }, (_, i) => ({
        id: i + 1,
        name: `Season ${i + 1}`,
        season_number: i + 1,
        episode_count: i + 1 === season ? episodeCount : 1,
        aired_episode_count: i + 1 === season ? episodeCount : 1,
        poster_path: null,
      }))
  );
  const resolvedTotalSeasons =
    resolvedSeasons.length > 0 ? resolvedSeasons[resolvedSeasons.length - 1].season_number : Math.max(1, totalSeasons);
  const airedSeasonEpisodes = activeSeasonEpisodes.filter((e) => e.is_aired !== false);
  const currentSeasonMeta = resolvedSeasons.find((s) => s.season_number === season);
  const resolvedEpisodeCount =
    airedSeasonEpisodes.length > 0
      ? Math.max(...airedSeasonEpisodes.map((e) => e.episode_number), episode)
      : activeSeasonEpisodes.length > 0
        ? Math.max(...activeSeasonEpisodes.map((e) => e.episode_number), episode)
        : Math.max(currentSeasonMeta?.aired_episode_count || currentSeasonMeta?.episode_count || 0, episodeCount || 1, episode);

  const title = media.title || media.name || 'Untitled';
  const currentStream = streams[currentStreamIndex];

  // ---------- Control visibility timer ----------
  const triggerActivity = useCallback(() => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      window.clearTimeout(controlsTimeoutRef.current);
    }
    if (isPlaying && !isDraggingVolume && !isScrubbing) {
      controlsTimeoutRef.current = window.setTimeout(() => {
        setShowControls(false);
        setShowSettingsMenu(false);
        setShowCaptionsMenu(false);
        setShowServersMenu(false);
      }, 2800);
    }
  }, [isPlaying, isDraggingVolume, isScrubbing]);

  useEffect(() => {
    triggerActivity();
    return () => {
      if (controlsTimeoutRef.current) window.clearTimeout(controlsTimeoutRef.current);
    };
  }, [triggerActivity]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) triggerActivity();
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [triggerActivity]);

  // ---------- Keyboard shortcuts ----------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      triggerActivity();

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          if (isPrerollActiveRef.current) {
            togglePrerollPlay();
          } else {
            togglePlay();
          }
          break;
        case 'arrowleft':
        case 'j':
          e.preventDefault();
          skip(-10);
          break;
        case 'arrowright':
        case 'l':
          e.preventDefault();
          skip(10);
          break;
        case 'arrowup':
          e.preventDefault();
          changeVolume(0.1);
          break;
        case 'arrowdown':
          e.preventDefault();
          changeVolume(-0.1);
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'c':
          e.preventDefault();
          toggleCaptionsQuick();
          break;
        case '?':
          e.preventDefault();
          setShowShortcutsModal((prev) => !prev);
          break;
        case '[': {
          e.preventDefault();
          const idx = PLAYBACK_RATES.indexOf(playbackRate);
          const normalIdx = PLAYBACK_RATES.indexOf(1);
          const next = PLAYBACK_RATES[Math.max(0, (idx === -1 ? normalIdx : idx) - 1)];
          setPlaybackRate(next);
          if (videoRef.current) videoRef.current.playbackRate = next;
          break;
        }
        case ']': {
          e.preventDefault();
          const idx = PLAYBACK_RATES.indexOf(playbackRate);
          const normalIdx = PLAYBACK_RATES.indexOf(1);
          const next =
            PLAYBACK_RATES[Math.min(PLAYBACK_RATES.length - 1, (idx === -1 ? normalIdx : idx) + 1)];
          setPlaybackRate(next);
          if (videoRef.current) videoRef.current.playbackRate = next;
          break;
        }
        case '0':
        case '1':
        case '2':
        case '3':
        case '4':
        case '5':
        case '6':
        case '7':
        case '8':
        case '9': {
          const v = videoRef.current;
          if (v && Number.isFinite(v.duration) && v.duration > 0) {
            e.preventDefault();
            const target = Math.max(0, Math.min(v.duration - 0.15, (Number(e.key) / 10) * v.duration));
            const now = Date.now();
            initialResumeHandled.current = true;
            pendingSeekTimeRef.current = null;
            resumeTargetRef.current = null;
            lastManualSeekRef.current = { time: target, at: now };
            lastSeekAtRef.current = now;
            isSeekingMainRef.current = true;
            setCurrentTime(target);
            try {
              v.currentTime = target;
              if (!hasUserPausedRef.current && v.paused) void v.play().catch(() => {});
            } catch {}
          }
          break;
        }
        case 'escape':
          if (showShortcutsModal || sleepMenuOpen || showSettingsMenu || showCaptionsMenu || showServersMenu) {
            setShowShortcutsModal(false);
            setSleepMenuOpen(false);
            setShowSettingsMenu(false);
            setShowCaptionsMenu(false);
            setShowServersMenu(false);
          } else if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          } else {
            onClose();
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const lastSubEpisodeKeyRef = useRef<string>('');
  const userManuallySelectedCaptionRef = useRef<boolean>(false);
  const captionRefererMapRef = useRef<Map<string, string>>(new Map());

  // ---------- Load Subtitles from Engine (Per Episode & Synchronized) ----------
  useEffect(() => {
    let cancelled = false;
    const isNewEpisode = lastSubEpisodeKeyRef.current !== activeEpisodeKey;
    if (isNewEpisode) {
      lastSubEpisodeKeyRef.current = activeEpisodeKey;
      userManuallySelectedCaptionRef.current = false;
      captionRefererMapRef.current.clear();
      setCaptionCues([]);
      setActiveCueText(null);
      setCaptionsList((prev) => prev.filter((c) => c.source === 'hls'));
    }

    const resolvedImdb = enrichedMedia.imdb_id || media.imdb_id || null;
    const resolvedTmdb = enrichedMedia.tmdb_id || media.tmdb_id || (/^\d+$/.test(String(media.id || '')) ? String(media.id) : null);
    const subTargetId = String(resolvedImdb || resolvedTmdb || media.id || '').trim();
    const subParams = new URLSearchParams();
    if (resolvedImdb) subParams.set('imdb', String(resolvedImdb));
    if (resolvedTmdb) subParams.set('tmdb', String(resolvedTmdb));
    const subTitle = enrichedMedia.title || enrichedMedia.name || media.title || media.name || title || '';
    if (subTitle) subParams.set('title', subTitle);
    const subQs = subParams.toString() ? `?${subParams.toString()}` : '';

    const subUrl = isTV
      ? `/api/movie-server/subtitles/tv/${encodeURIComponent(subTargetId)}/${season}/${episode}${subQs}`
      : `/api/movie-server/subtitles/movie/${encodeURIComponent(subTargetId)}${subQs}`;

    fetch(subUrl)
      .then((r) => (r.ok ? r.json() : { captions: [] }))
      .then((data: { captions?: MovieCaption[] }) => {
        if (cancelled) return;
        const rawApiCaps = Array.isArray(data.captions) ? data.captions : [];
        const englishApiCaps = rawApiCaps.filter(
          (c) => /^(en|eng|english)$/i.test(c.lang || '') || /\benglish\b/i.test(c.label || '')
        );
        const apiCaps = englishApiCaps.length > 0 ? englishApiCaps : rawApiCaps;

        let nextCaptionToSelect: string | null = null;
        setCaptionsList((prev) => {
          // Always preserve HLS and stream-synced captions (like FlixHQ Stream Synced) across refreshes/servers
          const keepTracks = prev.filter(isStreamSyncedCaption);
          const merged = sortCaptionsStreamSyncedFirst(mergeUniqueCaptions(keepTracks, apiCaps));

          const currId = selectedCaptionIdRef.current;
          const pickBest = () =>
            merged.find((c) => /opensubtitles/i.test(`${c.source || ''} ${c.label || ''} ${c.release || ''}`) && !/forced/i.test(c.label || '')) ||
            merged.find((c) => isFlixHqStreamSynced(c) && !/forced/i.test(c.label || '')) ||
            merged.find((c) => c.source === 'hls' && !/forced/i.test(c.label || '')) ||
            merged.find((c) => isStreamSyncedCaption(c) && !/forced/i.test(c.label || '')) ||
            merged[0];

          if (
            !userManuallySelectedCaptionRef.current &&
            preferredSubtitleLangRef.current &&
            preferredSubtitleLangRef.current !== 'off'
          ) {
            const preferred = pickBest();
            nextCaptionToSelect = preferred ? preferred.id : 'off';
          } else if (currId !== 'off') {
            const stillExists = merged.some((c) => c.id === currId);
            if (!stillExists) {
              const preferred = pickBest();
              nextCaptionToSelect = preferred ? preferred.id : 'off';
            }
          }
          return merged;
        });
        if (nextCaptionToSelect !== null) {
          setSelectedCaptionId(nextCaptionToSelect);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeEpisodeKey, media.id, media.imdb_id, media.tmdb_id, enrichedMedia.imdb_id, enrichedMedia.tmdb_id, enrichedMedia.title, enrichedMedia.name, title, isTV, season, episode]);

  // ---------- Flush Watch Progress on Refresh / Tab Hide / Close ----------
  const flushLatestProgressNow = useCallback(() => {
    const video = videoRef.current;
    if (
      video &&
      initialResumeHandled.current &&
      hasStartedPlayingRef.current &&
      playingEpisodeKeyRef.current === activeEpisodeKey &&
      video.duration &&
      isFinite(video.duration) &&
      video.currentTime >= 1
    ) {
      watchHistoryService.saveProgress(media, video.currentTime, video.duration, isTV, season, episode, {
        forceImmediate: true,
      });
      return;
    }
    const snap = latestSnapshotRef.current;
    if (
      snap &&
      snap.episodeKey === activeEpisodeKey &&
      initialResumeHandled.current &&
      snap.duration > 0 &&
      snap.currentTime >= 1
    ) {
      watchHistoryService.saveProgress(media, snap.currentTime, snap.duration, isTV, snap.season, snap.episode, {
        forceImmediate: true,
      });
    }
  }, [media, isTV, season, episode, activeEpisodeKey]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushLatestProgressNow();
      }
    };

    window.addEventListener('pagehide', flushLatestProgressNow);
    window.addEventListener('beforeunload', flushLatestProgressNow);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      flushLatestProgressNow();
      window.removeEventListener('pagehide', flushLatestProgressNow);
      window.removeEventListener('beforeunload', flushLatestProgressNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [flushLatestProgressNow]);

  const getPreservedResumeTime = useCallback((): number | null => {
    const v = videoRef.current;
    if (v && isFinite(v.currentTime) && v.currentTime > 5 && playingEpisodeKeyRef.current === activeEpisodeKey) {
      return v.currentTime;
    }
    if (pendingSeekTimeRef.current && pendingSeekTimeRef.current > 5) {
      return pendingSeekTimeRef.current;
    }
    if (lastManualSeekRef.current && lastManualSeekRef.current.time > 5 && Date.now() - lastManualSeekRef.current.at < 30_000) {
      return lastManualSeekRef.current.time;
    }
    if (
      latestSnapshotRef.current &&
      latestSnapshotRef.current.episodeKey === activeEpisodeKey &&
      latestSnapshotRef.current.currentTime > 5
    ) {
      return latestSnapshotRef.current.currentTime;
    }
    if (!initialResumeHandled.current && resumeTargetRef.current && resumeTargetRef.current > 5) {
      return resumeTargetRef.current;
    }
    return null;
  }, [activeEpisodeKey]);

  const streamsRef = useRef<ResolvedMovieStream[]>([]);
  const autoRefreshedRef = useRef(false);
  useEffect(() => {
    streamsRef.current = streams;
  }, [streams]);

  // ---------- Stream Resolver & Automatic P-Stream First + Fallback Selection ----------
  useEffect(() => {
    let cancelled = false;
    const isEpisodeChanged = prevEpisodeKeyRef.current !== activeEpisodeKey;
    prevEpisodeKeyRef.current = activeEpisodeKey;

    if (isEpisodeChanged) {
      pendingSeekTimeRef.current = null;
      latestSnapshotRef.current = null;
      lastManualSeekRef.current = null;
      autoRefreshedRef.current = false;
    } else {
      const preserved = getPreservedResumeTime();
      if (preserved && preserved > 5) {
        pendingSeekTimeRef.current = preserved;
        resumeTargetRef.current = preserved;
        initialResumeHandled.current = false;
      }
    }

    // Stop prior playback only on an actual episode change. Scan retries
    // (retryCount/scanMode reruns) must not kill a playing stream: the
    // mount effect reloads via its own deps when needed.
    if (isEpisodeChanged) {
      stopPrerollPlayback();
      stopCurrentPlayback();
      streamsEpisodeKeyRef.current = '';
    }
    hasStartedPlayingRef.current = false;
    if (isEpisodeChanged) {
      setCurrentTime(0);
      setDuration(0);
    }
    setBufferedTime(0);

    const abortCtrl = new AbortController();
    const fetchTimeout = window.setTimeout(() => abortCtrl.abort(), 505_000);
    setSearchElapsedSec(0);
    const elapsedInterval = window.setInterval(() => {
      setSearchElapsedSec((s) => s + 1);
    }, 1000);

    const saved = watchHistoryService.get(media.id, isTV ? 'tv' : 'movie', season, episode);
    const savedFromHistory =
      saved && saved.currentTime >= 5 && (!isFinite(saved.duration) || saved.duration <= 0 || saved.currentTime < saved.duration - 15)
        ? saved.currentTime
        : null;
    const savedFromProp =
      skipPreroll && typeof initialResumeTime === 'number' && isFinite(initialResumeTime) && initialResumeTime >= 5
        ? initialResumeTime
        : null;
    const savedTime = savedFromHistory ?? savedFromProp;

    if (effectiveSkipPreroll || savedTime !== null) {
      hasPlayedPrerollRef.current[activeEpisodeKey] = true;
    } else if (!saved) {
      delete hasPlayedPrerollRef.current[activeEpisodeKey];
    }

    if (pendingSeekTimeRef.current && pendingSeekTimeRef.current > 5) {
      resumeTargetRef.current = pendingSeekTimeRef.current;
      initialResumeHandled.current = false;
      lastSavedTime.current = pendingSeekTimeRef.current;
    } else if (retryCount === 0 && scanMode === 'auto') {
      resumeTargetRef.current = savedTime;
      initialResumeHandled.current = savedTime === null;
      lastSavedTime.current = savedTime || 0;
    } else if (savedTime) {
      resumeTargetRef.current = savedTime;
      initialResumeHandled.current = false;
      lastSavedTime.current = savedTime;
    } else {
      resumeTargetRef.current = null;
      initialResumeHandled.current = true;
      lastSavedTime.current = 0;
    }

    const syncGate = getTitleReleaseAvailability(media, media.sources);
    if (syncGate.unavailable) {
      window.clearTimeout(fetchTimeout);
      window.clearInterval(elapsedInterval);
      setReleaseGate(syncGate);
      stopPrerollPlayback();
      stopCurrentPlayback();
      setStatus('error');
      setStatusMessage(syncGate.message);
      return;
    }
    setReleaseGate(null);

    isScanActiveRef.current = true;
    setIsServerScanDone(false);
    awaitingNextStreamRef.current = false;
    if (scanMode === 'auto') {
      streamsRef.current = [];
      setStreams([]);
      setCurrentStreamIndex(0);
      activePlaybackUrlRef.current = null;
      connectedProviderIdRef.current = null;
      failedStreamUrlsRef.current.clear();
    }
    setHlsLevels([]);
    setDetectedHeight(null);
    setSelectedQuality(null);
    setStatus('loading');
    setConnectionPhase(scanMode === 'fallback' ? 'fallback' : 'pstream');
    setServerAttempts(
      DEFAULT_PRESET_SERVERS.map((s, idx) => ({
        id: s.id,
        name: s.name,
        phase: 'pstream',
        state: idx === 0 ? 'connecting' : 'idle',
      }))
    );
    setSwitchingServerLabel(null);
    setStatusMessage('Finding the best source for you…');

    const params = new URLSearchParams();
    if (retryCount > 0) params.set('refresh', '1');
    if (scanMode === 'fallback') params.set('mode', 'fallback');
    const qs = params.toString() ? `?${params.toString()}` : '';

    const eventsUrl = isTV
      ? `/api/movie-server/stream-events/tv/${media.id}/${season}/${episode}${qs}`
      : `/api/movie-server/stream-events/movie/${media.id}${qs}`;
    const jsonFallbackUrl = isTV
      ? `/api/movie-server/stream/tv/${media.id}/${season}/${episode}${qs}`
      : `/api/movie-server/stream/movie/${media.id}${qs}`;

    const applyResolvedStreams = (incomingList: ResolvedMovieStream[], isFinal: boolean) => {
      if (cancelled || !incomingList.length) return;

      const harvestCaptions = (list: ResolvedMovieStream[]) => {
        const extraCaps: MovieCaption[] = [];
        for (const s of list) {
          const streamRef = s.headers?.Referer || '';
          if (Array.isArray(s.captions)) {
            for (const c of s.captions) {
              if (streamRef && c.url && !captionRefererMapRef.current.has(c.url)) {
                captionRefererMapRef.current.set(c.url, streamRef);
              }
              if (/^(en|eng|english)$/i.test(c.lang || '') || /\benglish\b/i.test(c.label || '')) {
                extraCaps.push(c);
              }
            }
          }
        }
        if (extraCaps.length) {
          let nextToSelect: string | null = null;
          setCaptionsList((prev) => {
            const merged = sortCaptionsStreamSyncedFirst(mergeUniqueCaptions(extraCaps, prev));
            if (
              !userManuallySelectedCaptionRef.current &&
              preferredSubtitleLangRef.current &&
              preferredSubtitleLangRef.current !== 'off'
            ) {
              const currCap = merged.find((c) => c.id === selectedCaptionIdRef.current);
              const bestFlix = merged.find((c) => isFlixHqStreamSynced(c) && !/forced/i.test(c.label || ''));
              const bestStream =
                bestFlix ||
                extraCaps.find((c) => !/forced/i.test(c.label || '')) ||
                extraCaps[0];
              if (
                bestStream &&
                (selectedCaptionIdRef.current === 'off' ||
                  !currCap ||
                  (!isFlixHqStreamSynced(currCap) && isFlixHqStreamSynced(bestStream)))
              ) {
                nextToSelect = bestStream.id;
              }
            }
            return merged;
          });
          if (nextToSelect) {
            setSelectedCaptionId(nextToSelect);
          }
        }
      };

      // Once a server has been found and a stream is selected, it is either
      // loading or already playing. Later scan updates must never replace it
      // or reset the selection — append-only merge, keeping the selected URL
      // pinned at its index. Switching only happens through failover when the
      // selected stream actually dies.
      const activeUrl = activePlaybackUrlRef.current;
      if (activeUrl) {
        const existingNow = streamsRef.current;
        const existingIdx = existingNow.findIndex((s) => s.url === activeUrl);
        if (existingIdx >= 0) {
          const incomingByUrl = new Map(incomingList.map((s) => [s.url, s]));
          const mergedNow = existingNow.map((s) => {
            const update = incomingByUrl.get(s.url);
            return update ? { ...s, ...update } : s;
          });
          const seenUrlsNow = new Set(mergedNow.map((s) => s.url));
          for (const s of incomingList) {
            if (s?.url && !seenUrlsNow.has(s.url)) {
              seenUrlsNow.add(s.url);
              mergedNow.push(s);
            }
          }
          streamsRef.current = mergedNow;
          setStreams(mergedNow);
          const manualPinned = manualSelectedUrlRef.current === activeUrl;
          const activeFailed = !manualPinned && failedStreamUrlsRef.current.has(activeUrl);
          if (awaitingNextStreamRef.current || activeFailed) {
            const nextWorkingIdx = mergedNow.findIndex(
              (s, idx) => idx !== existingIdx && s?.url && !failedStreamUrlsRef.current.has(s.url)
            );
            if (nextWorkingIdx >= 0) {
              awaitingNextStreamRef.current = false;
              activePlaybackUrlRef.current = null;
              setConnectionPhase('player');
              setStatusMessage('Starting your show…');
              setCurrentStreamIndex(nextWorkingIdx);
              harvestCaptions(incomingList);
              return;
            }
          }
          const pinnedIdx = mergedNow.findIndex((s) => s.url === activeUrl);
          if (pinnedIdx >= 0) {
            setCurrentStreamIndex((prev) => (prev === pinnedIdx ? prev : pinnedIdx));
          }
          harvestCaptions(incomingList);
          return;
        }
      }

      const existing = streamsRef.current;
      if (scanMode === 'fallback' && existing.length > 0) {
        const seenUrls = new Set(existing.map((s) => s.url));
        const merged = [...existing, ...incomingList.filter((s) => !seenUrls.has(s.url))];
        const activeIdx = activePlaybackUrlRef.current
          ? merged.findIndex((s) => s.url === activePlaybackUrlRef.current)
          : -1;
        const nextIdx = merged.length > existing.length ? existing.length : Math.max(0, activeIdx);
        streamsRef.current = merged;
        setStreams(merged);
        setCurrentStreamIndex(nextIdx);
        harvestCaptions(incomingList);
        setConnectionPhase('player');
        if (!hasStartedPlayingRef.current) setStatusMessage('Starting your show…');
        return;
      }

      let targetIndex = 0;
      let matchedManual = false;
      try {
        const manualPref = localStorage.getItem(`frosthub_manual_server_${media.id}`);
        if (manualPref) {
          const idx = incomingList.findIndex(
            (s) =>
              s.provider === manualPref ||
              s.providerName.toLowerCase() === manualPref.toLowerCase() ||
              streamMatchesProvider(s, manualPref)
          );
          if (idx >= 0) {
            targetIndex = idx;
            matchedManual = true;
          }
        }
      } catch {}

      // Play the exact server that was just reported as connected, or prefer 4K/1080p streams first.
      if (!matchedManual && connectedProviderIdRef.current) {
        const connectedIdx = incomingList.findIndex((s) =>
          streamMatchesProvider(s, connectedProviderIdRef.current!)
        );
        if (connectedIdx >= 0) {
          targetIndex = connectedIdx;
        }
      } else if (!matchedManual) {
        const hdIdx = incomingList.findIndex((s) => (getStreamResolutionHeight(s) || 0) >= 720 && (getStreamResolutionHeight(s) || 0) <= 1080);
        const sdIdx = incomingList.findIndex((s) => (getStreamResolutionHeight(s) || 0) > 0);
        if (hdIdx >= 0) targetIndex = hdIdx;
        else if (sdIdx >= 0) targetIndex = sdIdx;
      }

      streamsEpisodeKeyRef.current = activeEpisodeKey;
      streamsRef.current = incomingList;
      setStreams(incomingList);
      setCurrentStreamIndex(targetIndex);
      harvestCaptions(incomingList);
      setConnectionPhase('player');
      window.setTimeout(() => {
        const v = videoRef.current;
        if (v && v.readyState >= 2 && v.paused && !hasUserPausedRef.current) {
          void v.play().catch(() => {});
        }
      }, 0);
      if (!hasStartedPlayingRef.current) {
        setStatusMessage('Starting your show…');
      }
    };

    const handleProgressEvent = (evt: {
      phase?: 'pstream' | 'fallback';
      providerId?: string;
      providerName?: string;
      state?: 'connecting' | 'checking' | 'connected' | 'unavailable' | 'fallback_started';
      message?: string;
    }) => {
      if (cancelled) return;
      // Once a server has produced streams, keep the UI in the "starting"
      // phase; late scanner chatter must not drag it back to "looking".
      const hasSelection = Boolean(activePlaybackUrlRef.current) || streamsRef.current.length > 0;
      if ((evt.phase === 'pstream' || evt.phase === 'fallback') && !hasSelection) {
        setConnectionPhase(evt.phase);
      }
      if (evt.message && !hasSelection) {
        setStatusMessage(evt.message);
      }
      const pId = evt.providerId;
      const pName = evt.providerName;
      const st = evt.state;
      if (st === 'connected' && pId) {
        // Remember the first server that actually connected so the next streams
        // payload selects its stream immediately instead of index 0.
        if (!connectedProviderIdRef.current || !hasSelection) {
          connectedProviderIdRef.current = pId;
        }
      }
      if (
        pId &&
        pName &&
        (st === 'connecting' || st === 'checking' || st === 'connected' || st === 'unavailable')
      ) {
        const tag = `[MovieServer] [${pId}] ${pName}`;
        const detail = evt.message ? ` — ${evt.message}` : '';
        if (st === 'connected') {
          console.info(`${tag} -> CONNECTED${detail}`);
          const v = videoRef.current;
          if (v && v.readyState >= 2 && v.paused && !hasUserPausedRef.current) {
            void v.play().catch(() => {});
          }
        } else if (st === 'unavailable') {
          console.debug(`${tag} -> unavailable${detail}`);
        } else if (st === 'checking') {
          console.info(`${tag} -> VERIFYING${detail}`);
        } else {
          console.info(`${tag} -> CONNECTING${detail}`);
        }

        setServerAttempts((prev) => {
          const attemptPhase: 'pstream' | 'fallback' = evt.phase === 'fallback' ? 'fallback' : 'pstream';
          const exists = prev.some((item) => item.id === pId);
          if (exists) {
            return prev.map((item) =>
              item.id === pId ? { ...item, name: pName, phase: attemptPhase, state: st } : item
            );
          }
          return [...prev, { id: pId, name: pName, phase: attemptPhase, state: st }];
        });
      }
    };

    const handleEmptyResult = () => {
      if (cancelled || streamsRef.current.length > 0 || activePlaybackUrlRef.current) return;
      if (scanMode === 'auto' && retryCount === 0) {
        setStatusMessage('Looking a little deeper…');
        setRetryCount(1);
        return;
      }
      setStatus('error');
      setStatusMessage('We couldn’t find a working source for this one just yet. Give it another try in a moment.');
    };

    const runProviderJobs = async (): Promise<boolean> => {
      const nameById = new Map<string, string>();
      let listedIds: string[] = [];
      try {
        const r = await fetch('/api/movie-server/providers', { signal: abortCtrl.signal, cache: 'no-store' });
        if (r.ok) {
          const d = (await r.json()) as { providers?: Array<{ id?: string; name?: string }> };
          for (const p of d.providers || []) {
            if (p?.id) {
              nameById.set(p.id, p.name || p.id);
              listedIds.push(p.id);
            }
          }
        }
      } catch {}
      const DEAD_LEGACY_REGEX = /^(mwsrc-|mzsrc-|mwemb-|mzemb-|mw-autoembed|mw-vidsrc-4k|mw-vidsrc-node-)/i;
      const cleanListedIds = listedIds.filter((id) => !DEAD_LEGACY_REGEX.test(id));
      const WAVE1 = [
        'vidstuck',
        'vidstuck-orion',
        'vidstuck-atlas',
        'vidstuck-milkyway',
        'vidstuck-daedalus',
        'vidstuck-ursa',
        'vidstuck-andromeda',
        'zxcstream',
        'zxcstream-orion',
        'zxcstream-atlas',
        'zxcstream-milkyway',
        'zxcstream-aquarius',
        'vedge-direct',
        'vedge-4k',
        'vedge-1080p',
        'streamflux-direct',
        'novacore-master',
        'cinesrc',
        'cinesrc-nebula',
        'cinesrc-thunder',
        'cinesrc-erebus',
        'cinesrc-ember',
        'cinesrc-comet',
        'cinesrc-light',
        'cinesrc-light-4k',
        'cinesrc-light-1080p',
        'cinesrc-fast',
        'cinesrc-ultra',
        'cinesrc-core',
        'vn-flixhq',
        'vn-flixhq-4k',
        'vn-flixhq-1080p',
        'vn-flixhq-720p',
        'vn-primesrc',
        'vn-primesrc-4k',
        'vn-primesrc-1080p',
        'vn-primesrc-720p',
        'vidcore',
        'vidrock',
        'vidrock-astra',
        'vidrock-astra-1080p',
        'vidzee',
        'vidzee-v6english',
        'vn-vidlink',
        'vn-yflix',
        'vn-rogflix',
        'vn-vidzee',
        'vn-ophim',
        'vn-allmovies',
        'vn-zeta',
        'vn-hollymoviehd',
        'pstream-streambox',
        'pstream-rgshows',
        'vg-flixhq',
        'mw-vidrock-nova',
        'mw-vidrock-atlas',
        'mw-vidrock-astra',
        'mw-vidrock-orion',
        'mw-vidrock-luna',
        'mw-vidrock-lyra',
        'mw-vidrock-elara',
        'mw-vidrock-vega',
        'mw-vidrock-aether',
        'mw-vidrock-solara',
        'mw-vidrock-altair',
        'mw-vidrock-cyra',
        'mw-vidrock-seren',
        'mw-vidrock-aeris',
        'mw-vidrock-vela',
        'twoembed',
        'vidprime',
        'mw-vidprime-titan',
        'mw-vidprime-helix',
        'mw-vidprime-prime',
        'mw-vidprime-orion',
        'mw-vidprime-nova',
        'mw-vidprime-atlas',
        'mw-vidprime-lyra',
        'mw-vidprime-zenith',
        'vidzee',
        'mw-vidzee-english',
        'xpass',
        'vixsrc',
        'mw-vixsrc',
        'vidsrc-ts',
        'vidsrc-scraper',
        'vidlink',
        'mw-vidlink',
        'mw-vidlink-hevc',
        'mw-vidlink-hd',
        'vidsrc',
        'autoembed',
      ];
      const isWave1Id = (id: string) =>
        WAVE1.includes(id) ||
        id.startsWith('mw-2embed-') ||
        id.startsWith('mw-vn-');
      const ordered = [
        ...WAVE1.filter((id) => !cleanListedIds.length || cleanListedIds.includes(id)),
        ...cleanListedIds.filter((id) => !WAVE1.includes(id) && isWave1Id(id)),
      ];
      const presetFallbackIds = cleanListedIds.length > 0
        ? []
        : DEFAULT_PRESET_SERVERS.map((s) => s.id).filter(
            (id) => !/^srv-\d+$/i.test(id) && !ordered.includes(id) && !cleanListedIds.includes(id)
          );
      const jobs = [
        ...ordered,
        ...cleanListedIds.filter((id) => !ordered.includes(id) && !/^srv-\d+$/i.test(id)),
        ...presetFallbackIds,
      ];
      if (!jobs.length) return false;

      const pretty = (id: string) => getPrettyServerName(id);

      // Seed real servers into serverAttempts
      setServerAttempts((prev) => {
        const existingMap = new Map(prev.map((item) => [item.id, item]));
        const seenNames = new Set<string>();
        const list: typeof prev = [];
        for (let idx = 0; idx < jobs.length; idx++) {
          const pid = jobs[idx];
          const prevItem = existingMap.get(pid);
          const name = prevItem?.name || pretty(pid);
          if (seenNames.has(name)) continue;
          seenNames.add(name);
          if (prevItem) {
            list.push(prevItem);
          } else {
            list.push({
              id: pid,
              name,
              phase: isWave1Id(pid) ? ('pstream' as const) : ('fallback' as const),
              state: idx === 0 ? ('connecting' as const) : ('idle' as const),
            });
          }
        }
        return list;
      });

      const collected: ResolvedMovieStream[] = [];
      const seenCollectedUrls = new Set<string>();
      let responded = false;
      const jobCtrls = new Set<AbortController>();
      let earlyStop = false;
      const abortScanJobs = () => {
        jobCtrls.forEach((c) => {
          try { c.abort(); } catch {}
        });
      };

      const runJob = async (pid: string, phase: 'pstream' | 'fallback', perJobTimeoutMs: number) => {
        if (cancelled || earlyStop) return;
        const pName = nameById.get(pid) || pretty(pid);
        setConnectionPhase(phase);
        if (!activePlaybackUrlRef.current && collected.length === 0) {
          setStatusMessage('Looking for a good source…');
        }
        setServerAttempts((prev) =>
          prev.map((item) =>
            item.id === pid
              ? { ...item, phase, state: 'connecting' as const }
              : item
          )
        );
        const base = isTV
          ? `/api/movie-server/stream/tv/${media.id}/${season}/${episode}`
          : `/api/movie-server/stream/movie/${media.id}`;
        const p = new URLSearchParams();
        p.set('provider', pid);
        if (retryCount > 0) p.set('refresh', '1');
        if (scanMode === 'fallback') p.set('mode', 'fallback');
        const jobCtrl = new AbortController();
        jobCtrls.add(jobCtrl);
        skipActiveJobRef.current = () => {
          try { jobCtrl.abort(); } catch {}
        };
        const onParentAbort = () => jobCtrl.abort();
        abortCtrl.signal.addEventListener('abort', onParentAbort, { once: true });
        const jobTimer = window.setTimeout(() => jobCtrl.abort(), perJobTimeoutMs);
        try {
          const reqUrl = `${base}?${p.toString()}`;
          let r = await fetch(reqUrl, { signal: jobCtrl.signal, cache: 'no-store' });
          if ((r.status === 502 || r.status === 503 || r.status === 504) && !jobCtrl.signal.aborted && !abortCtrl.signal.aborted && !cancelled) {
            await new Promise((res) => setTimeout(res, 700));
            if (!jobCtrl.signal.aborted && !abortCtrl.signal.aborted && !cancelled) {
              r = await fetch(reqUrl, { signal: jobCtrl.signal, cache: 'no-store' });
            }
          }
          responded = true;
          if (!r.ok) {
            setServerAttempts((prev) =>
              prev.map((item) => (item.id === pid ? { ...item, state: 'unavailable' as const } : item))
            );
          } else {
            const list = ((await r.json()) as { streams?: ResolvedMovieStream[] }).streams || [];
            if (list.length > 0) {
              setServerAttempts((prev) =>
                prev.map((item) => (item.id === pid ? { ...item, state: 'connected' as const } : item))
              );
              const fresh = list.filter((s) => s?.url && !seenCollectedUrls.has(s.url));
              if (fresh.length) {
                fresh.forEach((s) => seenCollectedUrls.add(s.url));
                collected.push(...fresh);
                applyResolvedStreams([...collected], false);
                if (collected.length >= 16) {
                  earlyStop = true;
                  abortScanJobs();
                }
              }
            } else {
              setServerAttempts((prev) =>
                prev.map((item) => (item.id === pid ? { ...item, state: 'unavailable' as const } : item))
              );
            }
          }
        } catch (err: any) {
          if (abortCtrl.signal.aborted) throw err;
          responded = true;
          setServerAttempts((prev) =>
            prev.map((item) => (item.id === pid ? { ...item, state: 'unavailable' as const } : item))
          );
        } finally {
          jobCtrls.delete(jobCtrl);
          window.clearTimeout(jobTimer);
          abortCtrl.signal.removeEventListener('abort', onParentAbort);
        }
      };

      const runConcurrentPool = async (poolJobs: string[], phase: 'pstream' | 'fallback', timeoutMs: number, concurrency: number, stopAtCount: number) => {
        let cursor = 0;
        const workers = Array.from({ length: Math.min(concurrency, poolJobs.length) }, async () => {
          while (!cancelled && !earlyStop) {
            if (collected.length >= stopAtCount && hasStartedPlayingRef.current) break;
            const idx = cursor++;
            if (idx >= poolJobs.length) break;
            await runJob(poolJobs[idx], phase, timeoutMs);
          }
        });
        await Promise.all(workers);
      };

      const wave1Jobs = jobs.filter((id) => isWave1Id(id));
      await runConcurrentPool(wave1Jobs, 'pstream', 8_500, 6, 12);

      // If wave 1 already collected enough streams and a selection is pinned,
      // do NOT run wave 2 — keep the pinned server active.
      if (!cancelled && collected.length < 10 && !hasStartedPlayingRef.current) {
        const wave2Jobs = jobs.filter((id) => !isWave1Id(id));
        await runConcurrentPool(wave2Jobs, 'fallback', 11_000, 5, 10);
      }

      if (cancelled) return responded;
      if (collected.length > 0 || streamsRef.current.length > 0) {
        if (collected.length > 0) applyResolvedStreams([...collected], true);
      } else if (responded) {
        handleEmptyResult();
      }
      return responded;
    };

    const runSseStream = async () => {
      const resp = await fetch(eventsUrl, { signal: abortCtrl.signal, cache: 'no-store' });
      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedFinalStreams = false;

      const processBlock = (rawBlock: string) => {
        const lines = rawBlock.split(/\r?\n/);
        let evName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('event:')) evName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) return;
        let parsed: any = null;
        try {
          parsed = JSON.parse(dataLines.join('\n'));
        } catch {
          return;
        }
        if (evName === 'status' && parsed) {
          handleProgressEvent(parsed);
        } else if (evName === 'streams' && parsed) {
          const list = Array.isArray(parsed.streams) ? parsed.streams : [];
          if (list.length > 0) applyResolvedStreams(list, false);
        } else if (evName === 'done' && parsed) {
          receivedFinalStreams = true;
          setIsServerScanDone(true);
          const list = Array.isArray(parsed.streams) ? (parsed.streams as ResolvedMovieStream[]) : [];
          if (list.length > 0) {
            const seenDoneLog = new Set<string>();
            for (const s of list) {
              if (s?.provider && !seenDoneLog.has(s.provider)) {
                seenDoneLog.add(s.provider);
                console.info(`[MovieServer] [${s.provider}] ${formatNormalSourceName(s)} -> AVAILABLE${s.quality ? ` (${s.quality})` : ''}`);
              }
            }
            applyResolvedStreams(list, true);
          } else if (streamsRef.current.length === 0) {
            handleEmptyResult();
          }
        } else if (evName === 'error') {
          if (streamsRef.current.length === 0) {
            handleEmptyResult();
          }
        }
      };

      while (!cancelled) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() || '';
        for (const block of parts) {
          processBlock(block);
        }
      }
      if (buffer.trim()) processBlock(buffer);
      if (!receivedFinalStreams && streamsRef.current.length === 0 && !cancelled) {
        handleEmptyResult();
      }
    };

    const verifyReleaseBeforeScan = async (): Promise<boolean> => {
      if (Array.isArray(media.sources)) return true;
      try {
        const det = isTV
          ? await watchmodeService.getTVDetails(media.id)
          : await watchmodeService.getMovieDetails(media.id);
        if (cancelled) return false;
        if (det) {
          const gate = getTitleReleaseAvailability(det, det.sources);
          if (gate.unavailable) {
            setReleaseGate(gate);
            stopPrerollPlayback();
            stopCurrentPlayback();
            setStatus('error');
            setStatusMessage(gate.message);
            return false;
          }
        }
      } catch {}
      return !cancelled;
    };

    verifyReleaseBeforeScan()
      .then(async (allowed) => {
        if (!allowed || cancelled) return undefined;
        // Google AI Studio published previews are static: no /api/* backend exists.
        // Probe once, then switch to the 60+ browser-only iframe server catalog.
        try {
          const probe = await fetch('/api/movie-server/providers', {
            signal: abortCtrl.signal,
            cache: 'no-store',
          });
          const ct = probe.headers.get('content-type') || '';
          if (!probe.ok || !ct.includes('json')) {
            setBrowserOnlyMode(true);
            setStatus('playing');
            setConnectionPhase('player');
            setStatusMessage('');
            setIsServerScanDone(true);
            setServerAttempts(
              ALL_BROWSER_SERVERS.map((s, idx) => ({
                id: s.id,
                name: s.name,
                phase: 'fallback' as const,
                state: idx === 0 ? ('connecting' as const) : ('idle' as const),
              }))
            );
            return undefined;
          }
        } catch {
          if (cancelled) return undefined;
          setBrowserOnlyMode(true);
          setStatus('playing');
          setConnectionPhase('player');
          setStatusMessage('');
          setIsServerScanDone(true);
          setServerAttempts(
            ALL_BROWSER_SERVERS.map((s, idx) => ({
              id: s.id,
              name: s.name,
              phase: 'fallback' as const,
              state: idx === 0 ? ('connecting' as const) : ('idle' as const),
            }))
          );
          return undefined;
        }
        try {
          await runSseStream();
          if (!cancelled && streamsRef.current.length === 0) {
            await runProviderJobs();
          }
        } catch {
          if (cancelled) return undefined;
          const responded = await runProviderJobs().catch(() => false);
          if (!responded && streamsRef.current.length === 0 && !cancelled) {
            throw new Error('SSE and provider jobs empty');
          }
        }
        return undefined;
      })
      .catch(async (err) => {
        if (cancelled || err?.name === 'AbortError') return;
        // Separated jobs unreachable — legacy all-in-one SSE scan, then JSON.
        try {
          await runSseStream();
        } catch {
          if (cancelled) return;
          try {
            const r = await fetch(jsonFallbackUrl, { signal: abortCtrl.signal, cache: 'no-store' });
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const data = (await r.json()) as { streams?: ResolvedMovieStream[] };
            const list = Array.isArray(data.streams) ? data.streams : [];
            if (list.length > 0) applyResolvedStreams(list, true);
            else handleEmptyResult();
          } catch (err2: any) {
            if (cancelled || err2?.name === 'AbortError') return;
            handleEmptyResult();
          }
        }
      })
      .finally(() => {
        isScanActiveRef.current = false;
        if (!cancelled) setIsServerScanDone(true);
        window.clearTimeout(fetchTimeout);
        window.clearInterval(elapsedInterval);
        if (!cancelled && awaitingNextStreamRef.current) {
          const unfailedIdx = streamsRef.current.findIndex(
            (s) => s?.url && !failedStreamUrlsRef.current.has(s.url)
          );
          if (unfailedIdx >= 0) {
            awaitingNextStreamRef.current = false;
            activePlaybackUrlRef.current = null;
            setCurrentStreamIndex(unfailedIdx);
          } else if (scanMode === 'auto') {
            awaitingNextStreamRef.current = false;
            setScanMode('fallback');
          } else if (!autoRefreshedRef.current) {
            awaitingNextStreamRef.current = false;
            autoRefreshedRef.current = true;
            setRetryCount((c) => c + 1);
          } else {
            awaitingNextStreamRef.current = false;
            hasStartedPlayingRef.current = false;
            failedStreamUrlsRef.current.clear();
            autoRefreshedRef.current = false;
            setStatus('loading');
            setStatusMessage('Reconnecting to a working source…');
            window.setTimeout(() => {
              if (cancelled) return;
              setScanMode('auto');
              setRetryCount((c) => c + 1);
            }, 2500);
          }
        }
      });

    return () => {
      cancelled = true;
      isScanActiveRef.current = false;
      window.clearTimeout(fetchTimeout);
      window.clearInterval(elapsedInterval);
      abortCtrl.abort();
    };
  }, [media.id, isTV, season, episode, retryCount, scanMode]);

  const selectServerAtIndex = useCallback(
    (idx: number) => {
      const list = streamsRef.current.length ? streamsRef.current : streams;
      const targetStream = list[idx];
      if (!targetStream) return;

      const preserved = getPreservedResumeTime();
      if (preserved && preserved > 5) {
        pendingSeekTimeRef.current = preserved;
        resumeTargetRef.current = preserved;
        initialResumeHandled.current = false;
      }

      failedStreamUrlsRef.current.delete(targetStream.url);
      awaitingNextStreamRef.current = false;
      autoRefreshedRef.current = false;
      isSeekingMainRef.current = false;
      isScrubbingRef.current = false;
      setIsScrubbing(false);
      activePlaybackUrlRef.current = '';
      hasStartedPlayingRef.current = false;
      connectedProviderIdRef.current = targetStream.provider;
      manualSelectedUrlRef.current = targetStream.url;

      setServerAttempts((prev) =>
        prev.map((item) =>
          item.id === targetStream.provider ? { ...item, state: 'connecting' as const } : item
        )
      );
      setConnectionPhase('player');
      setStatus('loading');
      setStatusMessage(`Connecting to ${formatNormalSourceName(targetStream)}…`);
      setSwitchingServerLabel(null);
      setCurrentStreamIndex(idx);
      manualServerReloadSeqRef.current += 1;
      setManualServerReloadSeq(manualServerReloadSeqRef.current);
      setShowServersMenu(false);
      try {
        localStorage.setItem(`frosthub_manual_server_${media.id}`, targetStream.provider);
      } catch {}
    },
    [streams, getPreservedResumeTime, media.id]
  );

  const selectPresetServer = useCallback(
    async (providerId: string, providerLabel: string) => {
      const currentList = streamsRef.current.length ? streamsRef.current : streams;
      const existingIdx = currentList.findIndex((s) => streamMatchesProvider(s, providerId));
      if (existingIdx >= 0) {
        selectServerAtIndex(existingIdx);
        return;
      }
      setShowServersMenu(false);
      setSwitchingServerLabel(`Connecting to ${providerLabel}…`);
      console.info(`[MovieServer] [${providerId}] ${providerLabel} -> CONNECTING (manual)`);
      try {
        const base = isTV
          ? `/api/movie-server/stream/tv/${media.id}/${season}/${episode}`
          : `/api/movie-server/stream/movie/${media.id}`;
        const requestProvider = providerId.startsWith('zxccc-')
          ? `zxcstream-${providerId.slice(6)}`
          : providerId === 'plus-zxc-vidstuckcc-orion'
            ? 'zxcstream-orion'
            : providerId;
        const r = await fetch(`${base}?provider=${encodeURIComponent(requestProvider)}&refresh=1`, { cache: 'no-store' });
        if (r.ok) {
          const data = (await r.json()) as { streams?: ResolvedMovieStream[] };
          const found = Array.isArray(data.streams) ? data.streams : [];
          if (found.length > 0) {
            const firstFound = found[0];
            console.info(`[MovieServer] [${firstFound.provider}] ${formatNormalSourceName(firstFound)} -> CONNECTED`);
            const baseList = streamsRef.current.length ? streamsRef.current : streams;
            const seenUrls = new Set(baseList.map((s) => s.url));
            const appended = [...baseList, ...found.filter((s) => s?.url && !seenUrls.has(s.url))];
            streamsRef.current = appended;
            setStreams(appended);
            const targetIdx = appended.findIndex((s) => s.url === firstFound.url);
            if (targetIdx >= 0) {
              setSwitchingServerLabel(null);
              const preserved = getPreservedResumeTime();
              if (preserved && preserved > 5) {
                pendingSeekTimeRef.current = preserved;
                resumeTargetRef.current = preserved;
                initialResumeHandled.current = false;
              }
              activePlaybackUrlRef.current = '';
              hasStartedPlayingRef.current = false;
              connectedProviderIdRef.current = firstFound.provider;
              manualSelectedUrlRef.current = firstFound.url;
              setConnectionPhase('player');
              setStatus('loading');
              setStatusMessage(`Connecting to ${formatNormalSourceName(firstFound)}…`);
              setCurrentStreamIndex(targetIdx);
              manualServerReloadSeqRef.current += 1;
              setManualServerReloadSeq(manualServerReloadSeqRef.current);
              try {
                localStorage.setItem(`frosthub_manual_server_${media.id}`, firstFound.provider);
              } catch {}
              return;
            }
          }
        }
        console.warn(`[MovieServer] [${providerId}] ${providerLabel} -> unavailable`);
        setFailedServerIds((prev) => {
          if (prev.has(providerId)) return prev;
          const next = new Set(prev);
          next.add(providerId);
          return next;
        });
      } catch {
        setFailedServerIds((prev) => {
          if (prev.has(providerId)) return prev;
          const next = new Set(prev);
          next.add(providerId);
          return next;
        });
      }
      setSwitchingServerLabel(null);
    },
    [streams, isTV, media.id, season, episode, selectServerAtIndex, getPreservedResumeTime]
  );

  // ---------- Mount and Play Active Stream URL (never tear down when SSE updates list with same URL) ----------
  const activeStreamUrl = streams[currentStreamIndex]?.url || '';
  useEffect(() => {
    const video = videoRef.current;
    const currentList = streamsRef.current.length ? streamsRef.current : streams;
    const stream = currentList[currentStreamIndex];
    if (!video || !activeStreamUrl || !stream) return;

    const isResolutionSwitch = isResolutionSwitchRef.current;
    isResolutionSwitchRef.current = false;
    let cancelled = false;
    let streamStarted = false;
    let stallTimer: number | null = null;
    let autoRetryTimer: number | null = null;
    let mediaRecoveries = 0;
    let networkRecoveries = 0;

    const isForcedReload = handledManualReloadSeqRef.current !== manualServerReloadSeqRef.current;
    handledManualReloadSeqRef.current = manualServerReloadSeqRef.current;

    if (!isForcedReload && activePlaybackUrlRef.current === stream.url && hasStartedPlayingRef.current) {
      return;
    }

    // Preserve active position before resetting the video element on server switch / failover
    const preSwitchPosition = getPreservedResumeTime();
    if (preSwitchPosition && preSwitchPosition > 5) {
      pendingSeekTimeRef.current = preSwitchPosition;
      resumeTargetRef.current = preSwitchPosition;
      initialResumeHandled.current = false;
    }
    // Clear recent manual-seek guard now that any switch/reconnect target is safely in pendingSeekTimeRef
    lastManualSeekRef.current = null;

    activePlaybackUrlRef.current = stream.url;

    const desiredResume =
      pendingSeekTimeRef.current ??
      (!initialResumeHandled.current ? resumeTargetRef.current : null) ??
      (preSwitchPosition && preSwitchPosition > 5 ? preSwitchPosition : null);
    const isFromSavedHistory = preSwitchPosition === null && desiredResume !== null && desiredResume > 5;

    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
        hlsRef.current = null;
      } catch {}
    } else {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }

    setHlsLevels([]);
    setDetectedHeight(null);
    setSelectedQuality(null);
    const connectingMsg = 'Switching to a smoother source…';
    if (!isResolutionSwitch) {
      setConnectionPhase('player');
      setStatusMessage('Starting your show…');
    }
    if (!isResolutionSwitch) setServerAttempts((prev) => {
      const rest = prev.filter((item) => item.id !== stream.provider);
      const attemptPhase: 'pstream' | 'fallback' = stream.provider.startsWith('pstream-') ? 'pstream' : 'fallback';
      return [
        ...rest,
        {
          id: stream.provider,
          name: stream.providerName,
          phase: attemptPhase,
          state: 'connecting' as const,
        },
      ].slice(-8);
    });

    if (!isResolutionSwitch) {
      if (!hasStartedPlayingRef.current) {
        setStatus('loading');
      } else {
        setSwitchingServerLabel(connectingMsg);
        if (desiredResume && desiredResume > 5) {
          setResumeToast({ time: desiredResume });
          window.setTimeout(() => setResumeToast(null), 3000);
        }
      }
    }

    const safelyPlayVideo = () => {
      if (isPrerollActiveRef.current) {
        try { video.pause(); } catch {}
        return;
      }
      void video.play().catch((err) => {
        if (cancelled || isPrerollActiveRef.current || hasUserPausedRef.current) return;
        // Only fall back to muted autoplay when the browser explicitly blocks unmuted playback.
        // Never mute on AbortError or transient buffer/source-switch rejections.
        if (err?.name === 'NotAllowedError' && !video.muted) {
          video.muted = true;
          setIsMuted(true);
          void video.play().catch(() => {});
        }
      });
    };

    let failoverExhausted = false;
    const failoverToNext = () => {
      if (cancelled || failoverExhausted) return;
      console.warn('[MovieServer] Failover from', stream.providerName, `(${stream.provider})`, 'started=', streamStarted, 'readyState=', video.readyState, 't=', Math.round(video.currentTime || 0));
      if (stallTimer) clearTimeout(stallTimer);
      const preserved = getPreservedResumeTime();
      if (preserved && preserved > 5) {
        pendingSeekTimeRef.current = preserved;
        resumeTargetRef.current = preserved;
        initialResumeHandled.current = false;
      }
      setServerAttempts((prev) =>
        prev.map((item) => (item.id === stream.provider ? { ...item, state: 'unavailable' } : item))
      );
      failedStreamUrlsRef.current.add(stream.url);
      // Use the live ref list (closure `streams`/`currentStreamIndex` go stale
      // when SSE/job updates land mid-playback).
      const list = streamsRef.current.length ? streamsRef.current : streams;
      const curIdx = Math.max(
        0,
        list.findIndex((s) => s.url === stream.url)
      );
      const distinctNextIdx = list.findIndex(
        (s, idx) => idx > curIdx && s.url !== stream.url && !failedStreamUrlsRef.current.has(s.url)
      );
      const anyUnfailedIdx =
        distinctNextIdx >= 0
          ? distinctNextIdx
          : list.findIndex((s) => s.url !== stream.url && !failedStreamUrlsRef.current.has(s.url));
      if (anyUnfailedIdx >= 0) {
        awaitingNextStreamRef.current = false;
        const nextMsg = 'Switching to a faster source…';
        console.info('[MovieServer] Switching to next server:', list[anyUnfailedIdx]?.providerName, `(${list[anyUnfailedIdx]?.provider})`);
        setStatusMessage('Starting your show…');
        if (!hasStartedPlayingRef.current) setStatus('loading');
        else setSwitchingServerLabel(nextMsg);
        setCurrentStreamIndex(anyUnfailedIdx);
      } else if (isScanActiveRef.current) {
        // Active server search is still running and more servers may connect any second —
        // keep the SSE/provider scan alive and connect immediately when the next server arrives.
        console.info('[MovieServer] Waiting for next server from active search…');
        awaitingNextStreamRef.current = true;
        if (!hasStartedPlayingRef.current) {
          setStatus('loading');
          setConnectionPhase('pstream');
          setStatusMessage('Connecting to next available source…');
        } else {
          setSwitchingServerLabel('Finding another source…');
        }
      } else if (scanModeRef.current === 'auto') {
        // Every known server died (e.g. CF IP-blocked): expand the search
        // once instead of dead-ending on the first list.
        console.warn('[MovieServer] Primary servers exhausted — expanding to fallback scan');
        awaitingNextStreamRef.current = false;
        hasStartedPlayingRef.current = false;
        setSwitchingServerLabel(null);
        setStatus('loading');
        setConnectionPhase('fallback');
        setStatusMessage('Looking a little deeper…');
        failoverExhausted = true;
        setScanMode('fallback');
      } else if (!autoRefreshedRef.current) {
        // Signed URLs expire (esp. on edge): one fresh re-scan before giving up.
        console.warn('[MovieServer] Fallback servers exhausted — refreshing signed URLs');
        awaitingNextStreamRef.current = false;
        autoRefreshedRef.current = true;
        hasStartedPlayingRef.current = false;
        setSwitchingServerLabel(null);
        setStatus('loading');
        setStatusMessage('Refreshing sources…');
        failoverExhausted = true;
        setRetryCount((c) => c + 1);
      } else {
        console.warn('[MovieServer] All servers failed to respond — auto-retrying with fresh scan.');
        awaitingNextStreamRef.current = false;
        failoverExhausted = true;
        hasStartedPlayingRef.current = false;
        failedStreamUrlsRef.current.clear();
        autoRefreshedRef.current = false;
        setSwitchingServerLabel(null);
        setStatus('loading');
        setStatusMessage('Reconnecting to a working source…');
        if (autoRetryTimer !== null) clearTimeout(autoRetryTimer);
        autoRetryTimer = window.setTimeout(() => {
          autoRetryTimer = null;
          if (cancelled) return;
          setScanMode('auto');
          setRetryCount((c) => c + 1);
        }, 2500);
      }

    };

    let serverReloadAttempts = 0;
    let connectNudges = 0;
    const armStallTimer = (timeoutMs = 18000) => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => {
        if (cancelled) return;
        if (isPrerollActiveRef.current) {
          armStallTimer(10000);
          return;
        }
        // The stream is already loaded / has data / is progressing: never kill it.
        const hasBuffered = (() => {
          try { return Boolean(video.buffered && video.buffered.length > 0); } catch { return false; }
        })();
        if (
          streamStarted ||
          video.readyState >= 2 ||
          (Number.isFinite(video.currentTime) && video.currentTime > 0.5) ||
          hasBuffered ||
          (hlsRef.current && Date.now() - lastHlsProgressAtRef.current < 15000)
        ) {
          if (!streamStarted && video.readyState >= 2) {
            streamStarted = true;
            hasStartedPlayingRef.current = true;
            setStatus('playing');
          }
          if (!hasUserPausedRef.current) safelyPlayVideo();
          armStallTimer(15000);
          return;
        }
        // Give slow CDNs up to two nudges before ever switching servers.
        if (connectNudges < 2) {
          connectNudges += 1;
          if (!hasUserPausedRef.current) safelyPlayVideo();
          try {
            if (hlsRef.current && Number.isFinite(video.currentTime)) {
              hlsRef.current.startLoad(Math.max(0, video.currentTime || 0));
            } else if (stream.type !== 'hls' && video.readyState === 0) {
              video.load();
              safelyPlayVideo();
            }
          } catch {}
          armStallTimer(10000);
          return;
        }
        if (!streamStarted) {
          console.warn(`[MovieServer] Initial connection timed out for ${stream.providerName} — failing over to next healthy server...`);
          failoverToNext();
        }
      }, timeoutMs);
    };
    armStallTimer(18000);

    // Mid-playback stall watchdog + fast seek recovery:
    // Ensures far scrubber jumps never stay frozen on video.seeking === true across keyframes.
    let lastProgressAt = Date.now();
    let lastSeenTime = 0;
    let seekRecoveryTimer: number | null = null;
    let seekSecondaryTimer: number | null = null;
    let seekMaxResetTimer: number | null = null;
    let seekFailoverTimer: number | null = null;
    let seekHardReloadedForAt = 0;
    let seekMediaProgressAt = 0;
    let seekLastMediaTime = 0;
    let mediaRecoveryAt = 0;
    let networkRetryTimer: number | null = null;
    let stallNudgedAt = 0;

    const clearSeekRecoveryTimers = () => {
      if (seekRecoveryTimer !== null) {
        clearTimeout(seekRecoveryTimer);
        seekRecoveryTimer = null;
      }
      if (seekSecondaryTimer !== null) {
        clearTimeout(seekSecondaryTimer);
        seekSecondaryTimer = null;
      }
      if (seekMaxResetTimer !== null) {
        clearTimeout(seekMaxResetTimer);
        seekMaxResetTimer = null;
      }
      if (seekFailoverTimer !== null) {
        clearTimeout(seekFailoverTimer);
        seekFailoverTimer = null;
      }
    };

    const armSeekFailoverTimer = () => {
      if (seekFailoverTimer !== null) clearTimeout(seekFailoverTimer);
      seekFailoverTimer = window.setTimeout(() => {
        seekFailoverTimer = null;
        if (cancelled || isPrerollActiveRef.current || isScrubbingRef.current) return;
        if (!video.seeking && !isSeekingMainRef.current) return;
        const now = Date.now();
        if (Math.abs(video.currentTime - seekLastMediaTime) > 0.04) {
          seekLastMediaTime = video.currentTime;
          seekMediaProgressAt = now;
          armSeekFailoverTimer();
          return;
        }
        // Keep waiting while HLS fragments are actively downloading or within 28s of last progress
        if (now - lastHlsProgressAtRef.current < 16_000 || now - seekMediaProgressAt < 28_000) {
          armSeekFailoverTimer();
          return;
        }
        console.warn('[MovieServer] Seek stalled for 28s on', stream.providerName);
        failoverToNext();
      }, 28_000);
    };

    const isTimeInBuffered = (cur: number, pad = 0.2): boolean => {
      try {
        if (!video.buffered) return false;
        for (let i = 0; i < video.buffered.length; i++) {
          if (cur >= video.buffered.start(i) - pad && cur <= video.buffered.end(i) + pad) {
            return true;
          }
        }
      } catch {}
      return false;
    };

    const tryUnstickSeekOrBuffer = (allowHardRecover = false) => {
      if (cancelled || video.ended || isPrerollActiveRef.current || isScrubbingRef.current) return;
      const cur = video.currentTime;
      const now = Date.now();

      // Never abort an actively downloading/appending HLS fragment or MP4 range
      // fetch — killing a healthy far-scrub download mid-flight causes severe lag.
      if (now - lastHlsProgressAtRef.current < 4500) {
        return;
      }

      // Nudge past tiny keyframe/PTS gaps up to 3.5s ahead if buffered exists just beyond cur
      if (video.buffered && video.buffered.length > 0) {
        for (let i = 0; i < video.buffered.length; i++) {
          const start = video.buffered.start(i);
          const end = video.buffered.end(i);
          if (start > cur && start - cur <= 3.5) {
            try {
              video.currentTime = start + 0.04;
              if (!hasUserPausedRef.current) safelyPlayVideo();
            } catch {}
            return;
          }
          if (cur >= start - 0.15 && cur < end - 0.25) {
            if (!hasUserPausedRef.current && video.paused) safelyPlayVideo();
            return;
          }
        }
      }

      // HLS recovery: resume loading at current position if unbuffered & idle
      if (hlsRef.current) {
        if (!isTimeInBuffered(cur, 0.5) && now - lastHlsStartLoadAtRef.current > 3500) {
          lastHlsStartLoadAtRef.current = now;
          try {
            hlsRef.current.startLoad(Math.max(0, cur));
            if (!hasUserPausedRef.current && video.paused) safelyPlayVideo();
          } catch {}
        } else if (allowHardRecover && now - mediaRecoveryAt > 6000) {
          mediaRecoveryAt = now;
          try {
            hlsRef.current.startLoad(Math.max(0, cur));
            if (!hasUserPausedRef.current) safelyPlayVideo();
          } catch {}
        }
        return;
      }

      // Progressive MP4 / native HLS seek recovery: only act after generous wait
      // if network progress actually stalled completely.
      if (video.seeking && isFinite(cur) && now - lastProgressAt > 7000) {
        const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : effectiveDurationRef.current;
        if (!allowHardRecover) {
          const nudge = dur > 0 && cur >= dur - 0.5 ? Math.max(0, cur - 0.12) : cur + 0.08;
          try {
            video.currentTime = nudge;
            if (!hasUserPausedRef.current) safelyPlayVideo();
          } catch {}
        } else if (seekHardReloadedForAt !== lastSeekAtRef.current && now - lastProgressAt > 12_000) {
          seekHardReloadedForAt = lastSeekAtRef.current;
          const resumeAt = Math.max(0, dur > 0 ? Math.min(dur - 0.2, cur) : cur);
          pendingSeekTimeRef.current = resumeAt;
          resumeTargetRef.current = resumeAt;
          initialResumeHandled.current = false;
          try {
            video.load();
            if (!hasUserPausedRef.current) safelyPlayVideo();
          } catch {}
        }
      }
    };

    const onProgressNet = () => {
      const now = Date.now();
      lastProgressAt = now;
      lastHlsProgressAtRef.current = now;
    };

    const onTimeUpdate = () => {
      if (Math.abs(video.currentTime - lastSeenTime) > 0.04) {
        lastSeenTime = video.currentTime;
        lastProgressAt = Date.now();
        lastHlsProgressAtRef.current = Date.now();
        if (video.seeking || isSeekingMainRef.current) {
          seekLastMediaTime = video.currentTime;
          seekMediaProgressAt = Date.now();
          armSeekFailoverTimer();
        }
        if (!video.seeking && isSeekingMainRef.current) {
          isSeekingMainRef.current = false;
          clearSeekRecoveryTimers();
        }
      }
    };
    const onSeekingMain = () => {
      const seekStamp = Date.now();
      isSeekingMainRef.current = true;
      lastSeekAtRef.current = seekStamp;
      lastProgressAt = seekStamp;
      lastHlsProgressAtRef.current = seekStamp;
      seekMediaProgressAt = seekStamp;
      seekLastMediaTime = video.currentTime;
      clearSeekRecoveryTimers();
      armSeekFailoverTimer();
      syncEngineRef.current?.resetHistory();

      // Keep preview HLS alive; it uses a separate low-bitrate instance so main seek isn't starved
      if (hoverSeekTimerRef.current) {
        window.clearTimeout(hoverSeekTimerRef.current);
        hoverSeekTimerRef.current = null;
      }
      previewTargetTimeRef.current = null;

      // Let HLS/browser fetch far segments/ranges undisturbed first; only nudge if truly wedged.
      seekRecoveryTimer = window.setTimeout(() => {
        if (cancelled || lastSeekAtRef.current !== seekStamp) return;
        if (video.seeking || video.readyState < 3) {
          tryUnstickSeekOrBuffer(false);
        }
      }, 4000);
      seekSecondaryTimer = window.setTimeout(() => {
        if (cancelled || lastSeekAtRef.current !== seekStamp) return;
        if (video.seeking || video.readyState < 3) {
          tryUnstickSeekOrBuffer(true);
        }
      }, 11_000);
      seekMaxResetTimer = window.setTimeout(() => {
        if (!cancelled && lastSeekAtRef.current === seekStamp) {
          isSeekingMainRef.current = false;
        }
      }, 14_000);
    };
    const onWaitingMain = () => {
      if (cancelled || isPrerollActiveRef.current || isScrubbingRef.current) return;
      if (seekRecoveryTimer === null) {
        seekRecoveryTimer = window.setTimeout(() => {
          seekRecoveryTimer = null;
          if (!cancelled && !video.paused && video.readyState < 3) {
            tryUnstickSeekOrBuffer(false);
          }
        }, 3800);
      }
    };
    video.addEventListener('progress', onProgressNet);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('seeking', onSeekingMain);
    video.addEventListener('waiting', onWaitingMain);
    video.addEventListener('stalled', onWaitingMain);
    const stallWatchdog = window.setInterval(() => {
      if (cancelled || !streamStarted || video.paused || video.ended || isScrubbingRef.current) return;
      const now = Date.now();
      if (video.seeking || isSeekingMainRef.current || now - lastSeekAtRef.current < 28_000) {
        return;
      }
      if (
        now - lastProgressAt > 12_000 &&
        video.readyState < 3 &&
        (!hlsRef.current || now - lastHlsProgressAtRef.current > 12_000)
      ) {
        // First nudge HLS/player before giving up on FlixHQ or any working server
        if (hlsRef.current && now - stallNudgedAt > 15_000) {
          stallNudgedAt = now;
          lastHlsProgressAtRef.current = now;
          try {
            hlsRef.current.startLoad(Math.max(0, video.currentTime));
            if (!hasUserPausedRef.current) safelyPlayVideo();
          } catch {}
          return;
        }
        if (now - lastProgressAt > 22_000) {
          console.warn('[MovieServer] Playback stalled >22s without recovery on', stream.providerName);
          failoverToNext();
        }
      }
    }, 2500);

    let seekAttemptCount = 0;
    const tryApplyDesiredSeek = () => {
      if (cancelled) return;
      if (
        !pendingSeekTimeRef.current &&
        lastManualSeekRef.current &&
        Date.now() - lastManualSeekRef.current.at < 5000
      ) {
        initialResumeHandled.current = true;
        resumeTargetRef.current = null;
        return;
      }
      const target = pendingSeekTimeRef.current ?? (!initialResumeHandled.current ? resumeTargetRef.current : null);
      if (!target || target <= 5) {
        initialResumeHandled.current = true;
        return;
      }
      if (!video.duration || !isFinite(video.duration) || video.duration <= 0) {
        // Duration not loaded yet — keep resume target intact until metadata/duration arrives
        return;
      }
      if (target >= video.duration - 5) {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        resumeTargetRef.current = null;
        return;
      }
      if (Math.abs(video.currentTime - target) <= 5 || video.currentTime >= target) {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        resumeTargetRef.current = null;
        lastSavedTime.current = video.currentTime;
        if (isFromSavedHistory) {
          setResumeToast({ time: target });
          window.setTimeout(() => setResumeToast(null), 5000);
        }
        return;
      }
      if (video.seekable && video.seekable.length === 0 && video.readyState < 1) {
        return;
      }
      seekAttemptCount += 1;
      try {
        video.currentTime = target;
      } catch {}
      if (seekAttemptCount >= 12) {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        resumeTargetRef.current = null;
      }
    };

    const ensureInitialContinueWatchingEntry = () => {
      // Do not save very short watches (< 30s) to Continue Watching.
      return;
    };

    const onPlaying = () => {
      if (cancelled) return;
      const shouldSkipPreroll =
        effectiveSkipPreroll ||
        Boolean(!initialResumeHandled.current && resumeTargetRef.current && resumeTargetRef.current >= 5) ||
        Boolean(hasPlayedPrerollRef.current[activeEpisodeKey]);
      if (activePrerollRef.current && !shouldSkipPreroll && !isPrerollActiveRef.current) {
        if (isFinite(video.duration) && video.duration > 0) {
          setDuration(video.duration);
        }
        isPrerollActiveRef.current = true;
        hasUserPausedRef.current = false;
        hasUserPausedPrerollRef.current = false;
        try { video.pause(); } catch {}
        setIsPrerollActive(true);
        setIsPrerollPlaying(true);
        return;
      }
      if (isPrerollActiveRef.current) {
        try { video.pause(); } catch {}
        return;
      }
      if (shouldSkipPreroll) {
        hasPlayedPrerollRef.current[activeEpisodeKey] = true;
      }
      streamStarted = true;
      hasStartedPlayingRef.current = true;
      mediaRecoveries = 0;
      networkRecoveries = 0;
      isSeekingMainRef.current = false;
      playingEpisodeKeyRef.current = activeEpisodeKey;
      setSwitchingServerLabel(null);
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      setServerAttempts((prev) =>
        prev.map((item) => (item.id === stream.provider ? { ...item, state: 'connected' } : item))
      );
      setStatus('playing');
      setIsPlaying(true);
      hasUserPausedRef.current = false;
      if (video.videoHeight > 0) {
        setDetectedHeight(video.videoHeight);
      }
      tryApplyDesiredSeek();
      ensureInitialContinueWatchingEntry();
    };

    const onCanPlay = () => {
      if (cancelled) return;
      if (isPrerollActiveRef.current) {
        try { video.pause(); } catch {}
        return;
      }
      // canplay means the server connected and media is decodable — stop the
      // initial-connection failover timer so a slow autoplay never kills a healthy stream.
      streamStarted = true;
      hasStartedPlayingRef.current = true;
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
      setSwitchingServerLabel(null);
      setStatus('playing');
      tryApplyDesiredSeek();
      if (!hasUserPausedRef.current && video.paused && !isScrubbingRef.current) {
        safelyPlayVideo();
      }
      if (hasStartedPlayingRef.current) {
        ensureInitialContinueWatchingEntry();
      }
    };

    const onSeeked = () => {
      if (cancelled) return;
      isSeekingMainRef.current = false;
      clearSeekRecoveryTimers();
      syncEngineRef.current?.resetHistory();
      lastProgressAt = Date.now();
      lastHlsProgressAtRef.current = Date.now();
      tryApplyDesiredSeek();
      if (!hasUserPausedRef.current && video.paused && !isPrerollActiveRef.current && !isScrubbingRef.current) {
        safelyPlayVideo();
      }
    };

    const onNativeError = () => {
      if (hlsRef.current && stream.type === 'hls') return;
      console.warn('[MovieServer] Native video element error on', stream.providerName);
      failoverToNext();
    };

    const onPlayEvent = () => { if (!isPrerollActiveRef.current) setIsPlaying(true); };
    const onPauseEvent = () => { if (!isPrerollActiveRef.current) setIsPlaying(false); };
    video.addEventListener('play', onPlayEvent);
    video.addEventListener('pause', onPauseEvent);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onNativeError);

    const cleanups: Array<() => void> = [];
    // Proxy token URLs already point at our stream-through proxy
    // with upstream headers bound server-side — use them as-is.
    // Play direct HLS URLs straight through Video.js 10 (no proxy delay).
    // Only proxy when custom upstream headers are required or the URL is already a proxy link.
    const isFrostProxy = stream.url.startsWith('/api/movie-server/proxy?');
    const needsHeaders = stream.headers && Object.keys(stream.headers).filter((k) => !k.startsWith('__')).length > 0;
    let proxied = stream.url;
    if (isFrostProxy || needsHeaders) {
      proxied = isFrostProxy
        ? stream.url
        : `/api/movie-server/proxy?url=${encodeURIComponent(stream.url)}&headers=${encodeURIComponent(JSON.stringify(stream.headers || {}))}`;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (stream.type === 'hls') {
      const syncAdapterLevels = () => {
        if (cancelled) return;
        const adapter = hlsAdapterRef.current;
        const engine = adapter?.engine as any;
        const rawLevels: Array<{ height?: number; bitrate?: number; width?: number }> = Array.isArray(engine?.levels)
          ? engine.levels
          : [];

        if (rawLevels.length > 0) {
          const byHeight = new Map<number, { id: number; height: number; bitrate: number }>();
          rawLevels.forEach((lvl, idx) => {
            const h = Number(lvl?.height || 0);
            if (h <= 0) return;
            const br = Number(lvl?.bitrate || 0);
            const prev = byHeight.get(h);
            if (!prev || br > prev.bitrate) {
              byHeight.set(h, { id: idx, height: h, bitrate: br });
            }
          });
          const deduped = Array.from(byHeight.values()).sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
          if (deduped.length > 0) {
            setHlsLevels(deduped);
            const activeValid =
              selectedQualityRef.current !== null
                ? deduped.find((d) => d.id === selectedQualityRef.current)
                : undefined;
            const target = activeValid || pickForcedQualityLevel(deduped, preferredQualityHeightRef.current) || deduped[0];
            if (target) {
              try {
                if (engine.currentLevel !== target.id) engine.currentLevel = target.id;
                if (engine.nextLevel !== target.id) engine.nextLevel = target.id;
                if (engine.loadLevel !== target.id) engine.loadLevel = target.id;
              } catch {}
              if (adapter?.videoRenditions) {
                try {
                  const rList = adapter.videoRenditions;
                  for (let i = 0; i < rList.length; i++) {
                    const r = rList[i];
                    if (r && (r.id === `${target.id}` || i === target.id || Number(r.height) === target.height)) {
                      r.selected = true;
                      break;
                    }
                  }
                } catch {}
              }
              if (hlsRef.current) {
                hlsRef.current.levels = rawLevels.map((l) => ({
                  height: Number(l?.height || 0),
                  bitrate: Number(l?.bitrate || 0),
                }));
                hlsRef.current.currentLevel = target.id;
              }
              if (selectedQualityRef.current !== target.id) {
                setSelectedQuality(target.id);
              }
              setDetectedHeight(target.height);
              return;
            }
          }
          const curIdx = typeof engine?.currentLevel === 'number' && engine.currentLevel >= 0
            ? engine.currentLevel
            : typeof engine?.nextLevel === 'number' && engine.nextLevel >= 0
              ? engine.nextLevel
              : -1;
          const curLvl = curIdx >= 0 ? rawLevels[curIdx] : null;
          if (curLvl?.height && curLvl.height > 0) {
            setDetectedHeight(curLvl.height);
          }
          return;
        }

        // Fallback to Video.js 10 videoRenditions if engine isn't populated directly
        const renditions = adapter?.videoRenditions;
        if (renditions && renditions.length > 0) {
          const byHeight = new Map<number, { id: number; height: number; bitrate: number }>();
          for (let i = 0; i < renditions.length; i++) {
            const r = renditions[i];
            const h = Number(r?.height || 0);
            if (h <= 0) continue;
            const br = Number(r?.bitrate || 0);
            const idNum = r?.id !== undefined && Number.isFinite(Number(r.id)) ? Number(r.id) : i;
            const prev = byHeight.get(h);
            if (!prev || br > prev.bitrate) {
              byHeight.set(h, { id: idNum, height: h, bitrate: br });
            }
          }
          const deduped = Array.from(byHeight.values()).sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
          if (deduped.length > 0) {
            setHlsLevels(deduped);
            const activeValid =
              selectedQualityRef.current !== null
                ? deduped.find((d) => d.id === selectedQualityRef.current)
                : undefined;
            const target = activeValid || pickForcedQualityLevel(deduped, preferredQualityHeightRef.current) || deduped[0];
            if (target) {
              try {
                for (let i = 0; i < renditions.length; i++) {
                  const r = renditions[i];
                  if (r && (r.id === `${target.id}` || i === target.id || Number(r.height) === target.height)) {
                    r.selected = true;
                    break;
                  }
                }
              } catch {}
              if (selectedQualityRef.current !== target.id) {
                setSelectedQuality(target.id);
              }
              setDetectedHeight(target.height);
            }
          }
        }
      };

      const markHlsActive = () => {
        if (cancelled) return;
        const now = Date.now();
        lastHlsProgressAtRef.current = now;
        lastProgressAt = now;
        networkRecoveries = 0;
      };
      const hls = makeVideojsHlsHandle(setVideojsSource, markHlsActive);
      hlsRef.current = hls;
      hls.loadSource(proxied);

      // Attach listeners onto the underlying hls.js engine once Video.js mounts it
      let attachedEngine: any = null;
      const attachEngineEvents = () => {
        if (cancelled) return;
        const engine = hlsAdapterRef.current?.engine as any;
        if (engine && engine !== attachedEngine) {
          attachedEngine = engine;
          const onManifest = () => {
            if (!cancelled) syncAdapterLevels();
          };
          const onLevelSwitch = (_evt: unknown, data?: { level?: number }) => {
            if (cancelled) return;
            syncAdapterLevels();
            if (typeof data?.level === 'number' && data.level >= 0 && engine.levels?.[data.level]?.height) {
              setDetectedHeight(engine.levels[data.level].height);
            }
          };
          engine.on?.('hlsManifestParsed', onManifest);
          engine.on?.('hlsLevelsUpdated', onManifest);
          engine.on?.('hlsLevelLoaded', onManifest);
          engine.on?.('hlsLevelSwitched', onLevelSwitch);
          syncAdapterLevels();
          cleanups.push(() => {
            engine.off?.('hlsManifestParsed', onManifest);
            engine.off?.('hlsLevelsUpdated', onManifest);
            engine.off?.('hlsLevelLoaded', onManifest);
            engine.off?.('hlsLevelSwitched', onLevelSwitch);
          });
        } else {
          syncAdapterLevels();
        }
      };

      const levelSyncTimer = window.setInterval(() => {
        if (cancelled) return;
        attachEngineEvents();
      }, 450);

      // Duration/rendered height come from the Video.js 10 media element's metadata
      const onMeta = () => {
        if (cancelled) return;
        attachEngineEvents();
        if (video.videoHeight) setDetectedHeight(video.videoHeight);
        if (desiredResume && desiredResume > 5 && video.currentTime < desiredResume - 3) {
          try { video.currentTime = desiredResume; } catch {}
        }
        safelyPlayVideo();
      };
      video.addEventListener('loadedmetadata', onMeta);
      // HLS load failure recovery via Video.js 10 source reload
      const onErr = () => {
        if (cancelled || hlsRef.current !== hls) return;
        if (networkRecoveries < 4) {
          networkRecoveries += 1;
          if (networkRetryTimer !== null) clearTimeout(networkRetryTimer);
          networkRetryTimer = window.setTimeout(() => {
            networkRetryTimer = null;
            if (cancelled || hlsRef.current !== hls) return;
            hls.startLoad(isFinite(video.currentTime) ? video.currentTime : undefined);
          }, Math.min(1600, networkRecoveries * 300));
        } else {
          failoverToNext();
        }
      };
      video.addEventListener('error', onErr);
      cleanups.push(() => {
        window.clearInterval(levelSyncTimer);
        video.removeEventListener('loadedmetadata', onMeta);
        video.removeEventListener('error', onErr);
      });
    } else {
      setVideojsSource(null);
      video.src = proxied;
      video.load();
      safelyPlayVideo();
    }

    if (desiredResume && desiredResume > 5) {
      pendingSeekTimeRef.current = desiredResume;
      resumeTargetRef.current = desiredResume;
      initialResumeHandled.current = false;
    }
    safelyPlayVideo();

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => { try { fn(); } catch {} });
      if (networkRetryTimer !== null) {
        clearTimeout(networkRetryTimer);
        networkRetryTimer = null;
      }
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      clearSeekRecoveryTimers();
      window.clearInterval(stallWatchdog);
      video.removeEventListener('progress', onProgressNet);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('seeking', onSeekingMain);
      video.removeEventListener('waiting', onWaitingMain);
      video.removeEventListener('stalled', onWaitingMain);
      if (stallTimer) clearTimeout(stallTimer);
      if (autoRetryTimer !== null) {
        clearTimeout(autoRetryTimer);
        autoRetryTimer = null;
      }
      // Save live video position BEFORE stopCurrentPlayback resets video.currentTime to 0
      if (
        video.currentTime > 5 &&
        isFinite(video.currentTime) &&
        playingEpisodeKeyRef.current === activeEpisodeKey
      ) {
        pendingSeekTimeRef.current = video.currentTime;
        resumeTargetRef.current = video.currentTime;
        initialResumeHandled.current = false;
        if (video.duration && isFinite(video.duration)) {
          latestSnapshotRef.current = {
            episodeKey: activeEpisodeKey,
            currentTime: video.currentTime,
            duration: video.duration,
            season,
            episode,
          };
        }
      }
      video.removeEventListener('play', onPlayEvent);
      video.removeEventListener('pause', onPauseEvent);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onNativeError);
      stopCurrentPlayback();
    };
  }, [activeStreamUrl, manualServerReloadSeq, media.id, isTV, season, episode, activeEpisodeKey, stopCurrentPlayback, getPreservedResumeTime]);

  // ---------- Load Selected Caption File ----------
  useEffect(() => {
    const video = videoRef.current;
    if (video?.textTracks) {
      for (let i = 0; i < video.textTracks.length; i++) {
        video.textTracks[i].mode = 'disabled';
      }
    }

    if (selectedCaptionId === 'off') {
      setCaptionCues([]);
      setActiveCueText(null);
      return;
    }

    if (selectedCaptionId.startsWith('hls-sub-')) {
      setCaptionCues([]);
      setActiveCueText(null);
      return;
    }

    const caption = captionsList.find((c) => c.id === selectedCaptionId);
    if (!caption || !caption.url) return;

    let cancelled = false;
    const hintReferer = captionRefererMapRef.current.get(caption.url) || '';
    const vttProxyUrl =
      `/api/movie-server/caption?url=${encodeURIComponent(caption.url)}` +
      (hintReferer ? `&referer=${encodeURIComponent(hintReferer)}` : '') +
      `&v=3`;

    fetch(vttProxyUrl)
      .then((r) => (r.ok ? r.text() : ''))
      .then((text) => {
        if (cancelled) return;
        const cues = text ? parseVttCues(text) : [];
        if (cues.length === 0) {
          // Mark empty/broken caption file and silently fall back to the next best working track
          failedCaptionIdsRef.current.add(caption.id);
          const fallback = captionsList.find(
            (c) => c.id !== caption.id && !failedCaptionIdsRef.current.has(c.id)
          );
          if (fallback) {
            setSelectedCaptionId(fallback.id);
            return;
          }
          setCaptionCues([]);
          return;
        }
        setCaptionCues(cues);
      })
      .catch(() => {
        if (cancelled) return;
        failedCaptionIdsRef.current.add(caption.id);
        const fallback = captionsList.find(
          (c) => c.id !== caption.id && !failedCaptionIdsRef.current.has(c.id)
        );
        if (fallback) {
          setSelectedCaptionId(fallback.id);
        } else {
          setCaptionCues([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCaptionId, captionsList]);

  // ---------- Acoustic & Offset-Aware Caption Sync ----------

  const syncActiveMovieCue = useCallback(() => {
    if (isPrerollActiveRef.current || selectedCaptionId === 'off') {
      setActiveCueText(null);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    const offset = subtitleOffsetRef.current;
    const effectiveNow = Math.max(0, video.currentTime - offset);

    if (selectedCaptionId.startsWith('hls-sub-')) {
      const tracks = video.textTracks;
      if (!tracks || tracks.length === 0) {
        setActiveCueText(null);
        return;
      }
      const targetIdx = parseInt(selectedCaptionId.replace('hls-sub-', ''), 10);
      const selectedCap = captionsList.find((c) => c.id === selectedCaptionId);
      let activeLines: string[] = [];

      // Match the exact selected HLS caption first. Avoid silently choosing a
      // different English track just because it appears first in textTracks.
      let matchedTrack: TextTrack | null = null;
      const selectedLabel = (selectedCap?.label || '').trim().toLowerCase();
      const selectedLang = (selectedCap?.lang || 'en').trim().toLowerCase();

      if (selectedLabel) {
        for (let i = 0; i < tracks.length; i++) {
          const trackLabel = (tracks[i].label || '').trim().toLowerCase();
          if (trackLabel && (trackLabel === selectedLabel || selectedLabel.includes(trackLabel) || trackLabel.includes(selectedLabel))) {
            matchedTrack = tracks[i];
            break;
          }
        }
      }

      if (!matchedTrack && Number.isFinite(targetIdx) && tracks[targetIdx]) {
        const indexedTrack = tracks[targetIdx];
        const indexedLang = (indexedTrack.language || '').toLowerCase();
        if (!indexedLang || indexedLang === selectedLang || indexedLang.startsWith(selectedLang)) {
          matchedTrack = indexedTrack;
        }
      }

      if (!matchedTrack) {
        for (let i = 0; i < tracks.length; i++) {
          const trackLang = (tracks[i].language || '').toLowerCase();
          if (trackLang === selectedLang || trackLang.startsWith(selectedLang)) {
            matchedTrack = tracks[i];
            break;
          }
        }
      }
      if (!matchedTrack) {
        setActiveCueText(null);
        return;
      }

      for (let i = 0; i < tracks.length; i++) {
        if (tracks[i] === matchedTrack) {
          if (tracks[i].mode !== 'hidden') tracks[i].mode = 'hidden';
        } else if (tracks[i].mode !== 'disabled') {
          tracks[i].mode = 'disabled';
        }
      }

      // Scan full cue list when an offset is active so shifted embedded HLS cues display accurately
      const cueSource = Math.abs(offset) >= 0.025 && matchedTrack.cues && matchedTrack.cues.length > 0
        ? matchedTrack.cues
        : matchedTrack.activeCues;

      if (cueSource && cueSource.length > 0) {
        const uniqueActive: Array<{ startTime: number; endTime: number; text: string }> = [];
        const seenCueKeys = new Set<string>();

        for (let j = 0; j < cueSource.length; j++) {
          const cue = cueSource[j] as VTTCue;
          if (effectiveNow < cue.startTime || effectiveNow >= cue.endTime) continue;
          const cleaned = cleanCaptionText(cue.text || '');
          if (!cleaned) continue;
          const key = `${Math.round(cue.startTime * 100)}:${Math.round(cue.endTime * 100)}:${normalizeCueCompare(cleaned)}`;
          if (seenCueKeys.has(key)) continue;
          seenCueKeys.add(key);
          uniqueActive.push({ startTime: cue.startTime, endTime: cue.endTime, text: cleaned });
        }

        if (uniqueActive.length > 0) {
          uniqueActive.sort((a, b) => a.startTime - b.startTime || a.endTime - b.endTime);
          const latestStart = uniqueActive[uniqueActive.length - 1].startTime;
          const primaryGroup = dropContainedCueItems(
            uniqueActive.filter((c) => Math.abs(c.startTime - latestStart) <= 0.15)
          );

          const rawLines: string[] = [];
          for (const cue of primaryGroup) {
            const intraCleaned = stripIntraCueDuplicatePhrase(cue.text);
            const seg = getLongCueSegmentAtTime(intraCleaned, cue.startTime, cue.endTime, effectiveNow);
            for (const line of seg.split('\n')) {
              if (line.trim()) rawLines.push(line.trim());
            }
          }
          activeLines = deduplicateLiveCueLines(rawLines);
        }
      }
      const combined = activeLines.length > 0 ? stripIntraCueDuplicatePhrase(activeLines.join('\n')) : null;
      setActiveCueText((prev) => (prev === combined ? prev : combined));
      return;
    }

    if (captionCues.length > 0) {
      const nextText = getActiveCueTextAtTime(captionCues, effectiveNow);
      setActiveCueText((prev) => (prev === nextText ? prev : nextText));
    } else {
      setActiveCueText(null);
    }
  }, [selectedCaptionId, captionCues, captionsList]);

  // Refresh cue display immediately when timing offset changes (even while paused)
  useEffect(() => {
    syncActiveMovieCue();
  }, [subtitleOffset, syncActiveMovieCue]);

  // Continuous requestAnimationFrame sync loop (no React re-render unless text changes)
  useEffect(() => {
    syncActiveMovieCue();
    if (selectedCaptionId === 'off' || isPrerollActive) return;

    let rafId: number | null = null;
    const video = videoRef.current;
    const tick = () => {
      syncActiveMovieCue();
      if (video && !video.paused && !video.ended) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    const startRaf = () => {
      if (rafId === null && video && !video.paused && !video.ended) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    const stopRaf = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    if (video) {
      startRaf();
      video.addEventListener('play', startRaf);
      video.addEventListener('playing', startRaf);
      video.addEventListener('pause', stopRaf);
      video.addEventListener('ended', stopRaf);
      video.addEventListener('seeking', syncActiveMovieCue);
      video.addEventListener('seeked', syncActiveMovieCue);
      video.addEventListener('ratechange', syncActiveMovieCue);
    }

    const tracks = video?.textTracks;
    const attach = () => {
      if (!tracks) return;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].removeEventListener('cuechange', syncActiveMovieCue);
        tracks[i].addEventListener('cuechange', syncActiveMovieCue);
      }
    };
    attach();
    if (tracks) {
      tracks.addEventListener('addtrack', attach);
      tracks.addEventListener('change', syncActiveMovieCue);
    }
    return () => {
      stopRaf();
      if (video) {
        video.removeEventListener('play', startRaf);
        video.removeEventListener('playing', startRaf);
        video.removeEventListener('pause', stopRaf);
        video.removeEventListener('ended', stopRaf);
        video.removeEventListener('seeking', syncActiveMovieCue);
        video.removeEventListener('seeked', syncActiveMovieCue);
        video.removeEventListener('ratechange', syncActiveMovieCue);
      }
      if (tracks) {
        tracks.removeEventListener('addtrack', attach);
        tracks.removeEventListener('change', syncActiveMovieCue);
        for (let i = 0; i < tracks.length; i++) {
          tracks[i].removeEventListener('cuechange', syncActiveMovieCue);
        }
      }
    };
  }, [syncActiveMovieCue, selectedCaptionId, isPrerollActive]);

  // ---------- Sync Current Time with Caption Cues & Continue Watching ----------
  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;

    // Never process or save time updates if video is not actively playing the current episode
    if (playingEpisodeKeyRef.current !== activeEpisodeKey || !hasStartedPlayingRef.current) {
      return;
    }

    const cur = video.currentTime;
    const manualSeek = lastManualSeekRef.current;
    const isSettlingManualSeek =
      Boolean(
        (isSeekingMainRef.current || video.seeking) &&
        manualSeek &&
        Date.now() - manualSeek.at < 2000 &&
        Math.abs(cur - manualSeek.time) > 2
      );
    if (!isScrubbingRef.current && !isSettlingManualSeek && initialResumeHandled.current) {
      setCurrentTime(cur);
    }

    // Keep subtitles tightly locked to video time
    syncActiveMovieCue();

    // Never overwrite saved Continue Watching progress while still seeking to resume point or mid-scrub
    if (!initialResumeHandled.current || isScrubbingRef.current) {
      const target = pendingSeekTimeRef.current ?? resumeTargetRef.current;
      if (target && target > 5 && video.duration && isFinite(video.duration) && target < video.duration - 5) {
        if (Math.abs(cur - target) <= 5 || cur >= target) {
          initialResumeHandled.current = true;
          pendingSeekTimeRef.current = null;
          resumeTargetRef.current = null;
          lastSavedTime.current = cur;
          if (!isScrubbingRef.current) setCurrentTime(cur);
        } else if (cur < target - 5 && !lastManualSeekRef.current) {
          try {
            video.currentTime = target;
          } catch {}
        }
      } else {
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        resumeTargetRef.current = null;
      }
      return;
    }

    if (video.duration && isFinite(video.duration) && video.duration > 0) {
      latestSnapshotRef.current = {
        episodeKey: activeEpisodeKey,
        currentTime: cur,
        duration: video.duration,
        season,
        episode,
      };
      if (cur >= 30 && Math.abs(cur - lastSavedTime.current) > 2) {
        lastSavedTime.current = cur;
        const creditsTargetEnd = skipSegments.postCredits?.start ?? skipSegments.credits?.end ?? null;
        const postCreditsFlag = Boolean(
          skipSegments.credits &&
            (skipSegments.postCredits || (creditsTargetEnd !== null && video.duration > 60 && video.duration - creditsTargetEnd >= 12))
        );
        watchHistoryService.saveProgress(media, cur, video.duration, isTV, season, episode, {
          creditsStart: skipSegments.credits?.start ?? null,
          creditsEnd: creditsTargetEnd,
          hasPostCredits: postCreditsFlag,
        });
      }
    }
  };

  const handleProgress = () => {
    const video = videoRef.current;
    if (!video || !video.buffered.length) return;
    try {
      const end = video.buffered.end(video.buffered.length - 1);
      setBufferedTime(end);
    } catch {}
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.videoHeight > 0) {
      setDetectedHeight(video.videoHeight);
    }
    if (isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
      const target = pendingSeekTimeRef.current ?? (!initialResumeHandled.current ? resumeTargetRef.current : null);
      if (target && target > 5 && target < video.duration - 5 && Math.abs(video.currentTime - target) > 4) {
        try {
          video.currentTime = target;
        } catch {}
      }
    }
  };

  // Save Progress on pause (immediately sync remote too)
  const handlePause = () => {
    if (isPrerollActiveRef.current) return;
    setIsPlaying(false);
    hasUserPausedRef.current = true;
    const video = videoRef.current;
    if (video && initialResumeHandled.current && !isScrubbingRef.current && video.duration && isFinite(video.duration) && video.currentTime >= 1) {
      latestSnapshotRef.current = {
        episodeKey: activeEpisodeKey,
        currentTime: video.currentTime,
        duration: video.duration,
        season,
        episode,
      };
      watchHistoryService.saveProgress(media, video.currentTime, video.duration, isTV, season, episode, {
        forceImmediate: true,
      });
    }
  };

  // ---------- Player Controls Handlers ----------
  const togglePlay = () => {
    if (isPrerollActiveRef.current) {
      togglePrerollPlay();
      return;
    }
    if (status === 'loading') return;
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const skip = (delta: number) => {
    if (isPrerollActiveRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    // Clear any initial auto-resume lock so it never snaps time back after user skips
    initialResumeHandled.current = true;
    pendingSeekTimeRef.current = null;
    resumeTargetRef.current = null;

    const now = Date.now();
    const recentManual =
      lastManualSeekRef.current && now - lastManualSeekRef.current.at < 700
        ? lastManualSeekRef.current.time
        : null;
    const baseTime = recentManual !== null ? recentManual : (isFinite(video.currentTime) ? video.currentTime : 0);
    const hasValidDuration = Boolean(
      (video.duration && isFinite(video.duration) && video.duration > 0) ||
      effectiveDurationRef.current > 0
    );
    const activeDur =
      video.duration && isFinite(video.duration) && video.duration > 0
        ? video.duration
        : effectiveDurationRef.current;
    const maxTime = hasValidDuration
      ? Math.max(0, activeDur > 1 ? activeDur - 0.15 : activeDur)
      : Math.max(baseTime + Math.max(0, delta), 0);
    const nextPos = Math.max(0, Math.min(maxTime, baseTime + delta));

    lastManualSeekRef.current = { time: nextPos, at: now };
    lastSeekAtRef.current = now;
    isSeekingMainRef.current = true;
    setCurrentTime(nextPos);
    if (hoverSeekTimerRef.current) {
      window.clearTimeout(hoverSeekTimerRef.current);
      hoverSeekTimerRef.current = null;
    }
    previewTargetTimeRef.current = null;
    try {
      video.currentTime = nextPos;
      if (!hasUserPausedRef.current && video.paused) {
        void video.play().catch(() => {});
      }
    } catch {}

    if (activeDur > 0 && nextPos >= 5) {
      lastSavedTime.current = nextPos;
      latestSnapshotRef.current = {
        episodeKey: activeEpisodeKey,
        currentTime: nextPos,
        duration: activeDur,
        season,
        episode,
      };
      const creditsTargetEnd = skipSegments.postCredits?.start ?? skipSegments.credits?.end ?? null;
      const postCreditsFlag = Boolean(
        skipSegments.credits &&
          (skipSegments.postCredits || (creditsTargetEnd !== null && activeDur > 60 && activeDur - creditsTargetEnd >= 12))
      );
      if (hasVideoEnded && nextPos < activeDur - 12) {
        setHasVideoEnded(false);
        setEndedCountdown(null);
      }
      watchHistoryService.saveProgress(media, nextPos, activeDur, isTV, season, episode, {
        forceImmediate: true,
        creditsStart: skipSegments.credits?.start ?? null,
        creditsEnd: creditsTargetEnd,
        hasPostCredits: postCreditsFlag,
      });
    }
  };

  const setVolumeLevel = (nextRaw: number) => {
    const next = Math.max(0, Math.min(1, nextRaw));
    const video = videoRef.current;
    if (video) {
      video.muted = next === 0;
      video.volume = next;
    }
    const pv = prerollVideoRef.current;
    if (pv) {
      pv.muted = next === 0;
      pv.volume = next;
    }
    if (next > 0) {
      prevVolumeRef.current = next;
    }
    setVolume(next);
    setIsMuted(next === 0);
  };

  const changeVolume = (delta: number) => {
    const video = videoRef.current;
    const base = video ? (video.muted ? 0 : video.volume) : (isMuted ? 0 : volume);
    setVolumeLevel(base + delta);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    const pv = prerollVideoRef.current;
    const currentlyMuted = isPrerollActiveRef.current && pv ? pv.muted || pv.volume === 0 : Boolean(video && (video.muted || video.volume === 0));
    if (currentlyMuted) {
      const restored = prevVolumeRef.current > 0.02 ? prevVolumeRef.current : 0.75;
      if (video) {
        video.muted = false;
        video.volume = restored;
      }
      if (pv) {
        pv.muted = false;
        pv.volume = restored;
      }
      setVolume(restored);
      setIsMuted(false);
    } else {
      prevVolumeRef.current = (isPrerollActiveRef.current && pv ? pv.volume : video?.volume) || volume || 1;
      if (video) video.muted = true;
      if (pv) pv.muted = true;
      setIsMuted(true);
    }
  };

  const updateVolumeFromClientX = (clientX: number) => {
    const track = volumeTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setVolumeLevel(ratio);
  };

  const handleVolumePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingVolume(true);
    updateVolumeFromClientX(e.clientX);

    const onPointerMove = (moveEvent: PointerEvent) => {
      updateVolumeFromClientX(moveEvent.clientX);
    };
    const onPointerUp = () => {
      setIsDraggingVolume(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const toggleFullscreen = () => {
    const target = containerRef.current;
    if (!target) return;
    if (!document.fullscreenElement) {
      target.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const toggleCaptionsQuick = () => {
    if (selectedCaptionId !== 'off') {
      setSelectedCaptionId('off');
      preferredSubtitleLangRef.current = 'off';
    } else if (captionsList.length > 0) {
      const en =
        captionsList.find((c) => /^(en|eng|english)$/i.test(c.lang || '') || /english/i.test(c.label || '')) ||
        captionsList[0];
      setSelectedCaptionId(en.id);
      preferredSubtitleLangRef.current = en.lang || 'en';
    }
  };

  const handleRateChange = (rate: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    setPlaybackRate(rate);
    setShowSettingsMenu(false);
  };

  const handleQualityChange = (levelId: number) => {
    const adapter = hlsAdapterRef.current;
    const engine = adapter?.engine as any;
    const hls = hlsRef.current;
    const matchedLvl =
      hlsLevels.find((l) => l.id === levelId) ||
      (engine?.levels?.[levelId] ? { id: levelId, height: Number(engine.levels[levelId].height || 0) } : null);

    if (matchedLvl?.height && matchedLvl.height > 0) {
      preferredQualityHeightRef.current = matchedLvl.height;
      setDetectedHeight(matchedLvl.height);
    }

    if (engine) {
      try {
        engine.currentLevel = levelId;
        engine.nextLevel = levelId;
        engine.loadLevel = levelId;
      } catch {}
      if (adapter?.videoRenditions) {
        try {
          const rList = adapter.videoRenditions;
          for (let i = 0; i < rList.length; i++) {
            const r = rList[i];
            if (r) {
              r.selected = r.id === `${levelId}` || i === levelId || (matchedLvl?.height ? Number(r.height) === matchedLvl.height : false);
            }
          }
        } catch {}
      }
    }

    if (hls) {
      try {
        hls.currentLevel = levelId;
      } catch {}
    }

    setSelectedQuality(levelId);
    setShowSettingsMenu(false);
  };

  // Change resolution ONLY on the current connection — never switches servers,
  // never changes stream source, and never reconnects/reloads the player.
  const handleResolutionHeightChange = (height: number) => {
    preferredQualityHeightRef.current = height;
    const engine = hlsAdapterRef.current?.engine as any;

    // Live HLS adaptive levels switch quality in-place on the same connection.
    let levelId: number | null = null;
    if (hlsLevels.length > 0) {
      const match = hlsLevels.find((l) => Math.abs(l.height - height) <= 120);
      if (match) levelId = match.id;
    }
    if (levelId === null && Array.isArray(engine?.levels) && engine.levels.length > 0) {
      let bestId = -1;
      let bestDiff = Infinity;
      engine.levels.forEach((lvl: any, idx: number) => {
        const h = Number(lvl?.height || 0);
        if (h > 0 && Math.abs(h - height) < bestDiff) {
          bestDiff = Math.abs(h - height);
          bestId = idx;
        }
      });
      if (bestId >= 0 && bestDiff <= 180) levelId = bestId;
    }
    if (levelId !== null) {
      handleQualityChange(levelId);
      return;
    }
    const list = streamsRef.current.length ? streamsRef.current : streams;
    const cur = list[currentStreamIndex];
    const idx = list.findIndex((s) => s !== cur && streamMatchesSameServer(s, cur) && getStreamResolutionHeight(s) === height);
    if (idx >= 0) {
      const preserved = getPreservedResumeTime();
      if (preserved && preserved > 5) {
        pendingSeekTimeRef.current = preserved;
        resumeTargetRef.current = preserved;
        initialResumeHandled.current = false;
      }
      failedStreamUrlsRef.current.delete(list[idx].url);
      activePlaybackUrlRef.current = '';
      isResolutionSwitchRef.current = true;
      setCurrentStreamIndex(idx);
    }
    setShowSettingsMenu(false);
  };

  // ---------- Timeline Scrubbing (RAF-throttled drag + clean release seek without aborting HLS fetches) ----------
  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPrerollActiveRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const totalDur = effectiveDurationRef.current || duration;
    if (!totalDur || !isFinite(totalDur)) return;
    e.preventDefault();
    const trackEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      trackEl.setPointerCapture(pointerId);
    } catch {}

    const rect = trackEl.getBoundingClientRect();
    const safeMax = Math.max(0, totalDur > 1 ? totalDur - 0.15 : totalDur);
    const calcPct = (clientX: number) =>
      rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
    let latestPct = calcPct(e.clientX);
    let latestTarget = Math.max(0, Math.min(safeMax, latestPct * totalDur));
    let dragRafId: number | null = null;

    if (hoverSeekTimerRef.current) {
      window.clearTimeout(hoverSeekTimerRef.current);
      hoverSeekTimerRef.current = null;
    }

    isScrubbingRef.current = true;
    setIsScrubbing(true);
    setCurrentTime(latestTarget);
    setHoverPosition(latestPct * 100);
    setHoverTime(latestTarget);

    const onPointerMove = (moveEvent: PointerEvent) => {
      latestPct = calcPct(moveEvent.clientX);
      latestTarget = Math.max(0, Math.min(safeMax, latestPct * totalDur));
      if (dragRafId === null) {
        dragRafId = window.requestAnimationFrame(() => {
          dragRafId = null;
          if (!isScrubbingRef.current) return;
          setCurrentTime(latestTarget);
          setHoverPosition(latestPct * 100);
          setHoverTime(latestTarget);
          const v = videoRef.current;
          if (v && Math.abs(v.currentTime - latestTarget) > 0.35) {
            try { v.currentTime = latestTarget; } catch {}
          }
        });
      }
    };

    const commitScrubSeek = () => {
      if (!isScrubbingRef.current) return;
      if (dragRafId !== null) {
        window.cancelAnimationFrame(dragRafId);
        dragRafId = null;
      }
      isScrubbingRef.current = false;
      setIsScrubbing(false);
      try {
        trackEl.releasePointerCapture(pointerId);
      } catch {}
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', commitScrubSeek);
      window.removeEventListener('pointercancel', commitScrubSeek);
      window.removeEventListener('blur', commitScrubSeek);

      setCurrentTime(latestTarget);
      const video = videoRef.current;
      if (video) {
        const now = Date.now();
        initialResumeHandled.current = true;
        pendingSeekTimeRef.current = null;
        resumeTargetRef.current = null;
        lastManualSeekRef.current = { time: latestTarget, at: now };
        lastSeekAtRef.current = now;
        lastHlsProgressAtRef.current = now;
        isSeekingMainRef.current = true;
        syncEngineRef.current?.resetHistory();
        if (hoverSeekTimerRef.current) {
          window.clearTimeout(hoverSeekTimerRef.current);
          hoverSeekTimerRef.current = null;
        }
        // Keep the preview HLS alive so subsequent hover/scrub thumbnails remain instant

        try {
          video.currentTime = latestTarget;
          if (!hasUserPausedRef.current && video.paused) {
            void video.play().catch(() => {});
          }
          // If the target position isn't buffered and HLS stalled while paused, gently restart loading once
          const hls = hlsRef.current;
          if (hls) {
            window.setTimeout(() => {
              if (videoRef.current !== video) return;
              let inBuf = false;
              try {
                for (let i = 0; i < video.buffered.length; i++) {
                  if (latestTarget >= video.buffered.start(i) - 0.5 && latestTarget <= video.buffered.end(i) + 0.5) {
                    inBuf = true;
                    break;
                  }
                }
              } catch {}
              if (!inBuf && Date.now() - lastHlsProgressAtRef.current > 150 && hlsRef.current === hls) {
                try { hls.startLoad(latestTarget); } catch {}
              }
            }, 120);
          }
        } catch {}

        if (totalDur > 0 && latestTarget >= 5) {
          lastSavedTime.current = latestTarget;
          latestSnapshotRef.current = {
            episodeKey: activeEpisodeKey,
            currentTime: latestTarget,
            duration: totalDur,
            season,
            episode,
          };
          watchHistoryService.saveProgress(media, latestTarget, totalDur, isTV, season, episode, {
            forceImmediate: true,
          });
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', commitScrubSeek);
    window.addEventListener('pointercancel', commitScrubSeek);
    window.addEventListener('blur', commitScrubSeek);
  };

  const handleTimelineMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const totalDur = effectiveDurationRef.current || duration;
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverPosition(pos * 100);
    setHoverTime(pos * totalDur);
  };

  const currentEpMeta = isTV
    ? activeSeasonEpisodes.find((ep) => ep.episode_number === episode)
    : null;

  const toImgUrl = (p: string | null | undefined) =>
    !p || (!/^https?:\/\//i.test(p) && !p.startsWith('/api/watchmode/artwork') && !p.startsWith('/assets/')) ? null : p;

  // Soft blurred backdrop for the loading screen
  const loadingBackdropUrl =
    toImgUrl(enrichedMedia.backdrop_path) ||
    toImgUrl(media.backdrop_path) ||
    toImgUrl(enrichedMedia.poster_path) ||
    toImgUrl(media.poster_path) ||
    null;
  const activeServerGroups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; idxs: number[] }>();
    streams.forEach((s, idx) => {
      const key = String(s.sourceProvider || s.provider || s.providerName || idx).toLowerCase().replace(/-(4k|2160p|1080p|720p|480p)$/i, '');
      const g = map.get(key);
      if (g) g.idxs.push(idx);
      else map.set(key, { key, name: formatNormalSourceName(s), idxs: [idx] });
    });
    return [...map.values()];
  }, [streams]);
  const loadingCopy = friendlyLoadingCopy(connectionPhase, searchElapsedSec);
  const unavailableSourceCount = serverAttempts.filter((a) => a.state === 'unavailable').length;
  const connectedSourceCount = serverAttempts.filter((a) => a.state === 'connected').length;
  const checkedSourceCount = serverAttempts.filter((a) => a.state === 'connected' || a.state === 'unavailable').length;
  const liveAttempts = serverAttempts.filter((a) => a.state !== 'idle');
  const recentAttempts = [
    ...liveAttempts.filter((a) => a.state === 'connected'),
    ...liveAttempts.filter((a) => a.state === 'connecting').reverse(),
    ...liveAttempts.filter((a) => a.state === 'unavailable').reverse(),
  ]
    .filter((a, i, arr) => arr.findIndex((x) => (x.name || x.id) === (a.name || a.id)) === i)
    .slice(0, 5);

  const availablePreviewImages = useMemo(() => {
    const list: string[] = [];
    if (isTV && activeSeasonEpisodes.length > 0) {
      for (const ep of activeSeasonEpisodes) {
        const u = toImgUrl(ep.still_path);
        if (u && !list.includes(u)) list.push(u);
      }
    }
    const b1 = toImgUrl(enrichedMedia.backdrop_path);
    if (b1 && !list.includes(b1)) list.push(b1);
    const b2 = toImgUrl(media.backdrop_path);
    if (b2 && !list.includes(b2)) list.push(b2);
    if (list.length === 0) {
      const p1 = toImgUrl(enrichedMedia.poster_path) || toImgUrl(media.poster_path);
      if (p1) list.push(p1);
    }
    return list.length > 0 ? list : [''];
  }, [isTV, activeSeasonEpisodes, enrichedMedia, media]);

  const previewImageIndex = duration > 0 && hoverTime >= 0
    ? Math.min(
        availablePreviewImages.length - 1,
        Math.floor((hoverTime / duration) * availablePreviewImages.length)
      )
    : 0;
  const previewBackdropUrl = availablePreviewImages[previewImageIndex] || availablePreviewImages[0] || '';
  const panProgress = duration > 0 ? (hoverTime / duration) * 100 : 0;

  // Resolve a DIRECT HLS stream for the selected server (no embed iframe ever)
  useEffect(() => {
    if (!browserOnlyMode) return;
    const srv = ALL_BROWSER_SERVERS[browserServerIndex];
    if (!srv) return;
    let cancelled = false;
    const ctrl = new AbortController();
    setBrowserEmbedUrl(null);
    (async () => {
      const path = isTV
        ? `/api/movie-server/stream/tv/${encodeURIComponent(media.id)}/${season}/${episode}`
        : `/api/movie-server/stream/movie/${encodeURIComponent(media.id)}`;
      try {
        let list: ResolvedMovieStream[] = [];
        for (const qs of [
          `?provider=${encodeURIComponent(srv.family)}&server=${encodeURIComponent(srv.id)}`,
          `?provider=${encodeURIComponent(srv.family)}`,
          '',
        ]) {
          const r = await fetch(`${path}${qs}`, { signal: ctrl.signal, cache: 'no-store' });
          if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) continue;
          const d = await r.json().catch(() => null);
          if (cancelled) return;
          list = (Array.isArray(d?.streams) ? d.streams : []) as ResolvedMovieStream[];
          if (list.length) break;
        }
        if (cancelled) return;
        if (!list.length) {
          // No direct stream: never fall back to a third-party embed iframe.
          setFailedServerIds((prev) => {
            if (prev.has(srv.id)) return prev;
            const next = new Set(prev);
            next.add(srv.id);
            return next;
          });
          browserAutoSkipCountRef.current = 0;
          setVideojsSource(null);
          setBrowserEmbedUrl(null);
          setStatus('error');
          return;
        }
        browserAutoSkipCountRef.current = 0;
        const preferred = preferredQualityHeightRef.current;
        const chosenIdx = Math.max(
          0,
          list.findIndex((s) => {
            const q = `${s.quality || ''}`.toLowerCase();
            return q.includes('4k') ? preferred >= 2160 : q.includes(`${preferred}`) || q.includes('1080') && preferred === 1080;
          })
        );
        const direct = list[chosenIdx] || list[0];
        streamsRef.current = list;
        setStreams(list);
        setCurrentStreamIndex(chosenIdx);
        activePlaybackUrlRef.current = direct.url;
        setBrowserEmbedUrl(null);
        setVideojsSource({
          src: direct.url,
          type: direct.type === 'hls' ? 'application/vnd.apple.mpegurl' : 'video/mp4',
          preferPlayback: 'mse',
        });
        setStatus('playing');
      } catch {
        if (cancelled) return;
        // Network / static-host failure: no embed iframe fallback.
        setVideojsSource(null);
        setBrowserEmbedUrl(null);
        setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [browserOnlyMode, browserServerIndex, media.id, isTV, season, episode]);

  // Keep hover refs synced so background warm-up & seeked paints always match exact user hover
  useEffect(() => {
    hoverPositionRef.current = hoverPosition;
    hoverTimeRef.current = hoverTime;
  }, [hoverPosition, hoverTime]);

  // Hydrate scrubbing thumbnails instantly from IndexedDB + server thumbnail DB on episode load
  useEffect(() => {
    let cancelled = false;
    thumbnailCacheRef.current.clear();
    serverScrubIndexRef.current = null;
    lastHarvestedBucketRef.current = -1;
    setHasPreviewFrame(false);

    void loadEpisodeThumbnailsFromDb(scrubMediaKey, 650).then((frames) => {
      if (cancelled || frames.length === 0) return;
      for (const f of frames) {
        if (!thumbnailCacheRef.current.has(f.bucket)) {
          thumbnailCacheRef.current.set(f.bucket, { time: f.time, drawable: f.drawable });
        }
      }
    });

    void fetchServerThumbnailIndex(scrubMediaKey).then((index) => {
      if (cancelled || !index) return;
      serverScrubIndexRef.current = index;
    });

    return () => {
      cancelled = true;
      flushScrubThumbnailQueues();
    };
  }, [scrubMediaKey]);

  // Trigger background ffmpeg storyboard extraction into LMDB when a stream plays
  // and eagerly hydrate generated frames into memory + Dexie for 0ms instant hover across the whole timeline.
  const storyboardDurationBucket = duration > 20 && duration !== 7200 ? Math.round(duration / 60) : 0;
  useEffect(() => {
    const stream = streams[currentStreamIndex];
    const dur = duration > 20 && duration !== 7200 ? duration : 0;
    if (!stream?.url || !activeStreamUrl || dur <= 0) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    let polls = 0;

    const prefetchMissing = async (index: ServerScrubIndex) => {
      const missing = index.buckets.filter((b) => !thumbnailCacheRef.current.has(b)).slice(0, 32);
      if (missing.length === 0) return;
      const CHUNK = 4;
      for (let i = 0; i < missing.length; i += CHUNK) {
        if (cancelled) return;
        await Promise.all(
          missing.slice(i, i + CHUNK).map(async (b) => {
            const tVal = index.times[b];
            const drawable = await fetchServerThumbnailFrame(scrubMediaKey, b, tVal);
            if (!cancelled && drawable && !thumbnailCacheRef.current.has(b)) {
              thumbnailCacheRef.current.set(b, { time: tVal, drawable });
            }
          })
        );
      }
    };

    const syncIndex = async () => {
      const idx = await fetchServerThumbnailIndex(scrubMediaKey, { forceRefresh: true });
      if (cancelled || !idx) return 0;
      serverScrubIndexRef.current = idx;
      void prefetchMissing(idx);
      return idx.buckets.length;
    };

    void triggerServerStoryboardGeneration(scrubMediaKey, stream.url, dur, stream.headers).then(async (res) => {
      if (cancelled) return;
      const initialCount = await syncIndex();
      if (res?.status === 'ready' && initialCount >= 16) return;
      if (res?.status === 'busy' || res?.status === 'failed') return;

      const tick = async () => {
        if (cancelled || polls >= 12) return;
        polls += 1;
        const count = await syncIndex();
        if (count >= 28 || polls >= 12) return;
        pollTimer = window.setTimeout(() => void tick(), 2600);
      };
      pollTimer = window.setTimeout(() => void tick(), 2200);
    });

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
    };
  }, [scrubMediaKey, activeStreamUrl, currentStreamIndex, streams, storyboardDurationBucket]);

  // Bind a lightweight low-res preview HLS/native video instance for exact timestamp frame thumbnails
  useEffect(() => {
    const pv = previewVideoRef.current;
    if (previewHlsRef.current) {
      try {
        previewHlsRef.current.destroy();
      } catch {}
      previewHlsRef.current = null;
    }
    setPreviewSource(null);

    if (prevThumbnailEpisodeKeyRef.current !== activeEpisodeKey) {
      prevThumbnailEpisodeKeyRef.current = activeEpisodeKey;
      lastHarvestedBucketRef.current = -1;
    }
    lastPreviewHlsJumpRef.current = -999;
    previewSeekingRef.current = false;
    previewTargetTimeRef.current = null;
    if (hoverSeekTimerRef.current) {
      window.clearTimeout(hoverSeekTimerRef.current);
      hoverSeekTimerRef.current = null;
    }
    if (previewSeekWatchdogRef.current) {
      window.clearTimeout(previewSeekWatchdogRef.current);
      previewSeekWatchdogRef.current = null;
    }
    if (previewSeekRetryRef.current) {
      window.clearTimeout(previewSeekRetryRef.current);
      previewSeekRetryRef.current = null;
    }
    previewPendingTargetRef.current = null;

    const isLite = typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
    const stream = streams[currentStreamIndex];
    if (!pv || !activeStreamUrl || !stream || isLite) {
      if (pv) {
        try {
          pv.removeAttribute('src');
          pv.load();
        } catch {}
      }
      return;
    }

    const drawToPreviewCanvas = (drawable: ScrubDrawable) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      try {
        ctx.drawImage(drawable as CanvasImageSource, 0, 0, canvas.width, canvas.height);
        setHasPreviewFrame(true);
      } catch {}
    };

    // Capture a frame into memory LRU + persist to IndexedDB & server DB.
    // `isFromPreview`: true when coming from the seeked preview player (paint immediately if close to hover).
    const cacheFrame = (source: HTMLVideoElement, t: number, isFromPreview: boolean) => {
      if (!isFinite(t) || t < 0 || !source.videoWidth || !source.videoHeight) return;
      const activeDur = effectiveDurationRef.current || duration;
      const bucket = getScrubBucket(t, activeDur);
      const wanted = previewTargetTimeRef.current;

      // Avoid 60fps canvas churn: only snapshot once per bucket for main player,
      // and always allow preview player to paint & update the exact hovered bucket.
      if (!isFromPreview) {
        if (bucket === lastHarvestedBucketRef.current && thumbnailCacheRef.current.has(bucket)) {
          return;
        }
        lastHarvestedBucketRef.current = bucket;
      } else if (wanted !== null && Math.abs(t - wanted) > 1.2) {
        return;
      }

      try {
        const snap = document.createElement('canvas');
        snap.width = 256;
        snap.height = 144;
        const sctx = snap.getContext('2d');
        if (!sctx) return;
        sctx.drawImage(source, 0, 0, snap.width, snap.height);

        const prevEntry = thumbnailCacheRef.current.get(bucket);
        const shouldReplace =
          !prevEntry ||
          isFromPreview ||
          Math.abs(t - bucket * getScrubBucketStep(activeDur)) <
            Math.abs(prevEntry.time - bucket * getScrubBucketStep(activeDur));

        if (shouldReplace) {
          thumbnailCacheRef.current.set(bucket, { time: t, drawable: snap });
          if (thumbnailCacheRef.current.size > 700) {
            const oldest = thumbnailCacheRef.current.keys().next().value;
            if (oldest !== undefined) thumbnailCacheRef.current.delete(oldest);
          }
          void persistScrubFrameCanvas(scrubMediaKey, bucket, t, snap);
        }

        // Only update the visible preview canvas when hovering near this frame
        if (isFromPreview && (wanted === null || Math.abs(t - wanted) <= 1.2)) {
          drawToPreviewCanvas(snap);
        } else if (!isFromPreview && wanted !== null && Math.abs(t - wanted) <= 1.2) {
          drawToPreviewCanvas(snap);
        }
      } catch {}
    };

    // Paint the exact decoded frame from the preview player.
    const paintPreviewFrame = () => {
      const pending = previewPendingTargetRef.current;
      const wanted = previewTargetTimeRef.current;
      const t = pv.currentTime;
      if (!isFinite(t)) return;
      if (wanted !== null && Math.abs(t - wanted) > 0.75) {
        // Seek was clamped to a buffer edge — immediately retry the exact target
        if (pending !== null && previewSeekRetryRef.current === null) {
          previewSeekRetryRef.current = window.setTimeout(() => {
            previewSeekRetryRef.current = null;
            const goal = previewTargetTimeRef.current;
            if (goal !== null) { try { pv.currentTime = goal; } catch {} }
          }, 60);
        }
        return;
      }
      if (previewSeekRetryRef.current !== null) {
        window.clearTimeout(previewSeekRetryRef.current);
        previewSeekRetryRef.current = null;
      }
      previewPendingTargetRef.current = null;
      previewSeekingRef.current = false;
      cacheFrame(pv, t, true);
    };

    const onPreviewFrame = () => {
      const t = pv.currentTime;
      const wanted = previewTargetTimeRef.current;
      if (wanted !== null && Math.abs(t - wanted) <= 0.75) cacheFrame(pv, t, true);
    };

    pv.addEventListener('seeked', paintPreviewFrame);
    pv.addEventListener('loadeddata', paintPreviewFrame);
    pv.addEventListener('canplay', paintPreviewFrame);
    let rVFCId = 0;
    const useRVFC = typeof (pv as any).requestVideoFrameCallback === 'function';
    const rvfcLoop = () => {
      onPreviewFrame();
      rVFCId = (pv as any).requestVideoFrameCallback(rvfcLoop);
    };
    if (useRVFC) rVFCId = (pv as any).requestVideoFrameCallback(rvfcLoop);

    // Same direct HLS URL as main player, lowest rendition, small tight buffer = instant seeks
    previewHlsRef.current = makeVideojsHlsHandle(setPreviewSource, () => {});
    const useHeaders = stream.headers && Object.keys(stream.headers).filter((k) => !k.startsWith('__')).length > 0;
    const previewUrl = stream.url.startsWith('/api/movie-server/proxy?') || useHeaders
      ? (stream.url.startsWith('/api/movie-server/proxy?')
          ? stream.url
          : `/api/movie-server/proxy?url=${encodeURIComponent(stream.url)}&headers=${encodeURIComponent(JSON.stringify(stream.headers || {}))}`)
      : stream.url;
    setPreviewSource({
      src: previewUrl,
      type: stream.type === 'hls' ? 'application/vnd.apple.mpegurl' : 'video/mp4',
      preferPlayback: 'mse',
      engine: {
        hlsJs: {
          startLevel: 0,
          capLevelToPlayerSize: true,
          maxBufferLength: 6,
          maxMaxBufferLength: 12,
          backBufferLength: 2,
          maxBufferSize: 12 * 1000 * 1000,
          fragLoadingTimeOut: 6000,
        },
      },
    });

    // Harvest one crisp thumbnail per bucket from the main player as it plays (0ms local + DB fill!)
    const mv = videoRef.current;
    const harvestTimer = window.setInterval(() => {
      if (mv && mv.readyState >= 2 && mv.videoWidth > 0 && !mv.seeking && !mv.paused) {
        cacheFrame(mv, mv.currentTime, false);
      }
    }, 650);
    // Grab initial frame once ready
    const onMainReady = () => {
      if (mv && mv.readyState >= 2 && mv.videoWidth > 0 && !mv.seeking) {
        cacheFrame(mv, mv.currentTime, false);
      }
    };
    if (mv) {
      mv.addEventListener('seeked', onMainReady);
      mv.addEventListener('loadeddata', onMainReady);
    }

    return () => {
      window.clearInterval(harvestTimer);
      if (mv) {
        mv.removeEventListener('seeked', onMainReady);
        mv.removeEventListener('loadeddata', onMainReady);
      }
      if (useRVFC && rVFCId && typeof (pv as any).cancelVideoFrameCallback === 'function') {
        (pv as any).cancelVideoFrameCallback(rVFCId);
      }
      pv.removeEventListener('seeked', paintPreviewFrame);
      pv.removeEventListener('loadeddata', paintPreviewFrame);
      pv.removeEventListener('canplay', paintPreviewFrame);
      if (previewSeekRetryRef.current !== null) {
        window.clearTimeout(previewSeekRetryRef.current);
        previewSeekRetryRef.current = null;
      }
      previewPendingTargetRef.current = null;
      setPreviewSource(null);
    };
  }, [activeStreamUrl, activeEpisodeKey, scrubMediaKey, streams, currentStreamIndex]);

  // Seek preview video on hover/drag: instant 0ms DB/memory cache draw + nearest fallback + live refinement
  useEffect(() => {
    const activeDur = effectiveDurationRef.current || duration;
    if (hoverPosition === null || activeDur <= 0) {
      if (hoverSeekTimerRef.current) {
        window.clearTimeout(hoverSeekTimerRef.current);
        hoverSeekTimerRef.current = null;
      }
      return;
    }
    const clamped = Math.max(0.2, Math.min(activeDur - 0.2, hoverTime));
    previewTargetTimeRef.current = clamped;
    const step = getScrubBucketStep(activeDur);
    const targetBucket = getScrubBucket(clamped, activeDur);
    const canvas = previewCanvasRef.current;
    const mainVideo = videoRef.current;
    const pv = previewVideoRef.current;

    let bestDiff = Infinity;
    let hasExactHit = false;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Tier 1: live main video frame (0ms)
        if (
          mainVideo &&
          mainVideo.readyState >= 2 &&
          mainVideo.videoWidth > 0 &&
          !mainVideo.seeking &&
          Math.abs(clamped - mainVideo.currentTime) <= Math.max(1.2, step * 0.75)
        ) {
          try {
            ctx.drawImage(mainVideo, 0, 0, canvas.width, canvas.height);
            setHasPreviewFrame(true);
            bestDiff = Math.abs(clamped - mainVideo.currentTime);
            hasExactHit = bestDiff <= step * 0.65;
          } catch {}
        }

        // Tier 2: exact or nearest cached bucket in memory / IndexedDB (instant zero-blank draw!)
        if (!hasExactHit && thumbnailCacheRef.current.size > 0) {
          let bestEntry: { time: number; drawable: ScrubDrawable } | null = null;
          let entryBestDiff = Infinity;
          // Fast probe nearby buckets first
          for (let offset = 0; offset <= 8; offset++) {
            const c1 = thumbnailCacheRef.current.get(targetBucket + offset);
            const c2 = offset > 0 ? thumbnailCacheRef.current.get(targetBucket - offset) : undefined;
            for (const c of [c1, c2]) {
              if (!c) continue;
              const d = Math.abs(c.time - clamped);
              if (d < entryBestDiff) {
                entryBestDiff = d;
                bestEntry = c;
              }
            }
            if (bestEntry && entryBestDiff <= step * 0.65) break;
          }
          // If nothing within ±8 buckets, scan for closest available real frame so the thumbnail is never blank
          if (!bestEntry) {
            thumbnailCacheRef.current.forEach((c) => {
              const d = Math.abs(c.time - clamped);
              if (d < entryBestDiff) {
                entryBestDiff = d;
                bestEntry = c;
              }
            });
          }
          if (bestEntry && entryBestDiff < bestDiff && entryBestDiff <= Math.max(20, activeDur * 0.08)) {
            try {
              ctx.drawImage(bestEntry.drawable as CanvasImageSource, 0, 0, canvas.width, canvas.height);
              setHasPreviewFrame(true);
              bestDiff = entryBestDiff;
              hasExactHit = entryBestDiff <= step * 0.65;
            } catch {}
          }
        }
      }
    }

    // Tier 3: fetch directly from persistent server thumbnail DB if it has a closer bucket not yet in memory
    const srvIdx = serverScrubIndexRef.current;
    if (!hasExactHit && srvIdx && srvIdx.buckets.length > 0) {
      let closestSrvBucket: number | null = null;
      let closestSrvDiff = Infinity;
      for (const b of srvIdx.buckets) {
        const tVal = srvIdx.times[b];
        const d = Math.abs(tVal - clamped);
        if (d < closestSrvDiff) {
          closestSrvDiff = d;
          closestSrvBucket = b;
        }
      }
      if (
        closestSrvBucket !== null &&
        closestSrvDiff < bestDiff &&
        !thumbnailCacheRef.current.has(closestSrvBucket)
      ) {
        const fetchBucket = closestSrvBucket;
        const fetchTime = srvIdx.times[fetchBucket];
        void fetchServerThumbnailFrame(scrubMediaKey, fetchBucket, fetchTime).then((drawable) => {
          if (!drawable) return;
          thumbnailCacheRef.current.set(fetchBucket, { time: fetchTime, drawable });
          const curGoal = previewTargetTimeRef.current;
          const cv = previewCanvasRef.current;
          if (cv && curGoal !== null && Math.abs(fetchTime - curGoal) <= Math.max(step * 1.5, 4)) {
            try {
              cv.getContext('2d')?.drawImage(drawable as CanvasImageSource, 0, 0, cv.width, cv.height);
              setHasPreviewFrame(true);
            } catch {}
          }
        });
      }
    }

    if (!pv || hasExactHit) return;

    // Tier 4: seek preview HLS video to refine to the exact frame (and save into IndexedDB + Server DB!)
    previewTargetTimeRef.current = clamped;
    if (pv.readyState < 1) return;

    const triggerSeek = (target: number) => {
      if (pv.readyState < 1) return;
      const phls = previewHlsRef.current;
      let alreadyBuffered = false;
      try {
        for (let i = 0; i < pv.buffered.length; i++) {
          if (target >= pv.buffered.start(i) - 0.5 && target <= pv.buffered.end(i) + 0.5) {
            alreadyBuffered = true;
            break;
          }
        }
      } catch {}
      if (phls && !alreadyBuffered && Math.abs(target - lastPreviewHlsJumpRef.current) > 1.5) {
        lastPreviewHlsJumpRef.current = target;
        try {
          phls.startLoad(target);
        } catch {}
      }
      if (Math.abs(pv.currentTime - target) > 0.25 || previewSeekingRef.current) {
        previewSeekingRef.current = true;
        previewPendingTargetRef.current = target;
        if (previewSeekWatchdogRef.current) window.clearTimeout(previewSeekWatchdogRef.current);
        previewSeekWatchdogRef.current = window.setTimeout(() => {
          previewSeekingRef.current = false;
          previewPendingTargetRef.current = null;
        }, 2500);
        try {
          pv.currentTime = target;
        } catch {
          previewSeekingRef.current = false;
          previewPendingTargetRef.current = null;
        }
      }
    };

    if (hoverSeekTimerRef.current) {
      window.clearTimeout(hoverSeekTimerRef.current);
      hoverSeekTimerRef.current = null;
    }

    // Zero delay: seek immediately on every hover/scrub move
    triggerSeek(clamped);
  }, [hoverTime, hoverPosition, duration, scrubMediaKey]);

  const liveVideoDuration = videoRef.current?.duration;
  const effectiveCurrentTime = currentTime;
  const effectiveDuration =
    duration > 0
      ? duration
      : liveVideoDuration && isFinite(liveVideoDuration) && liveVideoDuration > 0
        ? liveVideoDuration
        : 0;
  effectiveDurationRef.current = effectiveDuration;
  const progressPercent = effectiveDuration > 0 ? (effectiveCurrentTime / effectiveDuration) * 100 : 0;
  const bufferedPercent = effectiveDuration > 0 ? (bufferedTime / effectiveDuration) * 100 : 0;

  const canGoNextEpisode = useMemo(() => {
    if (!isTV) return false;
    if (activeSeasonEpisodes.length > 0) {
      const idx = activeSeasonEpisodes.findIndex((e) => e.episode_number === episode);
      if (idx >= 0 && idx + 1 < activeSeasonEpisodes.length) return true;
    }
    if (resolvedEpisodeCount > 0 && episode < resolvedEpisodeCount) return true;
    if (resolvedTotalSeasons > 0 && season < resolvedTotalSeasons) return true;
    if (
      onNextEpisode &&
      !(resolvedTotalSeasons > 0 && season >= resolvedTotalSeasons && resolvedEpisodeCount > 0 && episode >= resolvedEpisodeCount)
    ) {
      return true;
    }
    return false;
  }, [isTV, activeSeasonEpisodes, episode, season, resolvedEpisodeCount, resolvedTotalSeasons, onNextEpisode]);

  const goToNextEpisode = useCallback(() => {
    const playableEps = activeSeasonEpisodes.some((e) => e.is_aired !== false)
      ? activeSeasonEpisodes.filter((e) => e.is_aired !== false)
      : activeSeasonEpisodes;
    if (playableEps.length > 0) {
      const currentIdx = playableEps.findIndex((e) => e.episode_number === episode);
      if (currentIdx >= 0 && currentIdx + 1 < playableEps.length) {
        onSelectSeasonEpisode?.(season, playableEps[currentIdx + 1].episode_number);
        return;
      }
      if (currentIdx >= 0 && currentIdx + 1 >= playableEps.length) {
        const seasonIdx = resolvedSeasons.findIndex((s) => s.season_number === season);
        if (seasonIdx >= 0 && seasonIdx + 1 < resolvedSeasons.length) {
          onSelectSeasonEpisode?.(resolvedSeasons[seasonIdx + 1].season_number, 1);
        }
        return;
      }
    }
    if (episode < resolvedEpisodeCount) {
      if (onNextEpisode) {
        onNextEpisode();
      } else {
        onSelectSeasonEpisode?.(season, episode + 1);
      }
      return;
    }
    const seasonIdx = resolvedSeasons.findIndex((s) => s.season_number === season);
    if (seasonIdx >= 0 && seasonIdx + 1 < resolvedSeasons.length) {
      onSelectSeasonEpisode?.(resolvedSeasons[seasonIdx + 1].season_number, 1);
      return;
    }
    onNextEpisode?.();
  }, [activeSeasonEpisodes, episode, season, resolvedEpisodeCount, resolvedSeasons, onSelectSeasonEpisode, onNextEpisode]);

  const goToPrevEpisode = useCallback(() => {
    if (activeSeasonEpisodes.length > 0) {
      const currentIdx = activeSeasonEpisodes.findIndex((e) => e.episode_number === episode);
      if (currentIdx > 0) {
        onSelectSeasonEpisode?.(season, activeSeasonEpisodes[currentIdx - 1].episode_number);
        return;
      }
    }
    if (episode > 1) {
      if (onPrevEpisode) {
        onPrevEpisode();
      } else {
        onSelectSeasonEpisode?.(season, episode - 1);
      }
      return;
    }
    const seasonIdx = resolvedSeasons.findIndex((s) => s.season_number === season);
    if (seasonIdx > 0) {
      const prevSeason = resolvedSeasons[seasonIdx - 1];
      onSelectSeasonEpisode?.(prevSeason.season_number, Math.max(1, prevSeason.episode_count || 1));
      return;
    }
    onPrevEpisode?.();
  }, [activeSeasonEpisodes, episode, season, resolvedSeasons, onSelectSeasonEpisode, onPrevEpisode]);

  const triggerNextEpisodeNow = useCallback(() => {
    if (creditsAutoTriggeredRef.current === activeEpisodeKey) return;
    creditsAutoTriggeredRef.current = activeEpisodeKey;
    setCreditsCountdown(null);
    goToNextEpisode();
  }, [activeEpisodeKey, goToNextEpisode]);

  const postCreditsTarget = useMemo(() => {
    if (!skipSegments.credits) return null;
    if (skipSegments.postCredits && skipSegments.postCredits.start > skipSegments.credits.start + 2) {
      return skipSegments.postCredits.start;
    }
    return skipSegments.credits.end;
  }, [skipSegments.credits, skipSegments.postCredits]);

  // Real post-credits scene (e.g., Disney / Pixar / Marvel stinger): credits end strictly before the real end of the video
  const hasPostCreditsScene = useMemo(() => {
    if (!skipSegments.credits || postCreditsTarget === null) return false;
    if (skipSegments.postCredits && skipSegments.postCredits.start > skipSegments.credits.start + 2) {
      return true;
    }
    return (
      effectiveDuration > 60 &&
      postCreditsTarget > skipSegments.credits.start + 5 &&
      effectiveDuration - postCreditsTarget >= 12
    );
  }, [skipSegments.credits, skipSegments.postCredits, postCreditsTarget, effectiveDuration]);

  const isAtRealEnd = useMemo(() => {
    if (isPrerollActive || status !== 'playing') return false;
    if (hasVideoEnded) return true;
    if (effectiveDuration > 180 && effectiveCurrentTime >= effectiveDuration - 2.5) {
      return true;
    }
    return false;
  }, [isPrerollActive, status, hasVideoEnded, effectiveDuration, effectiveCurrentTime]);

  const triggerUpNextMovieNow = useCallback(() => {
    if (!upNextMovie || !onPlayMedia) return;
    if (endedAutoTriggeredRef.current === activeEpisodeKey) return;
    endedAutoTriggeredRef.current = activeEpisodeKey;
    setEndedCountdown(null);
    setHasVideoEnded(false);
    onPlayMedia(upNextMovie);
  }, [upNextMovie, onPlayMedia, activeEpisodeKey]);

  const nextEpisodeInfo = useMemo(() => {
    if (!isTV || !canGoNextEpisode) return null;
    const playableEps = activeSeasonEpisodes.some((e) => e.is_aired !== false)
      ? activeSeasonEpisodes.filter((e) => e.is_aired !== false)
      : activeSeasonEpisodes;
    if (playableEps.length > 0) {
      const idx = playableEps.findIndex((e) => e.episode_number === episode);
      if (idx >= 0 && idx + 1 < playableEps.length) {
        const ep = playableEps[idx + 1];
        return {
          season,
          episode: ep.episode_number,
          title: ep.name || `Episode ${ep.episode_number}`,
          still: ep.still_path || media.backdrop_path || media.poster_path || null,
        };
      }
    }
    if (episode < resolvedEpisodeCount) {
      return {
        season,
        episode: episode + 1,
        title: `Episode ${episode + 1}`,
        still: media.backdrop_path || media.poster_path || null,
      };
    }
    const seasonIdx = resolvedSeasons.findIndex((s) => s.season_number === season);
    if (seasonIdx >= 0 && seasonIdx + 1 < resolvedSeasons.length) {
      return {
        season: resolvedSeasons[seasonIdx + 1].season_number,
        episode: 1,
        title: `Season ${resolvedSeasons[seasonIdx + 1].season_number}, Episode 1`,
        still: media.backdrop_path || media.poster_path || null,
      };
    }
    return {
      season,
      episode: episode + 1,
      title: `Episode ${episode + 1}`,
      still: media.backdrop_path || media.poster_path || null,
    };
  }, [isTV, canGoNextEpisode, activeSeasonEpisodes, episode, season, resolvedEpisodeCount, resolvedSeasons, media.backdrop_path, media.poster_path]);

  const activeSkipAction: { kind: string; label: string; start: number; target: number; progress: number } | null = null;

  const executeActiveSkip = useCallback(() => {}, []);

  // Press 'S' while a Skip button is visible for instant Paramount+/Disney+ style skipping
  useEffect(() => {
    if (!activeSkipAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        executeActiveSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSkipAction, executeActiveSkip]);

  const inCreditsForAutoplay = false;

  // Start a 5-second countdown to auto-play the next episode when entering real credits (only if NO post-credits scene follows)
  useEffect(() => {
    if (
      !inCreditsForAutoplay ||
      dismissedCreditsAutoplayKey === activeEpisodeKey ||
      creditsAutoTriggeredRef.current === activeEpisodeKey
    ) {
      setCreditsCountdown(null);
      return;
    }
    setCreditsCountdown((prev) => (prev === null ? 5 : prev));
  }, [inCreditsForAutoplay, dismissedCreditsAutoplayKey, activeEpisodeKey]);

  // Tick down the credits auto-play countdown only while actively playing main content
  useEffect(() => {
    if (creditsCountdown === null || !inCreditsForAutoplay || !isPlaying) return;
    if (creditsCountdown <= 0) {
      triggerNextEpisodeNow();
      return;
    }
    const timer = window.setTimeout(() => {
      setCreditsCountdown((prev) => {
        if (prev === null) return null;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [creditsCountdown, inCreditsForAutoplay, isPlaying, triggerNextEpisodeNow]);

  const showEndedUpNextOverlay = Boolean(
    isAtRealEnd &&
      dismissedEndedOverlayKey !== activeEpisodeKey &&
      ((isTV && canGoNextEpisode) || (!isTV && upNextMovie))
  );

  // When the show or movie actually reaches the real end, start an automatic Up Next countdown
  useEffect(() => {
    if (!showEndedUpNextOverlay) {
      setEndedCountdown(null);
      return;
    }
    if (endedAutoTriggeredRef.current === activeEpisodeKey) return;
    const canAutoAdvance = (isTV && canGoNextEpisode) || (!isTV && Boolean(upNextMovie && onPlayMedia));
    if (!canAutoAdvance) return;
    setEndedCountdown((prev) => (prev === null ? (isTV ? 8 : 10) : prev));
  }, [showEndedUpNextOverlay, activeEpisodeKey, isTV, canGoNextEpisode, upNextMovie, onPlayMedia]);

  useEffect(() => {
    if (!showEndedUpNextOverlay || endedCountdown === null) return;
    if (endedCountdown <= 0) {
      if (isTV && canGoNextEpisode) {
        endedAutoTriggeredRef.current = activeEpisodeKey;
        setEndedCountdown(null);
        setHasVideoEnded(false);
        triggerNextEpisodeNow();
      } else if (!isTV && upNextMovie && onPlayMedia) {
        triggerUpNextMovieNow();
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setEndedCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [showEndedUpNextOverlay, endedCountdown, isTV, canGoNextEpisode, upNextMovie, onPlayMedia, activeEpisodeKey, triggerNextEpisodeNow, triggerUpNextMovieNow]);

  // Shared look & feel for floating menus and round icon buttons
  const menuSurface =
    'bg-neutral-900/95 border border-white/10 rounded-2xl shadow-2xl shadow-black/60 text-sm text-white';
  const iconBtn =
    'w-10 h-10 rounded-full hover:bg-white/15 active:scale-95 text-white/90 hover:text-white flex items-center justify-center transition-[background-color,color,transform] duration-150 cursor-pointer';

  const shouldHideMovieCursor =
    status === 'playing' && isPlaying && !showControls && !isDraggingVolume && !isScrubbing;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.movieCursorHidden = shouldHideMovieCursor ? 'true' : 'false';
    return () => {
      document.documentElement.dataset.movieCursorHidden = 'false';
    };
  }, [shouldHideMovieCursor]);

  return (
    <div
      ref={containerRef}
      onMouseMove={triggerActivity}
      onTouchStart={triggerActivity}
      className={`relative w-full h-full bg-black flex flex-col justify-between overflow-hidden select-none font-sans ${
        shouldHideMovieCursor ? 'cursor-none' : ''
      }`}
    >
      {/* 1. Top Header Bar */}
      <div
        className={`absolute top-0 inset-x-0 z-40 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3 sm:px-6 py-3 sm:py-4 pt-[max(0.75rem,env(safe-area-inset-top))] flex items-center justify-between gap-2 sm:gap-4 transition-[opacity,transform] duration-250 ${
          (status !== 'playing' && !isPrerollActive) || showControls || (isPrerollActive ? !isPrerollPlaying : !isPlaying)
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-2 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              flushLatestProgressNow();
              onClose();
            }}
            aria-label="Go back"
            className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 active:scale-95 text-white flex items-center justify-center transition-[background-color,transform] duration-150 cursor-pointer shrink-0 touch-manipulation"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-sm sm:text-lg font-semibold text-white truncate drop-shadow">{title}</h1>
            </div>
            {isTV && (
              <p className="text-[11px] sm:text-[13px] text-white/70 truncate max-w-[165px] sm:max-w-md">
                {`S${season} E${episode}`}
                {currentEpMeta?.name ? ` · ${currentEpMeta.name}` : ''}
              </p>
            )}
          </div>
        </div>

        {/* Right Header Actions: TV episode navigation */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isTV && (
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={goToPrevEpisode}
                disabled={season === (resolvedSeasons[0]?.season_number || 1) && episode === 1}
                aria-label="Previous episode"
                title="Previous episode"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/55 hover:bg-black/75 disabled:opacity-30 disabled:hover:bg-black/55 text-white flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <RippleButton
                type="button"
                bare
                onClick={() => setShowEpisodesModal(true)}
                rippleColor="rgba(56, 189, 248, 0.35)"
                contentClassName="inline-flex items-center gap-1.5 sm:gap-2"
                className="h-9 sm:h-10 px-3 sm:px-4 rounded-full bg-black/65 hover:bg-black/80 border border-white/15 text-xs sm:text-sm font-medium text-white shadow-lg inline-flex items-center justify-center touch-manipulation"
              >
                <Tv className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden xs:inline sm:inline">Episodes</span>
              </RippleButton>

              <button
                type="button"
                onClick={goToNextEpisode}
                disabled={season === resolvedTotalSeasons && episode >= resolvedEpisodeCount}
                aria-label="Next episode"
                title="Next episode"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/55 hover:bg-black/75 disabled:opacity-30 disabled:hover:bg-black/55 text-white flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Main Video Frame */}
      <div className="relative flex-1 w-full h-full flex items-center justify-center bg-black overflow-hidden" onClick={togglePlay}>
        <div data-vjs-player className="w-full h-full">
        <HlsJsVideo
          ref={videoRef}
          mediaRef={hlsAdapterRef}
          source={videojsSource}
          playsInline
          x-webkit-airplay="allow"
          onTimeUpdate={handleTimeUpdate}
          onProgress={handleProgress}
          onLoadedMetadata={handleLoadedMetadata}
          onResize={() => {
            if (videoRef.current && videoRef.current.videoHeight > 0) {
              setDetectedHeight(videoRef.current.videoHeight);
            }
          }}
          onPlay={() => {
            if (isPrerollActiveRef.current) {
              try { videoRef.current?.pause(); } catch {}
              return;
            }
            hasUserPausedRef.current = false;
            setIsPlaying(true);
          }}
          onPause={handlePause}
          onEnded={() => {
            setIsPlaying(false);
            const v = videoRef.current;
            if (v && v.duration && isFinite(v.duration) && v.duration > 180 && v.currentTime >= v.duration - 15) {
              setHasVideoEnded(true);
              setShowControls(true);
              watchHistoryService.saveProgress(media, v.duration, v.duration, isTV, season, episode, {
                forceImmediate: true,
                isEnded: true,
              });
            }
          }}
          className="video-js w-full h-full object-contain pointer-events-none"
        />
        </div>

        {/* Direct embeds are intentionally disabled: streams are resolved server-side. */}

        {/* Preroll Video Player Overlay */}
        {isPrerollActive && activePreroll && (
          <div
            className="absolute inset-0 z-30 bg-black flex items-center justify-center cursor-pointer select-none"
            onClick={(e) => {
              e.stopPropagation();
              togglePrerollPlay();
            }}
          >
            <video
              key={`${activeEpisodeKey}:${activePreroll.id}`}
              ref={prerollVideoRef}
              src={getPreloadedPrerollUrl(activePreroll)}
              preload="auto"
              autoPlay
              playsInline
              onCanPlay={() => {
                const pv = prerollVideoRef.current;
                if (!pv || !pv.paused || hasUserPausedPrerollRef.current) return;
                pv.volume = volume;
                pv.muted = isMuted || isPrerollAutoMuted;
                pv.play().catch((err) => {
                  if (err?.name !== 'NotAllowedError') return;
                  // Keep preroll mute local so it never mutes the main movie afterward
                  pv.muted = true;
                  setIsPrerollAutoMuted(true);
                  pv.play().catch(() => finishPreroll());
                });
              }}
              onLoadedMetadata={() => {
                const pv = prerollVideoRef.current;
                if (!pv || !pv.paused || hasUserPausedPrerollRef.current) return;
                pv.volume = volume;
                pv.muted = isMuted || isPrerollAutoMuted;
                pv.play().catch((err) => {
                  if (err?.name !== 'NotAllowedError') return;
                  pv.muted = true;
                  setIsPrerollAutoMuted(true);
                  pv.play().catch(() => finishPreroll());
                });
              }}
              onPlay={() => setIsPrerollPlaying(true)}
              onPause={() => setIsPrerollPlaying(false)}
              onEnded={finishPreroll}
              onError={finishPreroll}
              className="w-full h-full object-contain"
            />

            {/* Unmute button only if preroll or player is muted */}
            {(isMuted || isPrerollAutoMuted) && (
              <div
                className="absolute bottom-5 right-5"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label="Unmute intro"
                  onClick={() => {
                    setIsPrerollAutoMuted(false);
                    setIsMuted(false);
                    if (prerollVideoRef.current) {
                      prerollVideoRef.current.muted = false;
                      prerollVideoRef.current.volume = volume > 0 ? volume : 1;
                    }
                  }}
                  className="press w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white/90 border border-white/15 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <VolumeX className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Off-screen low-res preview video element (skipped on Echo Show / perf-lite to save decoder + RAM) */}
        {!(typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite')) && (
          <HlsJsVideo
            ref={previewVideoRef}
            source={previewSource}
            muted
            playsInline
            preload="auto"
            crossOrigin="anonymous"
            className="fixed bottom-0 right-0 w-[160px] h-[90px] opacity-[0.001] pointer-events-none -z-50"
          />
        )}

        {/* Cinematic loading overlay */}
        {status === 'loading' && !isPrerollActive && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4 sm:px-6 text-center overflow-hidden bg-black select-none">
            {loadingBackdropUrl && (
              <img
                src={loadingBackdropUrl}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={(e) => handleWatchmodeImgError(e, loadingBackdropUrl)}
                className="absolute inset-0 w-full h-full object-cover opacity-35 blur-md scale-105 transition-opacity duration-700 pointer-events-none"
              />
            )}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.45)_0%,rgba(0,0,0,0.82)_65%,rgba(0,0,0,0.96)_100%)] pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center gap-5 w-full max-w-md">
              <div className="relative w-11 h-11">
                <div className="absolute inset-0 rounded-full border-2 border-white/15" />
                <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-white animate-spin" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-3xl font-semibold text-white tracking-tight drop-shadow-lg line-clamp-1">
                  {title}
                </h2>
                <p className="text-xs sm:text-sm font-medium text-white/65 tracking-wide">
                  {isTV ? `S${season} · E${episode}` : loadingCopy.sub || loadingCopy.headline}
                </p>
              </div>

              {/* Interactive live server scanner card */}
              <div className="w-full max-w-[92vw] sm:max-w-sm rounded-2xl border border-white/12 bg-neutral-950/75 backdrop-blur-xl p-3 shadow-2xl text-left space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Server className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="text-xs font-medium text-white/85 truncate">
                      {connectedSourceCount > 0 || streams.length > 0
                        ? `${Math.max(connectedSourceCount, activeServerGroups.length)} ready · ${checkedSourceCount} checked`
                        : checkedSourceCount > 0
                          ? `Scanning servers · ${checkedSourceCount} checked`
                          : 'Finding fastest server…'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        skipActiveJobRef.current?.();
                      }}
                      className="px-2.5 h-7 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[11px] font-medium text-white/80 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowLoadingServerPicker((v) => !v);
                      }}
                      className="px-2.5 h-7 rounded-full bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-[11px] font-semibold text-sky-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {showLoadingServerPicker ? 'Close list' : `Browse ${ALL_BROWSER_SERVERS.length}`}
                    </button>
                  </div>
                </div>

                {showLoadingServerPicker ? (
                  <div className="space-y-2 pt-1 border-t border-white/10">
                    <div className="relative">
                      <input
                        type="text"
                        value={browserServerQuery}
                        onChange={(e) => {
                          setBrowserServerQuery(e.target.value);
                          setBrowserVisibleLimit(80);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        placeholder={`Search ${ALL_BROWSER_SERVERS.length} servers...`}
                        className="w-full pl-2.5 pr-7 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white placeholder-white/40 outline-none focus:border-sky-400"
                      />
                      {browserServerQuery && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setBrowserServerQuery('');
                          }}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-white/50 hover:text-white cursor-pointer"
                          aria-label="Clear search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden">
                      {SERVER_FAMILY_CHIPS.map((fam) => {
                        const active = serverFamilyFilter === fam;
                        return (
                          <button
                            key={fam}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setServerFamilyFilter(fam);
                              setBrowserVisibleLimit(80);
                            }}
                            className={`px-2 py-1 rounded-full text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              active
                                ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                                : 'bg-white/[0.06] text-white/60 hover:text-white hover:bg-white/[0.12]'
                            }`}
                          >
                            {fam}
                          </button>
                        );
                      })}
                    </div>
                    <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20">
                      {(() => {
                        const q = browserServerQuery.trim().toLowerCase();
                        const fam = serverFamilyFilter === 'All' ? '' : serverFamilyFilter.toLowerCase();
                        const matched = ALL_BROWSER_SERVERS.filter((item) => {
                          if (failedServerIds.has(item.id)) return false;
                          if (fam && item.family.toLowerCase() !== fam) return false;
                          if (!q) return true;
                          return `${item.name} ${item.family} ${item.note || ''}`.toLowerCase().includes(q);
                        });
                        const visible = matched.slice(0, browserVisibleLimit);
                        const remaining = matched.length - visible.length;
                        return (
                          <>
                            {visible.map((item) => {
                              const isReady = streams.some((s) => streamMatchesProvider(s, item.id));
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowLoadingServerPicker(false);
                                    void selectPresetServer(item.id, item.name);
                                  }}
                                  className={`w-full flex items-center justify-between gap-2 px-2.5 h-9 rounded-xl text-xs transition-colors cursor-pointer ${
                                    isReady
                                      ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-100'
                                      : 'bg-white/[0.04] text-white/85 hover:bg-white/[0.12] hover:text-white'
                                  }`}
                                >
                                  <span className="truncate">{item.name}</span>
                                  <span className="text-[10px] text-white/50 shrink-0">
                                    {isReady ? 'Ready' : item.family}
                                  </span>
                                </button>
                              );
                            })}
                            {remaining > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setBrowserVisibleLimit((prev) => prev + 100);
                                }}
                                className="w-full py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-white/75 cursor-pointer"
                              >
                                Show {Math.min(100, remaining)} more ({remaining} left)
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {recentAttempts.map((attempt) => {
                      const isGood = attempt.state === 'connected';
                      const isBad = attempt.state === 'unavailable';
                      const matchingIdx = isGood
                        ? streams.findIndex((s) => streamMatchesProvider(s, attempt.id) || s.providerName === attempt.name)
                        : -1;
                      return (
                        <button
                          key={attempt.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (matchingIdx >= 0) {
                              selectServerAtIndex(matchingIdx);
                            } else {
                              void selectPresetServer(attempt.id, attempt.name);
                            }
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 h-10 min-w-0 rounded-xl px-2.5 text-left transition-colors cursor-pointer ${
                            isGood
                              ? 'bg-emerald-500/12 border border-emerald-400/25 hover:bg-emerald-500/20'
                              : isBad
                                ? 'bg-white/[0.025] hover:bg-white/[0.06]'
                                : 'bg-white/[0.05] hover:bg-white/[0.09]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {isGood ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : isBad ? (
                              <X className="w-3 h-3 text-white/30 shrink-0" />
                            ) : (
                              <span className="w-3.5 h-3.5 rounded-full border-2 border-white/20 border-t-sky-400 animate-spin shrink-0" />
                            )}
                            <span
                              className={`text-xs truncate ${
                                isGood ? 'text-emerald-100 font-medium' : isBad ? 'text-white/45' : 'text-white/90'
                              }`}
                            >
                              {attempt.name || attempt.id}
                            </span>
                          </span>
                          <span
                            className={`text-[10px] shrink-0 ${
                              isGood ? 'text-emerald-300 font-medium' : isBad ? 'text-white/30' : 'text-sky-300/80'
                            }`}
                          >
                            {isGood ? 'Play' : isBad ? 'Unavailable' : 'Checking'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Source switch banner (while switching mid-playback) */}
        {switchingServerLabel && status === 'playing' && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 bg-black/80 border border-white/10 rounded-full pl-3.5 pr-4 py-2 flex items-center gap-2.5 text-sm text-white shadow-xl pointer-events-none">
            <span className="w-4 h-4 rounded-full border-2 border-white/25 border-t-sky-400 animate-spin shrink-0" />
            <span className="whitespace-nowrap">{switchingServerLabel}</span>
          </div>
        )}

        {/* Error / Unreleased Gate Screen */}
        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/92 backdrop-blur-sm px-6 text-center z-20">
            <div className="flex flex-col items-center gap-5 max-w-md w-full">
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center ${
                  releaseGate?.unavailable ? 'bg-amber-500/15 text-amber-300' : 'bg-white/10 text-white/85'
                }`}
              >
                {releaseGate?.unavailable ? (
                  <Clock className="w-7 h-7" />
                ) : (
                  <AlertCircle className="w-7 h-7" />
                )}
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-semibold text-white tracking-tight">
                  {releaseGate?.unavailable ? releaseGate.message : 'Couldn’t play this right now'}
                </h2>
                <p className="text-sm text-white/60 leading-relaxed">
                  {releaseGate?.unavailable ? releaseGate.subMessage : 'Please try again in a moment.'}
                </p>
              </div>
              <div className="flex items-center gap-3 pt-1">
                {!releaseGate?.unavailable && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const preserved = getPreservedResumeTime();
                      if (preserved && preserved > 5) {
                        pendingSeekTimeRef.current = preserved;
                        resumeTargetRef.current = preserved;
                        initialResumeHandled.current = false;
                      }
                      failedStreamUrlsRef.current.clear();
                      autoRefreshedRef.current = false;
                      manualSelectedUrlRef.current = null;
                      setScanMode('auto');
                      setRetryCount((c) => c + 1);
                      manualServerReloadSeqRef.current += 1;
                      setManualServerReloadSeq(manualServerReloadSeqRef.current);
                    }}
                    className="inline-flex items-center gap-2 rounded-full bg-white text-black hover:bg-white/90 px-6 h-11 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                    Try again
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    flushLatestProgressNow();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center rounded-full bg-white/12 hover:bg-white/20 px-6 h-11 text-sm font-medium text-white transition-colors cursor-pointer"
                >
                  Go back
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Subtitle cues (never rendered during the app's own preroll intro) */}
        {!isPrerollActive && activeCueText && (
          <div
            className={`absolute inset-x-4 sm:inset-x-12 z-30 flex justify-center pointer-events-none transition-[bottom] duration-200 ${
              showControls ? 'bottom-28 sm:bottom-24' : 'bottom-10 sm:bottom-12'
            }`}
          >
            <div
              className={`max-w-3xl text-center bg-black/75 text-white font-medium rounded-xl px-4 py-1.5 leading-snug whitespace-pre-line ${
                captionFontSize === 'small' ? 'text-xs sm:text-sm' : captionFontSize === 'large' ? 'text-lg sm:text-2xl' : 'text-sm sm:text-lg'
              }`}
              style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
            >
              {activeCueText}
            </div>
          </div>
        )}

        {/* Resumed Progress Toast */}
        {resumeToast && (
          <div className="absolute top-20 left-4 sm:left-6 z-40 bg-black/80 border border-white/10 rounded-2xl pl-4 pr-3 py-2 flex items-center gap-3 text-sm text-white shadow-xl backdrop-blur-md">
            <span>Picking up at {formatTime(resumeToast.time)}</span>
            <Button
              type="button"
              variant="secondary"
              size="pill-sm"
              onClick={(e) => {
                e.stopPropagation();
                if (videoRef.current) videoRef.current.currentTime = 0;
                pendingSeekTimeRef.current = null;
                resumeTargetRef.current = null;
                latestSnapshotRef.current = null;
                initialResumeHandled.current = true;
                lastSavedTime.current = 0;
                setResumeToast(null);
                watchHistoryService.saveProgress(media, 0, duration, isTV, season, episode, {
                  forceImmediate: true,
                  allowResetToZero: true,
                });
              }}
              className="bg-white/15 hover:bg-white/25 border-white/10 text-white text-xs font-semibold h-7"
            >
              Start over
            </Button>
          </div>
        )}

        {/* Automatic Up Next overlay when a series episode or movie actually ends (after any post-credits scene) */}
        <AnimatePresence>
          {showEndedUpNextOverlay && (
            <motion.div
              key={`up-next-ended-${activeEpisodeKey}`}
              initial={{ opacity: 0, y: 18, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.95 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              className="absolute right-4 sm:right-8 bottom-24 sm:bottom-20 z-50 w-[min(92vw,390px)] rounded-2xl bg-black/88 backdrop-blur-xl border border-white/15 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <ShineBorder borderWidth={1} duration={8} shineColor={['#38bdf8', '#a855f7', '#ffffff']} />
              <div className="relative h-32 w-full bg-zinc-900 overflow-hidden">
                {(isTV ? nextEpisodeInfo?.still : (upNextMovie?.backdrop_path || upNextMovie?.provider_artwork_url || upNextMovie?.poster_path)) && (
                  <img
                    src={
                      (isTV
                        ? nextEpisodeInfo?.still
                        : upNextMovie?.backdrop_path || upNextMovie?.provider_artwork_url || upNextMovie?.poster_path) || ''
                    }
                    alt={isTV ? nextEpisodeInfo?.title || 'Next Episode' : upNextMovie?.title || upNextMovie?.name || 'Up Next'}
                    onError={handleWatchmodeImgError}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent" />
                <button
                  type="button"
                  onClick={() => {
                    setDismissedEndedOverlayKey(activeEpisodeKey);
                    setEndedCountdown(null);
                  }}
                  className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 text-white/85 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Dismiss Up Next"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-2.5 left-3.5 right-3.5">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                    <span>Up next</span>
                    {endedCountdown !== null && (
                      <span className="text-white/75 inline-flex items-center gap-1 normal-case tracking-normal font-medium">
                        in <SlidingNumber number={endedCountdown} className="font-bold text-white" />s
                      </span>
                    )}
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-white truncate mt-0.5">
                    {isTV
                      ? `S${nextEpisodeInfo?.season ?? season} E${nextEpisodeInfo?.episode ?? episode + 1} · ${nextEpisodeInfo?.title || 'Next Episode'}`
                      : upNextMovie?.title || upNextMovie?.name}
                  </p>
                </div>
              </div>
              <div className="p-3 flex items-center gap-2">
                <ShimmerButton
                  type="button"
                  shimmerColor="rgba(56, 189, 248, 0.35)"
                  onClick={() => {
                    if (isTV) {
                      endedAutoTriggeredRef.current = activeEpisodeKey;
                      setEndedCountdown(null);
                      setHasVideoEnded(false);
                      triggerNextEpisodeNow();
                    } else {
                      triggerUpNextMovieNow();
                    }
                  }}
                  className="flex-1 h-9 rounded-xl bg-white text-black hover:bg-white/90 text-xs sm:text-sm font-bold"
                >
                  <Play className="w-3.5 h-3.5 fill-black" />
                  Play now
                </ShimmerButton>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setHasVideoEnded(false);
                    setEndedCountdown(null);
                    setDismissedEndedOverlayKey(null);
                    endedAutoTriggeredRef.current = null;
                    const v = videoRef.current;
                    if (v) {
                      v.currentTime = 0;
                      setCurrentTime(0);
                      void v.play().catch(() => {});
                    }
                  }}
                  className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Replay
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>

      {/* 3. Bottom Control Bar */}
      <div
        className={`absolute bottom-0 inset-x-0 z-40 transition-opacity duration-300 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 sm:px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-2 ${
          status === 'loading' && !isPrerollActive
            ? 'opacity-0 pointer-events-none'
            : showControls || (isPrerollActive ? !isPrerollPlaying : !isPlaying)
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Timeline Scrubber */}
        <div
          className="relative w-full h-5 flex items-center cursor-pointer group touch-none"
          onPointerDown={handleTimelinePointerDown}
          onMouseMove={handleTimelineMouseMove}
          onMouseLeave={() => setHoverPosition(null)}
          onWheel={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const totalDur = effectiveDurationRef.current || duration;
            if (!totalDur || !isFinite(totalDur)) return;
            const step = e.shiftKey ? 30 : 5;
            const delta = e.deltaY < 0 ? step : -step;
            const baseTime = hoverPosition !== null ? hoverTime : currentTime;
            const nextTime = Math.max(0, Math.min(totalDur, baseTime + delta));
            const nextPct = (nextTime / totalDur) * 100;
            setHoverPosition(nextPct);
            setHoverTime(nextTime);
          }}
        >
          {/* Hover Thumbnail Card */}
          {hoverPosition !== null && (effectiveDuration > 0) && (
            <div
              className="absolute bottom-7 -translate-x-1/2 pointer-events-none z-50 flex flex-col items-center drop-shadow-2xl select-none"
              style={{
                left: `clamp(100px, ${hoverPosition}%, calc(100% - 100px))`,
              }}
            >
              <div className="w-44 sm:w-52 aspect-video bg-black rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/20 relative flex items-center justify-center">
                {/* Instant backdrop/still behind canvas so hover never shows a blank spinner */}
                {!hasPreviewFrame && (
                  <div className="absolute inset-0 bg-slate-950 flex items-center justify-center overflow-hidden">
                    {availablePreviewImages[0] ? (
                      <img
                        src={availablePreviewImages[0]}
                        alt=""
                        className="w-full h-full object-cover opacity-55 blur-[1px] scale-105"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-900 to-black" />
                    )}
                  </div>
                )}

                {/* Live Video Frame Canvas */}
                <canvas
                  ref={previewCanvasRef}
                  width={256}
                  height={144}
                  className="absolute inset-0 w-full h-full object-cover"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />

                {/* Time label */}
                <div className="absolute bottom-1.5 inset-x-2 flex items-center justify-center">
                  <span className="bg-black/70 text-white font-medium text-xs px-2.5 py-0.5 rounded-full tabular-nums">
                    {formatTime(hoverTime)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Rail Background */}
          <div className="w-full h-1 group-hover:h-1.5 bg-white/25 rounded-full overflow-hidden transition-[height] duration-150 relative">
            {/* Buffered Bar */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-white/30 rounded-full transition-[width] duration-200"
              style={{ width: `${bufferedPercent}%` }}
            />
            {/* Active Progress Bar */}
            <div
              className="absolute top-0 bottom-0 left-0 bg-[var(--brand-blue)] rounded-full transition-[width] duration-75"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Scrubber Thumb */}
          <div
            className={`absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md transform -translate-x-1/2 transition-transform duration-100 ${
              isScrubbing ? 'scale-125' : 'group-hover:scale-110 opacity-0 group-hover:opacity-100'
            }`}
            style={{ left: `${progressPercent}%` }}
          />
        </div>

        {/* Controls Toolbar */}
        <div className="flex items-center justify-between gap-3">
          {/* Left: Playback & Volume */}
          <div className="flex items-center gap-1 sm:gap-2">
            <RippleButton
              type="button"
              bare
              onClick={togglePlay}
              rippleColor="rgba(0, 0, 0, 0.18)"
              aria-label={(isPrerollActive ? isPrerollPlaying : isPlaying) ? 'Pause' : 'Play'}
              contentClassName="inline-flex items-center justify-center w-full h-full"
              className="w-11 h-11 p-0 rounded-full bg-white text-black hover:bg-white/90 shadow-lg inline-flex items-center justify-center"
            >
              {(isPrerollActive ? isPrerollPlaying : isPlaying) ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current translate-x-0.5" />
              )}
            </RippleButton>

            <button
              type="button"
              onClick={() => skip(-10)}
              aria-label="Back 10 seconds"
              title="Back 10 seconds"
              className={iconBtn}
            >
              <RotateCcw className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => skip(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds"
              className={iconBtn}
            >
              <RotateCw className="w-[18px] h-[18px]" />
            </button>

            {/* Volume Control */}
            <div
              className="flex items-center gap-1 group/vol"
              onMouseEnter={() => setIsHoveringVolume(true)}
              onMouseLeave={() => setIsHoveringVolume(false)}
              onWheel={(e) => {
                e.stopPropagation();
                changeVolume(e.deltaY < 0 ? 0.05 : -0.05);
              }}
            >
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                className={`${iconBtn} shrink-0`}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-[18px] h-[18px]" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-[18px] h-[18px]" />
                ) : (
                  <Volume2 className="w-[18px] h-[18px]" />
                )}
              </button>

              {(() => {
                const effectiveVol = isMuted ? 0 : volume;
                const volPct = Math.round(effectiveVol * 100);
                const activeVol = isHoveringVolume || isDraggingVolume;
                return (
                  <div
                    ref={volumeTrackRef}
                    role="slider"
                    tabIndex={0}
                    aria-label="Volume"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={volPct}
                    onPointerDown={handleVolumePointerDown}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                        e.preventDefault();
                        changeVolume(0.05);
                      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                        e.preventDefault();
                        changeVolume(-0.05);
                      }
                    }}
                    className="hidden sm:flex relative w-24 h-8 items-center cursor-pointer touch-none select-none focus:outline-none"
                  >
                    {activeVol && (
                      <div
                        className="absolute -top-6 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/80 text-[11px] font-medium text-white tabular-nums pointer-events-none"
                        style={{ left: `${volPct}%` }}
                      >
                        {volPct}%
                      </div>
                    )}
                    <div
                      className={`w-full rounded-full bg-white/25 overflow-hidden transition-[height] duration-150 ${
                        activeVol ? 'h-1.5' : 'h-1'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          isMuted || volume === 0 ? 'bg-white/40' : 'bg-white'
                        }`}
                        style={{ width: `${volPct}%` }}
                      />
                    </div>
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow-md pointer-events-none transition-transform duration-150 ${
                        isDraggingVolume
                          ? 'w-3.5 h-3.5 scale-110 ring-4 ring-white/25'
                          : isHoveringVolume
                            ? 'w-3 h-3 scale-100'
                            : 'w-2.5 h-2.5 scale-90 opacity-85'
                      }`}
                      style={{ left: `${volPct}%` }}
                    />
                  </div>
                );
              })()}
            </div>

            {/* Time Indicator */}
            <div className="ml-0.5 sm:ml-1 text-xs sm:text-sm tabular-nums text-white/85 flex items-center gap-1 sm:gap-1.5 whitespace-nowrap">
              <span>{formatTime(effectiveCurrentTime)}</span>
              <span className="text-white/35">/</span>
              <span className="text-white/60">{formatTime(effectiveDuration)}</span>
            </div>
          </div>

          {/* Right: Server picker (once scan finishes), Quality, Subtitles, Settings, Fullscreen */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 relative">
            {/* Single unified server picker — no duplicate left button */}
            {streams.length > 0 || browserOnlyMode ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowServersMenu((v) => !v);
                    setShowCaptionsMenu(false);
                    setShowSettingsMenu(false);
                  }}
                  aria-label="Servers"
                  title="Switch server"
                  className={`press h-9 sm:h-9 px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer text-xs font-medium whitespace-nowrap shrink-0 touch-manipulation ${
                    showServersMenu ? 'bg-white/25 text-white' : 'bg-white/10 hover:bg-white/20 text-white/90 hover:text-white'
                  }`}
                >
                  <Server className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline max-w-[140px] truncate">
                    {streams[currentStreamIndex]
                      ? formatNormalSourceName(streams[currentStreamIndex])
                      : ALL_BROWSER_SERVERS[browserServerIndex]?.name || 'VidSrc'}
                  </span>
                </button>

                <AnimatePresence>
                  {showServersMenu && (
                    <motion.div
                      key="player-servers-menu"
                      variants={popoverVariants}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      className="fixed sm:absolute bottom-20 sm:bottom-14 right-3 sm:right-0 w-[min(92vw,19rem)] sm:w-72 z-50 origin-bottom-right"
                    >
                      <Card className="bg-neutral-950/94 backdrop-blur-md border-white/12 text-white shadow-2xl rounded-2xl hover:translate-y-0 overflow-hidden">
                        <CardHeader className="p-3 pb-2 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <CardTitle className="text-sm font-semibold text-white">
                              Servers ({ALL_BROWSER_SERVERS.length})
                            </CardTitle>
                            {(streams.length > 1 || browserOnlyMode) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (browserOnlyMode) {
                                    setBrowserServerIndex((prev) => (prev + 1) % ALL_BROWSER_SERVERS.length);
                                  } else if (streams.length > 1) {
                                    selectServerAtIndex((currentStreamIndex + 1) % streams.length);
                                  }
                                }}
                                className="text-[11px] font-medium text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
                              >
                                Next
                              </button>
                            )}
                          </div>
                        </CardHeader>
                        <Separator className="bg-white/10" />
                        <CardContent className="p-1.5 max-h-80 overflow-y-auto overscroll-contain space-y-0.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20">
                          <div className="sticky top-0 z-10 bg-neutral-950/95 pb-1.5 pt-0.5 space-y-1.5">
                            <div className="relative">
                              <input
                                type="text"
                                value={browserServerQuery}
                                onChange={(e) => {
                                  setBrowserServerQuery(e.target.value);
                                  setBrowserVisibleLimit(80);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                placeholder={`Search ${ALL_BROWSER_SERVERS.length} servers...`}
                                className="w-full pl-2.5 pr-7 py-1.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white placeholder-white/40 outline-none focus:border-sky-400"
                              />
                              {browserServerQuery && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setBrowserServerQuery('');
                                  }}
                                  aria-label="Clear server search"
                                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-white/50 hover:text-white cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 [&::-webkit-scrollbar]:hidden">
                              {SERVER_FAMILY_CHIPS.map((fam) => {
                                const active = serverFamilyFilter === fam;
                                return (
                                  <button
                                    key={fam}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setServerFamilyFilter(fam);
                                      setBrowserVisibleLimit(80);
                                    }}
                                    className={`px-2 py-1 rounded-full text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                                        : 'bg-white/[0.06] text-white/60 hover:text-white hover:bg-white/[0.12]'
                                    }`}
                                  >
                                    {fam}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {!browserOnlyMode && !browserServerQuery.trim() && serverFamilyFilter === 'All' && activeServerGroups.map((group) => {
                            const isActive = group.idxs.includes(currentStreamIndex);
                            return (
                              <Button
                                key={group.key}
                                type="button"
                                variant="ghost"
                                onClick={() => selectServerAtIndex(isActive ? currentStreamIndex : group.idxs[0])}
                                className={`w-full h-auto justify-between px-3 py-2 rounded-xl text-xs font-normal ${
                                  isActive
                                    ? 'bg-white/14 text-white font-semibold hover:bg-white/18'
                                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="truncate">{group.name}</span>
                                {isActive && <Check className="w-3.5 h-3.5 shrink-0 text-white" />}
                              </Button>
                            );
                          })}

                          {(() => {
                            const q = browserServerQuery.trim().toLowerCase();
                            const fam = serverFamilyFilter === 'All' ? '' : serverFamilyFilter.toLowerCase();
                            const matched = ALL_BROWSER_SERVERS
                              .map((item, idx) => ({ item, idx }))
                              .filter(({ item }) => {
                                if (failedServerIds.has(item.id)) return false;
                                if (!browserOnlyMode && !q && !fam && streams.some((s) => streamMatchesProvider(s, item.id))) {
                                  return false;
                                }
                                if (fam && item.family.toLowerCase() !== fam) return false;
                                const text = `${item.name} ${item.family} ${item.note || ''}`.toLowerCase();
                                return !q || text.includes(q);
                              });
                            const visible = matched.slice(0, browserVisibleLimit);
                            const remaining = matched.length - visible.length;
                            return (
                              <>
                                {visible.map(({ item, idx }) => {
                                  const isActive = browserOnlyMode
                                    ? idx === browserServerIndex
                                    : streams.some((s) => streamMatchesProvider(s, item.id));
                                  return (
                                    <RippleButton
                                      key={item.id}
                                      type="button"
                                      bare
                                      rippleColor="rgba(56, 189, 248, 0.25)"
                                      contentClassName="flex items-center justify-between w-full gap-2"
                                      onClick={() => {
                                        if (browserOnlyMode) {
                                          setBrowserServerIndex(idx);
                                          setShowServersMenu(false);
                                        } else {
                                          void selectPresetServer(item.id, item.name);
                                        }
                                      }}
                                      className={`w-full px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                                        isActive
                                          ? 'bg-[var(--brand-blue)] text-white font-semibold'
                                          : 'text-white/80 hover:bg-white/10 hover:text-white font-normal'
                                      }`}
                                    >
                                      <span className="truncate text-left">{item.name}</span>
                                      <span className="text-[10px] text-white/45 shrink-0">
                                        {isActive ? 'Ready' : item.family}
                                      </span>
                                    </RippleButton>
                                  );
                                })}
                                {matched.length === 0 && activeServerGroups.length === 0 && (
                                  <p className="py-6 text-center text-xs text-white/45">
                                    No servers match "{browserServerQuery || serverFamilyFilter}"
                                  </p>
                                )}
                                {remaining > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setBrowserVisibleLimit((prev) => prev + 100);
                                    }}
                                    className="w-full py-2 mt-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[11px] font-medium text-white/75 transition-colors cursor-pointer"
                                  >
                                    Show {Math.min(100, remaining)} more ({remaining} left)
                                  </button>
                                )}
                              </>
                            );
                          })()}
                        </CardContent>
                      </Card>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              streams[currentStreamIndex]?.quality && (
                <span className="hidden sm:inline-flex items-center px-2.5 h-8 rounded-full bg-white/10 text-[11px] font-medium text-white/80 whitespace-nowrap shrink-0 select-none">
                  {/auto/i.test(streams[currentStreamIndex].quality) ? 'Auto' : streams[currentStreamIndex].quality}
                </span>
              )
            )}

            {/* Subtitles Button & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowCaptionsMenu((v) => !v);
                  setShowSettingsMenu(false);
                  setShowServersMenu(false);
                }}
                aria-label="Captions"
                title="Captions (C)"
                className={`press w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  selectedCaptionId !== 'off'
                    ? 'bg-white text-black'
                    : showCaptionsMenu
                      ? 'bg-white/20 text-white'
                      : 'hover:bg-white/15 text-white/90 hover:text-white'
                }`}
              >
                <Subtitles className="w-[18px] h-[18px]" />
              </button>

              <AnimatePresence>
              {showCaptionsMenu && (
                <motion.div
                  key="player-captions-menu"
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="fixed sm:absolute bottom-20 sm:bottom-14 right-3 sm:right-0 w-[min(92vw,18rem)] sm:w-72 z-50 origin-bottom-right"
                >
                  <Card className="bg-neutral-950/92 backdrop-blur-md border-white/12 text-white shadow-2xl rounded-2xl hover:translate-y-0 overflow-hidden">
                    <CardHeader className="p-3.5 pb-2.5 flex-row items-center justify-between space-y-0">
                      <div>
                        <CardTitle className="text-sm font-semibold text-white">Captions</CardTitle>
                        <CardDescription className="text-[11px] text-white/55 mt-0.5">
                          {selectedCaptionId !== 'off' ? 'Timed to dialogue automatically' : 'Pick a language below'}
                        </CardDescription>
                      </div>
                      <div className="flex items-center bg-white/10 rounded-full p-0.5 gap-0.5">
                        {(['small', 'medium', 'large'] as const).map((sizeKey) => {
                          const isActive = captionFontSize === sizeKey;
                          const sizeLabel = sizeKey === 'small' ? 'A' : sizeKey === 'medium' ? 'A' : 'A';
                          const fontClass = sizeKey === 'small' ? 'text-[10px]' : sizeKey === 'medium' ? 'text-[12px]' : 'text-[15px]';
                          return (
                            <button
                              key={sizeKey}
                              type="button"
                              onClick={() => setCaptionFontSize(sizeKey)}
                              className={`w-6 h-6 p-0 rounded-full flex items-center justify-center font-semibold transition-colors cursor-pointer ${
                                isActive ? 'bg-white text-black shadow-xs' : 'text-white/75 hover:text-white'
                              }`}
                            >
                              <span className={fontClass}>{sizeLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </CardHeader>

                    <Separator className="bg-white/10" />

                    <CardContent className="p-2 max-h-72 overflow-y-auto space-y-1 scrollbar-thin">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          userManuallySelectedCaptionRef.current = true;
                          setSelectedCaptionId('off');
                          preferredSubtitleLangRef.current = 'off';
                          setShowCaptionsMenu(false);
                        }}
                        className={`w-full h-auto justify-between px-3 py-2.5 rounded-xl font-normal ${
                          selectedCaptionId === 'off' ? 'bg-white/12 text-white font-semibold hover:bg-white/15' : 'text-white/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span>Off</span>
                        {selectedCaptionId === 'off' && <Check className="w-4 h-4 text-[var(--brand-blue)]" />}
                      </Button>

                      {captionsList.map((cap) => {
                        const cleanLabel = formatHumanCaptionLabel(cap.label);
                        const humanNote = formatHumanCaptionNote(cap);
                        const isSelected = selectedCaptionId === cap.id;
                        return (
                          <Button
                            key={cap.id}
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              userManuallySelectedCaptionRef.current = true;
                              setSelectedCaptionId(cap.id);
                              preferredSubtitleLangRef.current = cap.lang || 'en';
                              setShowCaptionsMenu(false);
                            }}
                            className={`w-full h-auto justify-between px-3 py-2.5 rounded-xl font-normal text-left ${
                              isSelected ? 'bg-white/12 text-white font-semibold hover:bg-white/15' : 'text-white/80 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <div className="min-w-0 pr-2 flex flex-col items-start">
                              <span className="truncate max-w-[195px]">{cleanLabel}</span>
                              {humanNote && (
                                <span className={`text-[11px] font-normal truncate max-w-[195px] ${isStreamSyncedCaption(cap) ? 'text-sky-300/90' : 'text-white/45'}`}>
                                  {humanNote}
                                </span>
                              )}
                            </div>
                            {isSelected && <Check className="w-4 h-4 shrink-0 text-[var(--brand-blue)]" />}
                          </Button>
                        );
                      })}

                      {captionsList.length === 0 && (
                        <div className="py-5 px-3 text-center text-white/50 text-xs">
                          Still looking for subtitles for this title.
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            {/* Quality / Speed Settings Button & Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSettingsMenu((v) => !v);
                  setShowCaptionsMenu(false);
                  setShowServersMenu(false);
                }}
                aria-label="Playback settings"
                title="Playback settings"
                className={`press w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  showSettingsMenu ? 'bg-white/20 text-white' : 'hover:bg-white/15 text-white/90 hover:text-white'
                }`}
              >
                <Settings className="w-[18px] h-[18px]" />
              </button>

              <AnimatePresence>
              {showSettingsMenu && (
                <motion.div
                  key="player-settings-menu"
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="fixed sm:absolute bottom-20 sm:bottom-14 right-3 sm:right-0 w-[min(92vw,16.5rem)] sm:w-64 z-50 origin-bottom-right"
                >
                  <Card className="bg-neutral-950/92 backdrop-blur-md border-white/12 text-white shadow-2xl rounded-2xl hover:translate-y-0 overflow-hidden">
                    <CardHeader className="p-3.5 pb-2.5 flex-row items-center gap-2 space-y-0">
                      <Sliders className="w-4 h-4 text-white/60" />
                      <CardTitle className="text-sm font-semibold text-white">Playback</CardTitle>
                    </CardHeader>
                    <Separator className="bg-white/10" />
                    <CardContent className="p-3.5 space-y-3.5">
                      {/* Playback Rate */}
                      <div>
                        <p className="text-xs text-white/55 mb-2">Speed</p>
                        <div className="grid grid-cols-4 bg-white/10 rounded-2xl p-1 gap-1 w-full">
                          {PLAYBACK_RATES.map((rate) => {
                            const active = playbackRate === rate;
                            return (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => handleRateChange(rate)}
                                className={`relative py-1.5 px-0.5 rounded-full text-[11px] font-semibold tabular-nums transition-colors cursor-pointer text-center ${
                                  active ? 'bg-white text-black font-semibold shadow-xs' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                              >
                                {rate === 1 ? '1x' : `${rate}x`}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <Separator className="bg-white/10" />

                      {/* Resolution Picker — shows real available resolutions, single-select, never switches server */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <p className="text-xs text-white/55">Picture quality</p>
                          {(() => {
                            const v = videoRef.current;
                            const realH = v?.videoHeight || detectedHeight || null;
                            const realW = v?.videoWidth || (realH ? Math.round((realH * 16) / 9) : null);
                            if (!realH) return null;
                            return (
                              <span className="text-[10px] font-medium text-sky-300/90 tabular-nums">
                                Now: {realW && realW > realH ? `${realW}×${realH}` : `${realH}p`}
                              </span>
                            );
                          })()}
                        </div>
                        <div className="space-y-1 max-h-44 overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/20">
                          {(() => {
                            const activeStream = streams[currentStreamIndex] || null;
                            const dimsFor = (h: number) => {
                              if (h >= 2160) return '3840×2160';
                              if (h >= 1440) return '2560×1440';
                              if (h >= 1080) return '1920×1080';
                              if (h >= 720) return '1280×720';
                              if (h >= 480) return '854×480';
                              if (h >= 360) return '640×360';
                              return `${Math.round((h * 16) / 9)}×${h}`;
                            };

                            type Pick = { key: string; height: number; label: string; badge?: string; onClick: () => void };
                            const picks: Pick[] = [];
                            const seenHeights: number[] = [];

                            // 1. Real HLS manifest levels (actual adaptive streams from this server).
                            for (const lvl of hlsLevels) {
                              if (!lvl.height || lvl.height <= 0) continue;
                              if (seenHeights.some((h) => Math.abs(h - lvl.height) <= 40)) continue;
                              seenHeights.push(lvl.height);
                              const kbps = lvl.bitrate ? `${Math.round(lvl.bitrate / 1000)} kbps` : '';
                              picks.push({
                                key: `lvl-${lvl.id}`,
                                height: lvl.height,
                                label: `${lvl.height}p · ${dimsFor(lvl.height)}`,
                                badge: kbps,
                                onClick: () => handleQualityChange(lvl.id),
                              });
                            }

                            // 2. Same-server stream variants (real resolutions from this server).
                            if (activeStream && !browserOnlyMode) {
                              const group = activeServerGroups.find((g) => g.idxs.includes(currentStreamIndex));
                              for (const idx of group?.idxs || []) {
                                const h = getStreamResolutionHeight(streams[idx]);
                                if (!h || seenHeights.some((x) => Math.abs(x - h) <= 40)) continue;
                                seenHeights.push(h);
                                picks.push({
                                  key: `var-${h}`,
                                  height: h,
                                  label: `${h}p · ${dimsFor(h)}`,
                                  badge: 'This server',
                                  onClick: () => handleResolutionHeightChange(h),
                                });
                              }
                            }

                            // 3. Actual current video resolution (only if not already represented).
                            const actualH = videoRef.current?.videoHeight || detectedHeight || getStreamResolutionHeight(activeStream) || 0;
                            if (actualH > 0 && !seenHeights.some((x) => Math.abs(x - actualH) <= 40)) {
                              const vw = videoRef.current?.videoWidth;
                              const vh = videoRef.current?.videoHeight;
                              seenHeights.push(actualH);
                              picks.push({
                                key: `actual-${actualH}`,
                                height: actualH,
                                label: vw && vh ? `${vh}p · ${vw}×${vh}` : `${actualH}p · ${dimsFor(actualH)}`,
                                badge: 'Current',
                                onClick: () => {},
                              });
                            }

                            picks.sort((a, b) => b.height - a.height);

                            // Exactly one active pick: selected HLS level, else actual detected height.
                            let activeKey: string | null = null;
                            if (picks.length > 0) {
                              if (selectedQuality !== null) {
                                const lvl = hlsLevels.find((l) => l.id === selectedQuality);
                                const matchByHeight = lvl
                                  ? picks.find((p) => Math.abs(p.height - lvl.height) <= 40)
                                  : null;
                                activeKey = matchByHeight?.key ?? picks[0].key;
                              } else {
                                const h = actualH || picks[0].height;
                                let best = picks[0];
                                let bestDiff = Math.abs(picks[0].height - h);
                                for (const p of picks) {
                                  const d = Math.abs(p.height - h);
                                  if (d < bestDiff) {
                                    best = p;
                                    bestDiff = d;
                                  }
                                }
                                activeKey = best.key;
                              }
                            }

                            if (picks.length === 0) {
                              return (
                                <p className="px-2 py-1.5 text-[11px] text-white/45">
                                  Detecting available resolutions…
                                </p>
                              );
                            }

                            return picks.map((pick) => {
                              const isChecked = pick.key === activeKey;
                              return (
                                <Button
                                  key={pick.key}
                                  type="button"
                                  variant="ghost"
                                  onClick={pick.onClick}
                                  className={`w-full h-auto justify-between px-3 py-2 rounded-xl font-normal ${
                                    isChecked
                                      ? 'bg-white/12 text-white font-semibold hover:bg-white/15'
                                      : 'text-white/80 hover:bg-white/10 hover:text-white'
                                  }`}
                                >
                                  <span className="flex flex-col items-start leading-tight">
                                    <span>{pick.label}</span>
                                    {pick.badge && (
                                      <span className="text-[10px] font-normal text-white/45">{pick.badge}</span>
                                    )}
                                  </span>
                                  {isChecked && <Check className="w-4 h-4 text-[var(--brand-blue)]" />}
                                </Button>
                              );
                            });
                          })()}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            {/* Sleep Timer */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowSettingsMenu(false);
                  setShowCaptionsMenu(false);
                  setShowServersMenu(false);
                  setSleepMenuOpen((v) => !v);
                }}
                aria-label="Sleep timer"
                title={sleepRemainingSec !== null ? `Sleep timer: ${formatSleepTimer(sleepRemainingSec)}` : 'Sleep timer'}
                className={`press h-10 rounded-full flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  sleepRemainingSec !== null
                    ? 'px-3 bg-[var(--brand-blue)] text-white text-xs font-semibold tabular-nums'
                    : 'w-10 hover:bg-white/15 text-white/90 hover:text-white'
                }`}
              >
                <Moon className="w-[17px] h-[17px]" />
                {sleepRemainingSec !== null && (
                  <span className="inline-flex items-center tabular-nums">
                    <SlidingNumber number={Math.floor(sleepRemainingSec / 60)} />:
                    <SlidingNumber number={sleepRemainingSec % 60} padStart={2} />
                  </span>
                )}
              </button>
              <AnimatePresence>
              {sleepMenuOpen && (
                <motion.div
                  key="player-sleep-menu"
                  variants={popoverVariants}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-13 right-0 w-44 z-40 origin-bottom-right"
                >
                  <Card className="bg-neutral-950/92 backdrop-blur-md border-white/12 text-white shadow-2xl rounded-2xl hover:translate-y-0 overflow-hidden">
                    <CardHeader className="px-3.5 py-2">
                      <CardTitle className="text-xs font-medium text-white/60">Pause after</CardTitle>
                    </CardHeader>
                    <Separator className="bg-white/10" />
                    <CardContent className="p-1.5 space-y-0.5 text-sm">
                      {[
                        { label: 'Off', min: null },
                        { label: '15 min', min: 15 },
                        { label: '30 min', min: 30 },
                        { label: '60 min', min: 60 },
                        { label: '90 min', min: 90 },
                      ].map((opt) => {
                        const active = opt.min === null
                          ? sleepRemainingSec === null
                          : sleepRemainingSec !== null && selectedSleepMin === opt.min;
                        return (
                          <Button
                            key={opt.label}
                            type="button"
                            variant="ghost"
                            onClick={() => {
                              setSelectedSleepMin(opt.min);
                              setSleepRemainingSec(opt.min === null ? null : opt.min * 60);
                              setSleepMenuOpen(false);
                            }}
                            className={`w-full h-auto justify-between px-3 py-2 rounded-xl font-normal ${
                              active ? 'bg-white/12 text-white font-medium hover:bg-white/15' : 'text-white/80 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <span>{opt.label}</span>
                            {active && <Check className="w-3.5 h-3.5 text-[var(--brand-blue)]" />}
                          </Button>
                        );
                      })}
                    </CardContent>
                  </Card>
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            {/* Keyboard Shortcuts Guide */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowSettingsMenu(false);
                setShowCaptionsMenu(false);
                setShowServersMenu(false);
                setSleepMenuOpen(false);
                setShowShortcutsModal((v) => !v);
              }}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="press hidden sm:flex w-10 h-10 rounded-full items-center justify-center hover:bg-white/15 text-white/90 hover:text-white transition-colors cursor-pointer"
            >
              <Keyboard className="w-[18px] h-[18px]" />
            </button>

            {/* Picture-in-Picture */}
            {document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  if (document.pictureInPictureElement) {
                    void document.exitPictureInPicture().catch(() => {});
                  } else {
                    void video.requestPictureInPicture().catch(() => {});
                  }
                }}
                aria-label="Picture-in-picture"
                title="Picture-in-picture"
                className={iconBtn}
              >
                <PictureInPicture2 className="w-[18px] h-[18px]" />
              </button>
            )}

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
              title="Full screen (F)"
              className={iconBtn}
            >
              {isFullscreen ? <Minimize className="w-[18px] h-[18px]" /> : <Maximize className="w-[18px] h-[18px]" />}
            </button>
          </div>
        </div>
      </div>

      {/* Keyboard Shortcuts Overlay */}
      {showShortcutsModal && createPortal(
        <div
          className="fixed inset-0 z-[9999999] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowShortcutsModal(false)}
        >
          <div
            className="frost-modal-dark frost-float-in w-full max-w-md rounded-3xl p-6 text-white space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold tracking-tight">Player shortcuts</h3>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                aria-label="Close shortcuts"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 text-sm">
              {[
                ['Space / K', 'Play or pause'],
                ['← / J', 'Back 10 seconds'],
                ['→ / L', 'Forward 10 seconds'],
                ['↑ / ↓', 'Volume up / down'],
                ['[ / ]', 'Slower / faster speed'],
                ['0 – 9', 'Jump to 0% – 90%'],
                ['M', 'Mute or unmute'],
                ['C', 'Toggle subtitles'],
                ['F', 'Fullscreen'],
                ['?', 'Show or hide shortcuts'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between py-1.5 border-b border-white/[0.06] last:border-0">
                  <span className="text-white/75">{label}</span>
                  <kbd className="px-2 py-0.5 rounded-lg bg-white/10 border border-white/15 text-xs font-mono text-white">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Episodes Picker Modal */}
      {showEpisodesModal && createPortal(
        <div
          className="fixed inset-0 z-[9999999] bg-black/80 flex items-center justify-center p-4 sm:p-8"
          onClick={() => setShowEpisodesModal(false)}
        >
          <div
            className="frost-modal-dark frost-float-in rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 sm:px-7 pt-5 sm:pt-6 pb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-semibold truncate">{title}</h2>
                <p className="text-sm text-white/50 mt-0.5">Season {modalSeason} · Pick an episode</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={modalSeason}
                  onChange={(e) => setModalSeason(Number(e.target.value))}
                  className="bg-white/10 hover:bg-white/15 text-white rounded-full px-4 h-10 text-sm font-medium focus:outline-none cursor-pointer appearance-none"
                >
                  {resolvedSeasons.map((s) => (
                    <option key={s.season_number} value={s.season_number} className="bg-neutral-900">
                      Season {s.season_number} · {s.episode_count} {s.episode_count === 1 ? 'episode' : 'episodes'}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowEpisodesModal(false)}
                  aria-label="Close"
                  className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 sm:px-5 pb-5 space-y-1.5 scrollbar-thin">
              {loadingSeasonEpisodes ? (
                <div className="text-center py-14 text-white/50 text-sm">Loading episodes…</div>
              ) : seasonEpisodes.map((ep) => {
                const isCurrent = modalSeason === season && ep.episode_number === episode;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      onSelectSeasonEpisode?.(modalSeason, ep.episode_number);
                      setShowEpisodesModal(false);
                    }}
                    className={`press w-full text-left rounded-2xl p-2.5 sm:p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-white/10 ring-1 ring-white/25'
                        : 'hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="relative w-full sm:w-40 aspect-video rounded-xl bg-neutral-800 overflow-hidden shrink-0">
                      {toImgUrl(ep.still_path) ? (
                        <img
                          src={toImgUrl(ep.still_path)!}
                          alt=""
                          className="w-full h-full object-cover"
                          loading="eager"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleWatchmodeImgError(e, ep.still_path)}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/35 text-xs">
                          No preview
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-semibold truncate">
                          {ep.episode_number}. {ep.name}
                        </h3>
                        {isCurrent && (
                          <Badge variant="default" className="shrink-0">
                            Now playing
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm text-white/55 mt-1 line-clamp-2 leading-relaxed">
                        {ep.overview || 'No description yet.'}
                      </p>
                    </div>
                  </button>
                );
              })}
              {!loadingSeasonEpisodes && seasonEpisodes.length === 0 && (
                <div className="text-center py-14 text-white/50 text-sm">We couldn’t find any episodes for Season {modalSeason}.</div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
