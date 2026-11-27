/* Browser-only path recipes. These generate candidates, not proof of game assets. */
(function(root){
  const moods=['norm','angry','happy'], categories=['bobbleheads','halfbody_large','halfbody_small','mini','unitcards'];
  function normalize(value){
    const path=String(value||'').trim().replaceAll('\\','/').replace(/^ui\/characters\//i,'ui/characters/');
    if(!/^ui\/characters\/[A-Za-z0-9_/-]+\.png$/i.test(path)||path.includes('//')||path.split('/').includes('..'))throw Error('请填写 ui/characters/ 开头的完整 PNG 游戏路径');
    return path;
  }
  function parse(value){
    const path=normalize(value);
    let m=/^ui\/characters\/(.+?)\/stills\/(bobbleheads|halfbody_large|halfbody_small|mini|unitcards)\/(faces\/)?(large\/)?([^/]+)\.png$/i.exec(path);
    if(m)return {path,kind:'still',prefix:m[1],category:m[2].toLowerCase(),faces:!!m[3],large:!!m[4],card:m[5],key:'stills_'+m[2].toLowerCase()+'_faces'+(m[4]?'_large':''),mood:null,panel:null};
    m=/^ui\/characters\/(.+?)\/composites\/(?:faces\/([^/]+)\/)?(large_panel|small_panel)\/(norm|angry|happy)\/([^/]+)\.png$/i.exec(path);
    if(m)return {path,kind:'panel',prefix:m[1],card:m[2]||m[1].split('/').at(-1),faces:!!m[2],panel:m[3].toLowerCase(),mood:m[4].toLowerCase(),file:m[5],key:'composites_large_panel'};
    throw Error('未识别用途：请使用 stills 头像路径或 composites 完整立绘路径');
  }
  function binding(path){const item=parse(path);return {gamePath:item.path.replaceAll('/','\\'),key:item.key,mood:item.mood,panel:item.panel,...(item.kind==='panel'?{layer:item.file}:{})}}
  function generate(stillPath,panelPath){
    const still=parse(stillPath),panel=parse(panelPath);
    if(still.kind!=='still')throw Error('第一条应是头像、半身或人物卡的 stills 路径');
    if(panel.kind!=='panel')throw Error('第二条应是完整立绘的 composites 路径');
    const paths=[];
    for(const category of categories)for(const large of [false,true])paths.push(`ui/characters/${still.prefix}/stills/${category}/${still.faces?'faces/':''}${large?'large/':''}${still.card}.png`);
    for(const size of ['large_panel','small_panel'])for(const mood of moods){
      const file=moods.includes(panel.file.toLowerCase())?mood:panel.file;
      paths.push(`ui/characters/${panel.prefix}/composites/${panel.faces?'faces/'+panel.card+'/':''}${size}/${mood}/${file}.png`);
    }
    return {route:{prefix:still.prefix.replaceAll('/','\\'),card:still.card},panelRoutes:[{prefix:panel.prefix.replaceAll('/','\\'),card:panel.card}],bindings:paths.map(binding)};
  }
  root.PortraitRoutes={parse,normalize,binding,generate};
  if(typeof module!=='undefined')module.exports=root.PortraitRoutes;
})(globalThis);

;
/* Shared calibration math used by the editor and regression checks. */
(function(root){
  function initialMarks(width,height,profile){
    const marks={};for(const [key,value] of Object.entries(profile.initialMarks))marks[key]=Array.isArray(value)?[value[0]*width,value[1]*height]:value*(key.endsWith('X')?width:height);
    return {...marks,basis:'eyes-v1',centerRule:profile.version,soleKnown:false,confirmed:false};
  }
  function center(role,key){return role.headCenters?.[key]??role.marks.faceX}
  function moveCenter(role,key,x,shared=false){
    if(!Number.isFinite(x))return;
    if(shared){
      const delta=x-role.marks.faceX;role.marks.faceX=x;
      for(const [use,box] of Object.entries(role.overrides||{}))if(role.headCenters?.[use]===undefined)box[0]+=delta;
    }else{
      const delta=x-center(role,key);role.headCenters=role.headCenters||{};role.headCenters[key]=x;
      if(role.overrides?.[key])role.overrides[key][0]+=delta;
    }
  }
  function syncCenters(role,key,keys){
    const x=center(role,key);
    for(const use of keys)if(role.overrides?.[use])role.overrides[use][0]+=x-center(role,use);
    role.marks.faceX=x;role.headCenters={};
  }
  function resetCenter(role,key){
    const delta=role.marks.faceX-center(role,key);if(role.overrides?.[key])role.overrides[key][0]+=delta;
    if(role.headCenters)delete role.headCenters[key];
  }
  function headRegion(role){
    const m=role.marks,y=(m.leftEye[1]+m.rightEye[1])/2,unit=Math.max(8,m.chinY-y),x=(m.leftEye[0]+m.rightEye[0])/2;
    return [x-unit*1.4,y-unit*1.3,unit*2.8,unit*2.8];
  }
  function confirm(role,key,frameOnly=false){
    role.reviewed=role.reviewed||[];if(!role.reviewed.includes(key))role.reviewed.push(key);
    if(!frameOnly){role.marks.soleKnown=true;role.marks.confirmed=true;role.marks.needsEyeReview=false}
  }
  function confirmAll(role,key,keys){
    const m=role.marks,y=(m.leftEye[1]+m.rightEye[1])/2,x=center(role,key);
    if(![y,m.chinY,m.soleY,m.soleX,x].every(Number.isFinite))throw Error('请先定位有效的眼线、下巴、头部中心线和鞋底线');
    if(m.chinY-y<=4)throw Error('下巴需要在眼线下方，且相距超过 4 像素');
    if(m.soleY<=m.chinY)throw Error('鞋底线需要在下巴下方');
    if(role.mode==='child'&&!role.overrides?.composites_large_panel)throw Error('儿童完整立绘需要先设置裁切框，再标定全部用途');
    // Use the active blue line even after the first confirmation. Manual crop
    // overrides must not hide the new anchors; the approved templates stay intact.
    syncCenters(role,key,keys);
    role.overrides=role.mode==='child'?{composites_large_panel:role.overrides.composites_large_panel}:{};
    confirm(role,key);role.reviewed=[...new Set(keys)];
  }
  root.PortraitCalibration={initialMarks,center,moveCenter,syncCenters,resetCenter,headRegion,confirm,confirmAll};
  if(typeof module!=='undefined')module.exports=root.PortraitCalibration;
})(globalThis);

;
/* View-only navigation: no access to project marks, crop boxes or persistence. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.PortraitViewport=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const scaleFor=(width,zoom)=>Math.min(1,700/width)*zoom/65;
  function zoomAt(view,nextZoom,width,anchor){
    nextZoom=clamp(nextZoom,5,400);
    const ratio=scaleFor(width,nextZoom)/scaleFor(width,view.zoom);
    return {zoom:nextZoom,x:anchor.x-(anchor.x-view.x)*ratio,y:anchor.y-(anchor.y-view.y)*ratio};
  }
  function create({canvas,wrap,zoom,tool,readout,getRole,isReady,isEditing,draw}){
    let view={x:0,y:0,zoom:Number(zoom.value)},pan=null,space=false;
    zoom.step='any';wrap.classList.add('free-viewport');
    const consume=e=>{e.preventDefault();e.stopPropagation()};
    const point=e=>{const rect=wrap.getBoundingClientRect();return {x:e.clientX-rect.left-wrap.clientLeft,y:e.clientY-rect.top-wrap.clientTop}};
    const cursor=()=>{wrap.classList.toggle('pan-ready',space||tool.value==='pan');wrap.classList.toggle('panning',!!pan)};
    function place(){
      canvas.style.left=view.x+'px';canvas.style.top=view.y+'px';
      wrap.scrollLeft=0;wrap.scrollTop=0;
      const r=getRole();if(readout)readout.textContent=r?Math.round(scaleFor(r.width,view.zoom)*100)+'%':'—';
      cursor();
    }
    function end(){const id=pan?.id;pan=null;if(id!==undefined&&wrap.hasPointerCapture(id))wrap.releasePointerCapture(id);cursor()}
    function setZoom(value,anchor={x:wrap.clientWidth/2,y:wrap.clientHeight/2}){
      const r=getRole();if(!r||!isReady()||isEditing()){zoom.value=view.zoom;return}
      view=zoomAt(view,value,r.width,anchor);zoom.value=view.zoom;place();draw();
    }
    function focus(region,head=false){
      const r=getRole();if(!r||!isReady())return;
      end();const width=wrap.clientWidth,height=wrap.clientHeight,factor=head ? .78 : 1;
      if(width<40||height<40)return;
      const targetScale=Math.min((width-32)*factor/region[2],(height-32)*factor/region[3]);
      view.zoom=clamp(65*targetScale/Math.min(1,700/r.width),5,400);zoom.value=view.zoom;
      const s=scaleFor(r.width,view.zoom);
      view.x=width/2-(region[0]+region[2]/2)*s;view.y=height/2-(region[1]+region[3]/2)*s;
      wrap.style.padding='0';place();draw();
    }
    wrap.addEventListener('pointerdown',e=>{
      if(e.target.closest?.('[data-viewport-ui]'))return;
      if(!getRole()||!isReady()||isEditing()||pan)return;
      if(e.button!==1&&!(e.button===0&&(space||tool.value==='pan')))return;
      consume(e);canvas.focus({preventScroll:true});
      pan={id:e.pointerId,point:point(e),x:view.x,y:view.y};wrap.setPointerCapture(e.pointerId);cursor();
    },true);
    wrap.addEventListener('pointermove',e=>{
      if(!pan||pan.id!==e.pointerId)return;consume(e);const p=point(e);
      view.x=pan.x+p.x-pan.point.x;view.y=pan.y+p.y-pan.point.y;place();draw();
    },true);
    for(const name of ['pointerup','pointercancel','lostpointercapture'])wrap.addEventListener(name,e=>{if(pan?.id!==e.pointerId)return;consume(e);end()},true);
    wrap.addEventListener('wheel',e=>{
      if(e.target.closest?.('[data-viewport-ui]'))return;
      if(!getRole()||!isReady())return;consume(e);if(pan||isEditing())return;
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?wrap.clientHeight:1);
      setZoom(view.zoom*Math.exp(-clamp(pixels,-240,240)*.0015),point(e));
    },{capture:true,passive:false});
    wrap.addEventListener('auxclick',e=>{if(e.button===1)consume(e)});
    const editable=e=>e.target?.closest?.('input,select,textarea,button,[contenteditable="true"],dialog,[data-viewport-ui]');
    document.addEventListener('keydown',e=>{
      if(editable(e))return;
      if(e.code==='Space'&&(wrap.matches(':hover')||wrap.contains(document.activeElement))){consume(e);space=true;cursor()}
      if(e.key==='Escape'){end();space=false;cursor()}
      if(tool.value==='pan'&&wrap.contains(document.activeElement)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        consume(e);const step=e.shiftKey?100:30;view.x+=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0;view.y+=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0;place();draw();
      }
    },true);
    document.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;cursor()}});
    window.addEventListener('blur',()=>{space=false;end()});
    tool.addEventListener('change',cursor);
    zoom.oninput=()=>setZoom(Number(zoom.value));
    return {place,focus,setZoom};
  }
  return {scaleFor,zoomAt,create};
});

;
/* Shared frame-range and seeking helpers for the retained full-video workspace. */
const videoRangeModel=(duration,start=0)=>{
  if(!Number.isFinite(duration)||duration<=0)throw Error('视频时长无效');
  const fps=24,total=Math.max(1,Math.ceil(duration*fps-1e-7)),frames=Math.min(120,total);
  const first=Math.max(0,Math.min(total-frames,Math.round(Number(start)||0)));
  return {fps,total,frames,startFrame:first,startSeconds:first/fps,endSeconds:Math.min(duration,(first+frames)/fps),maxStart:total-frames};
};
async function seekVideoFrame(video,time){
  const target=Math.max(0,Math.min(time,video.duration-.001));
  if(Math.abs(video.currentTime-target)<.0001&&video.readyState>=2)return;
  await new Promise((resolve,reject)=>{
    const done=error=>{clearTimeout(timer);video.removeEventListener('seeked',ok);video.removeEventListener('error',bad);error?reject(error):resolve()};
    const ok=()=>done(Math.abs(video.currentTime-target)>.04?Error('视频未能跳转到所选时间，请等待完整视频加载后重试'):null),bad=()=>done(Error('无法解码此处的视频画面'));
    const timer=setTimeout(()=>done(Error('跳转视频帧超时')),15000);
    video.addEventListener('seeked',ok);video.addEventListener('error',bad);video.currentTime=target;
  });
}

;
let supportsPoster=false;
let project, outputs, references, current, selectedTarget=null, image=new Image(), refImage=new Image(), templateImage=new Image(), history=[], future=[], drag=null, scale=1, saving=false, viewMode='source', exportSelection=null, motionTimer=null, previewSequence=0, previewObjectUrl=null, referencePath='', templatePath='';
const categories=[['composites_large_panel','完整立绘'],['stills_bobbleheads_faces','列表头像'],['stills_halfbody_large_faces_large','大半身'],['stills_halfbody_small_faces_large','小半身'],['stills_mini_faces_large','圆头像'],['stills_unitcards_faces','人物卡 · 普通'],['stills_unitcards_faces_large','人物卡 · 高清']];
const outputLabels={composites_large_panel:'完整立绘',stills_bobbleheads_faces:'列表头像 · 普通',stills_bobbleheads_faces_large:'列表头像 · 高清',stills_halfbody_large_faces_large:'大半身 · 高清',stills_halfbody_large_faces:'大半身 · 普通',stills_halfbody_small_faces_large:'小半身 · 高清',stills_halfbody_small_faces:'小半身 · 普通',stills_mini_faces_large:'圆头像 · 高清',stills_mini_faces:'圆头像 · 普通',stills_unitcards_faces:'人物卡 · 普通',stills_unitcards_faces_large:'人物卡 · 高清'};
const $=id=>document.getElementById(id), msg=s=>$('status').textContent=s;
async function api(path,data){let r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let j=await r.json();if(!r.ok)throw Error(j.error);return j}
let currentMood='norm';
function baseRole(){return project?.roles.find(r=>r.id===current)}
function role(){let r=baseRole();if(!r)return null;let full=!outputs||!$('purpose').value||primary($('purpose').value)==='composites_large_panel';return currentMood==='norm'||(full&&r.expressionMode!=='separate')?r:r.expressions?.[currentMood]||r}
function clone(x){return JSON.parse(JSON.stringify(x))}
function snapshot(){history.push(clone(project));if(history.length>50)history.shift();future=[];updateHistoryButtons()}
function restore(){renderAll();persist()}
async function persist(){if(saving)return false;saving=true;try{await api('./api/save',{project});msg('已保存');preview();return true}catch(e){msg('保存失败：'+e.message);return false}finally{saving=false}}
async function init(){if(window.PortraitRuntimeReady)await window.PortraitRuntimeReady;let r=await(await fetch('./api/project')).json();project=r.project;supportsPoster=r.features?.posterFrame===true;outputs=r.outputs;references=r.references;window.TEMPLATE=r.template;window.CALIBRATION_DEFAULTS=r.calibrationDefaults;window.EYE_OFFSET_RATIO=r.eyeOffsetRatio;window.CHILD_TEMPLATE=r.childTemplate;current=project.roles[0]?.id;selectedTarget=role()?.targetId||null;let purpose=$('purpose');for(let key of Object.keys(outputs)){let o=document.createElement('option');o.value=key;o.textContent=outputLabels[key]||key;purpose.append(o)}let cat=$('categories');for(let [key,label] of categories){let b=document.createElement('button');b.dataset.key=key;b.textContent=label;b.onclick=()=>selectPurpose(key);cat.append(b)}let ref=$('referenceChoice');for(let group of ['现有参考','大众脸','特殊立绘']){let g=document.createElement('optgroup');g.label=group;for(let x of references.filter(x=>x.group===group)){let o=document.createElement('option');o.value=x.id;o.textContent=x.name;g.append(o)}ref.append(g)}ref.value='sun';$('tool').value='marks';renderAll();loadPackCatalog();msg('工程已就绪')}
async function loadPackCatalog(){try{let data=await(await fetch('./api/pack-catalog')).json(),box=$('packChoices');box.replaceChildren();for(let pack of data.packs){let label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.value=pack.path;check.checked=pack.default;label.append(check,document.createTextNode(pack.label));box.append(label)}$('packSearch').oninput=()=>{let query=$('packSearch').value.trim().toLowerCase();for(let label of box.children)label.hidden=!label.textContent.toLowerCase().includes(query)}}catch(error){msg('无法读取游戏资源包：'+error.message)}}
function selectPurpose(key){$('purpose').value=key;$('purpose').onchange()}
function renderAll(){stopMotion();renderRoles();renderEditor();updateMotion();loadImage();preview();updateChrome()}
function updateMotion(){let r=role(),a=r?.animation, ready=a?.state==='ready';$('motionControl').hidden=!ready;$('motionPoster').hidden=!supportsPoster;$('motionPosterLabel').hidden=!supportsPoster;if(!ready){stopMotion();return}let slider=$('motionFrame');slider.max=a.frames-1;if(+slider.value>=a.frames)slider.value=0;$('motionFrameLabel').textContent=(+slider.value+1)+' / '+a.frames;$('motionInfo').textContent=a.frames+' 帧 · '+a.durationSeconds.toFixed(2)+' 秒'+(a.sourceStartSeconds!=null?' · 原视频 '+a.sourceStartSeconds.toFixed(2)+'–'+a.sourceEndSeconds.toFixed(2)+' 秒':a.truncated?' · 已截取前 5 秒':'');$('motionPosterLabel').textContent='静态图使用第 '+((r.posterFrame||0)+1)+' 帧；遇到片头黑场，可选择有画面的一帧。'}
function stopMotion(){if(motionTimer)clearInterval(motionTimer);motionTimer=null;$('motionPlay').textContent='▶'}
function updateHistoryButtons(){$('undo').disabled=!history.length;$('redo').disabled=!future.length}
function updateChrome(){updateHistoryButtons();let r=role(),target=(project.targets||[]).find(x=>x.id===selectedTarget);$('roleTitle').textContent=r?r.name:target?target.name+' · 等待导入图片':'请导入立绘';$('roleCount').textContent=project.roles.length+' 张图片 / '+(project.targets||[]).length+' 个目标';let prompt=$('targetPrompt');prompt.hidden=!target||!!r;prompt.replaceChildren();if(target&&!r){let h=document.createElement('h3');h.textContent=target.name;let p=document.createElement('p');p.textContent='目标路径：ui\\characters\\'+target.route.prefix+'\\ · 图片名：'+target.route.card+'.png';prompt.append(h,p);if(target.preview){let im=document.createElement('img'),link=document.createElement('a');im.src='./target-preview/'+target.id+'.png';im.alt='游戏现有立绘参考';link.href=im.src;link.download=target.route.card+'_game_reference.png';link.textContent='下载当前游戏 PNG 参考';prompt.append(im,link)}let help=document.createElement('p');help.textContent='请用左侧“导入图片 / GIF / 视频”加入这位角色的新立绘。';prompt.append(help)}$('canvas').hidden=!!target&&!r;let key=primary($('purpose').value);for(let b of $('categories').querySelectorAll('button')){b.classList.toggle('active',b.dataset.key===key);b.classList.toggle('done',!!r?.reviewed?.includes(b.dataset.key))}$('outputSize').textContent=outputs[$('purpose').value]?.size.join(' × ')+' px';$('prevRole').disabled=$('nextRole').disabled=!r;let box=r&&boxFor(r,$('purpose').value),auto=r&&automaticBox(r,key);let percent=box&&auto?Math.round(auto[2]/box[2]*100):100;$('artScale').value=Math.max(35,Math.min(280,percent));$('scaleLabel').textContent=box?percent+'%':'—'}
function automaticBox(r,key){let copy={...r,overrides:{...r.overrides}};delete copy.overrides[key];return boxFor(copy,key)}
function renderRoles(){let box=$('roles'),checks=$('checks'),query=($('search').value||'').trim().toLowerCase();box.replaceChildren();checks.replaceChildren();const addRole=(r,target)=>{let b=document.createElement('button');b.className='role'+(r?.id===current&&r?' active':!r&&target?.id===selectedTarget?' active':'');let icon=document.createElement('span');icon.className='role-icon';icon.textContent=(target?.name||r.name).slice(0,1);let info=document.createElement('span');info.innerHTML='<b></b><small></small>';info.querySelector('b').textContent=target?.name||r.name;info.querySelector('small').textContent=r?r.width+' × '+r.height:'待导入 · '+target.route.card;b.append(icon,info);b.onclick=()=>{selectedTarget=target?.id||null;current=r?.id||null;if(r)$('tool').value='marks';renderAll()};box.append(b)};for(let target of project.targets||[]){let r=project.roles.find(x=>x.targetId===target.id);if(!query||target.name.toLowerCase().includes(query)||target.route.card.toLowerCase().includes(query))addRole(r,target)}for(let r of project.roles){if(!r.targetId&&(!query||r.name.toLowerCase().includes(query)||r.originalFilename.toLowerCase().includes(query)))addRole(r,null);let l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=r.id;c.checked=exportSelection===null||exportSelection.has(r.id);c.onchange=()=>{if(exportSelection===null)exportSelection=new Set(project.roles.map(x=>x.id));if(c.checked)exportSelection.add(r.id);else exportSelection.delete(r.id)};l.append(c,document.createTextNode(r.name));checks.append(l,document.createElement('br'))}}
function headCenter(r,key=$('purpose').value){return PortraitCalibration.center(r,primary(key))}
function sharedHeadCenter(r){return primary($('purpose').value)==='composites_large_panel'&&!r.marks.confirmed&&!r.marks.needsEyeReview&&r.headCenters?.composites_large_panel===undefined}
function moveFaceCenter(r,x){PortraitCalibration.moveCenter(r,primary($('purpose').value),x,sharedHeadCenter(r))}
function moveSoleX(r,x){if(!Number.isFinite(x))return;let delta=x-r.marks.soleX;r.marks.soleX=x;if(r.overrides?.composites_large_panel)r.overrides.composites_large_panel[0]+=delta}
function markInput(label,key,index){let r=role(),i=document.createElement('input');i.type='number';i.step='0.5';i.value=(key==='faceX'?headCenter(r):index===undefined?r.marks[key]:r.marks[key][index]).toFixed(1);i.onchange=()=>{snapshot();if(key==='faceX')moveFaceCenter(r,+i.value);else if(key==='soleX')moveSoleX(r,+i.value);else if(index===undefined)r.marks[key]=+i.value;else r.marks[key][index]=+i.value;renderAll();persist()};let l=document.createElement('label');l.textContent=label;l.append(i);return l}
function renderEditor(){let box=$('editor');box.replaceChildren();let r=role();if(!r)return;let title=document.createElement('p');title.className='note';title.textContent=r.originalFilename+' · '+r.width+'×'+r.height;box.append(title);let grid=document.createElement('div');grid.className='grid';for(let [label,key,index] of [['左眼中心 Y','leftEye',1],['右眼中心 Y','rightEye',1],['下巴Y','chinY'],['头部中心线 X','faceX'],['鞋底X','soleX'],['鞋底Y','soleY']])grid.append(markInput(label,key,index));box.append(grid);let avg=document.createElement('p');avg.textContent='眼线 = '+((r.marks.leftEye[1]+r.marks.rightEye[1])/2).toFixed(1)+' px（左右眼中心平均）';box.append(avg);
  let sole=document.createElement('label'),sc=document.createElement('input');sc.type='checkbox';sc.checked=!!r.marks.soleKnown;sc.onchange=()=>{snapshot();r.marks.soleKnown=sc.checked;renderAll();persist()};sole.append(sc,document.createTextNode('已确认支撑脚鞋底'));box.append(sole);
  let confirm=document.createElement('label'),cc=document.createElement('input');cc.type='checkbox';cc.checked=!!r.marks.confirmed;cc.onchange=()=>{snapshot();r.marks.confirmed=cc.checked;if(cc.checked)r.marks.needsEyeReview=false;renderAll();persist()};confirm.append(cc,document.createTextNode('已人工确认眼线、下巴与头部中心线'));box.append(confirm);
  let mode=document.createElement('label');mode.textContent='角色类型 ';let ms=document.createElement('select');for(let [v,t] of [['adult','成人'],['child','儿童']]){let o=document.createElement('option');o.value=v;o.textContent=t;ms.append(o)}ms.value=r.mode;ms.onchange=()=>{snapshot();r.mode=ms.value;r.eyeTemplate=clone(r.mode==='child'?window.CHILD_TEMPLATE:window.TEMPLATE);renderAll();persist()};mode.append(ms);box.append(mode);
  if(r.mode==='adult'){let stretch=document.createElement('details');stretch.innerHTML='<summary>高级：头颈上下纵向微调</summary><p class="note">默认关闭；颈部连接线是可调整的模板估计，不是自动识别。伸缩限制 85%–115%，连接区平滑。原图始终保留。</p>';let s=r.stretch||{enabled:false,upper:1,lower:1,neckY:r.marks.chinY+(r.marks.chinY-(r.marks.leftEye[1]+r.marks.rightEye[1])/2)*.3};let en=document.createElement('input');en.type='checkbox';en.checked=s.enabled;en.onchange=()=>{snapshot();r.stretch=s;s.enabled=en.checked;persist()};let el=document.createElement('label');el.append(en,document.createTextNode('启用'));stretch.append(el,document.createElement('br'));for(let [key,t] of [['upper','头颈以上比例'],['lower','颈部以下比例'],['neckY','颈部连接Y']]){let l=document.createElement('label'),n=document.createElement('input');l.textContent=t+' ';n.type='number';n.step=key==='neckY'?'1':'.01';if(key!=='neckY'){n.min='.85';n.max='1.15'}n.value=s[key];n.onchange=()=>{snapshot();r.stretch=s;s[key]=+n.value;persist()};l.append(n);stretch.append(l,document.createElement('br'))}box.append(stretch)}
  let details=document.createElement('details');details.innerHTML='<summary>游戏资源路径（仅 pack 必填）</summary><p class="note">来自游戏目标清单的路径已锁定，避免误覆盖其他角色。</p>';for(let [k,t] of [['prefix','立绘目录'],['card','卡片名']]){let l=document.createElement('label');l.textContent=t+' ';let i=document.createElement('input');i.value=r.route[k]||'';i.disabled=!!r.targetId;i.onchange=()=>{snapshot();r.route[k]=i.value;persist()};l.append(i);details.append(l,document.createElement('br'))}box.append(details);
  let frame=document.createElement('details');frame.open=true;frame.innerHTML='<summary>当前裁切框（原图坐标）</summary>';let key=$('purpose').value, b=boxFor(r,key);if(b){for(let [i,t] of ['X','Y','宽','高'].entries()){let l=document.createElement('label');l.textContent=t+' ';let n=document.createElement('input');n.type='number';n.step='0.5';n.value=b[i].toFixed(1);n.onchange=()=>{snapshot();let x=boxFor(r,key).slice();x[i]=+n.value;let ratio=outputs[primary(key)].size[0]/outputs[primary(key)].size[1];if(i===2)x[3]=x[2]/ratio;if(i===3)x[2]=x[3]*ratio;r.overrides[primary(key)]=x;renderAll();persist()};l.append(n);frame.append(l)}}else if(r.mode==='child'&&key==='composites_large_panel'&&r.marks.soleKnown){frame.append(document.createTextNode('儿童全身框需人工确认。'));let create=document.createElement('button');create.textContent='建立可调整的全身框';create.onclick=()=>{snapshot();let height=r.marks.soleY-r.marks.leftEye[1],width=height*1600/1500;r.overrides[key]=[r.marks.soleX-width/2,r.marks.leftEye[1],width,height];renderAll();persist()};frame.append(create)}else frame.append(document.createTextNode('请先确认鞋底'));box.append(frame)}
function primary(k){return outputs[k].source||k}
function boxFor(r,key){let k=primary(key);if(r.overrides[k])return r.overrides[k];let m=r.marks,brow=(m.leftEye[1]+m.rightEye[1])/2;if(k==='composites_large_panel'&&r.mode==='child')return null;let unit=k==='composites_large_panel'?m.soleY-brow:m.chinY-brow;if(unit<=4)return null;let t=r.eyeTemplate?.[k]||(r.mode==='child'?window.CHILD_TEMPLATE:window.TEMPLATE)?.[k];if(!t)return null;let cx=headCenter(r,key)+(k==='composites_large_panel'?m.soleX-r.width/2:0);return [cx+t[0]*unit,brow+t[1]*unit,t[2]*unit,t[3]*unit]}
function artworkRevision(r){return (r.sourceId||r.sourceSHA256||'')+'|'+(r.animation?.sourceSHA256||'')}
function artworkSource(r){
  if(!r)return '';
  const version=encodeURIComponent(artworkRevision(r));
  if(r.background?.enabled){let hash=0;const text=JSON.stringify(r.background);for(let i=0;i<text.length;i++)hash=(Math.imul(hash,31)+text.charCodeAt(i))|0;return './api/artwork?id='+r.id+'&frame='+(r.animation?.state==='ready'?$('motionFrame').value:0)+'&v='+version+'&bg='+hash}
  return r.animation?.state==='ready'?'./api/frame?id='+r.id+'&frame='+$('motionFrame').value+'&v='+version:'./images/'+r.id+'.png?v='+version;
}
function imageReady(r=role()){return !!r&&image.portraitSource===artworkSource(r)&&image.complete&&image.naturalWidth===r.width&&image.naturalHeight===r.height}
function loadImage(onReady=draw){
  const r=role(),source=artworkSource(r),nextImage=new Image(),previousArtwork=image.portraitArtwork;
  image.abortController?.abort();
  image=nextImage;
  if(!r){$('canvas').width=1;$('canvas').height=1;return}
  // A role keeps its ID when its picture changes. Version the URL by the source,
  // otherwise a decoded old image can be stretched to the new source dimensions.
  nextImage.portraitSource=source;
  nextImage.portraitArtwork=r.id+'|'+artworkRevision(r)+'|'+r.width+'x'+r.height;
  // Keep the last frame visible while a brush edit or animation frame renders.
  // Replacing the actual source still clears it immediately to prevent stale pixels.
  if(previousArtwork!==nextImage.portraitArtwork)$('canvas').width=$('canvas').width;
  nextImage.onload=()=>{
    if(image!==nextImage||artworkSource(role())!==source)return;
    if(!imageReady()){msg('图片尺寸未同步，请重新导入图片');return}
    onReady();
  };
  nextImage.onerror=()=>{if(image===nextImage&&artworkSource(role())===source)msg('图片加载失败，请重新导入图片')};
  if(r.background?.enabled){
    const controller=new AbortController();nextImage.abortController=controller;
    fetch('./api/artwork',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,frame:r.animation?.state==='ready'?+$('motionFrame').value:0,background:r.background}),signal:controller.signal})
      .then(async response=>{if(!response.ok)throw Error((await response.json()).error||'去背景预览失败');return response.blob()})
      .then(blob=>{if(image!==nextImage)return;const url=URL.createObjectURL(blob);nextImage.addEventListener('load',()=>URL.revokeObjectURL(url),{once:true});nextImage.addEventListener('error',()=>URL.revokeObjectURL(url),{once:true});nextImage.src=url})
      .catch(error=>{if(error.name!=='AbortError'&&image===nextImage)msg('去背景预览失败：'+error.message)});
  }else nextImage.src=source;
}
function referenceUrl(id,key){return './reference/'+encodeURIComponent(id)+'/'+key+'.png?v=game-composed-v2'}
function referenceCompatible(img,key){let size=outputs?.[key]?.size;return !!(img?.complete&&size&&img.naturalWidth===size[0]&&img.naturalHeight===size[1])}
function draw(){
  let r=role();if(!imageReady(r))return;
  let c=$('canvas'),ctx=c.getContext('2d'),m=r.marks;
  scale=Math.min(1,700/r.width)*($('zoom').value/65);
  c.width=Math.round(r.width*scale);c.height=Math.round(r.height*scale);
  ctx.drawImage(image,0,0,c.width,c.height);
  if(window.PortraitBackground?.active()){window.PortraitBackground.draw(ctx,r);return}
  let b=boxFor(r,$('purpose').value),mode=$('referenceMode').value;
  if(b&&$('referenceChoice').value&&mode!=='off'&&referenceCompatible(refImage,$('purpose').value)){
    ctx.save();ctx.beginPath();ctx.rect(b[0]*scale,b[1]*scale,b[2]*scale,b[3]*scale);ctx.clip();
    ctx.globalAlpha=mode==='solo'?1:+$('referenceOpacity').value/100;
    ctx.drawImage(refImage,b[0]*scale,b[1]*scale,b[2]*scale,b[3]*scale);ctx.restore();
  }
  if(b&&$('showTemplate').checked&&templateImage.complete&&templateImage.naturalWidth){
    ctx.save();ctx.globalAlpha=+$('templateOpacity').value/100;
    ctx.drawImage(templateImage,b[0]*scale,b[1]*scale,b[2]*scale,b[3]*scale);ctx.restore();
  }
  const line=(color,x1,y1,x2,y2)=>{ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x1*scale,y1*scale);ctx.lineTo(x2*scale,y2*scale);ctx.stroke()};
  let brow=(m.leftEye[1]+m.rightEye[1])/2;
  line('#d45b5b',0,brow,r.width,brow);line('#e2ac3f',0,m.chinY,r.width,m.chinY);
  line('#36aeb2',0,m.soleY,r.width,m.soleY);line('#4c8bc3',headCenter(r),0,headCenter(r),r.height);
  for(let p of [m.leftEye,m.rightEye,[m.soleX,m.soleY]]){
    ctx.fillStyle='#fff';ctx.strokeStyle='#4c6658';ctx.beginPath();ctx.arc(p[0]*scale,p[1]*scale,5,0,Math.PI*2);ctx.fill();ctx.stroke();
  }
  if(b){const editingFrame=$('tool').value==='frame';ctx.strokeStyle=editingFrame?'#c58c34':'#a4a18f';ctx.lineWidth=editingFrame?3:1;ctx.setLineDash(editingFrame?[]:[5,5]);ctx.strokeRect(b[0]*scale,b[1]*scale,b[2]*scale,b[3]*scale);ctx.setLineDash([]);
    for(let [x,y] of (editingFrame?[[b[0],b[1]],[b[0]+b[2],b[1]],[b[0],b[1]+b[3]],[b[0]+b[2],b[1]+b[3]]]:[])){
      ctx.fillStyle='#f6e3bd';ctx.fillRect(x*scale-5,y*scale-5,10,10)
    }
  }
  const canvasRect=c.getBoundingClientRect(),wrapRect=c.parentElement.getBoundingClientRect();
  const visibleLeft=Math.max(0,wrapRect.left-canvasRect.left),visibleTop=Math.max(0,wrapRect.top-canvasRect.top),visibleRight=Math.min(c.width,wrapRect.right-canvasRect.left-15),visibleBottom=Math.min(c.height,wrapRect.bottom-canvasRect.top-15);
  const tag=(label,color,x,y,top=false)=>{
    ctx.font='600 12px "Microsoft YaHei",sans-serif';
    let width=ctx.measureText(label).width+19;
    if(top)y=visibleTop+8;else if(y<visibleTop-25||y>visibleBottom)return;
    x=Math.max(visibleLeft+5,Math.min(visibleRight-width-5,x));y=Math.max(visibleTop+5,Math.min(visibleBottom-24,y));
    ctx.fillStyle='rgba(255,255,255,.94)';ctx.fillRect(x,y,width,22);
    ctx.fillStyle=color;ctx.fillRect(x,y,4,22);
    ctx.fillStyle='#28382f';ctx.fillText(label,x+10,y+15);
  };
  tag('眼线 · 双眼中心平均；纵向基准','#d45b5b',8,brow*scale-27);
  tag('下巴 · 决定头部裁切比例','#e2ac3f',8,m.chinY*scale+5);
  tag('鞋底 · 全身高度；脚点可微调左右','#36aeb2',8,m.soleY*scale-27);
  tag('头部中心线 · '+(sharedHeadCenter(r)?'首次共用基准':'仅当前用途左右位置'),'#4c8bc3',headCenter(r)*scale+9,8,true);
}
function preview(){
  let r=role();if(!r){previewSequence++;$('preview').hidden=true;$('previewGuide').hidden=true;$('reference').hidden=true;$('referenceNote').textContent='';$('targetGameImage').hidden=true;$('previewMessage').hidden=false;$('previewMessage').textContent=selectedTarget?'等待导入这位角色的新立绘':'请先导入立绘';return}
  $('reference').hidden=false;
  let target=(project.targets||[]).find(x=>x.id===r.targetId),targetLink=$('targetGameImage');targetLink.hidden=!target?.preview;if(target?.preview){targetLink.href='./target-preview/'+target.id+'.png';targetLink.download=target.route.card+'_game_reference.png'}
  let key=$('purpose').value,frame=r.animation?.state==='ready'?'&frame='+$('motionFrame').value:'';
  let ref=$('referenceChoice').value,refPath=ref?referenceUrl(ref,key):'';
  if(referencePath!==refPath){
    referencePath=refPath;$('reference').src=refPath;
    refImage=new Image();refImage.onload=()=>{
      if(referencePath!==refPath)return;
      const valid=referenceCompatible(refImage,key);$('reference').hidden=!valid;
      if(!valid)$('referenceNote').textContent='参考素材尺寸不匹配，已隐藏以避免错误比例；请刷新或更新参考资源。';
      draw();
    };if(refPath)refImage.src=refPath;
  }
  let guidePath='./api/template?key='+key;
  if(templatePath!==guidePath){
    templatePath=guidePath;templateImage=new Image();templateImage.onload=draw;templateImage.src=guidePath;
    $('previewGuide').src=guidePath;
  }
  $('previewGuide').hidden=!$('showTemplate').checked||$('preview').hidden;
  $('previewGuide').style.opacity=String(+$('templateOpacity').value/100);
  let entry=references.find(x=>x.id===ref);
  $('referenceNote').textContent=entry?entry.group+' · '+entry.panelNote:'';
  $('outputSize').textContent=(outputs[key]?.size||[]).join(' × ')+' px';
  let hint=$('previewHint'),estimated=key==='composites_large_panel'&&r.mode!=='child'&&!r.marks.soleKnown;
  hint.hidden=!estimated;
  hint.textContent=estimated?'鞋底尚未确认：按当前估计位置预览；导出全身图前请确认鞋底。':'';
  let sequence=++previewSequence,url='./api/preview?id='+r.id+'&key='+key+frame+'&t='+Date.now();
  fetch(url).then(async response=>{
    if(!response.ok){let error=await response.json();throw Error(error.error||'无法生成预览')}
    return response.blob()
  }).then(blob=>{
    if(sequence!==previewSequence)return;
    if(previewObjectUrl)URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl=URL.createObjectURL(blob);
    $('preview').src=previewObjectUrl;$('preview').hidden=false;
    $('previewGuide').hidden=!$('showTemplate').checked;
    $('previewMessage').hidden=true;
  }).catch(error=>{
    if(sequence!==previewSequence)return;
    $('preview').removeAttribute('src');$('preview').hidden=true;
    $('previewGuide').hidden=true;
    $('previewMessage').textContent=error.message;$('previewMessage').hidden=false;
  });
  draw();
}
function pointer(e){let c=$('canvas').getBoundingClientRect();return [(e.clientX-c.left)/scale,(e.clientY-c.top)/scale]}
$('canvas').parentElement.addEventListener('scroll',()=>requestAnimationFrame(draw));
$('canvas').onpointerdown=e=>{
  const r=role();if(!r||!imageReady(r)||e.button!==0||$('tool').value==='pan')return;const p=pointer(e),m=r.marks;
  if($('tool').value==='frame'){
    const b=boxFor(r,$('purpose').value);if(!b)return;
    const corners=[[b[0],b[1]],[b[0]+b[2],b[1]],[b[0],b[1]+b[3]],[b[0]+b[2],b[1]+b[3]]];
    drag={type:'frame',p,b:b.slice(),corner:corners.findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])*scale<17)};
  }else{
    const points=[['leftEye',m.leftEye],['rightEye',m.rightEye],['sole',[m.soleX,m.soleY]]];
    const near=points.find(x=>Math.hypot(x[1][0]-p[0],x[1][1]-p[1])*scale<15);
    const lines=[['faceX',Math.abs(p[0]-headCenter(r))],['eyeY',Math.abs(p[1]-(m.leftEye[1]+m.rightEye[1])/2)],['chinY',Math.abs(p[1]-m.chinY)],['soleY',Math.abs(p[1]-m.soleY)]].sort((a,b)=>a[1]-b[1]);
    if(near)drag={type:near[0]};else if(lines[0][1]*scale<12)drag={type:lines[0][0]};else return;
  }
  snapshot();$('canvas').setPointerCapture(e.pointerId);
};
$('canvas').onpointermove=e=>{
  if(!drag)return;const r=role(),m=r.marks,p=pointer(e);
  if(drag.type==='frame'){
    const b=drag.b.slice();if(drag.corner>=0){const c=drag.corner,opposite=[3,2,1,0][c],ax=b[0]+(opposite%2?b[2]:0),ay=b[1]+(opposite>=2?b[3]:0),sx=c%2?1:-1,sy=c>=2?1:-1;const size=Math.max(.05,(sx*(p[0]-ax)/b[2]+sy*(p[1]-ay)/b[3])/2);b[2]*=size;b[3]*=size;b[0]=ax-(c%2?0:b[2]);b[1]=ay-(c>=2?0:b[3])}else{b[0]+=p[0]-drag.p[0];b[1]+=p[1]-drag.p[1]}r.overrides[primary($('purpose').value)]=b;
  }else if(drag.type==='leftEye'||drag.type==='rightEye')m[drag.type]=p;
  else if(drag.type==='eyeY'){const delta=p[1]-(m.leftEye[1]+m.rightEye[1])/2;m.leftEye[1]+=delta;m.rightEye[1]+=delta}
  else if(drag.type==='faceX')moveFaceCenter(r,p[0]);
  else if(drag.type==='sole'){moveSoleX(r,p[0]);m.soleY=p[1]}
  else m[drag.type]=p[1];
  draw();if($('currentCenter'))$('currentCenter').value=headCenter(r).toFixed(1);
};
$('canvas').onpointerup=()=>{if(!drag)return;drag=null;renderEditor();updateChrome();preview();persist()};
async function uploadFirst(file,blob){let headers={'X-Filename':encodeURIComponent(file.name)};if(selectedTarget)headers['X-Target-Id']=selectedTarget;let response=await fetch('./api/import',{method:'POST',headers,body:blob});let result=await response.json();if(!response.ok)throw Error(result.error);project.roles.push(result);current=result.id;return result}
async function importVideo(file){
  if(file.size>100*1024*1024)throw Error('视频超过 100 MB');
  let url=URL.createObjectURL(file),video=document.createElement('video');video.preload='auto';video.muted=true;video.src=url;
  try{
    await new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('视频解码超时，请换用浏览器支持的 MP4 或 WebM')),20000);video.onloadeddata=()=>{clearTimeout(timer);resolve()};video.onerror=()=>{clearTimeout(timer);reject(Error('无法读取此视频编码'))}});
    if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth||!video.videoHeight)throw Error('视频时长或画面尺寸无效');
    if(video.videoWidth*video.videoHeight>30_000_000)throw Error('视频单帧像素过大');
    const range=videoRangeModel(video.duration);msg('保存完整视频，并生成默认预览片段…');
    let canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;let ctx=canvas.getContext('2d');
    const capture=async t=>{await seekVideoFrame(video,t);ctx.drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('无法生成视频帧');return blob};
    let first=await capture(range.startSeconds),r=await uploadFirst(file,first);
    let source=await fetch('./api/motion-source?id='+r.id,{method:'POST',body:file});if(!source.ok)throw Error((await source.json()).error);
    let count=range.frames;
    for(let i=1;i<count;i++){let blob=await capture(range.startSeconds+i/24),response=await fetch('./api/motion-frame?id='+r.id+'&index='+i,{method:'POST',body:blob});if(!response.ok)throw Error((await response.json()).error);msg('提取所选视频片段 '+(i+1)+' / '+count)}
    await api('./api/finalize-motion',{id:r.id,frames:count,originalDurationSeconds:video.duration,truncated:range.total>count});
    // Save source-time metadata through the existing project endpoint. This
    // remains compatible with running local servers and expression imports.
    project=(await(await fetch('./api/project')).json()).project;
    const imported=project.roles.flatMap(x=>[x,...Object.values(x.expressions||{})]).find(x=>x.id===r.id);
    if(!imported)throw Error('导入后未找到视频角色');
    Object.assign(imported.animation,{sourceStartFrame:range.startFrame,sourceStartSeconds:range.startSeconds,sourceEndSeconds:range.endSeconds,sourceSampleFrames:range.total});
    await api('./api/save',{project});return true;
  }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url)}
}
$('targetList').onchange=async e=>{try{let file=e.target.files[0];if(!file)return;msg('正在识别游戏角色与立绘路径…');let text=await file.text(),result;if(/\.json$/i.test(file.name))result=await api('./api/targets',JSON.parse(text));else{let packs=[...$('packChoices').querySelectorAll('input:checked')].map(x=>x.value);result=await api('./api/resolve-capture',{capture:text,packs})}project=(await(await fetch('./api/project')).json()).project;selectedTarget=project.targets?.find(t=>!project.roles.some(r=>r.targetId===t.id))?.id||null;current=selectedTarget?null:current;renderAll();msg('已载入 '+result.added+' 个目标'+(result.issues?.length?'；'+result.issues.length+' 个目标路径不明确，请检查资源包或使用指定路径':'')+'，选择角色后导入新立绘')}catch(error){msg('目标清单导入失败：'+error.message)}finally{e.target.value=''}};
$('files').onchange=async e=>{let errors=[];if(selectedTarget&&e.target.files.length>1){msg('当前已选定一个目标，请只导入该角色的一张图片');e.target.value='';return}for(let f of e.target.files){try{msg('导入 '+f.name);if(f.type.startsWith('video/')||/\.(mp4|webm|mov|m4v)$/i.test(f.name))await importVideo(f);else await uploadFirst(f,f)}catch(x){errors.push(f.name+'：'+x.message)}}project=(await(await fetch('./api/project')).json()).project;$('tool').value='marks';renderAll();msg(errors.length?'导入部分失败：'+errors.join('；'):'导入完成，请确认标记');e.target.value=''};
$('purpose').onchange=()=>{renderEditor();draw();preview();updateChrome()};$('zoom').oninput=draw;$('referenceChoice').onchange=preview;$('referenceMode').onchange=draw;$('referenceOpacity').oninput=()=>{$('referenceOpacityValue').textContent=$('referenceOpacity').value+'%';draw()};$('search').oninput=renderRoles;$('save').onclick=()=>persist();
$('showTemplate').onchange=()=>{draw();$('previewGuide').hidden=!$('showTemplate').checked||$('preview').hidden};
$('templateOpacity').oninput=()=>{$('templateOpacityValue').textContent=$('templateOpacity').value+'%';$('previewGuide').style.opacity=String(+$('templateOpacity').value/100);draw()};
$('prevRole').onclick=()=>switchRole(-1);$('nextRole').onclick=()=>switchRole(1);function switchRole(step){let i=project.roles.findIndex(r=>r.id===current);if(i<0)return;current=project.roles[(i+step+project.roles.length)%project.roles.length].id;selectedTarget=role().targetId||null;$('tool').value='marks';renderAll()}
$('fitSource').onclick=()=>setZoom(48);$('fitCrop').onclick=()=>setZoom(65);$('fitHead').onclick=()=>{setZoom(115);let r=role();if(r)$('canvas').parentElement.scrollTop=Math.max(0,r.marks.chinY*scale-180)};function setZoom(n){$('zoom').value=n;draw()}
$('canvas').onwheel=e=>{e.preventDefault();setZoom(Math.max(5,Math.min(400,+$('zoom').value+(e.deltaY<0?5:-5))))};$('canvas').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;let r=role(),b=r&&boxFor(r,$('purpose').value);if(!b)return;e.preventDefault();if($('tool').value!=='frame'){msg('方向键微调裁切框需先选择“拖动裁切框”');return}snapshot();let next=b.slice(),d=e.shiftKey?10:1;next[0]+=(e.key==='ArrowRight'?d:e.key==='ArrowLeft'?-d:0);next[1]+=(e.key==='ArrowDown'?d:e.key==='ArrowUp'?-d:0);r.overrides[primary($('purpose').value)]=next;draw();renderEditor();persist()};
$('confirmNext').onclick=()=>{let r=role();if(!r)return;snapshot();let key=primary($('purpose').value);r.reviewed=r.reviewed||[];if(!r.reviewed.includes(key))r.reviewed.push(key);let index=categories.findIndex(x=>x[0]===key);selectPurpose(categories[(index+1)%categories.length][0]);persist();updateChrome();msg('已确认此框，进入下一类')};
$('generateAll').onclick=async()=>{
  let r=role();if(!r)return;
  if(r.mode==='child'&&!r.overrides.composites_large_panel){msg('儿童全身图需先手动建立裁切框，再一键生成全部用途');return}
  let button=$('generateAll'),before=clone(project),id=r.id,name=r.name;
  button.disabled=true;$('allResult').replaceChildren();snapshot();
  try{
    while(saving)await new Promise(resolve=>setTimeout(resolve,80));
    r.marks.soleKnown=true;r.marks.confirmed=true;
    r.overrides=r.mode==='child'?{composites_large_panel:r.overrides.composites_large_panel}:{};
    r.reviewed=[];renderAll();
    if(!await persist()){project=before;history.pop();renderAll();throw Error('标定未能保存')}
    msg('按辅助线生成全部用途…');
    let start=await api('./api/start-export',{ids:[id],mode:'zip',packName:'portraits'});
    let job;
    do{
      await new Promise(resolve=>setTimeout(resolve,350));
      job=await(await fetch('./api/job?id='+start.id)).json();
      msg('生成 '+job.done+' / '+job.total+' · '+job.current);
    }while(job.state==='running');
    if(job.state!=='done')throw Error(job.error||'生成失败');
    if(job.result.files!==11)throw Error('输出数量不是 11 张，请检查标定');
    let root=$('allResult'),head=document.createElement('div'),link=document.createElement('a'),gallery=document.createElement('div');
    head.className='all-result-head';link.href=job.result.url+'portraits.zip';link.download=name+'_游戏立绘.zip';link.textContent='下载 '+name+' 的 11 张成图 ZIP';link.className='button primary';
    head.append(document.createTextNode('全部用途已生成 · '),link);root.append(head);
    gallery.className='all-gallery';
    for(let key of Object.keys(outputs)){
      let figure=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');
      img.src=job.result.url+id+'/'+key+'.png';img.loading='lazy';img.alt=outputLabels[key]||key;
      caption.textContent=outputLabels[key]||key;figure.append(img,caption);gallery.append(figure);
    }
    root.append(gallery);msg('11 张成图已生成，可下载 ZIP');
  }catch(error){msg('一键生成失败：'+error.message)}
  finally{button.disabled=false}
};
function scaleFrame(percent){let r=role(),key=primary($('purpose').value),base=r&&automaticBox(r,key);if(!base)return;let width=base[2]*100/percent,height=base[3]*100/percent,cx=base[0]+base[2]/2,cy=base[1]+base[3]/2;r.overrides[key]=[cx-width/2,cy-height/2,width,height];$('scaleLabel').textContent=percent+'%';draw();preview()}
let scaleEditing=false;
$('artScale').onpointerdown=()=>{snapshot();scaleEditing=true};$('artScale').oninput=()=>{if(!scaleEditing){snapshot();scaleEditing=true}scaleFrame(+$('artScale').value)};$('artScale').onchange=()=>{scaleEditing=false;renderEditor();persist()};$('artScale').onpointerup=()=>{scaleEditing=false};$('smaller').onclick=()=>{snapshot();$('artScale').value=Math.max(35,+$('artScale').value-5);scaleFrame(+$('artScale').value);persist()};$('larger').onclick=()=>{snapshot();$('artScale').value=Math.min(280,+$('artScale').value+5);scaleFrame(+$('artScale').value);persist()};
$('download').onclick=()=>{let a=document.createElement('a'),b=new Blob([JSON.stringify(project,null,2)],{type:'application/json'});a.href=URL.createObjectURL(b);a.download='portrait-studio-project.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('load').onchange=async e=>{try{let p=JSON.parse(await e.target.files[0].text());if(p.schema==='portrait-crop-editor-v1'&&!confirm('旧校准记录会迁移为新工程；当前工程先自动备份。旧眉点与头部中心线需要重新确认。继续吗？'))return;await api('./api/load',{project:p});project=(await(await fetch('./api/project')).json()).project;exportSelection=null;current=project.roles[0]?.id;selectedTarget=role()?.targetId||null;$('tool').value='marks';renderAll();msg('工程已载入，请复核标记');return true}catch(x){msg('载入失败：'+(x instanceof SyntaxError?'请选择有效的 .json 工程记录；图片请用左侧导入入口。':x.message));return false}finally{e.target.value=''}};
$('undo').onclick=()=>{if(!history.length)return;future.push(clone(project));project=history.pop();restore()};$('redo').onclick=()=>{if(!future.length)return;history.push(clone(project));project=future.pop();restore()};
$('reset').onclick=()=>{let r=role();if(!r)return;snapshot();r.marks=PortraitCalibration.initialMarks(r.width,r.height,window.CALIBRATION_DEFAULTS);r.overrides={};r.headCenters={};r.eyeTemplate=clone(r.mode==='child'?window.CHILD_TEMPLATE:window.TEMPLATE);delete r.legacyEyeCalibration;restore()};
$('resetFrame').onclick=()=>{let r=role();if(!r)return;snapshot();delete r.overrides[primary($('purpose').value)];restore()};
$('downloadCurrent').onclick=async()=>{try{let r=role(),key=$('purpose').value;if(key==='composites_large_panel'&&!r.marks.soleKnown)throw Error('请先确认支撑脚鞋底，再下载全身图');if(!await persist())throw Error('工程尚未保存');let frame=r.animation?.state==='ready'?'&frame='+$('motionFrame').value:'';let response=await fetch('./api/preview?id='+r.id+'&key='+key+frame);if(!response.ok)throw Error((await response.json()).error);let url=URL.createObjectURL(await response.blob()),a=document.createElement('a');a.href=url;a.download=r.name+'_'+({norm:'一般',angry:'生气',happy:'满意'}[currentMood])+'_'+key+(frame?'_'+$('motionFrame').value:'')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){msg('下载失败：'+e.message)}};
let cancel=document.createElement('button'),activeJob='';cancel.textContent='取消导出';cancel.disabled=true;cancel.id='cancelExport';document.querySelector('[data-export="pack"]').after(cancel);cancel.onclick=async()=>{if(activeJob)await api('./api/cancel-export',{id:activeJob})};
document.querySelectorAll('[data-export]').forEach(b=>b.onclick=async()=>{try{
  if(!await persist())throw Error('工程尚未保存');
  let ids=[...$('checks').querySelectorAll('input:checked')].map(x=>x.value),mode=b.dataset.export;
  if(mode==='motion-pack'&&ids.some(id=>project.roles.find(r=>r.id===id)?.animation?.state!=='ready'))throw Error('动画 Pack 只能选择已成功导入 GIF 或视频的角色');
  let start=await api('./api/start-export',{ids,mode,packName:$('packName').value,includeCards:$('includeCards').checked});activeJob=start.id;cancel.disabled=false;
  let job;do{await new Promise(r=>setTimeout(r,350));let response=await fetch('./api/job?id='+activeJob);job=await response.json();msg('导出 '+job.done+'/'+job.total+' · '+job.current)}while(job.state==='running');
  cancel.disabled=true;activeJob='';if(job.state!=='done')throw Error(job.error);
  let result=job.result,links=['<a download href="'+result.url+'manifest.json">裁切图清单</a>','<a download href="'+result.url+'path-manifest.json">角色与游戏路径对照</a>'];
  if(mode!=='png')links.push('<a download href="'+result.url+'portraits.zip">静态 PNG ZIP</a>');
  if(mode==='pack'||mode==='motion-pack')links.push('<a download href="'+result.url+$('packName').value+'.pack">游戏 Pack</a>');
  if(mode==='motion-pack')links.push('<a download href="'+result.url+'animation-manifest.json">动画路径清单</a>');
  $('result').innerHTML='<p>导出完成：'+result.files+' 张裁切图，'+result.gameFiles+' 个游戏文件，'+result.animationFrames+' 帧动画，'+result.packEntries+' 个 Pack 条目</p>'+links.join(' · ')+'<p>'+result.folder+'</p>';
  msg('导出成功')
}catch(e){cancel.disabled=true;activeJob='';msg('导出失败：'+e.message)}});
$('motionFrame').oninput=()=>{updateMotion();loadImage();preview()};
$('motionPoster').onclick=async()=>{const r=role();if(!supportsPoster||r?.animation?.state!=='ready')return;stopMotion();snapshot();r.posterFrame=+$('motionFrame').value;updateMotion();if(await persist())msg('静态图已改为第 '+(r.posterFrame+1)+' 帧，动画播放顺序保持不变；可撤销')};
$('motionPlay').onclick=()=>{if(motionTimer){stopMotion();return}let a=role()?.animation;if(a?.state!=='ready')return;$('motionPlay').textContent='❚❚';motionTimer=setInterval(()=>{if(!imageReady())return;$('motionFrame').value=(+$('motionFrame').value+4)%a.frames;updateMotion();loadImage();preview()},1000/6)};
// workflow.js starts the app after installing the role/expression workflow.

;
/* Character targets and independent expression artwork share the existing editor. */
const moodNames={norm:'一般',angry:'生气',happy:'满意'}, moodOrder=['norm','angry','happy'];
let saveChain=Promise.resolve(), uploadToCurrent=false, packCatalogPromise=null, resultRole=null, exportBusy=false, calibrationBusy=false;
function exportButtons(){document.querySelectorAll('[data-export]').forEach(b=>b.disabled=exportBusy);$('generateAll').disabled=exportBusy||!baseRole();$('exportSelected').disabled=exportBusy||!$('checks').querySelector('input:checked')}
function lockImport(locked){document.querySelector('main').inert=locked;document.querySelector('.header-actions').inert=locked;document.body.setAttribute('aria-busy',String(locked))}
const selectedGameTarget=()=>project?.targets?.find(t=>t.id===(baseRole()?.targetId||selectedTarget));
const targetMoods=t=>t?(t.moods||moodOrder.filter(m=>t.sourcePaths.some(p=>p.replaceAll('/','\\').includes('\\'+m+'\\')))):moodOrder;
const roleMoods=r=>targetMoods(project.targets?.find(t=>t.id===r?.targetId));
const textNode=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
function preparation(r){
  if(!r)return '待导入一般图';
  const usedMoods=[...(r.expressionMode==='separate'?roleMoods(r):[]),...Object.values(r.stillMoods||{})];
  const unconfirmed=[r,...new Set(usedMoods.map(m=>r.expressions?.[m]).filter(Boolean))].filter(x=>!x.marks.soleKnown||!x.marks.confirmed);
  return unconfirmed.length?'待确认标定':'可以导出';
}
persist=async function(){
  const savedProject=clone(project);saving=true;
  const pending=saveChain.catch(()=>{}).then(()=>api('./api/save',{project:savedProject}));saveChain=pending;
  try{await pending;msg('已保存');preview();refreshRosterThumbnails(true);return true}
  catch(e){msg('保存失败：'+e.message);return false}
  finally{if(saveChain===pending)saving=false}
};
const loadPackCatalogOriginal=loadPackCatalog;
loadPackCatalog=function(){packCatalogPromise=loadPackCatalogOriginal();return packCatalogPromise};
$('search').oninput=()=>renderRoles();
renderRoles=function(){
  const box=$('roles'),checks=$('checks'),query=$('search').value.trim().toLowerCase();box.replaceChildren();checks.replaceChildren();
  const add=(r,t)=>{
    const name=t?.name||r.name;if(query&&![name,t?.route.card,r?.originalFilename].some(v=>v?.toLowerCase().includes(query)))return;
    const button=textNode('button','','role'+((r&&current===r.id)||(!r&&selectedTarget===t?.id)?' active':''));button.dataset.target=t?.id||'';button.title=name;
    const icon=textNode('span',name.slice(0,1),'role-icon placeholder');
    if(r)icon.dataset.role=r.id;
    const info=document.createElement('span');info.append(textNode('b',name),textNode('small',preparation(r)));
    button.append(icon,info);button.onclick=()=>{current=r?.id||null;selectedTarget=t?.id||null;currentMood='norm';syncStillMood();$('tool').value='marks';renderAll()};
    const row=textNode('div','','candidate-row'),check=document.createElement('input');check.type='checkbox';check.disabled=!r;check.setAttribute('aria-label','导出 '+name);
    check.checked=!!r&&(exportSelection===null?(!(project.targets||[]).length||!!r.targetId):exportSelection.has(r.id));
    check.onchange=()=>{const paired=[...checks.querySelectorAll('input')].find(x=>x.value===r.id);if(paired)paired.checked=check.checked;exportSelection=new Set([...checks.querySelectorAll('input:checked')].map(x=>x.value));updateSelection()};
    const remove=textNode('button','×','remove-candidate');remove.title='从候选列表删除，素材和工程备份保留';remove.setAttribute('aria-label','删除 '+name);remove.onclick=()=>removeCandidate(r,t);
    row.append(check,button,remove);box.append(row);
  };
  for(const t of project.targets||[])add(project.roles.find(r=>r.targetId===t.id),t);
  for(const r of project.roles){
    if(!r.targetId)add(r,null);
    const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.value=r.id;
    check.checked=exportSelection===null?(!(project.targets||[]).length||!!r.targetId):exportSelection.has(r.id);
    check.onchange=()=>{exportSelection=new Set([...checks.querySelectorAll('input:checked')].map(x=>x.value));renderRoles()};
    label.append(check,textNode('span',r.name),textNode('small',preparation(r)));checks.append(label);
  }
  if(!box.children.length)box.append(textNode('p',query?'没有匹配的角色':'先读取游戏标记，或导入角色清单。','note'));
  updateSelection();refreshRosterThumbnails();
};
function refreshRosterThumbnails(force=false){
  for(const icon of $('roles').querySelectorAll('[data-role]')){
    const r=project.roles.find(x=>x.id===icon.dataset.role);
    if(!r?.marks.confirmed&&!r?.marks.needsEyeReview){icon.classList.add('placeholder');icon.textContent=r?.name.slice(0,1)||'';icon.title='确认标定后显示裁切头像';delete icon.dataset.version;continue}
    const state=JSON.stringify([r.sourceSHA256,r.posterFrame,r.marks,r.mode,r.eyeTemplate,r.headCenters?.stills_bobbleheads_faces,r.overrides?.stills_bobbleheads_faces,r.stretch,r.background]);let version=0;for(let i=0;i<state.length;i++)version=(Math.imul(version,31)+state.charCodeAt(i))|0;
    if(icon.dataset.version===String(version)&&!force)continue;
    icon.dataset.version=String(version);icon.classList.remove('placeholder');const img=new Image();img.alt=r.name+' · 一般图裁切头像';img.loading='lazy';img.src='./api/preview?id='+r.id+'&key=stills_bobbleheads_faces&thumb=1&v='+version+(force?'&t='+Date.now():'');icon.replaceChildren(img);icon.title='一般图实时头像 · 去除留白，仅用于列表显示';
  }
}
function updateSelection(){const n=$('checks').querySelectorAll('input:checked').length;$('selectedCount').textContent='已选 '+n+' 位';exportButtons()}
async function removeCandidate(r,t){
  try{lockImport(true);await saveChain.catch(()=>{});if(!await persist())throw Error('当前修改尚未保存');const result=await api('./api/remove-candidate',{roleId:r?.id,targetId:t?.id});project=(await(await fetch('./api/project')).json()).project;
    if(current===r?.id||selectedTarget===t?.id){selectedTarget=project.targets?.[0]?.id||null;current=project.roles.find(x=>x.targetId===selectedTarget)?.id||(!selectedTarget?project.roles[0]?.id:null);currentMood='norm'}
    if(r&&exportSelection)exportSelection.delete(r.id);history=[];future=[];renderAll();msg('已移至已删除：'+result.name+'；可在素材库中恢复');window.dispatchEvent(new Event('portrait-candidates-changed'));return true;
  }catch(e){msg('删除失败：'+e.message);return false}finally{lockImport(false)}
}
function renderWorkflow(){
  const base=baseRole(),active=role(),target=selectedGameTarget(),moods=targetMoods(target),panel=$('expressionPanel');
  const full=primary($('purpose').value)==='composites_large_panel';
  if(resultRole!==current){$('allResult').replaceChildren();resultRole=current}
  panel.hidden=(!base&&!target)||!full;
  $('stillExpressionControl').hidden=full||(!base&&!target);$('stillExpression').value=base?.stillMoods?.[primary($('purpose').value)]||'norm';$('stillExpression').disabled=!base;
  $('importStillExpression').disabled=!base;
  $('confirmStillCalibration').disabled=!active;
  $('roleCount').textContent=(project.targets||[]).length+' 个游戏目标 · '+project.roles.filter(r=>r.targetId).length+' 位已导图';
  $('expressionMode').disabled=!base||moods.length===0;
  $('expressionMode').value=base?.expressionMode||'shared';
  const tabs=$('expressionTabs');tabs.replaceChildren();
  for(const m of moodOrder){
    const required=m==='norm'||moods.includes(m),variant=m==='norm'?base:base?.expressions?.[m],shared=base&&m!=='norm'&&(base.expressionMode!=='separate'||!variant);
    const button=textNode('button','','expression-tab'+(currentMood===m?' active':''));button.type='button';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(currentMood===m));button.disabled=!required;button.dataset.mood=m;
    const state=!required?'此目标未使用':shared?'沿用一般图':!variant?(m==='norm'?'待导入':'可选 · 沿用一般') :variant.marks.confirmed&&variant.marks.soleKnown?'独立图 · 已确认':'待确认标定';
    button.append(textNode('b',moodNames[m]),textNode('span',state));
    button.onclick=async()=>{stopMotion();await saveChain.catch(()=>{});currentMood=m;$('purpose').value='composites_large_panel';$('tool').value='marks';renderAll()};tabs.append(button);
  }
  $('expressionUploadLabel').textContent=(currentMood==='norm'?base:base?.expressions?.[currentMood])?'替换'+moodNames[currentMood]+'立绘':'导入'+moodNames[currentMood]+'立绘';
  $('expressionFile').disabled=currentMood!=='norm'&&!base;
  $('copyNormal').hidden=currentMood==='norm';$('copyNormal').disabled=!base?.expressions?.[currentMood]||base?.expressionMode==='shared';
  $('confirmCalibration').disabled=!active;
  exportButtons();$('downloadCurrent').disabled=!active;
  $('expressionHint').textContent=!moods.length?'当前清单只有头像与人物卡路径；重新读取游戏标记可尝试补齐大立绘。':currentMood==='norm'?'导入这一张即可制作全部。生气、满意可按需单独替换，未导入时沿用一般图。':base?.expressionMode!=='separate'||!base?.expressions?.[currentMood]?'当前沿用一般图；不需要另外导图。若导入此表情，只替换此项。':'正在使用独立表情图，可单独调整，或沿用一般图标定。';
  $('selectionStatus').textContent=base?preparation(base):'导入新立绘后开始校准';
  $('roleTitle').textContent=(base?.name||target?.name||'请导入立绘')+(base||target?' · '+moodNames[currentMood]:'');
  const prompt=$('targetPrompt');
  if(!active&&(target||base)){
    prompt.hidden=false;prompt.replaceChildren(textNode('h3','导入'+moodNames[currentMood]+'立绘'),textNode('p',currentMood==='norm'?'这位角色的游戏路径已准备好，导入图片后即可开始制作。':full?'一般图已保留。请导入这张表情图，或选择三种表情共用一般图。':'尚未导入所选表情。可以先导入，或把此用途改回一般图；最终只导出一种。'));
    const button=textNode('button','选择图片 / GIF / 视频','primary');button.onclick=()=>$('expressionFile').click();prompt.append(button);
    $('canvas').hidden=true;$('previewMessage').hidden=false;$('previewMessage').textContent='尚未导入'+moodNames[currentMood]+'立绘';
  }else if(active){prompt.hidden=true;$('canvas').hidden=false}
  const summary=$('routeSummary');summary.hidden=!target;summary.replaceChildren();
  if(target){
    const separate=(target.panelRoutes||[]).some(x=>x.prefix.toLowerCase()!==target.route.prefix.toLowerCase());
    const bindings=target.bindings||[],faceLayer=bindings.some(x=>x.layer==='face');
    summary.append(textNode('strong',target.sourcePaths.length+' 个输出文件 · '+(target.pathMode==='template'?'按规则生成 · 未检索核实':target.pathMode==='manual'?'手动设置':separate?'头像与大立绘分目录':faceLayer?'大众脸分层路径':'已检索游戏资源')));
    const details=document.createElement('details');details.append(textNode('summary','各用途与表情的输出路径'));
    const note=textNode('p','ui\\characters\\'+target.route.prefix+'\\','route-root');details.append(note);
    if(faceLayer)details.append(textNode('p','这是游戏的分层大众脸素材；共用这些路径的角色会一起受到替换影响。','note'));
    if(target.unmappedPaths?.length)details.append(textNode('p','另有 '+target.unmappedPaths.length+' 个素材未确定裁切用途，导出会保留游戏原文件。','note'));
    const list=document.createElement('ul');for(const item of bindings){const li=document.createElement('li');li.append(textNode('b',item.mood?moodNames[item.mood]+' · '+(item.panel==='large_panel'?'大立绘':'小立绘'):outputLabels[item.key]||'头像'),textNode('code',item.gamePath));list.append(li)}
    if(!bindings.length)for(const path of target.sourcePaths)list.append(textNode('li',path));details.append(list);summary.append(details);
  }
  for(const id of ['sidebarConfirm','sidebarConfirmAll'])if($(id))$(id).disabled=!active||calibrationBusy;
  if($('calibrationScopeHint'))$('calibrationScopeHint').textContent=!active?'导入图片后开始标定。':'全部：按当前四条线重算各用途，替换手动裁切；可撤销。独立表情图分别标定。';
  if($('currentCenter')){
    for(const id of ['currentCenter','resetCenter','syncCenters'])$(id).disabled=!active;
    $('currentCenter').value=active?headCenter(active).toFixed(1):'';
    $('centerScope').textContent=!active?'导入图片后可定位中线。':sharedHeadCenter(active)?'首次标定：蓝线为统一中心，各用途偏移由默认模板处理。':'当前用途可独立微调；点击同步统一蓝线，保留模板中的各用途偏移。';
  }
  if($('eyeReviewNotice')){$('eyeReviewNotice').hidden=!active?.marks.needsEyeReview;}
  if($('editTargetPaths'))$('editTargetPaths').disabled=!target;
}
const updateChromeOriginal=updateChrome;
updateChrome=function(){updateChromeOriginal();renderWorkflow()};
let fittedImage='',pendingFocus=null;
const workspaceViewport=PortraitViewport.create({canvas:$('canvas'),wrap:$('canvas').parentElement,zoom:$('zoom'),tool:$('tool'),readout:$('viewZoomValue'),getRole:()=>role(),isReady:()=>imageReady(),isEditing:()=>!!drag||!!window.PortraitBackground?.painting(),draw:()=>draw()});
const drawBeforeViewport=draw;
draw=function(){workspaceViewport.place();drawBeforeViewport()};
setZoom=n=>workspaceViewport.setZoom(n);
function focusArtwork(region,head=false){
  const r=role();if(!r||!region)return;
  const token=r.id+'|'+artworkRevision(r)+'|'+primary($('purpose').value);
  const wrap=$('canvas').parentElement;
  if(!imageReady(r)||wrap.clientWidth<40||wrap.clientHeight<40){pendingFocus={token,region,head};return}
  fittedImage=token;pendingFocus=null;
  workspaceViewport.focus(region,head);
}
new ResizeObserver(()=>{
  const r=role(),request=pendingFocus;if(!r||!request)return;
  const token=r.id+'|'+artworkRevision(r)+'|'+primary($('purpose').value);
  if(request.token===token)focusArtwork(request.region,request.head);
}).observe($('canvas').parentElement);
function fitArtwork(crop=false){const r=role();if(r)focusArtwork(crop?boxFor(r,$('purpose').value):[0,0,r.width,r.height])}
const loadImageOriginal=loadImage;
loadImage=function(){const r=role();if(!r){pendingFocus=null;loadImageOriginal();return}const token=r.id+'|'+artworkRevision(r)+'|'+primary($('purpose').value);loadImageOriginal(()=>{if(pendingFocus?.token===token){const request=pendingFocus;focusArtwork(request.region,request.head)}else if(token!==fittedImage){fittedImage=token;fitArtwork(false)}else draw()})};
$('zoom').min='5';$('zoom').max='400';$('fitSource').onclick=()=>fitArtwork(false);$('fitCrop').onclick=()=>fitArtwork(true);
$('fitHead').onclick=()=>{const r=role();if(r)focusArtwork(PortraitCalibration.headRegion(r),true)};
window.addEventListener('resize',()=>fitArtwork(false));
function syncStillMood(){const key=primary($('purpose').value);if(key!=='composites_large_panel')currentMood=baseRole()?.stillMoods?.[key]||'norm'}
const purposeChangeOriginal=$('purpose').onchange;
$('purpose').onchange=()=>{$('tool').value='marks';syncStillMood();purposeChangeOriginal();loadImage()};
const selectPurposeOriginal=selectPurpose;
selectPurpose=function(key){selectPurposeOriginal(key)};
const renderAllOriginal=renderAll;
renderAll=function(){syncStillMood();renderAllOriginal()};
$('stillExpression').onchange=async()=>{const r=baseRole();if(!r)return;snapshot();r.stillMoods=r.stillMoods||{};r.stillMoods[primary($('purpose').value)]=$('stillExpression').value;syncStillMood();renderAll();await persist()};
$('importStillExpression').onclick=()=>$('expressionFile').click();
$('confirmStillCalibration').onclick=()=>$('confirmCalibration').onclick();
const loadOriginal=$('load').onchange;
$('load').onchange=async e=>{currentMood='norm';const ok=await loadOriginal(e);if(ok){history=[];future=[];updateHistoryButtons()}return ok};
for(const id of ['prevRole','nextRole'])$(id).addEventListener('click',()=>{currentMood='norm'},true);
$('expressionMode').onchange=async()=>{const r=baseRole();if(!r)return;snapshot();r.expressionMode=$('expressionMode').value;renderAll();await persist()};
async function applyCalibration(scope='current'){
  const r=role();if(!r||calibrationBusy)return;
  const key=primary($('purpose').value),next=clone(r),all=scope==='all',frame=$('tool').value==='frame';
  try{
    if(all)PortraitCalibration.confirmAll(next,key,categories.map(x=>x[0]));
    else PortraitCalibration.confirm(next,key,frame);
  }catch(error){msg(error.message);return}
  snapshot();Object.assign(r,next);calibrationBusy=true;renderAll();
  try{if(await persist())msg(all?'已按当前标定线重新生成全部用途，蓝线已统一；可撤销':(outputLabels[key]||'当前用途')+'已标定，保留当前裁切；其他用途未同步')}
  finally{calibrationBusy=false;updateChrome()}
}
$('confirmCalibration').onclick=()=>applyCalibration('current');
$('copyNormal').onclick=async()=>{try{if(!await persist())return;await api('./api/copy-calibration',{id:baseRole().id,moods:[currentMood]});snapshot();project=(await(await fetch('./api/project')).json()).project;renderAll();msg('已沿用一般图标定，可继续微调')}catch(e){msg(e.message)}};
uploadFirst=async function(file,blob){
  const root=baseRole(),mood=(uploadToCurrent||selectedTarget)?currentMood:'norm';
  const headers={'X-Filename':encodeURIComponent(file.name),'X-Expression':mood};
  if(primary($('purpose').value)!=='composites_large_panel')headers['X-Expression-Use']='still';
  if(selectedTarget)headers['X-Target-Id']=selectedTarget;
  if(root&&(uploadToCurrent||selectedTarget))headers['X-Role-Id']=root.id;
  const response=await fetch('./api/import',{method:'POST',headers,body:blob}),result=await response.json();if(!response.ok)throw Error(result.error);
  if(mood==='norm'){
    const index=project.roles.findIndex(r=>r.id===result.id);if(index>=0)project.roles[index]=result;else project.roles.push(result);current=result.id;currentMood='norm';
  }else{root.expressions=root.expressions||{};root.expressions[mood]=result;if(headers['X-Expression-Use']!=='still')root.expressionMode='separate'}
  history=[];future=[];return result;
};
async function importMedia(input,replace){
  const files=[...input.files];if(!files.length)return;
  if((replace||selectedTarget)&&files.length>1){msg('请为当前角色的一种表情选择一个文件');input.value='';return}
  stopMotion();lockImport(true);await saveChain.catch(()=>{});uploadToCurrent=replace;const errors=[];let cancelled=0;
  try{for(const file of files){try{msg('正在导入 '+file.name);if(file.type.startsWith('video/')||/\.(mp4|webm|mov|m4v)$/i.test(file.name)){if(await importVideo(file)===false)cancelled++}else await uploadFirst(file,file)}catch(e){errors.push(file.name+'：'+e.message)}}}
  finally{uploadToCurrent=false;input.value='';try{project=(await(await fetch('./api/project')).json()).project;$('tool').value='marks';renderAll()}finally{lockImport(false)}}
  if(!errors.length&&cancelled!==files.length&&role()?.animation?.kind==='video')window.PortraitVideo?.open();
  msg(errors.length?errors.join('；'):cancelled===files.length?'已取消视频导入，原立绘保持不变':(role()?.animation?.kind==='video'?'完整视频已导入，可在视频模块选择输出片段':'导入完成，请确认'+moodNames[currentMood]+'立绘的标定')+(cancelled?'；已跳过 '+cancelled+' 个取消的视频':''));
}
$('files').onchange=e=>importMedia(e.target,false);
$('expressionFile').onchange=e=>importMedia(e.target,true);
async function importTargets(file){
  const button=$('readGameMarks');button.disabled=true;lockImport(true);
  try{
    await saveChain.catch(()=>{});if(packCatalogPromise)await packCatalogPromise;
    const packs=[...$('packChoices').querySelectorAll('input:checked')].map(x=>x.value);msg('正在识别角色及三种表情路径…');
    let result;if(!file)result=await api('./api/import-latest-capture',{packs});
    else{const text=await file.text();result=/\.json$/i.test(file.name)?await api('./api/targets',JSON.parse(text)):await api('./api/resolve-capture',{capture:text,packs})}
    project=(await(await fetch('./api/project')).json()).project;currentMood='norm';
    selectedTarget=project.targets?.find(t=>!project.roles.some(r=>r.targetId===t.id))?.id||project.targets?.[0]?.id||null;
    current=project.roles.find(r=>r.targetId===selectedTarget)?.id||null;history=[];future=[];exportSelection=null;renderAll();
    const report=$('importReport');report.hidden=false;report.replaceChildren(textNode('b','新增 '+result.added+' 位，更新 '+(result.updated||0)+' 位'));
    for(const issue of result.issues||[])report.append(textNode('p',issue.name+'：'+issue.reason));
    for(const issue of result.pathWarnings||[])report.append(textNode('p',issue.name+'：'+issue.paths.length+' 个额外素材保留原样（没有已知裁切用途）'));
    if(result.packWarnings?.length){const d=document.createElement('details');d.append(textNode('summary',result.packWarnings.length+' 个资源包未能读取'));for(const item of result.packWarnings)d.append(textNode('p',item.pack+'：'+item.reason));report.append(d)}
    msg('角色清单已就绪，选择角色后制作立绘');
  }catch(e){msg('导入失败：'+e.message);const report=$('importReport');report.hidden=false;report.replaceChildren(textNode('p',e.message))}
  finally{button.disabled=false;lockImport(false)}
}
$('readGameMarks').onclick=()=>importTargets();
$('targetList').onchange=async e=>{const file=e.target.files[0];if(file)await importTargets(file);e.target.value=''};
$('openManual').onclick=()=>{$('manualStatus').textContent='';$('manualDialog').showModal()};
$('closeManual').onclick=()=>$('manualDialog').close();
$('manualForm').onsubmit=async e=>{
  e.preventDefault();$('manualSubmit').disabled=true;$('manualStatus').textContent='正在核对游戏路径…';
  try{await saveChain.catch(()=>{});if(packCatalogPromise)await packCatalogPromise;const packs=[...$('packChoices').querySelectorAll('input:checked')].map(x=>x.value);
    const result=await api('./api/manual-target',{packs,manual:{name:$('manualName').value,prefix:$('manualPrefix').value,card:$('manualCard').value}});
    project=(await(await fetch('./api/project')).json()).project;const t=project.targets.find(t=>t.name===$('manualName').value.trim());selectedTarget=t?.id||null;current=project.roles.find(r=>r.targetId===selectedTarget)?.id||null;currentMood='norm';history=[];future=[];renderAll();$('manualDialog').close();msg(result.added?'角色已添加，请导入一般图':'已更新已有角色，没有重复添加');
  }catch(e){$('manualStatus').textContent=e.message}finally{$('manualSubmit').disabled=false}
};
$('selectAllCandidates').onclick=()=>{exportSelection=new Set(project.roles.map(r=>r.id));renderRoles()};
$('selectNoCandidates').onclick=()=>{exportSelection=new Set();renderRoles()};
$('exportSelected').onclick=()=>document.querySelector('[data-export="'+$('listExportMode').value+'"]').click();
function resultCloseButton(){const close=textNode('button','关闭预览','result-close');close.onclick=()=>$('allResult').replaceChildren();return close}
document.querySelectorAll('[data-export]').forEach(button=>{const original=button.onclick;button.onclick=async e=>{if(exportBusy)return;exportBusy=true;exportButtons();$('result').replaceChildren();try{await original(e);if($('result').children.length){const result=$('allResult');resultRole=current;result.replaceChildren(resultCloseButton(),$('result').cloneNode(true));result.lastChild.removeAttribute('id')}}finally{exportBusy=false;exportButtons()}}});
$('generateAll').onclick=async()=>{
  const r=baseRole();if(!r||exportBusy)return;exportBusy=true;exportButtons();
  try{
    if(!await persist())throw Error('工程尚未保存');
    const start=await api('./api/start-export',{ids:[r.id],mode:'zip',packName:'portraits'});let job;
    do{await new Promise(resolve=>setTimeout(resolve,350));job=await(await fetch('./api/job?id='+start.id)).json();msg('导出 '+job.done+' / '+job.total+' · '+job.current)}while(job.state==='running');
    if(job.state!=='done')throw Error(job.error||'生成失败');
    if(current!==r.id){msg(r.name+' 已导出：'+job.result.folder);return}
    resultRole=r.id;const root=$('allResult');root.replaceChildren(resultCloseButton());const head=document.createElement('div');head.className='all-result-head';
    const link=textNode('a','下载 '+r.name+' 的游戏路径 ZIP','button primary');link.href=job.result.url+'portraits.zip';link.download=r.name+'_游戏立绘.zip';head.append(link,textNode('span',job.result.files+' 张裁切图 · '+job.result.gameFiles+' 个游戏文件'));root.append(head);
    const gallery=document.createElement('div');gallery.className='all-gallery';
    for(const item of job.result.renders){const figure=document.createElement('figure'),img=new Image();img.src=job.result.url+item.file;img.loading='lazy';img.alt=(moodNames[item.mood]||'一般')+' · '+outputLabels[item.key];figure.append(img,textNode('figcaption',img.alt));gallery.append(figure)}root.append(gallery);msg('角色 ZIP 已生成');
  }catch(e){msg('导出失败：'+e.message)}finally{exportBusy=false;exportButtons()}
};

