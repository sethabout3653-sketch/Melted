import Innertube from 'youtubei.js';

const approaches = [
  { client_type: 'ANDROID_VR', retrieve_player: false },
  { client_type: 'WEB', retrieve_player: false },
  { client_type: 'IOS', retrieve_player: false },
];

for (const opts of approaches) {
  try {
    const yt = await Innertube.create({ 
      fetch: (input, init) => fetch(input, init), 
      ...opts,
      generate_session_locally: true,
      lang: 'en', 
      location: 'US' 
    });
    console.log('Client', opts.client_type, ': created ok');
    const result = await yt.search('test', { type: 'video' });
    console.log('Client', opts.client_type, ': search returned, type:', typeof result);
    if (result && result.videos) {
      console.log('Client', opts.client_type, ': found videos:', result.videos.length);
    }
  } catch(e) {
    console.log('Client', opts.client_type, ':', e.message.split('\n')[0]);
  }
}
