'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {dir}=require('./account');

function invalid(message){
  throw Object.assign(Error(message),{status:400});
}
function publicUrl(text,hosts){
  let url;
  if(typeof text!=='string'||text.length>500)invalid('Use a public HTTPS link.');
  try{url=new URL(text);}catch{invalid('Use a public HTTPS link.');}
  if(url.protocol!=='https:'||url.username||url.password||url.port||!hosts.includes(url.hostname.replace(/^www\./,'')))
    invalid('Check the website. Use a public watch link and keep keys in OBS.');
  return url;
}
function stationUrl(text){
  const url=publicUrl(text,['reactivvibeai.com']);
  if(!/^\/[\w-][\w./~-]*$/.test(url.pathname))invalid('Use the public ReactivVibeAI page for this show.');
  for(const k of url.searchParams.keys()){
    if(!['v','id','episode','show','replay','host','slug'].includes(k)||!/^[\w-]{1,100}$/.test(url.searchParams.get(k)))
      invalid('Remove private or tracking parameters from the station link.');
  }
  if(url.hash)invalid('Please remove the fragment after # from the station link.');
  return url.href;
}
function watchLinks(data){
  const yt=publicUrl(data.youtube,['youtube.com','m.youtube.com','youtu.be']);
  const id=yt.hostname==='youtu.be'?yt.pathname.slice(1):yt.pathname==='/watch'?yt.searchParams.get('v'):yt.pathname.match(/^\/live\/([^/]+)/)?.[1];
  if(!/^[\w-]{11}$/.test(id||''))invalid('Enter the YouTube watch link for this broadcast.');
  const links={YouTube:'https://www.youtube.com/watch?v='+id};
  if(data.twitch){
    const u=publicUrl(data.twitch,['twitch.tv']);
    if(!/^\/\w{1,25}\/?$/.test(u.pathname))invalid('Use your Twitch channel URL.');
    links.Twitch=u.origin+u.pathname;
  }
  if(data.tiktok){
    const u=publicUrl(data.tiktok,['tiktok.com']);
    if(!/^\/@[\w.]{1,30}(?:\/live)?\/?$/.test(u.pathname))invalid('Use your TikTok profile or live URL.');
    links.TikTok=u.origin+'/'+u.pathname.split('/')[1]+'/live';
  }
  if(data.facebook){
    const u=publicUrl(data.facebook,['facebook.com','m.facebook.com','fb.watch']);
    const v=u.searchParams.get('v');
    if(!/^\/[\w.-]+(?:\/[\w.-]+)*\/?$/.test(u.pathname))invalid('Use a Facebook page or video URL.');
    links['Facebook Live']=u.origin+u.pathname+(/^\d+$/.test(v||'')?'?v='+v:'');
  }
  if(data.station)links.ReactivVibeAI=stationUrl(data.station);
  return {id,links};
}

function showPage(){
  const file=path.join(dir,'replays.json');
  let episodes=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[];
  let airing=null;
  function state(){
    if(airing && Math.min(airing.expires,airing.owner.expires)<=Date.now())airing=null;
    return {live:airing?.watch||null,episodes};
  }
  function update(owner,data){
    state();
    switch(data.action){
      case 'start':
        if(airing)invalid('A live player is already listed. Hide it before changing shows.');
        airing={owner,watch:watchLinks(data),lease:randomUUID(),expires:Date.now()+120000};
        return {lease:airing.lease};
      case 'renew':
        if(!airing||airing.owner!==owner||airing.lease!==data.lease)invalid('The live player is no longer active.');
        airing.expires=Date.now()+120000;
        return {ok:true};
      case 'stop':
        if(!data.lease||data.lease===airing?.lease)airing=null;
        return {ok:true};
      case 'add':
      case 'remove':{
        const url=stationUrl(data.url);
        const list=episodes.filter(ep=>ep.url!==url);
        if(data.action==='add'){
          if(typeof data.title!=='string'||!data.title.trim()||data.title.length>100)invalid('Enter the episode title, up to 100 characters.');
          list.unshift({title:data.title.trim(),url});
        }
        const tmp=file+'.'+randomUUID();
        fs.writeFileSync(tmp,JSON.stringify(list),{mode:0o600,flag:'wx'});
        fs.renameSync(tmp,file);
        episodes=list;
        return {episodes};
      }
      default:invalid('Unknown show action.');
    }
  }
  return {state,update,revoke(owner){if(airing?.owner===owner)airing=null;}};
}
module.exports={showPage};