;
/* A right-side menu keeps all tools accessible without disclosure panels. */
const roster=document.querySelector('.roster'),inspector=document.querySelector('.inspector');
const move=(parent,selector)=>{const node=document.querySelector(selector);if(node)parent.append(node);return node};
const block=(tag,cls,parent)=>{const node=document.createElement(tag);node.className=cls;if(parent)parent.append(node);return node};
function flattenSections(root){
  for(const detail of [...root.querySelectorAll('details')]){
    const section=block('section',detail.className+' open-section');if(detail.id)section.id=detail.id;
    for(const child of [...detail.childNodes]){if(child.nodeName==='SUMMARY')section.append(textNode('h3',child.textContent,'section-title'));else section.append(child)}
    detail.replaceWith(section);
  }
}
const brand=document.querySelector('.brand');roster.prepend(brand);brand.querySelector('p').textContent='一张原画 · 全部用途';
const projectActions=document.querySelector('.header-actions');roster.append($('status'));document.querySelector('header').remove();
roster.querySelector(':scope > .note').textContent='选中角色后导入图片；头像与制作进度实时更新。';
const previewPane=block('section','sidebar-preview');
for(const selector of ['.preview-title','.preview-box','.preview-note','#previewHint','#motionControl'])move(previewPane,selector);
const tabs=block('nav','sidebar-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','工具菜单');tabs.setAttribute('aria-orientation','vertical');
const panels=block('div','sidebar-panels'),panes={};
inspector.append(previewPane,tabs,panels);
const menuIcons={
 guide:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="12" cy="19" r="2"/><path d="M5 7v4h14V7M12 11v6"/>',
 edit:'<path d="m4 20 4-1 12-12-3-3L5 16l-1 4Z"/><path d="m14 7 3 3"/>',
 video:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 8 6 4-6 4V8Z"/>',
 marks:'<path d="M4 5h16M4 12h16M4 19h16M12 2v20"/><circle cx="7" cy="5" r="2"/><circle cx="17" cy="12" r="2"/>',
 background:'<path d="m4 14 9-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 9H9l-5-5a2 2 0 0 1 0-2ZM9 9l9 9M3 21h18"/>',
 reference:'<rect x="3" y="4" width="13" height="15" rx="2"/><path d="M8 21h12V8"/><circle cx="8" cy="9" r="1"/><path d="m4 16 4-4 3 3 2-2 3 3"/>',
 paths:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M5 7v8a4 4 0 0 0 4 4h8M5 11h10a4 4 0 0 0 4-4V3"/>',
 resources:'<path d="m3 8 9-5 9 5-9 5-9-5ZM3 8v9l9 5 9-5V8M12 13v9"/>',
 export:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
 project:'<path d="M3 6h7l2 3h9v11H3V6Z"/><path d="M3 6V3h8l2 3h8v3"/>'
};
for(const [key,label] of [['guide','导览'],['edit','制作'],['video','视频'],['marks','标定'],['background','去背景'],['reference','参考'],['paths','路径'],['resources','资源'],['export','导出'],['project','工程']]){
 const button=textNode('button','');button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+menuIcons[key]+'</svg><span>'+label+'</span>';button.id='sideTab-'+key;button.type='button';button.setAttribute('role','tab');button.setAttribute('aria-controls','sidePanel-'+key);button.setAttribute('aria-selected',String(key==='edit'));button.tabIndex=key==='edit'?0:-1;tabs.append(button);
 const pane=block('section','sidebar-pane',panels);pane.id='sidePanel-'+key;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);pane.hidden=key!=='edit';panes[key]=pane;
 button.onclick=()=>{for(const child of tabs.children){const active=child===button;child.setAttribute('aria-selected',String(active));child.tabIndex=active?0:-1}for(const [name,p] of Object.entries(panes))p.hidden=name!==key;panels.scrollTop=0;window.PortraitBackground?.onTab(key);draw()};
 button.onkeydown=e=>{const keys=['ArrowDown','ArrowUp','Home','End'];if(!keys.includes(e.key))return;e.preventDefault();const buttons=[...tabs.children],index=buttons.indexOf(button);const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next].click();buttons[next].focus()};
}
move(panes.edit,'#categories');move(panes.edit,'#expressionPanel');move(panes.edit,'#stillExpressionControl');move(panes.edit,'.stage-tools');move(panes.edit,'.scale-control');
const jumpMarks=textNode('button','定位眼线、下巴与统一中心','wide');jumpMarks.onclick=()=>$('sideTab-marks').click();panes.edit.append(jumpMarks);
const eyeNotice=textNode('p','旧眉线已转换为估计眼位，原裁切保持不变。请把圆点放在双眼中心，核对下巴与鞋底后确认。','eye-review-note');eyeNotice.id='eyeReviewNotice';eyeNotice.hidden=true;panes.marks.append(eyeNotice);
const profileNote=textNode('p','默认同步模板：以已保存的吴夫人标定为基准，蓝线统一采用列表头像中心；各用途的相对偏移由裁切模板处理。','template-rule');panes.marks.append(profileNote);
const centerControl=block('div','center-control',panes.marks);
centerControl.innerHTML='<label>当前用途头部中线 X<input id="currentCenter" type="number" step="0.5" aria-label="当前用途头部中心线 X"></label><p id="centerScope"></p><div><button id="resetCenter" type="button">恢复统一中线</button><button id="syncCenters" type="button">同步中线到全部</button></div>';
$('currentCenter').onchange=()=>{const r=role();if(!r)return;snapshot();moveFaceCenter(r,Number($('currentCenter').value));renderAll();persist()};
$('resetCenter').onclick=()=>{const r=role();if(!r)return;snapshot();PortraitCalibration.resetCenter(r,primary($('purpose').value));renderAll();persist()};
$('syncCenters').onclick=async()=>{const r=role();if(!r)return;snapshot();PortraitCalibration.syncCenters(r,primary($('purpose').value),categories.map(x=>x[0]));renderAll();if(await persist())msg('已统一所有用途的蓝线；裁切模板保留各用途的相对偏移')};
move(panes.marks,'.mark-details');
const fineActions=block('div','fine-actions',panes.marks);move(fineActions,'#resetFrame');move(fineActions,'#confirmNext');$('confirmNext').textContent='逐项检查';
for(const selector of ['.reference-controls','.reference-title','.reference-box','#referenceNote','#targetGameImage'])move(panes.reference,selector);
$('referenceMode').value='overlay';
move(panes.paths,'#routeSummary');
const editRoutes=textNode('button','编辑输出路径','primary wide');editRoutes.id='editTargetPaths';editRoutes.onclick=()=>openPathEditor();panes.paths.append(editRoutes);
const downloadRoutes=textNode('button','导出可复用路径清单','wide');downloadRoutes.id='downloadTargetPaths';panes.paths.append(downloadRoutes);
panes.paths.append(textNode('p','通常用一条头像路径和一条完整立绘路径生成其他用途。分目录、分层或特殊模组可逐项修改。','note'));
move(panes.resources,'.pack-sources');
panes.resources.prepend(textNode('p','选择读取游戏标记时检索的资源包；手动填写路径时可以跳过。','note'));
panes.export.append(textNode('p','按左侧勾选的角色输出。默认一张一般图完成全部用途与三种表情。','note'));
move(panes.export,'.list-export');move(panes.export,'#generateAll');move(panes.export,'.batch-note');move(panes.export,'.export-details');move(panes.export,'#allResult');
panes.project.append(textNode('h3','工程与保存','section-title'),projectActions,textNode('p','修改自动保存。工程记录保存标定与路径；请同时保留原始图片素材。','note'));
const sidebarFooter=block('div','sidebar-footer');move(sidebarFooter,'#selectionStatus');
const actions=block('div','sidebar-footer-actions',sidebarFooter);move(actions,'#undo');move(actions,'#redo');
const calibrationActions=block('div','calibration-actions',sidebarFooter);
const confirm=textNode('button','标定当前用途');confirm.id='sidebarConfirm';confirm.title='确认当前用途并保留其裁切，不重新同步其他用途';confirm.onclick=()=>applyCalibration('current');calibrationActions.append(confirm);
const confirmAll=textNode('button','标定全部用途','primary');confirmAll.id='sidebarConfirmAll';confirmAll.title='按当前四条线重新生成当前图片的全部用途，统一蓝线；覆盖手动裁切，可撤销';confirmAll.onclick=()=>applyCalibration('all');calibrationActions.append(confirmAll);
const scopeHint=textNode('p','','calibration-scope-hint');scopeHint.id='calibrationScopeHint';sidebarFooter.append(scopeHint);
$('tool').onchange=()=>{draw();updateChrome()};
inspector.replaceChildren(previewPane,tabs,panels,sidebarFooter);
flattenSections(inspector);
const renderEditorWithSections=renderEditor;
renderEditor=function(){renderEditorWithSections();flattenSections($('editor'))};
const updateChromeWithMenus=updateChrome;
updateChrome=function(){updateChromeWithMenus();flattenSections($('routeSummary'))};
document.querySelector('.bottom').remove();document.querySelector('.instruction').remove();
$('prevRole').textContent='上一位';$('nextRole').textContent='下一位';
document.querySelector('.stage-help').textContent='中键拖动 / 空格＋左键平移 · 滚轮以鼠标位置缩放 · 查看原画可复位视图';
const thumbTools=block('section','roster-display');thumbTools.innerHTML='<h3>列表头像显示</h3><label>头像放大 <input id="rosterZoom" type="range" min="100" max="200" step="5" value="115" aria-label="左侧列表头像放大"><output id="rosterZoomValue">115%</output></label>';
$('roles').before(thumbTools);
let savedRosterZoom=115;try{savedRosterZoom=Number(localStorage.getItem('portrait-roster-zoom'))||115}catch{}
$('rosterZoom').value=Math.min(200,Math.max(100,savedRosterZoom));
function applyRosterZoom(){const value=Number($('rosterZoom').value);document.documentElement.style.setProperty('--roster-zoom',String(value/100));$('rosterZoomValue').textContent=value+'%';try{localStorage.setItem('portrait-roster-zoom',String(value))}catch{}}
$('rosterZoom').oninput=applyRosterZoom;applyRosterZoom();

