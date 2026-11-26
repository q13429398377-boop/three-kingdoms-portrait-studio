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
