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