// One dialog serves both manual entry and editing an existing target. Nothing
// changes until Save; the complete list stays editable before any inference.
const pathDialog=document.createElement('dialog');pathDialog.id='pathDialog';
pathDialog.innerHTML=`<form id="pathForm"><div class="dialog-title"><h2 id="pathTitle">输出路径</h2><button type="button" id="closePaths" aria-label="关闭路径编辑">×</button></div>
<p class="note">粘贴两类完整 PNG 路径，可生成常见用途。已有精确清单会保留，只有点击“重新生成”才会替换下面的草稿。</p>
<label>角色名称<input id="pathName" required maxlength="100"></label>
<div class="path-seeds"><label>头像、半身、人物卡中的任一条路径<input id="stillSeed" placeholder="ui/characters/角色目录/stills/bobbleheads/角色.png"></label>
<label>完整立绘中的任一条路径<input id="panelSeed" placeholder="ui/characters/立绘目录/composites/large_panel/norm/norm.png"></label></div>
<button type="button" id="generatePaths">按两条路径重新生成草稿</button><p id="pathNotice" role="status"></p>
<div id="pathRows"></div><div class="path-dialog-footer"><span id="pathError" role="status"></span><button type="submit" id="savePaths" class="primary">保存路径</button></div></form>`;
document.body.append(pathDialog);
let pathDraft=null;
function pathLabel(b){return b.mood?moodNames[b.mood]+' · '+(b.panel==='small_panel'?'小立绘':'大立绘'):outputLabels[b.key]||b.key}
function renderPathRows(bindings){
  $('pathRows').replaceChildren();
  for(const binding of bindings){const row=block('label','path-row',$('pathRows')),check=document.createElement('input'),input=document.createElement('input');check.type='checkbox';check.checked=true;check.setAttribute('aria-label','输出 '+pathLabel(binding));input.value=binding.gamePath.replaceAll('\\','/');input.setAttribute('aria-label',pathLabel(binding)+' 输出路径');input.className='path-value';row.append(check,textNode('span',pathLabel(binding)),input)}
}
function openPathEditor(target=selectedGameTarget(),fresh=false){
  pathDraft={target:fresh?null:target,generated:false};$('pathTitle').textContent=fresh?'按两类路径添加角色':'编辑输出路径';$('pathName').value=fresh?'':target?.name||baseRole()?.name||'';
  const bindings=fresh?[]:target?.bindings||[];
  $('stillSeed').value=bindings.find(b=>!b.mood)?.gamePath.replaceAll('\\','/')||'';
  $('panelSeed').value=bindings.find(b=>b.mood==='norm')?.gamePath.replaceAll('\\','/')||'';
  $('pathError').textContent='';$('pathNotice').textContent=bindings.length?'已载入 '+bindings.length+' 条现有路径；可修改或取消不需要输出的项。':'填写两类路径后生成草稿，再检查并保存。';
  renderPathRows(bindings);pathDialog.showModal();
}
$('closePaths').onclick=()=>pathDialog.close();
$('openManual').onclick=()=>openPathEditor(null,true);
$('generatePaths').onclick=()=>{try{const recipe=PortraitRoutes.generate($('stillSeed').value,$('panelSeed').value);renderPathRows(recipe.bindings);pathDraft.generated=true;$('pathNotice').textContent='已生成 16 条常见路径（未检索资源包）。请核对分层、文件名和目录；不需要的项可以取消。';$('pathError').textContent=''}catch(e){$('pathError').textContent=e.message}};
$('pathForm').onsubmit=async e=>{
  e.preventDefault();$('savePaths').disabled=true;
  try{
    const paths=[...$('pathRows').children].filter(row=>row.querySelector('[type=checkbox]').checked).map(row=>PortraitRoutes.binding(row.querySelector('.path-value').value).gamePath);
    if(!paths.length)throw Error('请先生成路径，并至少保留一个输出项');
    await saveChain.catch(()=>{});
    const result=await api('./api/target-paths',{id:pathDraft.target?.id,name:$('pathName').value,paths,generated:pathDraft.generated});
    project=(await(await fetch('./api/project')).json()).project;selectedTarget=result.id;current=project.roles.find(r=>r.targetId===result.id)?.id||null;currentMood='norm';history=[];future=[];renderAll();pathDialog.close();if(result.added)$('sideTab-edit').click();msg('已保存 '+result.paths+' 条输出路径'+(result.added?'，请导入一般图':''));
  }catch(error){$('pathError').textContent=error.message}finally{$('savePaths').disabled=false}
};
$('downloadTargetPaths').onclick=()=>{
  const targets=(project.targets||[]).map(t=>({...t,sourcePaths:t.sourcePaths.map(gamePath=>({gamePath})),preview:null}));
  if(!targets.length){msg('请先添加角色路径');return}
  const url=URL.createObjectURL(new Blob([JSON.stringify({schema:'portrait-target-list-v1',targets},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='portrait-targets.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.portraitStudioReady=init();
window.portraitStudioReady.catch(e=>msg('启动失败：'+e.message));

;
/* Add future Workshop showcases here; the layout grows with this list. */
const creatorMods=[
  {id:'3839590690',name:'深庭纪事｜内廷经营与纳妾'},
  {id:'3839537489',name:'Yellow Turbans, Nanman & Girls'},
  {id:'3773807745',name:'Generic Water, Earth & Metal'},
  {id:'3773791038',name:'Fire & Wood Generic Female General Generator'},
  {id:'3765904651',name:'[ROTK Style] Female Portraits | Named Characters'}
];
// Public feedback address confirmed by the author.
const feedbackContact={email:'972641118@qq.com'};

function connectCommunityDialog(dialog,trigger,closeButton){
  document.body.append(dialog);
  trigger.onclick=()=>dialog.showModal();
  closeButton.onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
  });
}

(()=>{
  const dialog=document.createElement('dialog');dialog.id='creatorModsDialog';dialog.setAttribute('aria-labelledby','creatorModsTitle');
  dialog.innerHTML='<div class="dialog-title"><div><p class="community-eyebrow">M62E3 · STEAM WORKSHOP</p><h2 id="creatorModsTitle">我们的其他模组</h2></div><button type="button" aria-label="关闭模组展示">×</button></div><p class="community-intro">探索更多全面战争三国作品。点击名称可前往对应的创意工坊页面。</p><div class="creator-mod-list"></div><a class="creator-workshop" href="https://steamcommunity.com/profiles/76561198426816430/myworkshopfiles/" target="_blank" rel="noopener noreferrer">查看全部创意工坊作品 ↗</a>';
  const list=dialog.querySelector('.creator-mod-list');
  for(const mod of creatorMods){
    const link=document.createElement('a');link.href='https://steamcommunity.com/sharedfiles/filedetails/?id='+mod.id;link.target='_blank';link.rel='noopener noreferrer';
    const cover=document.createElement('img'),name=document.createElement('b'),arrow=document.createElement('span');
    cover.className='mod-cover';cover.src='assets/mods/'+mod.id+'.jpg';cover.alt=mod.name+' 模组封面';cover.width=64;cover.height=64;cover.decoding='async';
    name.textContent=mod.name;arrow.textContent='↗';arrow.setAttribute('aria-hidden','true');
    link.append(cover,name,arrow);list.append(link);
  }
  connectCommunityDialog(dialog,document.getElementById('openCreatorMods'),dialog.querySelector('button'));
})();

(()=>{
  const dialog=document.createElement('dialog');
  dialog.id='feedbackDialog';dialog.setAttribute('aria-labelledby','feedbackTitle');
  dialog.innerHTML=`<div class="dialog-title"><div><p class="community-eyebrow">全面战争三国立绘生成器</p><h2 id="feedbackTitle">问题反馈</h2></div><button type="button" aria-label="关闭问题反馈">×</button></div>
    <p class="community-intro">遇到问题或有改进建议，可以通过邮件告诉我们。</p>
    <section class="feedback-email-card" aria-labelledby="feedbackEmailTitle"><h3 id="feedbackEmailTitle">反馈邮箱</h3><p class="feedback-address"></p><div class="feedback-actions"><button type="button" id="copyFeedbackEmail">复制邮箱</button><a id="writeFeedbackEmail" class="button primary">写邮件</a></div><p class="feedback-hint">“写邮件”会打开你的邮箱应用；也可以复制地址，在常用邮箱中撰写并发送。</p></section>
    <section class="feedback-guide" aria-labelledby="feedbackGuideTitle"><h3 id="feedbackGuideTitle">怎样反馈更清楚</h3><ol><li>说明出问题的操作步骤，以及你希望得到的结果。</li><li>附上问题截图、报错文字和使用的浏览器。</li><li>若涉及裁切或导出，请注明角色、用途与导出格式。</li></ol><button type="button" id="copyFeedbackTemplate">复制反馈模板</button></section>
    <p class="feedback-status" role="status" aria-live="polite"></p>`;
  const email=feedbackContact.email.trim();
  const address=dialog.querySelector('.feedback-address');
  const copyEmail=dialog.querySelector('#copyFeedbackEmail');
  const writeEmail=dialog.querySelector('#writeFeedbackEmail');
  const template='问题描述：\n\n操作步骤：\n1. \n2. \n\n预期结果：\n实际结果：\n\n浏览器：\n角色 / 用途 / 导出格式：\n\n附件：请附上问题截图或报错信息。';
  address.textContent=email||'反馈邮箱待补充';
  copyEmail.disabled=!email;writeEmail.hidden=!email;
  if(email)writeEmail.href='mailto:'+email+'?subject='+encodeURIComponent('全面战争三国立绘生成器 · 问题反馈')+'&body='+encodeURIComponent(template);
  const status=dialog.querySelector('.feedback-status');
  async function copyText(value,message){
    try{await navigator.clipboard.writeText(value);status.textContent=message;}
    catch{status.textContent='未能自动复制，请选中文本后手动复制。';}
  }
  copyEmail.onclick=()=>copyText(email,'邮箱已复制，可以粘贴到收件人地址。');
  dialog.querySelector('#copyFeedbackTemplate').onclick=()=>copyText(template,'反馈模板已复制，请粘贴到邮件正文并补充详情。');
  dialog.addEventListener('close',()=>{status.textContent=''});
  connectCommunityDialog(dialog,document.getElementById('openFeedback'),dialog.querySelector('[aria-label="关闭问题反馈"]'));
})();

;
/* Source pixels stay immutable; edits are a saved color key plus ordered brush strokes. */
(()=>{
  const pane=$('sidePanel-background'),canvas=$('canvas');
  pane.innerHTML=`<h3 class="section-title">简单背景剔除</h3>
    <p class="note">适合纯色、近似纯色背景。先自动识别，再用笔刷修补；原图始终保留。</p>
    <button id="bgDetect" class="primary wide" type="button">自动识别并去背景</button>
    <label class="bg-toggle"><input id="bgEnabled" type="checkbox"> 启用去背景效果</label>
    <div class="bg-settings"><label>背景颜色 <input id="bgColor" type="color" aria-label="背景颜色" value="#ffffff"></label>
    <button id="bgPick" type="button" aria-pressed="false">从画布取色</button>
    <label>颜色容差 <output id="bgToleranceValue">18</output><input id="bgTolerance" aria-label="颜色容差" type="range" min="0" max="100" value="18"></label>
    <label>边缘柔化 <output id="bgFeatherValue">1 px</output><input id="bgFeather" aria-label="边缘柔化" type="range" min="0" max="12" step=".5" value="1"></label>
    <label class="bg-toggle"><input id="bgEdgeOnly" type="checkbox" checked> 只剔除与画面边缘相连的同色区域</label></div>
    <section class="bg-brush"><h3 class="section-title">笔刷修补</h3>
    <div class="bg-brush-modes"><button id="bgErase" type="button" aria-pressed="true">擦除背景</button><button id="bgRestore" type="button" aria-pressed="false">恢复原图</button></div>
    <label>笔刷大小 <output id="bgSizeValue">60 px</output><input id="bgSize" aria-label="去背景笔刷大小" type="range" min="2" max="600" value="60"></label>
    <label>笔刷硬度 <output id="bgHardnessValue">90%</output><input id="bgHardness" aria-label="去背景笔刷硬度" type="range" min="0" max="100" value="90"></label>
    <label id="bgScopeLabel">笔刷应用到 <select id="bgScope" aria-label="笔刷应用范围"><option value="frame">当前帧</option><option value="all">全部帧（固定区域）</option></select></label>
    <p id="bgFrameInfo" class="note"></p><button id="bgClearBrush" type="button">清除笔刷修补</button>
    <p class="note">左键涂抹，每一笔都可撤销；中键或空格＋左键拖动画布，滚轮缩放。</p></section>
    <div class="bg-bottom"><button id="bgCompare" type="button" aria-pressed="false">对比原图</button><button id="bgReset" type="button">重置去背景</button><button id="bgDownload" type="button">下载去背景 PNG</button></div>
    <p id="bgStatus" class="bg-status" role="status"></p>
    <p class="note">自动剔除会逐帧处理 GIF / 视频。人物移动时建议逐帧修补；导出的图片、ZIP 和 Pack 会使用去背景结果。</p>`;
  let mode='erase',stroke=null,cursor=null,busy=false,compare=false,rawImage=new Image(),rawSource='';
  const scratch=document.createElement('canvas');
  const active=()=>!pane.hidden;
  const frame=()=>role()?.animation?.state==='ready'?+$('motionFrame').value:0;
  const defaults=()=>({enabled:true,auto:false,color:[255,255,255],tolerance:18,feather:1,edgeOnly:true,strokes:[]});
  const configuration=r=>clone(r?.background||defaults());
  const token=r=>r?r.id+'|'+artworkRevision(r)+'|'+frame():'';
  const say=text=>{$('bgStatus').textContent=text};
  const toHex=c=>'#'+c.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
  const fromHex=s=>[1,3,5].map(n=>parseInt(s.slice(n,n+2),16));
  function ensureRaw(){
    const r=role();if(!r)return;
    const src=r.animation?.state==='ready'?'./api/frame?id='+r.id+'&frame='+frame()+'&v='+encodeURIComponent(artworkRevision(r)):'./images/'+r.id+'.png?v='+encodeURIComponent(artworkRevision(r));
    if(src===rawSource)return;
    rawSource=src;rawImage=new Image();const next=rawImage;
    next.onload=()=>{if(rawImage===next&&active())draw()};next.onerror=()=>say('原图读取失败，请重新选择角色或帧');next.src=src;
  }
  const rawReady=()=>rawImage.complete&&rawImage.naturalWidth===role()?.width&&rawImage.naturalHeight===role()?.height;
  function setMode(value){mode=value;compare=false;render();draw()}
  function render(){
    const r=role(),cfg=configuration(r),animated=r?.animation?.state==='ready';
    for(const el of pane.querySelectorAll('button,input,select'))el.disabled=!r||busy;
    $('bgEnabled').checked=!!r?.background?.enabled;
    $('bgColor').value=toHex(cfg.color);$('bgTolerance').value=cfg.tolerance;$('bgFeather').value=cfg.feather;$('bgEdgeOnly').checked=cfg.edgeOnly;
    $('bgToleranceValue').textContent=cfg.tolerance;$('bgFeatherValue').textContent=cfg.feather+' px';
    $('bgScopeLabel').hidden=!animated;
    $('bgErase').setAttribute('aria-pressed',String(mode==='erase'));$('bgRestore').setAttribute('aria-pressed',String(mode==='restore'));$('bgPick').setAttribute('aria-pressed',String(mode==='pick'));
    $('bgCompare').setAttribute('aria-pressed',String(compare));$('bgCompare').textContent=compare?'返回去背景效果':'对比原图';
    $('bgDownload').textContent=animated?'下载当前帧透明 PNG':'下载去背景 PNG';
    const local=(cfg.strokes||[]).filter(s=>s.frame==null||s.frame===frame()).length;
    $('bgFrameInfo').textContent=r?(animated?'当前第 '+(frame()+1)+' / '+r.animation.frames+' 帧 · ':'')+'此画面应用 '+local+' 笔修补。':'';
    $('bgClearBrush').textContent=animated&&$('bgScope').value==='frame'?'清除本帧笔刷':'清除全部笔刷';
    canvas.classList.toggle('background-editing',active());
    if(active())ensureRaw();
  }
  async function commit(mutator,message){
    const r=role();if(!r||busy)return false;
    const cfg=configuration(r);mutator(cfg);snapshot();r.background=cfg;compare=false;busy=true;
    renderAll();say('正在更新去背景效果…');
    try{const ok=await persist();say(ok?message:'保存失败，请重试保存工程');return ok}
    finally{busy=false;render()}
  }
  $('bgDetect').onclick=async()=>{
    const r=role();if(!r||busy)return;stopMotion();const expected=token(r);busy=true;render();say('正在分析画面边缘颜色…');
    try{
      const response=await fetch('./api/background-detect?id='+r.id+'&frame='+frame()),result=await response.json();
      if(!response.ok)throw Error(result.error);if(token(role())!==expected)return;
      busy=false;
      if(result.transparentBorder){say('画面边缘已经透明，可以直接用笔刷继续修补。');return}
      await commit(cfg=>{cfg.enabled=true;cfg.auto=true;cfg.color=result.color},'已自动剔除背景。'+(result.confidence<.5?'边缘颜色较杂，可调节容差或用笔刷修补。':'可用擦除 / 恢复笔刷微调。'));
    }catch(error){say('识别失败：'+error.message)}finally{busy=false;render()}
  };
  $('bgEnabled').onchange=()=>commit(cfg=>cfg.enabled=$('bgEnabled').checked,'已更新去背景开关');
  $('bgColor').onchange=()=>commit(cfg=>{cfg.color=fromHex($('bgColor').value);cfg.auto=true;cfg.enabled=true},'已使用指定背景色');
  for(const [id,key,out,suffix] of [['bgTolerance','tolerance','bgToleranceValue',''],['bgFeather','feather','bgFeatherValue',' px']]){
    $(id).oninput=()=>$(out).textContent=$(id).value+suffix;
    $(id).onchange=()=>commit(cfg=>{cfg[key]=+$(id).value;cfg.auto=true;cfg.enabled=true},'已更新自动剔除参数');
  }
  $('bgEdgeOnly').onchange=()=>commit(cfg=>{cfg.edgeOnly=$('bgEdgeOnly').checked;cfg.auto=true;cfg.enabled=true},'已更新背景识别范围');
  $('bgErase').onclick=()=>setMode('erase');$('bgRestore').onclick=()=>setMode('restore');$('bgPick').onclick=()=>{setMode('pick');say('点击画布上的背景颜色，自动剔除相近颜色。')};
  $('bgSize').oninput=()=>{$('bgSizeValue').textContent=$('bgSize').value+' px';draw()};
  $('bgHardness').oninput=()=>$('bgHardnessValue').textContent=$('bgHardness').value+'%';
  $('bgScope').onchange=render;
  $('bgClearBrush').onclick=()=>commit(cfg=>{cfg.strokes=role()?.animation?.state==='ready'&&$('bgScope').value==='frame'?(cfg.strokes||[]).filter(s=>s.frame!==frame()):[]},'已清除指定笔刷，可撤销');
  $('bgReset').onclick=()=>commit(cfg=>{Object.assign(cfg,defaults());cfg.enabled=false},'已还原原图，所有去背景设置可通过撤销恢复');
  $('bgCompare').onclick=()=>{compare=!compare;render();draw()};
  $('bgDownload').onclick=async()=>{
    const r=role();if(!r||busy)return;
    try{const response=await fetch('./api/artwork',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,frame:frame(),background:r.background||{enabled:false}})});if(!response.ok)throw Error((await response.json()).error);
      const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');link.href=url;link.download=r.name+'_去背景'+(r.animation?.state==='ready'?'_'+String(frame()+1).padStart(3,'0'):'')+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(error){say('下载失败：'+error.message)}
  };
  function paintPath(ctx,s){
    ctx.lineWidth=s.radius*2*scale;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=ctx.fillStyle='#fff';
    ctx.filter='blur('+(s.radius*(1-s.hardness/100)*.5*scale)+'px)';
    ctx.beginPath();s.points.forEach((p,i)=>i?ctx.lineTo(p[0]*scale,p[1]*scale):ctx.moveTo(p[0]*scale,p[1]*scale));ctx.stroke();
    if(s.points.length===1){ctx.beginPath();ctx.arc(s.points[0][0]*scale,s.points[0][1]*scale,s.radius*scale,0,Math.PI*2);ctx.fill()}
    ctx.filter='none';
  }
  function drawBackground(ctx,r){
    if(compare&&rawReady()){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(rawImage,0,0,canvas.width,canvas.height)}
    if(stroke&&stroke.token===token(r)){
      ctx.save();
      if(stroke.mode==='erase'){ctx.globalCompositeOperation='destination-out';paintPath(ctx,stroke)}
      else if(rawReady()){
        scratch.width=canvas.width;scratch.height=canvas.height;const layer=scratch.getContext('2d');paintPath(layer,stroke);layer.globalCompositeOperation='source-in';layer.drawImage(rawImage,0,0,scratch.width,scratch.height);ctx.drawImage(scratch,0,0);
      }
      ctx.restore();
    }
    if(cursor&&!compare){ctx.save();ctx.beginPath();ctx.arc(cursor[0]*scale,cursor[1]*scale,mode==='pick'?6:+$('bgSize').value*.5*scale,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle=mode==='restore'?'#267a58':'#b64e4e';ctx.lineWidth=1;ctx.stroke();ctx.restore()}
  }
  const consume=e=>{e.preventDefault();e.stopImmediatePropagation()};
  canvas.addEventListener('pointerdown',e=>{
    if(!active()||e.button!==0)return;consume(e);
    if(!role()||busy||!imageReady()||!rawReady()){say('画面正在加载，请稍后涂抹。');return}
    stopMotion();compare=false;const p=pointer(e),r=role();
    if(mode==='pick'){
      const sample=document.createElement('canvas');sample.width=sample.height=1;const ctx=sample.getContext('2d');ctx.drawImage(rawImage,Math.max(0,Math.min(r.width-1,p[0])),Math.max(0,Math.min(r.height-1,p[1])),1,1,0,0,1,1);const color=[...ctx.getImageData(0,0,1,1).data].slice(0,3);
      commit(cfg=>{cfg.color=color;cfg.auto=true;cfg.enabled=true},'已按取样颜色剔除背景');setMode('erase');return;
    }
    if((r.background?.strokes?.length||0)>=1000){say('笔刷已达 1000 笔，请先清除不需要的笔刷');return}
    stroke={mode,radius:+$('bgSize').value/2,hardness:+$('bgHardness').value,frame:r.animation?.state==='ready'&&$('bgScope').value==='frame'?frame():null,points:[p],token:token(r),pointerId:e.pointerId};
    canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});cursor=p;draw();
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(!active())return;consume(e);cursor=pointer(e);
    if(stroke&&stroke.pointerId===e.pointerId){const p=[Math.max(0,Math.min(role().width,cursor[0])),Math.max(0,Math.min(role().height,cursor[1]))],last=stroke.points.at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])>Math.max(1,stroke.radius*.1)&&stroke.points.length<10000)stroke.points.push(p)}
    draw();
  },true);
  canvas.addEventListener('pointerup',e=>{
    if(!active())return;consume(e);if(!stroke)return;
    const saved=stroke;stroke=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    if(saved.token!==token(role())){draw();return}
    const {token:_,pointerId:__,...s}=saved;
    commit(cfg=>{cfg.enabled=true;cfg.strokes=cfg.strokes||[];cfg.strokes.push(s)},s.mode==='erase'?'已擦除，可撤销此笔':'已恢复原图区域，可撤销此笔');
  },true);
  const cancel=()=>{stroke=null;cursor=null;draw()};
  pane.addEventListener('pointerdown',()=>stopMotion());
  canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('pointerleave',()=>{if(!stroke){cursor=null;draw()}});
  document.addEventListener('keydown',e=>{if(active()&&e.key==='Escape'){cancel();setMode('erase')}});
  const oldUpdate=updateChrome;updateChrome=function(){oldUpdate();render()};
  const oldMotion=updateMotion;updateMotion=function(){oldMotion();render()};
  const oldLoad=loadImage;loadImage=function(){oldLoad();if(active())ensureRaw()};
  window.PortraitBackground={active,painting:()=>!!stroke,draw:drawBackground,onTab:key=>{stroke=null;cursor=null;compare=false;if(key==='background'){$('tool').value='marks';render();say('先自动去背景，或直接使用笔刷。')}else canvas.classList.remove('background-editing')}};
})();

