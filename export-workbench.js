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
