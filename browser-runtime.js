/* Browser-local renderer bridge. Imported artwork never leaves this browser. */
(()=>{
  const worker=new Worker(new URL('browser-worker.js',document.baseURI),{type:'module'}),pending=new Map(),jobs=new Map();let nextId=0;
  let resolveReady,rejectReady;
  const workerReady=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject});
  const encode=value=>new TextEncoder().encode(JSON.stringify(value)).buffer;
  const json=(value,status=200)=>({status,headers:{'Content-Type':'application/json'},body:encode(value)});
  function status(text){const box=document.getElementById('browserLoadStatus');if(box)box.textContent=text;}
  worker.onmessage=event=>{
    const message=event.data;
    if(message.type==='ready'){resolveReady();return}
    if(message.type==='loading'){status(message.text);return}
    if(message.type==='fatal'){rejectReady(Error(message.error));return}
    if(message.type==='job'){jobs.set(message.id,message.job);return}
    const request=pending.get(message.id);if(!request)return;pending.delete(message.id);request.resolve(message.response||json({error:message.error},400));
  };
  worker.onerror=error=>{rejectReady(Error(error.message||'浏览器处理组件未能启动'));for(const task of pending.values())task.resolve(json({error:'处理组件已停止，请先保留当前页面并重试'},500));pending.clear()};
  async function request(data){
    await workerReady;
    const path=new URL(data.path,location.origin);
    if(path.pathname==='/api/job')return json(jobs.get(path.searchParams.get('id'))||{state:'failed',error:'导出任务不存在'});
    if(path.pathname==='/api/cancel-export'){
      const req=JSON.parse(new TextDecoder().decode(data.body));worker.postMessage({type:'cancel',id:req.id});return json({cancelled:true});
    }
    if(path.pathname==='/api/start-export'){
      if([...jobs.values()].some(job=>job.state==='running'))return json({error:'请等待当前导出完成'},400);
      const id=crypto.randomUUID();jobs.set(id,{state:'running',done:0,total:1,current:'准备素材…',result:null,error:null});
      worker.postMessage({type:'export',id,body:data.body},[data.body]);return json({id});
    }
    const id=++nextId;
    return new Promise(resolve=>{pending.set(id,{resolve});worker.postMessage({...data,type:'request',id},[data.body])});
  }
  navigator.serviceWorker?.addEventListener('message',async event=>{
    if(event.data?.type!=='studio-request'||!event.ports[0])return;
    try{const response=await request(event.data);event.ports[0].postMessage(response,[response.body])}
    catch(error){event.ports[0].postMessage(json({error:error.message},500))}
  });
  window.PortraitRuntimeReady=(async()=>{
    if(!('serviceWorker' in navigator)||!isSecureContext)throw Error('请通过 HTTPS 网站或 localhost 打开，不能直接双击 HTML 文件。');
    // Serialize one editor per site to avoid two tabs overwriting browser storage.
    if(navigator.locks){await new Promise((resolve,reject)=>navigator.locks.request('portrait-studio:'+new URL('.',document.baseURI).pathname,{ifAvailable:true},lock=>{if(!lock){reject(Error('同一网站已有编辑窗口，请关闭另一窗口后刷新。'));return}resolve();return new Promise(()=>{})}));}
    await navigator.serviceWorker.register('./studio-sw.js',{scope:'./',updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    worker.postMessage({type:'init',baseURL:new URL('.',document.baseURI).href});await workerReady;
    document.getElementById('browserLoading')?.remove();
  })();
  window.PortraitRuntimeReady.catch(error=>{status(error.message);document.getElementById('browserRetry').hidden=false;document.getElementById('browserRetry').onclick=()=>location.reload()});
  window.PortraitBrowser=true;
})();