;
/* First-visit workflow and explicit project checkpoints; autosave remains active. */
(()=>{
  const seenKey='portrait-studio-guide-v1',nameKey='portrait-studio-project-name';
  let ready=false,checkpoint='',busy=false,guardAttached=false,returnTimer=0,saveAsFromExit=false;
  const serial=()=>JSON.stringify(project);
  const editingBusy=()=>saving||busy||document.body.getAttribute('aria-busy')==='true';
  const changed=()=>ready&&serial()!==checkpoint;
  const shouldWarn=()=>ready&&(editingBusy()||changed());
  const safeName=value=>(value||'三国立绘工程').trim().replace(/\.json$/i,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)||'三国立绘工程';
  let fileName='三国立绘工程';try{fileName=safeName(localStorage.getItem(nameKey))}catch{}
  function makeDialog(id,html){const d=document.createElement('dialog');d.id=id;d.className='studio-dialog';d.innerHTML=html;document.body.append(d);return d}
  function jump(menu){$('sideTab-'+menu).click();$('sideTab-'+menu).focus()}
  const guide=makeDialog('workflowGuide',`
    <header class="guide-heading"><div><p class="guide-kicker">从角色路径到游戏立绘</p><h2 id="guideTitle">先选入口，再按流程制作</h2></div><button id="closeGuide" type="button" aria-label="关闭制作导览">×</button></header>
    <p class="guide-intro">先确定替换谁，再导入素材。可以先用吴夫人（图片）和刘夫人（视频）体验；点击下面每一步查看说明，再跳转到对应工具。</p>
    <section class="guide-entry" aria-label="选择角色路径来源">
      <button id="guideTSV" class="guide-entry-card" type="button"><span class="guide-step-no">01 A</span><strong>导入 TSV 清单 <span aria-hidden="true">↗</span></strong><span>已有游戏标记导出的清单</span><small>读取角色名称和路径；重复导入不会重复添加。</small></button>
      <span class="guide-or">或</span>
      <button id="guideManual" class="guide-entry-card" type="button"><span class="guide-step-no">01 B</span><strong>手动填写路径 <span aria-hidden="true">↗</span></strong><span>已知要替换的游戏图片路径</span><small>填写角色名称、头像路径、完整立绘路径，生成后可逐项修改。</small></button>
    </section>
    <div class="guide-merge" aria-hidden="true"><span></span><b>生成角色列表</b><span></span></div>
    <ol class="guide-flow" aria-label="制作步骤">
      <li><button type="button" data-guide-step="edit" aria-pressed="true"><span class="guide-step-no">02</span><strong>导入原画</strong><span>选中左侧角色<br>导入图片 / GIF / 视频</span></button></li>
      <li><button type="button" data-guide-step="video" aria-pressed="false"><span class="guide-step-no">03 · 视频</span><strong>选择输出片段</strong><span>完整视频保留<br>拖选最多 120 帧</span></button></li>
      <li><button type="button" data-guide-step="background" aria-pressed="false"><span class="guide-step-no">04 · 可选</span><strong>去除背景</strong><span>自动识别简单背景<br>擦除 / 恢复笔刷修补</span></button></li>
      <li><button type="button" data-guide-step="marks" aria-pressed="false"><span class="guide-step-no">05</span><strong>标定与预览</strong><span>定位四条标定线<br>一次生成全部用途</span></button></li>
      <li><button type="button" data-guide-step="export" aria-pressed="false"><span class="guide-step-no">06</span><strong>按路径导出</strong><span>点击整行选择角色<br>导出 ZIP 或 Pack</span></button></li>
    </ol>
    <section class="guide-detail" aria-live="polite"><div><h3 id="guideDetailTitle"></h3><p id="guideDetailText"></p></div><button id="guideJump" type="button">打开制作工具</button></section>
    <nav class="guide-shortcuts" aria-label="其他常用工具"><button type="button" data-guide-menu="reference">参考与红色适配范围</button><button type="button" data-guide-menu="paths">核对输出路径</button><button type="button" data-guide-menu="project">保存与恢复工程</button></nav>
    <p class="guide-material-notice">示例图片与视频：自制参考素材，请勿传播商用。仅供体验制作流程，发布自己的模组请换成有权使用的素材。</p>
    <footer class="guide-footer"><label><input id="guideRemember" type="checkbox"> 下次不再自动打开</label><span>随时从右侧“导览”重新查看</span><button id="guideStart" class="primary" type="button">进入工作台</button></footer>`);
  guide.setAttribute('aria-labelledby','guideTitle');
  const details={
    edit:['一张一般图，就能制作全部用途','先点左侧角色，再用“导入图片 / GIF / 视频”替换其素材。完整立绘的生气、满意默认沿用一般图，可分别替换；头像等其他用途最终只输出一种表情。示例角色可删除，重复导入同一份路径清单不会重复添加。','打开制作工具'],
    video:['完整导入，再拖选需要的 120 帧','在“视频”模块拖动时间轴选区，或输入起始秒数，再点“应用所选片段”。按 24 帧/秒生成最多 120 帧（5 秒），之后可随时重选，保留路径与标定。静态输出遇到黑场，可在制作菜单选一帧并设为静态图。','打开视频选段'],
    background:['先自动去底，再局部修补','适合纯色或近似纯色背景。浅色衣料可降低容差；“擦除背景”去掉多余区域，“恢复原图”找回误删部分，每笔可撤销。视频笔刷可选当前帧或全部帧；全帧笔刷是固定区域，不会自动跟随人物。','打开去背景'],
    marks:['先放好四条线，再标定全部用途','红色眼线确定纵向基准，金色下巴线确定头部比例，蓝色头部中心线控制左右，青色鞋底线确定全身高度。先点画布底部“标定全部用途”，再逐项微调；“标定当前用途”只确认这一项。再次标定全部会覆盖手调裁切，可以撤销。','打开标定工具'],
    export:['先核对路径，再选角色和格式','到“路径”核对游戏目录；按两条路径生成的是可修改草稿。导出工作台可点击角色整行勾选，默认静态 ZIP，已排好游戏目录；可切换静态 Pack 或动画 Pack。动画 Pack 需要游戏安装 Vulcan’s Gift 框架，格式并非直接把 .gif 放进包。','打开导出工具']
  };
  let guideStep='edit';
  function showStep(key){guideStep=key;const [title,text,label]=details[key];$('guideDetailTitle').textContent=title;$('guideDetailText').textContent=text;$('guideJump').textContent=label;guide.querySelectorAll('[data-guide-step]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.guideStep===key)))}
  function hideGuide(){try{if($('guideRemember').checked)localStorage.setItem(seenKey,'seen');else localStorage.removeItem(seenKey)}catch{}guide.close()}
  function openGuide(){if(!ready)return;stopMotion();try{$('guideRemember').checked=localStorage.getItem(seenKey)==='seen'}catch{$('guideRemember').checked=false}if(!guide.open)guide.showModal()}
  $('closeGuide').onclick=$('guideStart').onclick=hideGuide;
  guide.addEventListener('cancel',e=>{e.preventDefault();hideGuide()});
  $('guideTSV').onclick=()=>{hideGuide();$('targetList').click()};
  $('guideManual').onclick=()=>{hideGuide();$('openManual').click()};
  $('guideJump').onclick=()=>{hideGuide();jump(guideStep)};
  guide.querySelectorAll('[data-guide-menu]').forEach(button=>button.onclick=()=>{hideGuide();jump(button.dataset.guideMenu)});
  guide.querySelectorAll('[data-guide-step]').forEach(button=>button.onclick=()=>showStep(button.dataset.guideStep));showStep('edit');
  $('sidePanel-guide').innerHTML=`<h3 class="section-title">制作流程导览</h3><p class="note">先用两位示例体验，或导入 TSV / 手动填写路径建立自己的角色。</p><button id="openGuide" class="primary wide" type="button">查看可点击的流程图</button><ol class="guide-sidebar-list"><li>建立角色路径列表</li><li>选中角色，导入一般图或视频</li><li>视频在“视频”模块拖选片段</li><li>需要时去背景、笔刷修补</li><li>定位四条线，标定全部用途</li><li>核对路径，选择角色并导出</li></ol><p class="note">中键或空格＋左键平移，滚轮缩放视图。参考人物、透明度和底色可在浮窗快速切换；红色适配范围可开关。参考、辅助线和视图缩放不进入成图。</p><p class="note">撤销、重做位于画布底部的标定浮窗。去背景和导出时隐藏浮窗，切回制作即可继续标定。</p><p class="guide-material-notice">自制参考素材，请勿传播商用。</p><button id="guideProject" class="wide" type="button">工程保存与退出提醒</button>`;
  $('openGuide').onclick=openGuide;$('guideProject').onclick=()=>jump('project');

  const projectPane=$('sidePanel-project');
  projectPane.querySelector('.note').textContent='编辑会自动保存到本机。“另存为工程”下载角色、路径、标定及去背景设置的 JSON 记录；不包含原始图片和视频，请保留本机素材库。';
  $('download').textContent='另存为工程…';
  const status=textNode('p','','project-checkpoint-status');status.id='projectCheckpointStatus';status.setAttribute('role','status');projectPane.prepend(status);
  const finish=textNode('button','结束本次编辑','wide');finish.id='finishEditing';projectPane.append(finish,textNode('p','直接关闭或刷新时，未手动确认保存的修改会触发浏览器离开提醒。选择留下后，可在保存面板继续操作。','note'));
  const exit=makeDialog('exitProjectDialog',`<div class="dialog-title"><h2 id="exitTitle">结束前保存工程</h2><button id="exitCancelX" type="button" aria-label="继续编辑">×</button></div><p id="exitProjectMessage"></p><p class="note">保存工程：更新本机工作进度。另存为：再下载一份工程记录；原图与视频仍需保留。</p><div class="save-dialog-actions"><button id="exitSave" class="primary" type="button">保存工程</button><button id="exitSaveAs" type="button">另存为工程…</button><button id="exitCancel" type="button">继续编辑</button></div><p id="exitSaveStatus" role="status"></p>`);
  exit.setAttribute('aria-labelledby','exitTitle');
  const saveAs=makeDialog('saveAsProjectDialog',`<form id="saveAsProjectForm"><div class="dialog-title"><h2 id="saveAsTitle">另存为工程</h2><button id="saveAsCancelX" type="button" aria-label="取消另存为">×</button></div><label class="project-name-label">工程文件名<input id="projectFileName" required maxlength="100" autocomplete="off"></label><p class="note">保存为 .json 工程记录，可用“导入工程记录”恢复。此文件不含图片与视频，请同时保留本机素材；同名下载由浏览器处理，不覆盖原工程记录。</p><div class="save-dialog-actions"><button id="saveAsSubmit" class="primary" type="submit">保存并下载</button><button id="saveAsCancel" type="button">取消</button></div><p id="saveAsStatus" role="status"></p></form>`);
  saveAs.setAttribute('aria-labelledby','saveAsTitle');
  function refreshGuard(){
    if(!ready)return;
    const warn=shouldWarn();
    if(warn!==guardAttached){window[warn?'addEventListener':'removeEventListener']('beforeunload',beforeLeave);guardAttached=warn}
    status.textContent=editingBusy()?'正在保存或处理素材，请稍候…':changed()?'本次有修改，结束前可保存或另存为工程。':'工程已确认保存，可以关闭页面。';
  }
  function beforeLeave(event){
    if(!shouldWarn())return;
    event.preventDefault();event.returnValue=true;
    // The browser owns its close dialog. If the user stays, offer our save choices.
    clearTimeout(returnTimer);returnTimer=setTimeout(()=>{if(shouldWarn()&&!saveAs.open)openExit()},0);
  }
  function openExit(){
    if(!ready)return;stopMotion();
    if(document.querySelector('dialog[open]')&&!exit.open)return;
    $('exitProjectMessage').textContent=editingBusy()?'当前还有保存或素材处理任务，请完成后再结束。':changed()?'本次编辑有修改。可以保存到本机，或另存一份工程记录。':'当前工程已保存，也可以另存一份记录。';
    $('exitSaveStatus').textContent='';if(!exit.open)exit.showModal();
  }
  finish.onclick=openExit;
  $('exitCancel').onclick=$('exitCancelX').onclick=()=>exit.close();
  function openSaveAs(fromExit=false){if(!ready||busy)return;saveAsFromExit=fromExit;if(exit.open)exit.close();$('projectFileName').value=fileName;$('saveAsStatus').textContent='';saveAs.showModal();$('projectFileName').focus();$('projectFileName').select()}
  function cancelSaveAs(){if(busy)return;saveAs.close();if(saveAsFromExit)openExit()}
  $('saveAsCancel').onclick=$('saveAsCancelX').onclick=cancelSaveAs;
  saveAs.addEventListener('cancel',e=>{e.preventDefault();cancelSaveAs()});exit.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  $('download').onclick=()=>openSaveAs();$('exitSaveAs').onclick=()=>openSaveAs(true);
  function lockSave(value){busy=value;document.querySelector('main').inert=value;for(const id of ['save','download','exitSave','exitSaveAs','exitCancel','exitCancelX','saveAsSubmit','saveAsCancel','saveAsCancelX','projectFileName'])$(id).disabled=value;refreshGuard()}
  async function saveCheckpoint(asFile=false){
    if(!ready||busy)return false;
    if(document.body.getAttribute('aria-busy')==='true'){msg('请等待素材处理完成后再保存');$('exitSaveStatus').textContent='请等待素材处理完成后再保存';return false}
    const targetStatus=asFile?$('saveAsStatus'):$('exitSaveStatus');
    lockSave(true);targetStatus.textContent='正在保存工程…';
    try{
      if(!await persist()){
        const reason=$('status').textContent.replace(/^保存失败[：:]\s*/,'');
        throw Error(/fetch|network|load failed/i.test(reason)?'无法连接本机服务，请保持页面打开并重试。':reason||'保存未完成，请重试');
      }
      const saved=serial();
      if(asFile){
        const name=safeName($('projectFileName').value),url=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));
        const link=document.createElement('a');link.href=url;link.download=name+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
        fileName=name;try{localStorage.setItem(nameKey,name)}catch{}
      }
      checkpoint=saved;clearTimeout(returnTimer);saveAs.close();exit.close();
      msg(asFile?'已保存到本机并生成工程文件，请确认浏览器下载完成。':'工程已保存到本机，可以关闭页面。');return true;
    }catch(error){targetStatus.textContent='保存失败：'+error.message;msg(targetStatus.textContent);return false}
    finally{lockSave(false)}
  }
  $('save').onclick=$('exitSave').onclick=()=>saveCheckpoint();
  $('saveAsProjectForm').onsubmit=e=>{e.preventDefault();saveCheckpoint(true)};
  const persistBeforeGuide=persist;
  persist=async function(){const pending=persistBeforeGuide();refreshGuard();try{return await pending}finally{refreshGuard()}};
  const renderBeforeGuide=renderAll;
  renderAll=function(){renderBeforeGuide();refreshGuard()};
  for(const event of ['input','change','pointerup','keyup'])document.addEventListener(event,()=>queueMicrotask(refreshGuard));
  new MutationObserver(refreshGuard).observe(document.body,{attributes:true,attributeFilter:['aria-busy']});
  const loadBeforeGuide=$('load').onchange;
  $('load').onchange=async e=>{
    const name=e.target.files?.[0]?.name;if(!name)return false;
    lockImport(true);
    try{await saveChain.catch(()=>{});const ok=await loadBeforeGuide(e);if(ok){checkpoint=serial();fileName=safeName(name)}return ok}
    finally{lockImport(false);refreshGuard()}
  };
  window.portraitStudioReady.then(()=>{ready=true;checkpoint=serial();refreshGuard();let seen=false;try{seen=localStorage.getItem(seenKey)==='seen'}catch{}if(!seen)openGuide()}).catch(()=>{});
})();

