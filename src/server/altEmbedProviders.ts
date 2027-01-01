import type { MovieStream, ProviderTask } from './providers';
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36';
async function scrape(url:string,base:string):Promise<MovieStream[]>{
  const r=await fetch(url,{headers:{'User-Agent':UA,Referer:base+'/',Origin:base},signal:AbortSignal.timeout(9000)});
  if(!r.ok)return[];
  const html=await r.text();
  const out:MovieStream[]=[];const seen=new Set<string>();
  for(const m of html.matchAll(/https?:\/\/[^"'\s\\]+?\.(?:m3u8|mp4)(?:\?[^"'\s\\]*)?/gi)){
    const u=m[0].replace(/\\\//g,'/');if(seen.has(u))continue;seen.add(u);
    out.push({url:u,type:/\.m3u8/i.test(u)?'hls':'file',provider:'',providerName:'',headers:{Referer:base+'/',Origin:base}});
  }
  return out;
}
const mk=(id:string,name:string,base:string,path:(id:string,s?:string,e?:string)=>string):ProviderTask=>({
 id,name,timeout:10000,
 extract:async(type,tmdbId,season,episode)=>{
  const url=type==='tv'?path(String(tmdbId),String(season||1),String(episode||1)):path(String(tmdbId));
  const out=await scrape(url,base);
  return out.map(s=>({...s,provider:id,providerName:name,quality:'1080p'}));
 }
});
export const ALT_EMBED_PROVIDERS:ProviderTask[]=[
 mk('vidfastvc','VidFast.vc','https://vidfast.vc',(id,s,e)=>s?`https://vidfast.vc/tv/${id}/${s}/${e}`:`https://vidfast.vc/movie/${id}`),
 mk('vidboltst','VidBolt.st','https://vidbolt.st',(id,s,e)=>s?`https://vidbolt.st/tv/${id}/${s}/${e}`:`https://vidbolt.st/movie/${id}`),
 mk('playercinezo','Player Cinezo','https://player.cinezo.live',(id,s,e)=>s?`https://player.cinezo.live/tv/${id}/${s}/${e}`:`https://player.cinezo.live/movie/${id}`),
 mk('playercinezo-embed','Player Cinezo Embed','https://player.cinezo.live',(id,s,e)=>s?`https://player.cinezo.live/embed/tv/${id}/${s}/${e}`:`https://player.cinezo.live/embed/movie/${id}`),
];
