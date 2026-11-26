import {loadPyodide} from './vendor/pyodide/pyodide.mjs';
let py,baseURL,seed={},chain=Promise.resolve(),currentJob=null;
self.exportCancelled=false;
const send=(value,transfer=[])=>self.postMessage(value,transfer);
const loading=text=>send({type:'loading',text});
const sync=populate=>new Promise((resolve,reject)=>py.FS.syncfs(populate,e=>e?reject(e):resolve()));
const has=path=>py.FS.analyzePath(path).exists;
function roles(){const p=JSON.parse(py.FS.readFile('/persist/project.json',{encoding:'utf8'}));return p.roles.flatMap(r=>[r,...Object.values(r.expressions||{})]);}
async function materialize(path){
  const file=seed[path];if(!file||!has(path)||py.FS.stat(path).size>0)return;
  const response=await fetch(new URL(file,baseURL));if(!response.ok)throw Error('示例素材未能加载：'+response.status);
  py.FS.writeFile(path,new Uint8Array(await response.arrayBuffer()));
}
async function preload(path,body){
  const url=new URL(path,'https://local.invalid'),key=url.pathname;
  let req={};if(body?.byteLength&&key!='/api/import'&&!key.includes('motion-source')&&!key.includes('motion-frame')&&!key.includes('selection-frame'))try{req=JSON.parse(new TextDecoder().decode(body))}catch{}
  const id=req.id||url.searchParams.get('id'),r=roles().find(r=>r.id===id);
  if(r?.animation?.state==='ready'){
    const index=Number(req.frame??url.searchParams.get('frame')??r.posterFrame??0);
    await materialize('/persist/animations/'+(r.sourceId||r.id)+'/'+String(index).padStart(3,'0')+'.png');
  }
}
async function init(url){
  baseURL=url;loading('正在加载浏览器图像引擎，首次打开需要下载运行资源…');
  py=await loadPyodide({indexURL:new URL('vendor/pyodide/',url).href});
  await py.loadPackage(['pillow','numpy']);loading('正在读取裁切模板和参考素材…');
  const archive=await fetch(new URL('engine.zip',url));if(!archive.ok)throw Error('裁切资源下载失败');
  py.unpackArchive(await archive.arrayBuffer(),'zip',{extractDir:'/studio'});
  let scope=2166136261;for(const c of new URL(url).pathname)scope=Math.imul(scope^c.charCodeAt(0),16777619)>>>0;
  const storage='/portrait-data-'+scope.toString(16);
  py.FS.mkdirTree(storage);py.FS.mount(py.FS.filesystems.IDBFS,{},storage);py.FS.symlink(storage,'/persist');await sync(true);
  seed=JSON.parse(py.FS.readFile('/studio/seed-remote.json',{encoding:'utf8'}));
  py.runPython(`import sys,os,shutil,json\nfrom pathlib import Path\nos.environ['PORTRAIT_STUDIO_STATE']='/persist'\nos.environ['PORTRAIT_STUDIO_PORTABLE']='1'\nsys.path.insert(0,'/studio')\nif not Path('/persist/project.json').exists():\n shutil.copytree('/studio/seed','/persist',dirs_exist_ok=True)\nimport server\nserver.EXPORTS=Path('/exports')\nserver.EXPORTS.mkdir(exist_ok=True)`);
  py.globals.set('BASE_URL',baseURL);py.globals.set('remote_json',JSON.stringify(seed));
  py.runPython(`SEED_REMOTE=json.loads(remote_json)\nexec(Path('/studio/browser-adapter.py').read_text('utf8'))`);
  await sync(false);send({type:'ready'});
}
async function request(message){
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
    for(const r of selected)if(r.animation?.state==='ready')for(let i=0;i<(req.mode==='motion-pack'?r.animation.frames:1);i++)files.push('/persist/animations/'+(r.sourceId||r.id)+'/'+String(req.mode==='motion-pack'?i:r.posterFrame||0).padStart(3,'0')+'.png');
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