;
/* Export is a workspace, while the original crop editor keeps its own state. */
(() => {
  const pane=$('sidePanel-export'), workspace=document.querySelector('.workspace');
  const legacy=document.createElement('div');legacy.hidden=true;
  while(pane.firstChild)legacy.append(pane.firstChild);
  pane.append(legacy);
  const desk=document.createElement('section');desk.id='exportWorkbench';desk.hidden=true;
  desk.setAttribute('aria-label','导出工作台');
  desk.innerHTML=`<div class="export-overview">
    <div><span>准备导出</span><strong id="exportSelectionMetric">0 <small>位角色</small></strong></div>
    <div><span>标定已完成</span><strong id="exportReadyMetric">0 <small>位角色</small></strong></div>
    <div><span>包含动画</span><strong id="exportMotionMetric">0 <small>位角色</small></strong></div>
    <button type="button" id="exportBack">返回制作 ↗</button></div>
    <div class="export-desk-grid">
      <section class="export-queue-card"><div class="export-section-head"><h3>待导出角色</h3><span id="exportQueueCount"></span></div>
        <div class="export-selection-tools" id="exportSelectionTools"><button type="button" id="exportReadySelect">只选已完成</button></div>
        <div id="exportQueue" class="export-queue"></div><p class="export-card-note">点击整行勾选或取消，与左侧同步。未导入图片的角色不会加入导出。</p></section>
      <section class="export-results-card"><div class="export-section-head"><h3>导出成果</h3><span id="exportResultSummary">生成后在这里下载</span></div>
        <div id="exportEmpty" class="export-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/></svg><h4>准备好后，一次导出</h4><p>勾选角色 → 选择格式 → 生成并下载</p><span>默认静态 ZIP，图片会按游戏路径排列。</span></div>
        <div id="exportCompleted" hidden><div id="exportDownloads" class="export-downloads"></div>
          <div class="export-result-toolbar"><div role="group" aria-label="查看导出成果"><button type="button" id="exportShowPreview" aria-pressed="true">成图预览</button><button type="button" id="exportShowPaths" aria-pressed="false">输出路径</button></div><select id="exportResultRole" aria-label="查看哪位角色的导出成果"></select></div>
          <div id="exportGallery" class="export-gallery"></div><div id="exportPaths" class="export-path-list" hidden></div>
          <div id="exportDocuments" class="export-documents"></div><div id="exportFolder" hidden></div>
        </div></section></div>
    <section class="export-progress-card" aria-label="导出进度"><div><strong id="exportProgressTitle">等待导出</strong><span id="exportProgressPercent"></span></div><progress id="exportProgress" max="100" value="0" aria-label="导出进度"></progress><p id="exportProgressText" role="status">选好角色与格式后，点击右侧“开始导出”。</p></section>`;
  workspace.append(desk);
  const title=textNode('h2','导出工作台');title.id='exportWorkspaceTitle';title.hidden=true;$('roleTitle').after(title);
  const settings=document.createElement('div');settings.className='export-settings';
  settings.innerHTML=`<div class="export-settings-heading"><span>OUTPUT</span><h3>导出设置</h3><p>按清单路径输出，保持游戏目录结构。</p></div>
    <fieldset class="export-format-fieldset"><legend>01 选择格式</legend><div id="exportFormatCards" class="export-format-cards"></div></fieldset>
    <section id="exportPackSettings" class="export-option-section" hidden><h4>02 文件设置</h4><label for="packName">Pack 文件名</label><div id="exportPackNameSlot"></div><p>使用英文、数字、下划线或横线。</p></section>
    <section id="exportAnimationSettings" class="export-option-section" hidden><h4>动画选项</h4><div id="exportCardsSlot"></div><p>按 24 帧/秒输出 PNG 序列。游戏播放需安装 Vulcan’s Gift 框架。</p></section>
    <section class="export-option-section export-format-help"><h4>本次输出</h4><p id="exportFormatDescription"></p><p>完整立绘保留一般、生气、满意的路径；未替换的表情沿用一般图。</p></section>
    <section id="exportPreflight" class="export-preflight" aria-live="polite"></section>
    <div class="export-submit-area" id="exportSubmitArea"><p id="exportSubmitNote"></p></div>`;
  pane.append(settings);
  $('exportSelectionTools').append($('selectAllCandidates'),$('selectNoCandidates'));
  $('selectAllCandidates').textContent='全选';$('selectNoCandidates').textContent='清空';
  $('exportPackNameSlot').append($('packName'));
  const cardsLabel=document.createElement('label');cardsLabel.append($('includeCards'),document.createTextNode('人物卡也逐帧播放'));$('exportCardsSlot').append(cardsLabel);
  $('exportSubmitArea').prepend($('exportSelected'),$('cancelExport'));
  $('listExportMode').value='zip';
  const formats=[
    {id:'zip',name:'静态 ZIP',badge:'默认',symbol:'ZIP',description:'按游戏目录打包，便于检查与自行制作 Pack。'},
    {id:'pack',name:'静态 Pack',symbol:'PACK',description:'将所选角色的静态立绘直接打包为游戏模组。'},
    {id:'motion-pack',name:'动画 Pack',symbol:'PLAY',description:'导出 GIF / 视频的连续帧，并附静态后备图。'},
    {id:'png',name:'图片目录',symbol:'PNG',description:'生成裁切文件夹，可逐张查看与下载。'}
  ];
  let active=false, latest=null, resultView='preview', resultRoleId='', jobState='idle';
  let runOptions=null;
  const selected=()=>project?.roles.filter(r=>[...$('checks').querySelectorAll('input:checked')].some(i=>i.value===r.id))||[];
  const mode=()=>$('listExportMode').value;
  const targetOf=r=>project?.targets?.find(t=>t.id===r.targetId);
  const issueFor=(r,format)=>{
    if(preparation(r)!=='可以导出')return '需要确认标定';
    if(format==='motion-pack'&&r.animation?.state!=='ready')return '尚未导入 GIF 或视频';
    if(['pack','motion-pack'].includes(format)&&!targetOf(r)&&(!r.route?.prefix||!r.route?.card))return '需要填写游戏路径';
    return '';
  };
  const button=(label,handler,cls)=>{const b=textNode('button',label,cls);b.type='button';b.onclick=handler;return b};
  const download=(label,url,name,cls)=>{const a=textNode('a',label,cls);a.href=url;a.download=name||'';return a};
  for(const f of formats){
    if(![...$('listExportMode').options].some(option=>option.value===f.id)){const option=textNode('option',f.name);option.value=f.id;$('listExportMode').append(option)}
    const label=document.createElement('label');label.className='export-format-card';
    const radio=document.createElement('input');radio.type='radio';radio.name='export-format';radio.value=f.id;radio.checked=f.id==='zip';
    radio.setAttribute('aria-label',f.name);radio.onchange=()=>{if(radio.checked){$('listExportMode').value=f.id;refresh()}};
    const text=document.createElement('span');text.append(textNode('b',f.name),textNode('small',f.description));
    label.title=f.description;label.append(radio,text);if(f.badge)label.append(textNode('em',f.badge));$('exportFormatCards').append(label);
  }
  function choose(ids){if(exportBusy)return;exportSelection=new Set(ids);renderRoles()}
  $('exportReadySelect').onclick=()=>choose(project.roles.filter(r=>!issueFor(r,mode())).map(r=>r.id));
  function editRole(id,tab='marks'){
    const r=project.roles.find(r=>r.id===id);if(!r)return;
    current=r.id;selectedTarget=r.targetId||null;currentMood='norm';$('tool').value='marks';
    $('sideTab-'+tab).click();renderAll();
  }
  function renderQueue(){
    const queue=$('exportQueue');queue.replaceChildren();const chosen=new Set(selected().map(r=>r.id));
    $('exportQueueCount').textContent=project.roles.length+' 位已导图';
    if(!project.roles.length){const empty=textNode('div','','export-queue-empty');empty.append(textNode('strong','还没有导入立绘'),textNode('p','从左侧选择角色并导入图片，再回来导出。'),button('去制作',()=>$('sideTab-edit').click()));queue.append(empty);return}
    for(const r of project.roles){
      const row=textNode('label','','export-queue-row'+(chosen.has(r.id)?' selected':'')),check=document.createElement('input');
      check.type='checkbox';check.checked=chosen.has(r.id);check.disabled=exportBusy;check.setAttribute('aria-label','加入导出 '+r.name);
      check.onchange=()=>{const ids=new Set(selected().map(x=>x.id));if(check.checked)ids.add(r.id);else ids.delete(r.id);choose([...ids])};
      const thumb=new Image();thumb.alt='';thumb.loading='lazy';thumb.src='./api/preview?id='+encodeURIComponent(r.id)+'&key=stills_bobbleheads_faces&thumb=1&v='+encodeURIComponent(r.sourceId||r.sourceSHA256)+'&poster='+(r.posterFrame||0);
      const info=textNode('div','','export-queue-info'),issue=issueFor(r,mode()),path=targetOf(r)?.route?.prefix||r.route?.prefix;
      const name=textNode('span',r.name,'export-role-name');
      const status=textNode('small',issue||(r.animation?.state==='ready'?'已就绪 · '+r.animation.frames+' 帧':'已就绪 · 静态图片'),issue?'needs-review':'ready');
      const route=textNode('span',path||'使用角色裁切文件夹','export-queue-path');route.title=path||'';info.append(name,status,route);
      row.append(check,thumb,info);queue.append(row);
    }
  }
  function refresh(){
    if(!project)return;
    const roles=selected(),format=mode(),issues=roles.map(r=>({role:r,message:issueFor(r,format)})).filter(x=>x.message);
    $('exportSelectionMetric').replaceChildren(document.createTextNode(roles.length+' '),textNode('small','位角色'));
    $('exportReadyMetric').replaceChildren(document.createTextNode(roles.filter(r=>preparation(r)==='可以导出').length+' '),textNode('small','位角色'));
    $('exportMotionMetric').replaceChildren(document.createTextNode(roles.filter(r=>r.animation?.state==='ready').length+' '),textNode('small','位角色'));
    $('exportPackSettings').hidden=!['pack','motion-pack'].includes(format);$('exportAnimationSettings').hidden=format!=='motion-pack';
    $('exportFormatDescription').textContent=formats.find(f=>f.id===format).description;
    for(const input of $('exportFormatCards').querySelectorAll('input')){input.checked=input.value===format;input.disabled=exportBusy;input.closest('label').classList.toggle('selected',input.checked)}
    for(const id of ['packName','includeCards','selectAllCandidates','selectNoCandidates','exportReadySelect'])$(id).disabled=exportBusy;
    const badName=['pack','motion-pack'].includes(format)&&!/^[A-Za-z0-9_-]+$/.test($('packName').value);
    const preflight=$('exportPreflight');preflight.replaceChildren();
    if(!roles.length)preflight.append(textNode('strong','先选择要导出的角色'),textNode('p','勾选左侧列表或中间的角色。'));
    else if(issues.length){preflight.append(textNode('strong',issues.length+' 位角色需要处理'));for(const item of issues.slice(0,3)){const p=document.createElement('p');p.append(document.createTextNode(item.role.name+' · '+item.message+' '),button('去处理',()=>editRole(item.role.id,item.message.includes('路径')?'paths':item.message.includes('视频')?'edit':'marks')));preflight.append(p)}if(issues.length>3)preflight.append(textNode('p','其余问题可在角色清单查看。'))}
    else if(badName)preflight.append(textNode('strong','请调整 Pack 文件名'),textNode('p','只使用英文、数字、下划线或横线。'));
    else preflight.append(textNode('strong',roles.length+' 位角色已准备好'),textNode('p','路径与素材将在生成时再次核对。'));
    preflight.classList.toggle('has-issues',!!issues.length||badName);
    $('exportSelected').disabled=exportBusy||!roles.length||!!issues.length||badName;
    $('exportSelected').textContent=exportBusy?'正在导出…':'开始导出'+(roles.length?' · '+roles.length+' 位':'');
    $('cancelExport').hidden=!exportBusy;$('cancelExport').disabled=!activeJob||jobState==='cancelling';
    $('exportSubmitNote').textContent=exportBusy?'正在生成本次选中的 '+runOptions.roles.length+' 位角色。':'生成完成后，在中间工作台下载文件。';
    renderQueue();
  }
  function setProgress(state,title,detail,percent=0){
    jobState=state;$('exportProgressTitle').textContent=title;$('exportProgressText').textContent=detail;
    $('exportProgress').value=percent;$('exportProgressPercent').textContent=state==='idle'?'':Math.round(percent)+'%';
    desk.dataset.state=state;
  }
  function renderResults(){
    if(!latest)return;
    const {result,options}=latest;$('exportEmpty').hidden=true;$('exportCompleted').hidden=false;
    $('exportResultSummary').textContent=formats.find(f=>f.id===options.mode).name+' · '+options.roles.length+' 位 · '+result.gameFiles+' 个游戏文件'+(result.animationFrames?' · '+result.animationFrames+' 帧':'');
    const downloads=$('exportDownloads');downloads.replaceChildren();
    if(['pack','motion-pack'].includes(options.mode))downloads.append(download('↓ 下载 '+options.packName+'.pack',result.url+encodeURIComponent(options.packName)+'.pack',options.packName+'.pack','export-download-primary'));
    if(options.mode!=='png')downloads.append(download('↓ 下载静态 ZIP',result.url+'portraits.zip',options.roles.length===1?options.roles[0].name+'_游戏立绘.zip':'三国立绘_静态.zip','export-download-primary'+(options.mode==='zip'?'':' secondary')));
    if(options.mode==='motion-pack')downloads.append(textNode('p','Pack 包含动画序列；ZIP 只包含静态后备图。','export-download-hint'));
    const documents=$('exportDocuments');documents.replaceChildren(download('成图清单',result.url+'manifest.json'),download('游戏路径清单',result.url+'path-manifest.json'));
    if(options.mode==='motion-pack')documents.append(download('动画帧清单',result.url+'animation-manifest.json'));
    const folder=$('exportFolder');folder.hidden=options.mode!=='png';folder.replaceChildren();
    if(options.mode==='png'){const input=document.createElement('input');input.readOnly=true;input.value=result.folder;input.setAttribute('aria-label','裁切文件夹位置');input.onclick=()=>input.select();folder.append(textNode('label','裁切文件夹位置'),input)}
    const picker=$('exportResultRole');picker.replaceChildren();for(const r of options.roles){const option=textNode('option',r.name);option.value=r.id;picker.append(option)}
    if(!options.roles.some(r=>r.id===resultRoleId))resultRoleId=options.roles[0].id;picker.value=resultRoleId;picker.hidden=options.roles.length===1;
    renderResultBody();
  }
  function renderResultBody(){
    if(!latest)return;
    const {result,options}=latest;$('exportShowPreview').setAttribute('aria-pressed',String(resultView==='preview'));$('exportShowPaths').setAttribute('aria-pressed',String(resultView==='paths'));
    $('exportGallery').hidden=resultView!=='preview';$('exportPaths').hidden=resultView!=='paths';
    if(resultView==='preview'){
      const gallery=$('exportGallery');gallery.replaceChildren();
      for(const item of result.renders.filter(r=>r.role===resultRoleId)){
        const figure=document.createElement('figure'),img=new Image();img.loading='lazy';img.src=result.url+item.file;img.alt=(moodNames[item.mood]||'一般')+' · '+outputLabels[item.key];
        figure.append(img,download(outputLabels[item.key]+(item.key==='composites_large_panel'?' · '+(moodNames[item.mood]||'一般'):''),img.src,item.key+'.png'));gallery.append(figure);
      }
    }else{
      const list=$('exportPaths');list.replaceChildren();const target=options.targets.find(t=>t.id===options.roles.find(r=>r.id===resultRoleId)?.targetId);
      if(options.mode==='motion-pack')list.append(textNode('p','以下为静态后备图路径；逐帧文件路径见“动画帧清单”。','export-download-hint'));
      if(!target?.bindings?.length){list.append(textNode('p','未绑定角色清单，可下载“游戏路径清单”核对生成的目录。'));return}
      for(const b of target.bindings){const row=textNode('div','','export-path-row');row.append(textNode('span',pathLabel(b)),textNode('code',b.gamePath.replaceAll('\\','/')));list.append(row)}
    }
  }
  async function startExport(ids=selected().map(r=>r.id),format=mode()){
    if(exportBusy)return;
    const roles=project.roles.filter(r=>ids.includes(r.id));if(!roles.length)return;
    const problem=roles.map(r=>[r,issueFor(r,format)]).find(x=>x[1]);
    if(problem){setProgress('error','暂时无法导出',problem[0].name+'：'+problem[1]);return}
    if(['pack','motion-pack'].includes(format)&&!/^[A-Za-z0-9_-]+$/.test($('packName').value)){refresh();return}
    runOptions={roles:clone(roles),targets:clone(project.targets||[]),mode:format,packName:$('packName').value,includeCards:$('includeCards').checked};
    const options=runOptions;exportBusy=true;activeJob='';stopMotion();setProgress('running','正在准备导出','正在保存当前工程…');refresh();
    try{
      if(!await persist())throw Error('工程尚未保存，请检查后重试');
      const start=await api('./api/start-export',{ids,mode:format,packName:options.packName,includeCards:options.includeCards});activeJob=start.id;refresh();
      let job;
      do{
        await new Promise(resolve=>setTimeout(resolve,350));const response=await fetch('./api/job?id='+encodeURIComponent(start.id));job=await response.json();if(!response.ok)throw Error(job.error||'无法读取导出进度');
        const percent=job.total?Math.min(99,job.done/job.total*100):0;
        setProgress(jobState==='cancelling'?'cancelling':'running',jobState==='cancelling'?'正在取消…':'正在生成文件',job.current||'正在核对路径与素材…',percent);
      }while(job.state==='running');
      if(job.state!=='done')throw Error(job.error||'导出未完成');
      latest={result:job.result,options};renderResults();setProgress('done','导出完成',options.roles.length+' 位角色的文件已生成，可在上方下载。',100);msg('导出完成，请在工作台下载成果');
    }catch(error){const cancelled=jobState==='cancelling'||error.message.includes('取消');setProgress(cancelled?'cancelled':'error',cancelled?'已取消导出':'导出未完成',error.message);msg((cancelled?'已取消导出：':'导出失败：')+error.message)}
    finally{exportBusy=false;activeJob='';refresh()}
  }
  $('exportSelected').onclick=()=>startExport();
  $('generateAll').onclick=()=>{const r=baseRole();if(r){$('sideTab-export').click();startExport([r.id],'zip')}};
  document.querySelectorAll('[data-export]').forEach(b=>b.onclick=()=>startExport(selected().map(r=>r.id),b.dataset.export));
  $('cancelExport').onclick=async()=>{if(!activeJob)return;jobState='cancelling';$('cancelExport').disabled=true;try{await api('./api/cancel-export',{id:activeJob});$('exportProgressTitle').textContent='正在取消…'}catch(e){jobState='running';$('exportProgressText').textContent='取消失败：'+e.message;$('cancelExport').disabled=false}};
  $('packName').addEventListener('input',refresh);$('listExportMode').addEventListener('change',refresh);
  $('exportResultRole').onchange=()=>{resultRoleId=$('exportResultRole').value;renderResultBody()};
  $('exportShowPreview').onclick=()=>{resultView='preview';renderResultBody()};$('exportShowPaths').onclick=()=>{resultView='paths';renderResultBody()};
  $('exportBack').onclick=()=>$('sideTab-edit').click();
  const oldButtons=exportButtons;exportButtons=function(){oldButtons();refresh()};
  const oldDraw=draw;draw=function(){if(!active)oldDraw()};
  for(const tab of document.querySelectorAll('.sidebar-tabs button')){
    const original=tab.onclick;tab.onclick=()=>{original();active=tab.id==='sideTab-export';document.body.classList.toggle('export-workspace-open',active);desk.hidden=!active;title.hidden=!active;if(active){stopMotion();refresh()}else requestAnimationFrame(()=>draw())};
  }
  window.portraitStudioReady?.then(refresh);
})();

