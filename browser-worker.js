import {loadManifest,downloadAsset,DOWNLOAD_CACHE} from './browser-downloads.js?v=7afe529cde8d69cc';
let py,baseURL,seed={},manifest,contract,samples,gameRefs,chain=Promise.resolve(),currentJob=null;
self.exportCancelled=false;
const send=(value,transfer=[])=>self.postMessage(value,transfer);
const loading=text=>send({type:'loading',text});
const sync=populate=>new Promise((resolve,reject)=>py.FS.syncfs(populate,e=>e?reject(e):resolve()));
const has=path=>py.FS.analyzePath(path).exists;
function roles(){const p=JSON.parse(py.FS.readFile('/persist/project.json',{encoding:'utf8'}));return p.roles.flatMap(r=>[r,...Object.values(r.expressions||{})]);}
async function materialize(path){
  const file=seed[path];if(!file||(has(path)&&py.FS.stat(path).size>0))return;
  try{const data=await downloadAsset(baseURL,file,manifest.assets[file],{onProgress:(loaded,total,cached)=>send({type:'progress',lane:'asset',text:'正在加载所选素材',loaded,total,cached})});
    py.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));py.FS.writeFile(path,data);
  }finally{send({type:'asset-end'})}
}
async function preload(path,body){
  const url=new URL(path,'https://local.invalid'),key=url.pathname;
  let req={};if(body?.byteLength&&key!='/api/import'&&!key.includes('motion-source')&&!key.includes('motion-frame')&&!key.includes('selection-frame'))try{req=JSON.parse(new TextDecoder().decode(body))}catch{}
  if(key.startsWith('/reference/')){
    const [, ,id,file]=key.split('/'),output=file?.replace(/\.png$/,'');
    const ref=[...contract.data.references.map(r=>({...r,legacy:true})),...gameRefs].find(r=>r.id===decodeURIComponent(id));
    if(ref?.images[output])await materialize('/studio/'+(ref.legacy?'resources/legacy/':'')+ref.images[output]);
  }
  if(key==='/api/template'){const output=url.searchParams.get('key'),primary=contract.outputs[output]?.source||output;await materialize('/studio/resources/legacy/assets/templates/'+primary+'.png')}
  const id=req.id||url.searchParams.get('id')||(key.startsWith('/images/')?key.split('/').pop().replace(/\.png$/,''):null),r=roles().find(r=>r.id===id);
  if(r)await materialize('/persist/originals/'+(r.sourceId||r.id)+'.png');
  if(r?.animation?.state==='ready'){
    const index=Number(req.frame??url.searchParams.get('frame')??r.posterFrame??0);
    await materialize('/persist/animations/'+(r.sourceId||r.id)+'/'+String(index).padStart(3,'0')+'.png');
  }
}
async function init(url){
  baseURL=url;loading('正在读取下载清单…');manifest=await loadManifest(baseURL);
  const counts={},total=manifest.boot.reduce((n,p)=>n+manifest.assets[p].size,0),boot=new Map();let cursor=0;
  const download=async()=>{for(;;){const path=manifest.boot[cursor++];if(!path)return;
    boot.set(path,await downloadAsset(baseURL,path,manifest.assets[path],{onProgress:(n,size,cached)=>{counts[path]=n;send({type:'progress',lane:'boot',text:'正在下载必需运行组件',file:path,loaded:Object.values(counts).reduce((a,b)=>a+b,0),total,cached})}}));
  }};
  const done=await Promise.allSettled([download(),download()]);const failure=done.find(r=>r.status==='rejected');if(failure)throw failure.reason;
  // Pyodide's own fetches reuse verified bytes; module imports use the service-worker cache.
  const networkFetch=self.fetch.bind(self);self.fetch=async(input,options)=>{
    const path=new URL(typeof input==='string'?input:input.url||input.href,baseURL).href;
    for(const [name,data] of boot)if(new URL(name,baseURL).href===path)return new Response(data,{headers:{'Content-Type':manifest.assets[name].type}});
    return networkFetch(input,options);
  };
  loading('下载完成，正在启动图像引擎…');
  const {loadPyodide}=await import('./vendor/pyodide/pyodide.mjs');
  py=await loadPyodide({indexURL:new URL('vendor/pyodide/',url).href});
  await py.loadPackage(['pillow','numpy']);loading('正在准备裁切模板与本机工程…');
  py.unpackArchive(boot.get('engine.zip'),'zip',{extractDir:'/studio'});
  self.fetch=networkFetch;boot.clear();
  let scope=2166136261;for(const c of new URL(url).pathname)scope=Math.imul(scope^c.charCodeAt(0),16777619)>>>0;
  const storage='/portrait-data-'+scope.toString(16);
  py.FS.mkdirTree(storage);py.FS.mount(py.FS.filesystems.IDBFS,{},storage);py.FS.symlink(storage,'/persist');await sync(true);
  seed=JSON.parse(py.FS.readFile('/studio/seed-remote.json',{encoding:'utf8'}));
  contract=JSON.parse(py.FS.readFile('/studio/resources/contract.json',{encoding:'utf8'}));
  samples=JSON.parse(py.FS.readFile('/studio/sample-project.json',{encoding:'utf8'}));
  gameRefs=JSON.parse(py.FS.readFile('/studio/references/game/manifest.json',{encoding:'utf8'})).references;
  py.runPython(`import sys,os,shutil,json\nfrom pathlib import Path\nos.environ['PORTRAIT_STUDIO_STATE']='/persist'\nos.environ['PORTRAIT_STUDIO_PORTABLE']='1'\nsys.path.insert(0,'/studio')\nif not Path('/persist/project.json').exists():\n shutil.copytree('/studio/seed','/persist',dirs_exist_ok=True)\nimport server\nserver.EXPORTS=Path('/exports')\nserver.EXPORTS.mkdir(exist_ok=True)`);
  py.globals.set('BASE_URL',baseURL);py.globals.set('remote_json',JSON.stringify(seed));
  py.runPython(`SEED_REMOTE=json.loads(remote_json)\nexec(Path('/studio/browser-adapter.py').read_text('utf8'))`);
  await sync(false);send({type:'ready'});
}
async function request(message){
  if(message.path.split('?')[0]==='/api/browser-samples'){
    const items=samples.roles.map(r=>{
      const sourceId=r.animation?.videoSourceId||r.sourceId||r.id,sid=r.sourceId||r.id,video=seed['/persist/motion_sources/'+sourceId+'.mp4'];
      const previewPaths=['/persist/originals/'+sid+'.png'];if(r.animation)previewPaths.push('/persist/animations/'+sid+'/'+String(r.posterFrame||0).padStart(3,'0')+'.png');
      return {id:r.id,name:r.name,targetId:r.targetId,sourceId,kind:r.animation?.kind||'image',video,videoBytes:manifest.assets[video]?.size||0,bytes:previewPaths.reduce((total,path)=>total+(manifest.assets[seed[path]]?.size||0),0)};
    });
    const body=new TextEncoder().encode(JSON.stringify({items})).buffer;send({id:message.id,response:{status:200,headers:{'Content-Type':'application/json'},body}},[body]);return;
  }
  if(message.path==='/api/load-sample'&&message.method==='POST'){
    const {id}=JSON.parse(new TextDecoder().decode(message.body)),sample=samples.roles.find(r=>r.id===id);
    if(!sample)throw Error('示例不存在');
    const project=JSON.parse(py.FS.readFile('/persist/project.json',{encoding:'utf8'}));
    project.targets||=[];
    if(project.roles.some(r=>r.id===id||r.targetId===sample.targetId))throw Error('这位角色已有素材，已保留现有作品；如需示例，请先移除该候选角色。');
    await materialize('/persist/originals/'+(sample.sourceId||sample.id)+'.png');
    if(sample.animation)await materialize('/persist/animations/'+(sample.sourceId||sample.id)+'/'+String(sample.posterFrame||0).padStart(3,'0')+'.png');
    if(!project.targets.some(t=>t.id===sample.targetId))project.targets.push(samples.targets.find(t=>t.id===sample.targetId));
    project.roles.push(JSON.parse(JSON.stringify(sample)));py.FS.writeFile('/persist/project.json',JSON.stringify(project));await sync(false);
    const body=new TextEncoder().encode(JSON.stringify({project,id})).buffer;send({id:message.id,response:{status:200,headers:{'Content-Type':'application/json'},body}},[body]);return;
  }
  await preload(message.path,message.body);
  const fn=py.globals.get('dispatch');let result;
  try{result=fn(message.path,message.method,JSON.stringify(message.headers),new Uint8Array(message.body));
    const response=result.toJs({dict_converter:Object.fromEntries});response.body=response.body.slice().buffer;
    if(message.method==='POST'&&response.status<400)await sync(false);
    send({id:message.id,response},[response.body]);
  }finally{result?.destroy();fn.destroy()}
}
self.reportExportProgress=(current,done,total)=>{if(currentJob)send({type:'job',id:currentJob,job:{state:'running',current,done,total,result:null,error:null}})};
async function runExport(message){
  currentJob=message.id;self.exportCancelled=false;
  try{
    const req=JSON.parse(new TextDecoder().decode(message.body));
    const selected=roles().filter(r=>req.ids.includes(r.id)||roles().some(base=>req.ids.includes(base.id)&&Object.values(base.expressions||{}).some(v=>v.id===r.id)));
    const files=[];
    for(const r of selected){files.push('/persist/originals/'+(r.sourceId||r.id)+'.png');if(r.animation?.state==='ready')for(let i=0;i<(req.mode==='motion-pack'?r.animation.frames:1);i++)files.push('/persist/animations/'+(r.sourceId||r.id)+'/'+String(req.mode==='motion-pack'?i:r.posterFrame||0).padStart(3,'0')+'.png')}
    for(let i=0;i<files.length;i++){if(self.exportCancelled)throw Error('用户取消导出');await materialize(files[i]);self.reportExportProgress('准备示例动画帧',i+1,files.length)}
    py.globals.set('export_request',JSON.stringify(req));
    const result=JSON.parse(await py.runPythonAsync('await browser_export(export_request)'));
    send({type:'job',id:message.id,job:{state:'done',done:1,total:1,current:'完成',result,error:null}});
  }catch(error){send({type:'job',id:message.id,job:{state:'failed',done:0,total:1,current:'',result:null,error:error.message}})}
  finally{currentJob=null}
}
self.onmessage=event=>{
  const message=event.data;
  if(message.type==='cancel'){if(message.id===currentJob)self.exportCancelled=true;return}
  const task=message.type==='init'?()=>init(message.baseURL):message.type==='export'?()=>runExport(message):()=>request(message);
  chain=chain.catch(()=>{}).then(task).catch(error=>send(message.type==='init'?{type:'fatal',error:error.message}:{id:message.id,error:error.message}));
};
