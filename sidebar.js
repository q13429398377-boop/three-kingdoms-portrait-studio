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