;
/* Display-only reference surfaces. Never change crop marks or exported pixels. */
(() => {
  const wrap=$('canvas').parentElement, pane=$('sidePanel-reference');
  const storageKey='portrait-reference-view-v1';
  let saved={};try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{}
  // Upgrade the previous default once; keep explicitly changed strengths.
  if(!saved.opacityDefaultVersion&&Number(saved.opacity)===40)saved.opacity=25;
  const backgrounds=[['transparent','透明棋盘'],['paper','游戏白灰'],['ink','黑色水墨']];
  const layouts=[['overlay','半透明叠加'],['side','左右并排'],['wipe','滑动分割'],['quad','四窗口']];
  const perspectives=[['current','当前用途'],['full','完整立绘'],['head','头部近景'],['face','脸部细节']];
  const modes=[['art','我的立绘'],['reference','参考人物'],['blend','叠加对比']];
  const makeSelect=(id,label,items)=>{const s=document.createElement('select');s.id=id;s.setAttribute('aria-label',label);for(const [value,name] of items){const o=textNode('option',name);o.value=value;s.append(o)}return s};
  const makeButton=(text,action,title)=>{const b=textNode('button',text);b.type='button';b.onclick=action;if(title)b.title=title;return b};
  const section=(title)=>{const s=textNode('section','','reference-section');s.append(textNode('h3',title));return s};
  const settings=section('参考与对比');settings.id='referenceSettings';
  const bg=makeSelect('referenceBackdrop','参考背景',backgrounds),layout=makeSelect('referenceLayout','参考对比布局',layouts);
  for(const [name,control] of [['显示背景',bg],['对比布局',layout]]){const l=textNode('label',name);l.append(control);settings.append(l)}
  const linked=document.createElement('input');linked.type='checkbox';linked.id='referenceLinked';linked.checked=true;
  const linkLabel=textNode('label','','reference-linked');linkLabel.append(linked,document.createTextNode('联动拖动与缩放'));settings.append(linkLabel);
  const resetViews=makeButton('重置对比视图',()=>{views.forEach(v=>v.view={z:1,x:0,y:0});renderComparison()});resetViews.id='resetReferenceViews';settings.append(resetViews);
  settings.append(textNode('p','拖动像地图一样移动，滚轮围绕鼠标缩放。每窗可查看不同用途与细节、切换参考人物；这些视图和背景只用于对照，不会进入导出。'));
  pane.prepend(settings);
  document.querySelector('.reference-title').textContent='参考人物 · 当前用途';

  const floating=textNode('section','','canvas-reference-float');floating.id='referenceFloat';floating.dataset.viewportUi='true';floating.setAttribute('aria-label','画布参考快捷栏');
  floating.innerHTML='<div class="reference-float-handle"><strong>参考调节</strong><span>拖动标题移动</span><button type="button" id="resetReferenceFloat" title="复位参考浮窗" aria-label="复位参考浮窗">↺</button></div><div class="reference-float-fields"><label>人物<select id="quickReference" aria-label="快速切换参考人物"></select></label><div class="reference-quick-nav"><button type="button" id="previousReference" aria-label="上一位参考人物">←</button><button type="button" id="nextReference" aria-label="下一位参考人物">→</button><button type="button" id="toggleReference">隐藏参考</button></div><label class="reference-quick-alpha">透明度<input id="quickReferenceOpacity" aria-label="参考透明度" type="range" min="5" max="100" value="25"><output id="quickReferenceOpacityValue">25%</output></label><label>背景<select id="quickReferenceBackdrop" aria-label="快速切换参考背景"></select></label></div>';
  wrap.append(floating);$('quickReferenceBackdrop').innerHTML=bg.innerHTML;
  const footer=document.querySelector('.sidebar-footer');footer.id='canvasCalibration';footer.dataset.viewportUi='true';footer.classList.add('canvas-calibration-float');wrap.append(footer);
  const footerTitle=textNode('strong','标定');footerTitle.className='canvas-calibration-title';footer.prepend(footerTitle);

  // Keep path actions above the potentially long path list.
  const pathActions=textNode('div','','path-top-actions');pathActions.append($('editTargetPaths'),$('downloadTargetPaths'));$('sidePanel-paths').prepend(pathActions);
  const pathForm=$('pathForm'),pathTop=textNode('div','','path-edit-top-actions');pathTop.append($('generatePaths'),$('savePaths'));pathForm.querySelector('.dialog-title').after(pathTop);

  let selectedBackdrop=backgrounds.some(x=>x[0]===saved.backdrop)?saved.backdrop:'transparent';
  let activeTab='edit',frameRequest=0,views=[],floatPosition=null;
  const referenceCache=new Map();
  const stage=textNode('section','','reference-compare-stage');stage.id='referenceCompareStage';stage.dataset.viewportUi='true';stage.hidden=true;stage.setAttribute('aria-label','多视图参考对比');wrap.append(stage);
  const persistView=()=>{try{localStorage.setItem(storageKey,JSON.stringify({backdrop:selectedBackdrop,opacity:+$('referenceOpacity').value,character:$('referenceChoice').value,opacityDefaultVersion:2}))}catch{}};
  function syncControls(){
    $('quickReference').value=$('referenceChoice').value;$('quickReferenceOpacity').value=$('referenceOpacity').value;
    $('quickReferenceOpacityValue').textContent=$('referenceOpacity').value+'%';
    $('toggleReference').textContent=$('referenceMode').value==='off'?'显示参考':'隐藏参考';
    $('toggleReference').setAttribute('aria-pressed',String($('referenceMode').value!=='off'));
    bg.value=selectedBackdrop;$('quickReferenceBackdrop').value=selectedBackdrop;
    document.body.dataset.referenceBackdrop=selectedBackdrop;
  }
  function setBackdrop(value){selectedBackdrop=value;syncControls();persistView()}
  bg.onchange=()=>setBackdrop(bg.value);$('quickReferenceBackdrop').onchange=()=>setBackdrop($('quickReferenceBackdrop').value);
  function changeReference(value){$('referenceChoice').value=value;if(value&&$('referenceMode').value==='off')$('referenceMode').value='overlay';preview();syncControls();persistView();schedule()}
  $('quickReference').onchange=()=>changeReference($('quickReference').value);
  for(const [id,step] of [['previousReference',-1],['nextReference',1]])$(id).onclick=()=>{const opts=[...$('referenceChoice').options].map(o=>o.value).filter(Boolean);if(!opts.length)return;changeReference(opts[(opts.indexOf($('referenceChoice').value)+step+opts.length)%opts.length])};
  $('quickReferenceOpacity').oninput=()=>{$('referenceOpacity').value=$('quickReferenceOpacity').value;$('referenceOpacity').oninput();syncControls();persistView();schedule()};
  $('toggleReference').onclick=()=>{$('referenceMode').value=$('referenceMode').value==='off'?'overlay':'off';draw();syncControls();schedule()};
  $('referenceChoice').addEventListener('change',()=>{syncControls();persistView();schedule()});
  $('referenceOpacity').addEventListener('input',()=>{syncControls();persistView();schedule()});
  $('referenceMode').addEventListener('change',()=>{syncControls();schedule()});

  function keyFor(view){return {full:'composites_large_panel',head:'stills_bobbleheads_faces_large',face:'stills_mini_faces_large'}[view]||$('purpose').value}
  function refFor(id,key){
    if(!id)return null;const url=referenceUrl(id,key);
    if(!referenceCache.has(url)){const img=new Image();img.onload=()=>{if(!referenceCompatible(img,key))img.dataset.failed='1';schedule()};img.onerror=()=>{img.dataset.failed='1';schedule()};img.src=url;referenceCache.set(url,img);if(referenceCache.size>40)referenceCache.delete(referenceCache.keys().next().value)}
    return referenceCache.get(url);
  }
  function transform(v,next,point={x:.5,y:.5}){
    next=Math.max(.25,Math.min(8,next));const ratio=next/v.view.z;
    const nextView={z:next,x:point.x-.5-(point.x-.5-v.view.x)*ratio,y:point.y-.5-(point.y-.5-v.view.y)*ratio};
    for(const target of (linked.checked?views:[v]))target.view={...nextView};renderComparison();
  }
  function panBy(v,dx,dy,start=v.view){const next={...start,x:start.x+dx,y:start.y+dy};for(const target of (linked.checked?views:[v]))target.view={...next};renderComparison()}
  function makeView(index,perspective,mode){
    const card=textNode('section','','reference-view-card'),bar=textNode('div','','reference-view-toolbar');
    const view=makeSelect('referenceView'+index,'窗口 '+(index+1)+' 视角',perspectives);view.value=perspective;
    const source=makeSelect('referenceSource'+index,'窗口 '+(index+1)+' 图层',modes);source.value=mode;
    const person=makeSelect('referencePerson'+index,'窗口 '+(index+1)+' 参考人物',[['','跟随快捷栏'],...(references||[]).map(r=>[r.id,r.name])]);
    const tools=textNode('div','','reference-view-navigation'),out=textNode('output','100%');out.id='referenceZoom'+index;
    const c=document.createElement('canvas');c.tabIndex=0;c.setAttribute('aria-label','对比窗口 '+(index+1)+'，拖动平移、滚轮缩放');
    const viewport=textNode('div','','reference-view-viewport'),status=textNode('p','','reference-view-status');status.setAttribute('role','status');viewport.append(c,status);
    const v={index,card,view:{z:1,x:0,y:0},perspective:view,source,person,canvas:c,status,output:out,split:.5};
    tools.append(makeButton('−',()=>transform(v,v.view.z/1.25),'缩小窗口 '+(index+1)),out,makeButton('+',()=>transform(v,v.view.z*1.25),'放大窗口 '+(index+1)),makeButton('复位',()=>{for(const t of (linked.checked?views:[v]))t.view={z:1,x:0,y:0};renderComparison()}));
    bar.append(view,source,person);card.append(bar,viewport,tools);view.onchange=()=>{v.view={z:1,x:0,y:0};renderComparison()};source.onchange=person.onchange=renderComparison;
    let dragView=null;
    c.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==1)return;e.preventDefault();c.focus({preventScroll:true});dragView={x:e.clientX,y:e.clientY,start:{...v.view},id:e.pointerId};c.setPointerCapture(e.pointerId)});
    c.addEventListener('pointermove',e=>{if(!dragView||dragView.id!==e.pointerId)return;panBy(v,(e.clientX-dragView.x)/c.clientWidth,(e.clientY-dragView.y)/c.clientHeight,dragView.start)});
    const end=()=>{dragView=null};c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);c.addEventListener('lostpointercapture',end);
    c.addEventListener('wheel',e=>{e.preventDefault();const r=c.getBoundingClientRect();transform(v,v.view.z*Math.exp(-Math.max(-200,Math.min(200,e.deltaY))*.002),{x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height})},{passive:false});
    c.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','0'].includes(e.key))return;e.preventDefault();if(e.key==='+')transform(v,v.view.z*1.25);else if(e.key==='-')transform(v,v.view.z/1.25);else if(e.key==='0'){v.view={z:1,x:0,y:0};renderComparison()}else panBy(v,e.key==='ArrowLeft'?-.05:e.key==='ArrowRight'?.05:0,e.key==='ArrowUp'?-.05:e.key==='ArrowDown'?.05:0)});
    if(layout.value==='wipe'){
      source.hidden=true;const split=document.createElement('input');split.type='range';split.min=0;split.max=100;split.value=50;split.id='referenceWipe';split.setAttribute('aria-label','滑动分割位置');split.oninput=()=>{v.split=+split.value/100;renderComparison()};
      const label=textNode('label','我的立绘');label.className='reference-wipe-control';label.append(split,textNode('span','参考人物'));card.append(label);
    }
    stage.append(card);return v;
  }
  function buildViews(){
    stage.replaceChildren();views=[];stage.dataset.layout=layout.value;
    const configs=layout.value==='quad'?[['current','art'],['current','reference'],['full','blend'],['head','blend']]:layout.value==='side'?[['current','art'],['current','reference']]:[['current','blend']];
    configs.forEach((args,i)=>views.push(makeView(i,...args)));updateVisibility();
  }
  function renderComparison(){
    if(stage.hidden)return;const r=role();
    for(const v of views){
      const c=v.canvas,w=c.clientWidth,h=c.clientHeight;if(!w||!h)continue;
      const dpr=Math.min(devicePixelRatio||1,2);c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);const ctx=c.getContext('2d');ctx.scale(dpr,dpr);
      const key=keyFor(v.perspective.value),size=outputs?.[key]?.size||[1600,1500];
      const fit=Math.min((w-24)/size[0],(h-24)/size[1])*v.view.z,dw=size[0]*fit,dh=size[1]*fit,x=(w-dw)/2+v.view.x*w,y=(h-dh)/2+v.view.y*h;
      const ref=refFor(v.person.value||$('referenceChoice').value,key),hasRef=referenceCompatible(ref,key),hasArt=r&&imageReady(r),visible=$('referenceMode').value!=='off';
      const drawArt=()=>{if(!hasArt)return;const box=boxFor(r,key);ctx.drawImage(image,...box,x,y,dw,dh)};
      const drawRef=alpha=>{if(!hasRef||!visible)return;ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(ref,x,y,dw,dh);ctx.restore()};
      if(layout.value==='wipe'){drawArt();ctx.save();ctx.beginPath();ctx.rect(w*v.split,0,w*(1-v.split),h);ctx.clip();ctx.clearRect(w*v.split,0,w*(1-v.split),h);drawRef(1);ctx.restore();ctx.fillStyle='#c49b50';ctx.fillRect(w*v.split-1,0,2,h)}
      else if(v.source.value==='art')drawArt();else if(v.source.value==='reference')drawRef(1);else{drawArt();drawRef(+$('referenceOpacity').value/100)}
      v.output.textContent=Math.round(v.view.z*100)+'%';c.dataset.viewX=v.view.x.toFixed(3);c.dataset.viewY=v.view.y.toFixed(3);c.dataset.zoom=v.view.z.toFixed(3);
      const needsRef=layout.value==='wipe'||v.source.value!=='art',needsArt=layout.value==='wipe'||v.source.value!=='reference';
      v.status.textContent=needsArt&&!hasArt?'等待导入立绘':needsRef&&!visible?'参考已隐藏':needsRef&&!ref?'请选择参考人物':needsRef&&ref?.dataset.failed?'此参考图片暂不可用':needsRef&&!hasRef?'正在载入参考…':'';v.status.hidden=!v.status.textContent;
    }
  }
  function schedule(){if(frameRequest)return;frameRequest=requestAnimationFrame(()=>{frameRequest=0;renderComparison()})}
  function updateVisibility(){
    const hidden=['background','export','video'].includes(activeTab);floating.hidden=hidden;footer.hidden=hidden;
    stage.hidden=activeTab!=='reference'||layout.value==='overlay';wrap.classList.toggle('reference-comparing',!stage.hidden);
    renderComparison();
  }
  layout.onchange=()=>{if(activeTab!=='reference')$('sideTab-reference').click();buildViews()};
  for(const tab of document.querySelectorAll('.sidebar-tabs button')){const previous=tab.onclick;tab.onclick=()=>{previous();activeTab=tab.id.replace('sideTab-','');updateVisibility()}}
  const previousDraw=draw;draw=function(){previousDraw();schedule()};
  const previousPreview=preview;preview=function(){previousPreview();syncControls();schedule()};
  const resize=new ResizeObserver(()=>{placeFloat();schedule()});resize.observe(wrap);
  function placeFloat(){if(!floatPosition||!wrap.clientWidth||!wrap.clientHeight||floating.hidden)return;const maxX=Math.max(8,wrap.clientWidth-floating.offsetWidth-8),maxY=Math.max(8,wrap.clientHeight-floating.offsetHeight-footer.offsetHeight-30);floatPosition.x=Math.max(8,Math.min(maxX,floatPosition.x));floatPosition.y=Math.max(8,Math.min(maxY,floatPosition.y));floating.style.left=floatPosition.x+'px';floating.style.top=floatPosition.y+'px'}
  let moving=null;const handle=floating.querySelector('.reference-float-handle');
  handle.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;e.preventDefault();const a=floating.getBoundingClientRect(),b=wrap.getBoundingClientRect();moving={id:e.pointerId,x:e.clientX,y:e.clientY,left:a.left-b.left,top:a.top-b.top};handle.setPointerCapture(e.pointerId)});
  handle.addEventListener('pointermove',e=>{if(!moving||moving.id!==e.pointerId)return;floatPosition={x:moving.left+e.clientX-moving.x,y:moving.top+e.clientY-moving.y};placeFloat()});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,()=>moving=null);
  $('resetReferenceFloat').onclick=()=>{floatPosition=null;floating.style.removeProperty('left');floating.style.removeProperty('top')};
  window.portraitStudioReady.then(()=>{
    $('quickReference').innerHTML=$('referenceChoice').innerHTML;
    if(references.some(r=>r.id===saved.character))$('referenceChoice').value=saved.character;
    $('referenceMode').value='overlay';$('referenceOpacity').value=Math.max(5,Math.min(100,Number(saved.opacity)||25));$('referenceOpacityValue').textContent=$('referenceOpacity').value+'%';
    syncControls();persistView();buildViews();preview();
  });
})();

