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
