import { scrapeMovieStreams } from './src/server/movieScraperEngine';

(async () => {
  try {
    const streams = await scrapeMovieStreams('movie', '550');
    console.log('count', streams.length);
    for (const s of streams.slice(0, 12)) {
      console.log(JSON.stringify({ url: s.url, type: s.type, provider: s.provider, providerName: s.providerName, quality: s.quality, keys: Object.keys(s) }));
    }
  } catch (e: any) {
    console.error('ERR', e?.message || e);
    process.exit(1);
  }
})();
