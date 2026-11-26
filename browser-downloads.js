/* Verified, resumable static downloads. Only public release assets are cached. */
export const DOWNLOAD_CACHE='portrait-public-assets-v1';
const memory=new Map(),inflight=new Map();
const hex=data=>Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('');
const digest=async data=>hex(await crypto.subtle.digest('SHA-256',data));
const abortError=()=>new DOMException('已取消下载','AbortError');
let used=0;const waiting=[];
async function slot(){if(used>=3)await new Promise(resolve=>waiting.push(resolve));else used++;return()=>{const next=waiting.shift();if(next)next();else used--;};}
async function cache(){try{return await caches.open(DOWNLOAD_CACHE)}catch{return null}}
export async function loadManifest(base){
  let last;
  for(let attempt=0;attempt<3;attempt++){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),120000);
    try{const response=await fetch(new URL('download-manifest.json',base),{cache:'no-cache',signal:controller.signal});
      if(!response.ok)throw Error('HTTP '+response.status);
      const value=await response.json();if(value.version!==1||!value.assets||!value.boot)throw Error('下载清单版本不支持');return value;
    }catch(error){last=error}finally{clearTimeout(timer)}
  }
  throw Error('下载清单读取失败，请重试（'+last.message+'）');
}
export async function downloadAsset(base,path,entry,{signal,onProgress=()=>{}}={}){
  if(!entry?.sha256||!Number.isSafeInteger(entry.size))throw Error('素材不在发布清单中：'+path);
  const url=new URL(path,base).href,key=url+'?sha256='+entry.sha256;
  if(signal?.aborted)throw abortError();
  const disk=await cache(),saved=await disk?.match(key);
  if(saved){onProgress(entry.size,entry.size,true);return new Uint8Array(await saved.arrayBuffer())}
  if(memory.has(key)){onProgress(entry.size,entry.size,true);return memory.get(key)}
  // Independent requests share completion; cancelled interactive video requests do not.
  if(!signal&&inflight.has(key)){const result=await inflight.get(key);onProgress(entry.size,entry.size,true);return result}
  const job=(async()=>{
    let data;
    if(entry.chunks){
      const counts=entry.chunks.map(()=>0),parts=new Array(entry.chunks.length);let cursor=0;
      const pool=async()=>{for(;;){const i=cursor++;if(i>=parts.length)return;const chunk=entry.chunks[i];
        parts[i]=await downloadAsset(base,chunk.path,chunk,{signal,onProgress:n=>{counts[i]=n;onProgress(counts.reduce((a,b)=>a+b,0),entry.size,false)}});
      }};
      const results=await Promise.allSettled([pool(),pool()]);const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;
      data=new Uint8Array(entry.size);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.length}
    }else{
      let last;
      for(let attempt=0;attempt<3;attempt++){
        if(signal?.aborted)throw abortError();const release=await slot();let timer,reader;
        const controller=new AbortController(),cancel=()=>controller.abort();signal?.addEventListener('abort',cancel,{once:true});
        const arm=ms=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),ms)};
        try{
          if(signal?.aborted)throw abortError();arm(120000);
          const response=await fetch(url,{signal:controller.signal,cache:'no-cache'});
          if(!response.ok)throw Error('HTTP '+response.status);
          reader=response.body?.getReader();let total=0;const parts=[];
          if(reader){for(;;){arm(45000);const {done,value}=await reader.read();if(done)break;parts.push(value);total+=value.length;
            if(total>entry.size)throw Error('下载大小不符合清单');onProgress(total,entry.size,false);
          }data=new Uint8Array(total);let offset=0;for(const part of parts){data.set(part,offset);offset+=part.length}}
          else data=new Uint8Array(await response.arrayBuffer());
          if(data.length!==entry.size||await digest(data)!==entry.sha256)throw Error('下载不完整或校验失败');last=null;break;
        }catch(error){last=error;try{await reader?.cancel()}catch{}if(signal?.aborted)throw abortError();onProgress(0,entry.size,false);}
        finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);release()}
        if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
      }
      if(last)throw Error('下载失败，可重试并复用已完成分块：'+path+'（'+last.message+'）');
    }
    if(signal?.aborted)throw abortError();
    if(data.length!==entry.size||await digest(data)!==entry.sha256)throw Error('文件校验失败：'+path);
    const response=new Response(data,{headers:{'Content-Type':entry.type||'application/octet-stream','Content-Length':String(data.length),'X-Studio-SHA256':entry.sha256}});
    if(disk){try{await disk.put(key,response.clone());if(path.startsWith('vendor/pyodide/'))await disk.put(url,response.clone())}catch{}}
    // Large complete files need not be retained twice; their chunks remain reusable.
    if(!disk&&data.length<16*1024*1024)memory.set(key,data);
    onProgress(entry.size,entry.size,false);return data;
  })();
  if(!signal)inflight.set(key,job);try{return await job}finally{if(!signal)inflight.delete(key)}
}
