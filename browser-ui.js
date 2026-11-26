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
  const guideNote=document.createElement('p');guideNote.className='guide-material-notice';guideNote.textContent='在线版：导入游戏生成的 TSV，或手动填写两类路径。进度保存在本浏览器；换电脑前请保留原素材和工程记录。';$('workflowGuide').querySelector('.guide-intro').after(guideNote);
  window.portraitStudioReady.then(()=>requestAnimationFrame(()=>$('fitCrop').click())).catch(()=>{});
})();
