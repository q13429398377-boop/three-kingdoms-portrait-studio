/* Online-specific wording and explicit file access. */
(()=>{
  document.addEventListener('click',async event=>{
    const link=event.target.closest('a[download]');if(!link)return;
    const url=new URL(link.href);if(url.origin!==location.origin||!url.pathname.includes('/exports/'))return;
    event.preventDefault();if(link.dataset.downloading)return;link.dataset.downloading='true';const label=link.textContent;link.textContent='准备下载…';
    try{const response=await fetch(url);if(!response.ok)throw Error('文件读取失败');const blob=await response.blob(),download=document.createElement('a');download.href=URL.createObjectURL(blob);download.download=link.download;document.body.append(download);download.click();download.remove();setTimeout(()=>URL.revokeObjectURL(download.href),60000)}
    catch(error){msg('下载失败：'+error.message)}finally{delete link.dataset.downloading;link.textContent=label}
  });
  $('readGameMarks').textContent='导入游戏标记 TSV';$('readGameMarks').onclick=()=>$('targetList').click();
  const pane=$('sidePanel-resources');for(const child of [...pane.children])child.hidden=true;
  const help=document.createElement('section');help.className='online-help';help.innerHTML=`<h3>游戏标记与路径清单</h3><p>网页不能自动读取你的游戏目录。先在游戏的大集结列表中标记角色，再把生成的 TSV 文件导入网页。</p><a href="downloads/Portrait_Studio_Locator.pack" download>下载立绘路径标记模组</a><p>在游戏中点击角色行可标记，再次点击可取消；清空按钮移除全部标记，TSV 只保留当前列表。</p><p>清单中的头像路径会查内置索引，关联大立绘和其他用途；遇到未收录的模组，请手动填写头像与完整立绘两类路径，再逐项修正。</p><button id="onlineImportTSV" class="primary wide">导入 TSV 文件</button><h3>动画输出</h3><p>视频按 24 帧/秒导出所选片段，最多 120 帧。动画 Pack 需要游戏安装 Vulcan’s Gift 框架。</p><a href="https://steamcommunity.com/sharedfiles/filedetails/?id=3809667573" target="_blank" rel="noopener noreferrer">查看动画框架</a>`;pane.prepend(help);
  $('onlineImportTSV').onclick=()=>$('targetList').click();
  const projectPane=$('sidePanel-project');
  const note=projectPane.querySelector('.note');if(note)note.textContent='进度与导入素材保存在当前浏览器、当前网站中。请使用同一浏览器继续制作；清除网站数据会移除本地素材。“另存为工程”下载 JSON 设置记录，不含图片和视频。';
  const badge=document.createElement('p');badge.className='browser-local-note';badge.textContent='浏览器本地处理 · 素材不上传';document.querySelector('.roster').append(badge);
  const guideNote=document.createElement('p');guideNote.className='guide-material-notice';guideNote.textContent='在线版：导入 TSV 或手动填写两类路径，再为角色导入自己的素材。左侧图片与视频示例为可选下载；完整视频需要到「视频」菜单主动下载。进度保存在本浏览器，换电脑前请保留原素材和工程记录。';$('workflowGuide').querySelector('.guide-intro').after(guideNote);
  window.portraitStudioReady.then(()=>requestAnimationFrame(()=>$('fitCrop').click())).catch(()=>{});
  const sampleBox=document.createElement('section');sampleBox.className='online-samples';sampleBox.innerHTML='<b>可选示例素材</b><p>可以直接导入自己的图片；示例不会自动下载。</p><div id="sampleButtons"></div><small>自制参考素材，请勿传播商用</small>';
  $('files').closest('label')?.after(sampleBox);
  if(!sampleBox.isConnected)$('roles').before(sampleBox);
  const transfer=document.createElement('div');transfer.id='optionalDownloadStatus';transfer.hidden=true;transfer.setAttribute('role','status');transfer.innerHTML='<span></span><progress max="1"></progress>';document.body.append(transfer);
  window.addEventListener('portrait-download-progress',event=>{const m=event.detail;transfer.hidden=false;transfer.querySelector('span').textContent=m.text+' · '+(m.loaded/1048576).toFixed(1)+' / '+(m.total/1048576).toFixed(1)+' MB';transfer.querySelector('progress').max=m.total;transfer.querySelector('progress').value=m.loaded});
  window.addEventListener('portrait-download-end',()=>transfer.hidden=true);
  window.portraitStudioReady.then(async()=>{
    const response=await fetch('./api/browser-samples');if(!response.ok)throw Error('示例清单读取失败');const {items}=await response.json();
    window.PortraitSamples={video:r=>items.find(s=>s.video&&(r?.animation?.videoSourceId||r?.sourceId||r?.id)===s.sourceId)};
    window.dispatchEvent(new Event('portrait-samples-ready'));
    for(const item of items){const button=document.createElement('button');button.type='button';button.dataset.sample=item.id;button.textContent=item.name+' · '+(item.kind==='video'?'视频示例预览':'图片示例')+'（'+(item.bytes/1048576).toFixed(1)+' MB）';
      button.onclick=async()=>{button.disabled=true;try{await saveChain.catch(()=>{});if(!await persist())throw Error('当前工程未保存');const result=await api('./api/load-sample',{id:item.id});project=result.project;current=result.id;selectedTarget=item.targetId;currentMood='norm';history=[];future=[];renderAll();msg(item.kind==='video'?'视频预览已加载；到视频菜单选择是否下载完整示例':'图片示例已加载，可直接标定或替换为自己的图片')}catch(e){msg(e.message)}finally{button.disabled=false}};
      $('sampleButtons').append(button);
    }
  }).catch(error=>msg(error.message));
})();
