/* Only this site's virtual API is handled here; static assets use normal HTTP. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
const scope=new URL(self.registration.scope).pathname;
const dynamic=/^\/(api|images|reference|target-preview|exports)\//;
const sampleVideos=new Map();
async function sampleVideo(location,range){
  // Do not depend on a static host supporting HTTP Range (local previews may not).
  if(!sampleVideos.has(location))sampleVideos.set(location,fetch(location).then(r=>{if(!r.ok)throw Error('示例视频下载失败');return r.blob()}).catch(e=>{sampleVideos.delete(location);throw e}));
  const blob=await sampleVideos.get(location),match=/^bytes=(\d+)-(\d*)$/.exec(range||'');
  if(!match)return new Response(blob,{headers:{'Content-Type':'video/mp4','Content-Length':String(blob.size),'Accept-Ranges':'bytes'}});
  const start=Number(match[1]),end=Math.min(blob.size-1,match[2]?Number(match[2]):start+4*1024*1024-1);
  if(start>=blob.size||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
  return new Response(blob.slice(start,end+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${blob.size}`,'Accept-Ranges':'bytes'}});
}
function rpc(client,path,method='GET',headers={},body=new ArrayBuffer(0)){
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>{channel.port1.close();resolve({status:504,body:new TextEncoder().encode('处理超时').buffer})},240000);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data)};
    client.postMessage({type:'studio-request',path,method,headers,body},[channel.port2,body]);
  });
}
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||!url.pathname.startsWith(scope))return;
  const path='/'+url.pathname.slice(scope.length);
  if(path.startsWith('/vendor/pyodide/')){
    event.respondWith((async()=>{let saved;try{saved=await (await caches.open('portrait-public-assets-v1')).match(url.href)}catch{}return saved||fetch(event.request)})());return;
  }
  if(!dynamic.test(path))return;
  event.respondWith((async()=>{
    const client=await self.clients.get(event.clientId);
    if(!client)return new Response('请从立绘工作台打开此文件。',{status:409});
    if(path.startsWith('/exports/')&&/\.(zip|pack)$/.test(path)){
      const info=await rpc(client,'/api/browser-file-info?path='+encodeURIComponent(path));
      if(info.status!==200)return new Response(info.body,{status:info.status,headers:info.headers});
      const meta=JSON.parse(new TextDecoder().decode(info.body));let offset=0;
      return new Response(new ReadableStream({async pull(controller){
        if(offset>=meta.size){controller.close();return}
        const part=await rpc(client,'/api/browser-file-chunk?path='+encodeURIComponent(path)+'&offset='+offset);
        if(part.status!==200||!part.body.byteLength){controller.error(Error('导出文件读取失败'));return}
        offset+=part.body.byteLength;controller.enqueue(new Uint8Array(part.body));
      }}),{headers:{'Content-Type':meta.type,'Content-Length':String(meta.size),'Cache-Control':'no-store'}});
    }
    const body=event.request.method==='GET'?new ArrayBuffer(0):await event.request.arrayBuffer();
    return new Promise(resolve=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();resolve(new Response(JSON.stringify({error:'页面处理超时，请保持工作台打开并重试'}),{status:504,headers:{'Content-Type':'application/json'}}))},240000);
      channel.port1.onmessage=message=>{
        clearTimeout(timer);channel.port1.close();const result=message.data;
        if(result.status===307){resolve(sampleVideo(result.headers.Location,event.request.headers.get('Range')));return}
        resolve(new Response(result.body,{status:result.status||200,headers:result.headers||{'Content-Type':'application/json'}}));
      };
      client.postMessage({type:'studio-request',path:path+url.search,method:event.request.method,headers:Object.fromEntries(event.request.headers),body},[channel.port2,body]);
    });
  })());
});