;
/* The full video is retained once; this workspace changes only its output clip. */
(()=>{
  const pane=$('sidePanel-video'),desk=document.createElement('section');desk.id='videoWorkbench';desk.hidden=true;desk.setAttribute('aria-label','完整视频与输出片段');
  desk.innerHTML=`<div class="video-desk-heading"><div><b>完整视频</b><span id="videoSourceName"></span></div><span id="videoSourceInfo"></span></div>
    <div id="videoEmpty"><h3>导入视频后，在这里选择片段</h3><p>完整原视频保留，可随时重新选择要输出的 120 帧。</p><button id="videoImportButton" type="button" class="primary">导入视频</button></div>
    <div id="videoEditor" hidden><div id="videoSampleGate" hidden><p id="videoSampleNote"></p><button type="button" id="videoSampleDownload" class="primary">下载完整视频示例</button><progress id="videoDownloadProgress" max="1" hidden></progress></div><div class="video-desk-preview"><video id="sourceVideo" controls playsinline preload="metadata"></video></div>
    <div class="video-timeline-card"><div class="video-range-summary"><strong id="videoRangeTimes"></strong><span id="videoRangeCount"></span></div>
    <div id="videoRangeRail" class="video-range-rail"><div id="videoRangeWindow" class="video-range-window"><span>拖动选区</span></div></div>
    <label class="video-range-start">片段起点<input id="videoRangeStart" type="range" min="0" value="0" step="1" aria-label="视频片段起点"><output id="videoRangeStartFrame"></output></label>
    <div class="video-play-actions"><button type="button" id="videoPreviewSelection">播放所选片段</button><button type="button" id="videoUsePlayhead">以播放位置为起点</button><span>拖动整段选区；方向键可逐帧微调</span></div></div></div>`;
  document.querySelector('.workspace').append(desk);
  pane.innerHTML=`<h3 class="section-title">视频片段</h3><p class="note">先导入完整视频，再选择要输出的片段。原视频不会被截断。</p>
    <div id="videoOptions"><div class="video-source-stat"><span>原视频</span><strong id="videoFullDuration">—</strong></div>
    <label class="video-time-label">起始秒数<input id="videoRangeSeconds" type="number" min="0" step="0.0416666667"></label>
    <div class="video-source-stat"><span>结束位置</span><strong id="videoRangeEnd">—</strong></div>
    <div class="video-source-stat"><span>输出片段</span><strong id="videoRangeFrames">—</strong></div>
    <p class="note">24 帧/秒，最多 120 帧（5 秒）。短视频使用全部帧。</p>
    <button type="button" id="applyVideoRange" class="primary wide">应用所选片段</button><button type="button" id="resetVideoRange" class="wide">还原为当前输出片段</button>
    <progress id="videoApplyProgress" value="0" max="120" hidden></progress><p id="videoRangeStatus" role="status"></p>
    <p class="note">应用后更新预览与导出，角色路径和已完成的标定保留。再次选择并应用即可换片段。</p></div>`;
  const video=$('sourceVideo');video.muted=true;
  let active=false,busy=false,loadedKey='',loadedRole='',choice=null,playing=false,dragging=null,seekTask=Promise.resolve(),generation=0,dirty=false,sourceBlob='',sourceRequest=null;
  const allowedSamples=new Set();let sourceLoading=false;
  function releaseSource(){sourceRequest?.abort();sourceRequest=null;sourceLoading=false;if(sourceBlob){URL.revokeObjectURL(sourceBlob);sourceBlob=''}}
  const fmt=t=>Number(t).toFixed(2)+' 秒';
  const sourceKey=r=>r?.animation?.kind==='video'?r.id+':'+(r.animation.videoSourceId||r.sourceId||r.id):'';
  const currentStart=r=>r?.animation?.sourceStartFrame||0;
  const hasVideo=r=>r?.animation?.kind==='video'&&r.animation.state==='ready';
  function pause(){video.pause();playing=false;$('videoPreviewSelection').textContent='播放所选片段'}
  function seekStart(){const want=choice.startFrame,gen=generation;seekTask=seekTask.catch(()=>{}).then(async()=>{if(gen!==generation||!choice||want!==choice.startFrame)return;try{await seekVideoFrame(video,want/24)}catch(e){if(gen===generation)$('videoRangeStatus').textContent=e.message}})}
  function controls(){const off=busy||!choice;for(const id of ['applyVideoRange','resetVideoRange','videoPreviewSelection','videoUsePlayhead'])$(id).disabled=off;$('videoRangeStart').disabled=off||!choice.maxStart;$('videoRangeSeconds').disabled=off||!choice.maxStart;$('videoRangeRail').classList.toggle('is-disabled',off)}
  function select(start,seek=true,keepInput=false){
    if(!Number.isFinite(video.duration)||!hasVideo(role()))return;pause();choice=videoRangeModel(video.duration,start);dirty=choice.startFrame!==currentStart(role());
    $('videoRangeStart').max=choice.maxStart;$('videoRangeStart').value=choice.startFrame;
    $('videoRangeSeconds').max=choice.maxStart/24;if(!keepInput)$('videoRangeSeconds').value=choice.startSeconds.toFixed(4);
    $('videoRangeTimes').textContent=fmt(choice.startSeconds)+' — '+fmt(choice.endSeconds);$('videoRangeCount').textContent=choice.frames+' 帧 · '+(choice.frames/24).toFixed(2)+' 秒';
    $('videoRangeStartFrame').textContent='第 '+(choice.startFrame+1)+' 帧起';$('videoRangeEnd').textContent=fmt(choice.endSeconds);$('videoRangeFrames').textContent=choice.frames+' 帧';
    $('videoRangeWindow').style.left=choice.startFrame/choice.total*100+'%';$('videoRangeWindow').style.width=choice.frames/choice.total*100+'%';$('videoRangeWindow').querySelector('span').textContent=choice.maxStart?'拖动选区':'完整片段';
    $('videoRangeStatus').textContent=dirty?'待应用：预览与导出仍使用此前片段':'当前片段已用于预览与导出';controls();if(seek)seekStart();
  }
  function refresh(){
    if(!active||busy)return;const r=role();$('videoEmpty').hidden=hasVideo(r);$('videoEditor').hidden=!hasVideo(r);$('videoOptions').hidden=!hasVideo(r);
    if(!hasVideo(r)){pause();releaseSource();choice=null;loadedKey='';loadedRole='';generation++;video.removeAttribute('src');video.load();$('videoSourceName').textContent='';$('videoSourceInfo').textContent='';return}
    $('videoSourceName').textContent=r.name+' · '+(r.animation.originalFilename||r.originalFilename);
    const key=sourceKey(r);if(loadedKey===key)return;
    if(window.PortraitBrowser&&!window.PortraitSamples){$('videoRangeStatus').textContent='正在读取示例清单，请稍后重试；尚未下载完整视频';return}
    const sample=window.PortraitSamples?.video(r);
    $('videoSampleGate').hidden=!sample;$('videoDownloadProgress').hidden=true;$('videoSampleDownload').hidden=!sample;
    if(sample&&!allowedSamples.has(key)){
      pause();releaseSource();choice=null;video.removeAttribute('src');video.load();controls();
      $('videoSampleNote').textContent='完整视频示例 '+(sample.videoBytes/1048576).toFixed(1)+' MB，按需下载；只做图片或使用自己的素材无需下载。';
      $('videoRangeStatus').textContent='等待选择下载完整示例；当前静态预览可继续使用';$('videoSourceInfo').textContent='示例尚未下载';return;
    }
    pause();releaseSource();generation++;loadedKey=key;loadedRole=r.id;choice=null;controls();$('videoRangeStatus').textContent='读取完整视频…';$('videoSourceInfo').textContent='正在读取完整视频';
    video.onloadedmetadata=()=>{if(loadedKey!==key)return;$('videoFullDuration').textContent=fmt(video.duration);$('videoSourceInfo').textContent=fmt(video.duration)+' · 完整源视频';select(currentStart(role()))};
    video.onerror=()=>{if(loadedKey===key){$('videoRangeStatus').textContent='无法读取完整视频，请确认本地服务已更新且原视频文件仍在。';$('videoSourceInfo').textContent='完整视频未能读取'}};
    const source='./api/video-source?id='+encodeURIComponent(r.id)+'&source='+encodeURIComponent(key);
    if(window.PortraitBrowser){
      sourceRequest=new AbortController();const request=sourceRequest;
      sourceLoading=true;$('videoSampleDownload').hidden=true;
      const download=sample?window.PortraitDownloads.video(sample.video,(loaded,total)=>{if(sourceRequest!==request)return;$('videoDownloadProgress').hidden=false;$('videoDownloadProgress').max=total;$('videoDownloadProgress').value=loaded;$('videoSampleNote').textContent='完整视频 '+(loaded/1048576).toFixed(1)+' / '+(total/1048576).toFixed(1)+' MB · '+Math.floor(loaded/total*100)+'%';},request.signal):fetch(source,{signal:request.signal}).then(response=>{if(!response.ok)throw Error('完整视频读取失败');return response.blob()});
      download.then(blob=>{
        if(sourceRequest!==request||loadedKey!==key)return;sourceBlob=URL.createObjectURL(blob);video.src=sourceBlob;video.load();
      }).catch(error=>{if(error.name!=='AbortError'&&sourceRequest===request&&loadedKey===key){$('videoRangeStatus').textContent=error.message+'，已完成分块保留，可重试';loadedKey='';allowedSamples.delete(key);$('videoSampleDownload').hidden=false;$('videoSampleDownload').textContent='重试下载完整视频';}}).finally(()=>{if(sourceRequest===request)sourceLoading=false});
    }else{video.src=source;video.load()}
  }
  $('videoSampleDownload').onclick=()=>{allowedSamples.add(sourceKey(role()));loadedKey='';refresh()};
  $('videoRangeStart').oninput=e=>{if(!busy)select(+e.target.value)};
  $('videoRangeSeconds').oninput=e=>{if(!busy&&e.target.value!==''&&Number.isFinite(+e.target.value))select(+e.target.value*24,true,true)};
  $('videoRangeSeconds').onchange=e=>{if(!busy)select(+e.target.value*24)};
  const rail=$('videoRangeRail'),band=$('videoRangeWindow');
  rail.onpointerdown=e=>{if(busy||!choice?.maxStart||e.button!==0)return;e.preventDefault();const b=rail.getBoundingClientRect();if(!band.contains(e.target))select((e.clientX-b.left)/b.width*choice.total-choice.frames/2);dragging={x:e.clientX,start:choice.startFrame,width:b.width};rail.setPointerCapture(e.pointerId)};
  rail.onpointermove=e=>{if(dragging&&!busy)select(dragging.start+(e.clientX-dragging.x)/dragging.width*choice.total)};
  rail.onpointerup=rail.onpointercancel=()=>{dragging=null};
  video.ontimeupdate=()=>{if(playing&&choice&&video.currentTime>=choice.endSeconds-.015)pause()};
  $('videoPreviewSelection').onclick=async()=>{if(playing){pause();return}const gen=generation;try{await seekTask;if(!active||gen!==generation)return;await seekVideoFrame(video,choice.startSeconds);if(!active||gen!==generation)return;playing=true;$('videoPreviewSelection').textContent='暂停片段';await video.play()}catch(e){pause();$('videoRangeStatus').textContent=e.message}};
  $('videoUsePlayhead').onclick=()=>select(video.currentTime*24);$('resetVideoRange').onclick=()=>select(currentStart(role()));
  $('videoImportButton').onclick=()=>$('files').click();
  $('applyVideoRange').onclick=async()=>{
    if(busy||!choice)return;if(!dirty){$('videoRangeStatus').textContent='当前输出已是此片段，无需重复应用';return}
    pause();stopMotion();busy=true;controls();let token=null;const selected={...choice},id=loadedRole;
    // Lock other editing surfaces, while retaining a visible progress display.
    document.querySelector('.roster').inert=true;document.querySelector('.sidebar-tabs').inert=true;document.querySelector('.workspace>.title').inert=true;video.controls=false;document.body.setAttribute('aria-busy','true');
    $('videoApplyProgress').hidden=false;$('videoApplyProgress').value=0;
    try{
      if(!await persist())throw Error('工程尚未保存，未更换片段');await seekTask;
      const task=await api('./api/video-selection-begin',{id,startFrame:selected.startFrame});token=task.token;
      const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;const ctx=canvas.getContext('2d');
      for(let i=0;i<task.frames;i++){
        await seekVideoFrame(video,task.startSeconds+i/24);ctx.drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('无法生成视频帧');
        const response=await fetch('./api/video-selection-frame?token='+token+'&index='+i,{method:'POST',body:blob});if(!response.ok)throw Error((await response.json()).error);
        $('videoApplyProgress').value=i+1;$('videoRangeStatus').textContent='准备片段 '+(i+1)+' / '+task.frames+' 帧';
      }
      const result=await api('./api/video-selection-commit',{token});token=null;project=result.project;history=[];future=[];$('motionFrame').value=0;renderAll();dirty=false;
      $('videoRangeStatus').textContent='已应用 '+fmt(selected.startSeconds)+' — '+fmt(selected.endSeconds)+'，标定与路径已保留';msg('视频片段已更新，可继续标定或导出');
    }catch(e){if(token)try{await api('./api/video-selection-abort',{token})}catch{}$('videoRangeStatus').textContent='未应用：'+e.message+'；原输出片段保留';msg('视频片段未能更新：'+e.message)}
    finally{busy=false;document.querySelector('.roster').inert=false;document.querySelector('.sidebar-tabs').inert=false;document.querySelector('.workspace>.title').inert=false;video.controls=true;document.body.setAttribute('aria-busy','false');$('videoApplyProgress').hidden=true;controls();}
  };
  for(const tab of document.querySelectorAll('.sidebar-tabs button')){const old=tab.onclick;tab.onclick=()=>{old();active=tab.id==='sideTab-video';document.body.classList.toggle('video-workspace-open',active);desk.hidden=!active;if(active){stopMotion();refresh()}else{pause();if(sourceLoading){releaseSource();allowedSamples.delete(loadedKey);loadedKey='';}}}};
  const oldRender=renderAll;renderAll=function(){oldRender();refresh()};
  window.PortraitVideo={open:()=>$('sideTab-video').click()};
  window.addEventListener('portrait-samples-ready',refresh);
})();

