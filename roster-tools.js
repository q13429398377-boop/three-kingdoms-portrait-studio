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