;
/* Keep the character list tall; secondary controls live in reusable dialogs. */
(()=>{
  const side=document.querySelector('.roster'),list=$('roles');
  const toolbar=textNode('div','','roster-tools');
  const materialButton=textNode('button','素材库'),settingsButton=textNode('button','显示 / 说明');
  materialButton.id='openMaterialLibrary';materialButton.type=settingsButton.type='button';settingsButton.id='openRosterSettings';
  toolbar.append(materialButton,settingsButton);list.before(toolbar);
  side.querySelector(':scope>.note')?.remove();
  const status=$('status'),footer=textNode('div','','roster-status'),detail=textNode('button','详情');detail.type='button';detail.title='查看完整操作提示';footer.append(status,detail);side.append(footer);
  const settings=document.createElement('dialog');settings.id='rosterSettings';settings.className='roster-dialog';settings.setAttribute('aria-labelledby','rosterSettingsTitle');
  settings.innerHTML='<div class="dialog-title"><h2 id="rosterSettingsTitle">列表显示与操作提示</h2><button type="button" data-close aria-label="关闭列表设置">×</button></div><div id="rosterDisplaySettings"></div><p>先选角色，再导入图片、GIF 或视频。点击角色行切换，左侧勾选用于批量导出；× 将角色移到素材库的「已删除」，可以恢复。</p><p>素材在本机处理。完整流程可从右侧「导览」重新查看。</p><h3>当前提示</h3><p id="rosterFullStatus" role="status"></p><div id="rosterReport"></div>';
  settings.querySelector('#rosterDisplaySettings').append(document.querySelector('.roster-display'));
  settings.querySelector('#rosterReport').append($('importReport'));document.body.append(settings);
  const library=document.createElement('dialog');library.id='materialLibrary';library.className='roster-dialog';library.setAttribute('aria-labelledby','materialLibraryTitle');
  library.innerHTML='<div class="dialog-title"><h2 id="materialLibraryTitle">素材库</h2><button type="button" data-close aria-label="关闭素材库">×</button></div><div class="material-tabs" role="tablist" aria-label="素材分类"><button id="materialSamplesTab" role="tab" aria-controls="materialSamples" aria-selected="true">示例素材</button><button id="materialDeletedTab" role="tab" aria-controls="materialDeleted" aria-selected="false">已删除</button></div><section id="materialSamples" role="tabpanel" aria-labelledby="materialSamplesTab"><p id="materialSamplesIntro">在线版提供可选示例；自己的素材可通过左侧「导入素材」加入。</p><div id="sampleButtons"></div><p class="note">自制参考素材，请勿传播商用。</p></section><section id="materialDeleted" role="tabpanel" aria-labelledby="materialDeletedTab" hidden><p>恢复角色的原素材、标定和路径，不覆盖列表中已有的作品。移除角色不会清除其素材文件。</p><div id="deletedCandidates"></div></section><p id="materialLibraryStatus" role="status"></p>';
  document.body.append(library);let samples=[],busy=false,tab='samples';
  function closeable(dialog){dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{const b=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dialog.close()})}
  closeable(settings);closeable(library);
  function openSettings(){settings.querySelector('#rosterFullStatus').textContent=status.textContent;settings.showModal()}
  settingsButton.onclick=detail.onclick=openSettings;
  new MutationObserver(()=>{status.title=status.textContent;$('rosterFullStatus').textContent=status.textContent}).observe(status,{childList:true,characterData:true,subtree:true});
  function selectTab(value){tab=value;for(const key of ['samples','deleted']){const active=key===value;$(key==='samples'?'materialSamples':'materialDeleted').hidden=!active;$(key==='samples'?'materialSamplesTab':'materialDeletedTab').setAttribute('aria-selected',String(active))}if(value==='deleted')refreshDeleted();else renderSamples()}
  $('materialSamplesTab').onclick=()=>selectTab('samples');$('materialDeletedTab').onclick=()=>selectTab('deleted');
  materialButton.onclick=()=>{library.showModal();selectTab(tab)};
  function renderSamples(){
    const box=$('sampleButtons');box.replaceChildren();
    for(const item of samples){
      const r=project?.roles.find(r=>r.id===item.id||r.targetId===item.targetId),t=project?.targets?.find(t=>t.id===(r?.targetId||item.targetId));
      const card=textNode('article','','material-card'),info=textNode('div','','material-info');
      info.append(textNode('b',item.name+' · '+(item.kind==='video'?'视频示例':'图片示例')),textNode('small',r?'角色已有素材 · 保留当前编辑':(item.bytes/1048576).toFixed(1)+' MB'+(item.kind==='video'?' 预览；完整视频在视频菜单另选下载':'')));
      const actions=textNode('div','','material-actions'),load=textNode('button',r?'打开角色':'加载示例',r?'':'primary');load.type='button';load.dataset.sample=item.id;load.disabled=busy;
      load.onclick=async()=>{if(r){current=r.id;selectedTarget=r.targetId||null;currentMood='norm';renderAll();library.close();return}await perform(async()=>{await window.PortraitRoster.loadSample(item);$('materialLibraryStatus').textContent='已加载 '+item.name+'，关闭弹窗即可编辑。'})};
      actions.append(load);
      if(r||t){const remove=textNode('button','删除','material-remove');remove.type='button';remove.disabled=busy;remove.setAttribute('aria-label','删除示例角色 '+item.name);remove.onclick=()=>perform(async()=>{if(await removeCandidate(r,t))$('materialLibraryStatus').textContent='已移到「已删除」，可恢复原素材和标定。';else throw Error($('status').textContent)});actions.append(remove)}
      card.append(info,actions);box.append(card);
    }
  }
  async function perform(fn){if(busy)return;busy=true;lockImport(true);renderSamples();library.querySelectorAll('#deletedCandidates button').forEach(b=>b.disabled=true);$('materialLibraryStatus').textContent='正在处理…';try{await fn()}catch(e){$('materialLibraryStatus').textContent=e.message}finally{busy=false;lockImport(false);renderSamples();if(tab==='deleted')refreshDeleted()}}
  async function refreshDeleted(){
    const box=$('deletedCandidates');box.textContent='正在读取…';
    try{const response=await fetch('./api/deleted-candidates');const data=await response.json();if(!response.ok)throw Error(data.error||'读取失败');box.replaceChildren();
      if(!data.items.length){box.append(textNode('p','暂无已删除角色','note'));return}
      for(const entry of data.items){const row=textNode('article','','material-card'),info=textNode('div','','material-info');info.append(textNode('b',entry.name),textNode('small',entry.hasArtwork?'包含素材、标定与路径':'角色路径 · 尚未导入素材'));
        const restore=textNode('button','恢复','primary');restore.type='button';restore.disabled=busy;restore.dataset.restore=entry.id;restore.onclick=()=>perform(async()=>{
          if(!await persist())throw Error('当前工程未保存，暂未恢复');const result=await api('./api/restore-candidate',{id:entry.id});project=result.project;current=result.roleId;selectedTarget=result.targetId;currentMood='norm';history=[];future=[];renderAll();msg('已恢复 '+result.name);$('materialLibraryStatus').textContent='已恢复 '+result.name+'，原标定与路径已保留。';
        });row.append(info,restore);box.append(row)}
    }catch(e){box.textContent='无法读取已删除角色：'+e.message}
  }
  window.PortraitRoster={setSamples(items,load){samples=items;this.loadSample=load;$('materialSamplesIntro').textContent='按需加载，不会自动下载；已有角色可直接打开或删除，删除后可在另一栏恢复。';renderSamples()},openDeleted(){library.showModal();selectTab('deleted')}};
  window.addEventListener('portrait-download-progress',event=>{if(busy&&library.open){const m=event.detail;$('materialLibraryStatus').textContent=m.text+' · '+(m.loaded/1048576).toFixed(1)+' / '+(m.total/1048576).toFixed(1)+' MB'}});
  window.addEventListener('portrait-candidates-changed',()=>{if(library.open){renderSamples();if(tab==='deleted')refreshDeleted()}});
})();

;
/* Shared sample notice; it belongs to the workspace, never to exported art. */
(()=>{
  const notice=document.createElement('p');notice.id='sampleMaterialNotice';notice.className='sample-material-notice';notice.hidden=true;
  document.querySelector('.workspace>.title').after(notice);
  const previous=renderAll;
  function refresh(){const text=baseRole()?.sampleNotice||'';notice.hidden=!text;notice.textContent=text;}
  renderAll=function(){previous();refresh()};window.portraitStudioReady.then(refresh).catch(()=>{});
})();

;
/* Online-specific wording and explicit file access. */
(()=>{
  document.addEventListener('click',async event=>{
    const link=event.target.closest('a[download]');if(!link)return;
    const url=new URL(link.href);if(url.origin!==location.origin||!url.pathname.includes('/exports/'))return;
    event.preventDefault();if(link.dataset.downloading)return;link.dataset.downloading='true';const label=link.textContent;link.textContent='准备下载…';
    try{const response=await fetch(url);if(!response.ok)throw Error('文件读取失败');const blob=await response.blob(),download=document.createElement('a');download.href=URL.createObjectURL(blob);download.download=link.download;document.body.append(download);download.click();download.remove();setTimeout(()=>URL.revokeObjectURL(download.href),60000)}
    catch(error){msg('下载失败：'+error.message)}finally{delete link.dataset.downloading;link.textContent=label}
  });
  $('readGameMarks').hidden=true;$('readGameMarks').onclick=()=>$('targetList').click();
  const pane=$('sidePanel-resources');for(const child of [...pane.children])child.hidden=true;
  const help=document.createElement('section');help.className='online-help';help.innerHTML=`<h3>游戏标记与路径清单</h3><p>网页不能自动读取你的游戏目录。先在游戏的大集结列表中标记角色，再把生成的 TSV 文件导入网页。</p><a href="downloads/Portrait_Studio_Locator.pack" download>下载立绘路径标记模组</a><p>在游戏中点击角色行可标记，再次点击可取消；清空按钮移除全部标记，TSV 只保留当前列表。</p><p>清单中的头像路径会查内置索引，关联大立绘和其他用途；遇到未收录的模组，请手动填写头像与完整立绘两类路径，再逐项修正。</p><button id="onlineImportTSV" class="primary wide">导入 TSV 文件</button><h3>动画输出</h3><p>视频按 24 帧/秒导出所选片段，最多 120 帧。动画 Pack 需要游戏安装 Vulcan’s Gift 框架。</p><a href="https://steamcommunity.com/sharedfiles/filedetails/?id=3809667573" target="_blank" rel="noopener noreferrer">查看动画框架</a>`;pane.prepend(help);
  $('onlineImportTSV').onclick=()=>$('targetList').click();
  const projectPane=$('sidePanel-project');
  const note=projectPane.querySelector('.note');if(note)note.textContent='进度与导入素材保存在当前浏览器、当前网站中。请使用同一浏览器继续制作；清除网站数据会移除本地素材。“另存为工程”下载 JSON 设置记录，不含图片和视频。';
  const guideNote=document.createElement('p');guideNote.className='guide-material-notice';guideNote.textContent='在线版：导入 TSV 或手动填写两类路径，再为角色导入自己的素材。左侧图片与视频示例为可选下载；完整视频需要到「视频」菜单主动下载。进度保存在本浏览器，换电脑前请保留原素材和工程记录。';$('workflowGuide').querySelector('.guide-intro').after(guideNote);
  window.portraitStudioReady.then(()=>requestAnimationFrame(()=>$('fitCrop').click())).catch(()=>{});
  const transfer=document.createElement('div');transfer.id='optionalDownloadStatus';transfer.hidden=true;transfer.setAttribute('role','status');transfer.innerHTML='<span></span><progress max="1"></progress>';document.body.append(transfer);
  window.addEventListener('portrait-download-progress',event=>{const m=event.detail;transfer.hidden=false;transfer.querySelector('span').textContent=m.text+' · '+(m.loaded/1048576).toFixed(1)+' / '+(m.total/1048576).toFixed(1)+' MB';transfer.querySelector('progress').max=m.total;transfer.querySelector('progress').value=m.loaded});
  window.addEventListener('portrait-download-end',()=>transfer.hidden=true);
  window.portraitStudioReady.then(async()=>{
    const response=await fetch('./api/browser-samples');if(!response.ok)throw Error('示例清单读取失败');const {items}=await response.json();
    window.PortraitSamples={video:r=>items.find(s=>s.video&&(r?.animation?.videoSourceId||r?.sourceId||r?.id)===s.sourceId)};
    window.dispatchEvent(new Event('portrait-samples-ready'));
    window.PortraitRoster.setSamples(items,async item=>{await saveChain.catch(()=>{});if(!await persist())throw Error('当前工程未保存');const result=await api('./api/load-sample',{id:item.id});project=result.project;current=result.id;selectedTarget=item.targetId;currentMood='norm';history=[];future=[];renderAll();msg(item.kind==='video'?'视频预览已加载；到视频菜单选择是否下载完整示例':'图片示例已加载，可直接标定或替换为自己的图片')});
  }).catch(error=>msg(error.message));
})();
